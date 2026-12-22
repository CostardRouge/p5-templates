import options from "@/p5/utils/options.js";
import events from "@/p5/utils/events.js";
import sketch, {
  getP5
} from "@/p5/utils/sketch.js";
import string from "@/p5/utils/string.js";
import imageUtils from "@/p5/utils/imageUtils.js";
import * as common from "@/p5/utils/common.js";
import animation from "@/p5/utils/animation.js";
import mediapipe, {
  init as mediapipeInit
} from "@/p5/utils/mediapipe/mediapipe.js";
import {
  drawSegmentationMask
} from "@/p5/utils/segmentation.js";
import {
  createMultiMaskSegmenter
} from "@/p5/utils/multiSegmentation.js";
import {
  setSketchOptions,
  subscribeSketchOptions
} from "@/p5/shared/syncSketchOptions.js";
import {
  paintBackground,
  resolveBackground
} from "@/p5/utils/background.js";

/* ------------------------------------------------------------------ */
/*  Sketch state                                                       */
/* ------------------------------------------------------------------ */

const state = sketch.state( () => ( {
  // Path of the photo currently driving the segmenter (normalized to a string
  // even when the option is stored as a single-element array by the picker).
  imagePath: null,

  // Last focus point sent to the segmenter, in normalized (0-1) image space.
  roi: {
    x: 0.5,
    y: 0.5
  },

  // Index of the loop segment whose auto pick was last fired, so each segment
  // clicks exactly once. -1 forces a pick on the first ready frame.
  autoPickIndex: -1,
  // Seed the noise generator was last configured with, to re-seed on edits.
  seededWith: null,

  // Finished cut-out (photo with the feathered mask applied).
  subject: null,
  // Edge settings the cached subject was built with, so we only rebuild when
  // they actually change.
  builtWith: {
    inverse: null,
    softness: null,
    expand: null
  },
  // Segmenter mask-set version the cached subject was built from.
  builtVersion: -1,
  maskDirty: false,

  // Where the (unscaled) photo sits on the canvas — the reference rectangle
  // used to translate a click into a point on the image.
  photoRect: {
    x: 0,
    y: 0,
    w: 0,
    h: 0
  },

  // Reused graphics buffers.
  photoG: null, // full photo, drawn to measure photoRect / "original" backdrop
  bgG: null, // full-bleed backdrop for the blur / dim modes
  binaryMaskG: null, // hard 1-bit mask straight from the model
  softMaskG: null // feathered + grown/shrunk mask actually used to cut out
} ) );

// Shared inference plumbing (pump, retry, mask cache). The reveal shows one
// mask at a time, so the walk keeps exactly one focus point in the set —
// each pick replaces it. adoptLatest keeps the pre-manager racing
// semantics: when the walk re-picks before an inference lands, the landed
// result is still shown (attributed to the current point) instead of being
// discarded — otherwise a fast pick cadence could outrun the segmenter and
// never reveal anything.
const segmenter = createMultiMaskSegmenter( {
  adoptLatest: true
} );

// Point the segmenter at a new focus point. The previous mask is pruned
// immediately, but the on-screen subject is kept until the new inference
// lands (see the rebuild guard in draw), so the reveal reads exactly as
// before: one mask replacing the other.
function applyRoi( roi ) {
  state.roi = roi;
  segmenter.setPoints( [
    roi
  ] );
}

/* ------------------------------------------------------------------ */
/*  Small helpers                                                       */
/* ------------------------------------------------------------------ */

function clamp(
  value, min, max
) {
  return value < min ? min : value > max ? max : value;
}

// The `image` option is a plain path, but the asset picker may persist it as a
// single-element array — accept either so the sketch never loses the photo.
function resolveImagePath( value ) {
  if ( Array.isArray( value ) ) {
    return value.find( Boolean ) ?? null;
  }

  return value || null;
}

function currentRoi() {
  const roi = options.sketch?.segmentation?.roi;

  if ( roi && typeof roi.x === "number" && typeof roi.y === "number" ) {
    return {
      x: clamp(
        roi.x,
        0,
        1
      ),
      y: clamp(
        roi.y,
        0,
        1
      )
    };
  }

  return {
    x: 0.5,
    y: 0.5
  };
}

function photoSettings() {
  const photo = options.sketch?.photo ?? {};

  return {
    margin: photo.margin ?? 0,
    scale: photo.scale ?? 1,
    center: photo.center ?? true,
    clip: photo.clip ?? false,
    fill: photo.fill ?? false
  };
}

function autoSettings() {
  const auto = options.sketch?.auto ?? {};

  return {
    enabled: auto.enabled ?? true,
    seed: auto.seed ?? 0,
    // Auto-clicks per animation loop — the pick cadence.
    picksPerLoop: Math.max(
      1,
      Math.round( auto.picksPerLoop ?? 8 )
    ),
    // Radius of the circle the noise field is sampled on: small = successive
    // picks drift smoothly, large = they jump around ("the random side").
    variety: auto.variety ?? 1,
    // How far picks wander from the photo centre, per axis (the distance /
    // height the user asked for).
    spreadX: auto.spreadX ?? 0.9,
    spreadY: auto.spreadY ?? 0.9,
    // Keep picks away from the photo edges, where the segmenter mostly
    // returns background slivers.
    margin: clamp(
      auto.margin ?? 0.08,
      0,
      0.45
    )
  };
}

function ensureCanvasGraphics( p ) {
  for ( const key of [
    "photoG",
    "bgG"
  ] ) {
    const g = state[ key ];

    if ( !g ) {
      state[ key ] = p.createGraphics(
        p.width,
        p.height
      );
    } else if ( g.width !== p.width || g.height !== p.height ) {
      g.resizeCanvas(
        p.width,
        p.height
      );
    }
  }
}

function ensureMaskGraphics(
  key, width, height
) {
  const p = getP5();
  let g = state[ key ];

  if ( !g ) {
    g = p.createGraphics(
      width,
      height
    );
    state[ key ] = g;
  } else if ( g.width !== width || g.height !== height ) {
    g.resizeCanvas(
      width,
      height
    );
  }

  // Pixel manipulation in drawSegmentationMask / the feather pass assumes a
  // 1:1 pixel buffer.
  g.pixelDensity( 1 );

  return g;
}

/* ------------------------------------------------------------------ */
/*  Auto focus: a looping noise walk picks the next point of interest   */
/* ------------------------------------------------------------------ */

// Points of interest are hard to define with a precise, predictable
// algorithm — so the POC embraces the opposite: a seeded noise loop "clicks"
// around the photo on its own, revealing a different mask on every pick.
//
// The noise field is sampled on a circle so the walk is seamless over the
// animation loop: segment k of picksPerLoop maps to an angle, and the two
// axes read decorrelated regions of the same field. Everything derives from
// (seed, segment index) alone, so playback and deterministic capture agree.
function autoRoiForSegment(
  p, segmentIndex, auto
) {
  const angle = ( segmentIndex / auto.picksPerLoop ) * p.TAU;
  const cosA = Math.cos( angle ) * auto.variety;
  const sinA = Math.sin( angle ) * auto.variety;

  const nx = p.noise(
    10 + cosA,
    10 + sinA
  );
  const ny = p.noise(
    900 + cosA,
    900 + sinA
  );

  // p5 noise clusters around 0.5 — stretch it around the centre by the
  // per-axis spread, then keep the pick inside the margin band.
  return {
    x: clamp(
      0.5 + ( nx - 0.5 ) * 2 * auto.spreadX,
      auto.margin,
      1 - auto.margin
    ),
    y: clamp(
      0.5 + ( ny - 0.5 ) * 2 * auto.spreadY,
      auto.margin,
      1 - auto.margin
    )
  };
}

function reseedNoise(
  p, seed
) {
  if ( state.seededWith === seed ) {
    return;
  }

  state.seededWith = seed;
  p.noiseSeed( seed );
  // New seed = new walk: let the current segment pick again.
  state.autoPickIndex = -1;
}

// Fire the current loop segment's pick once, when the segment changes.
function runAutoFocus( p ) {
  const auto = autoSettings();

  if ( !auto.enabled ) {
    return;
  }

  reseedNoise(
    p,
    auto.seed
  );

  const segment =
    Math.floor( animation.progression * auto.picksPerLoop ) %
    auto.picksPerLoop;

  if ( segment === state.autoPickIndex ) {
    return;
  }

  if ( !mediapipe.processor.ready || mediapipe.processor.busy ) {
    // Not ready to infer — leave the segment unclaimed so it retries next
    // frame instead of silently skipping this pick.
    return;
  }

  state.autoPickIndex = segment;
  applyRoi( autoRoiForSegment(
    p,
    segment,
    auto
  ) );

  // Persist as a sketch-origin change so the 2D pad tracks the walk without
  // the subscribe handler bouncing it back through the segmenter again.
  setSketchOptions(
    {
      sketch: {
        segmentation: {
          roi: state.roi
        }
      }
    },
    "p5"
  );
}

/* ------------------------------------------------------------------ */
/*  Click → image-point mapping (robust to CSS scaling / margins / zoom) */
/* ------------------------------------------------------------------ */

// Convert a DOM pointer event to a point in the p5 canvas' internal resolution,
// accounting for any CSS scaling applied to the canvas element (the studio
// viewport renders the canvas at an arbitrary display size).
function getInternalCanvasPoint( event ) {
  const p = getP5();
  const canvasElement = sketch.engine?.getCanvasElement?.();

  if ( !canvasElement ) {
    return null;
  }

  const rect = canvasElement.getBoundingClientRect();
  const clientX =
    event.touches?.[ 0 ]?.clientX ??
    event.changedTouches?.[ 0 ]?.clientX ??
    event.clientX;
  const clientY =
    event.touches?.[ 0 ]?.clientY ??
    event.changedTouches?.[ 0 ]?.clientY ??
    event.clientY;

  if ( typeof clientX !== "number" || typeof clientY !== "number" ) {
    return null;
  }

  if ( rect.width === 0 || rect.height === 0 ) {
    return null;
  }

  return {
    x: ( ( clientX - rect.left ) / rect.width ) * p.width,
    y: ( ( clientY - rect.top ) / rect.height ) * p.height
  };
}

// Map a canvas point onto the photo and, if it lands on the image, store the
// focus point and re-run the segmenter exactly where the user clicked. A
// manual click overrides the walk until its next pick fires.
function handlePointerSelect( point ) {
  if ( !point ) {
    return;
  }

  const {
    x, y, w, h
  } = state.photoRect;

  if ( w <= 0 || h <= 0 ) {
    return;
  }

  if ( point.x < x || point.x > x + w || point.y < y || point.y > y + h ) {
    return;
  }

  const roi = {
    x: clamp(
      ( point.x - x ) / w,
      0,
      1
    ),
    y: clamp(
      ( point.y - y ) / h,
      0,
      1
    )
  };

  applyRoi( roi );

  setSketchOptions(
    {
      sketch: {
        segmentation: {
          roi
        }
      }
    },
    "p5"
  );
}

/* ------------------------------------------------------------------ */
/*  Segmentation                                                        */
/* ------------------------------------------------------------------ */

function smoothstep( t ) {
  const c = clamp(
    t,
    0,
    1
  );

  return c * c * ( 3 - 2 * c );
}

// Build the cut-out from the current pick's mask using the current edge
// settings. Feathering and grow/shrink are done in one pass: the binary mask
// is blurred, then its alpha is remapped through a smoothstep whose centre
// shifts the edge (expand) and whose width controls the softness. When no
// mask is available yet (the walk just moved and its inference is still
// running) the previous subject is kept, so masks replace each other with no
// blank frame in between.
function rebuildSubject() {
  const photo = common.getAsset( state.imagePath );
  const seg = options.sketch?.segmentation ?? {};
  const inverse = seg.inverse ?? true;
  const combined = segmenter.combined( inverse );

  if ( !photo?.img?.width || !combined ) {
    return;
  }

  const {
    data, width, height
  } = combined;
  const softness = clamp(
    seg.edgeSoftness ?? 0,
    0,
    1
  );
  const expand = clamp(
    seg.edgeExpand ?? 0,
    -1,
    1
  );

  const binary = ensureMaskGraphics(
    "binaryMaskG",
    width,
    height
  );

  // White where kept, fully transparent elsewhere — p5's mask() keys off the
  // alpha channel (destination-in), so only the alpha matters here. The
  // combined mask already applied `inverse` per raw mask, so it is passed as
  // false.
  drawSegmentationMask(
    binary,
    data,
    [
      255,
      255,
      255,
      255
    ],
    false
  );

  let mask = binary;
  const minDimension = Math.min(
    width,
    height
  );
  const radius = Math.round( 0.05 * minDimension * Math.max(
    softness,
    Math.abs( expand )
  ) );

  if ( radius > 0 ) {
    const soft = ensureMaskGraphics(
      "softMaskG",
      width,
      height
    );

    soft.clear();
    soft.drawingContext.filter = `blur(${ radius }px)`;
    soft.image(
      binary,
      0,
      0
    );
    soft.drawingContext.filter = "none";

    // Remap the blurred alpha: centre < 0.5 grows the mask, > 0.5 shrinks it;
    // the band width sets how soft the transition reads.
    const centre = clamp(
      0.5 - expand * 0.5,
      0.02,
      0.98
    );
    const half = Math.max(
      softness * 0.5,
      0.03
    );
    const lo = clamp(
      centre - half,
      0,
      1
    );
    const hi = clamp(
      centre + half,
      0,
      1
    );
    const span = Math.max(
      hi - lo,
      1e-4
    );

    soft.loadPixels();
    const pixels = soft.pixels;

    for ( let i = 3; i < pixels.length; i += 4 ) {
      pixels[ i ] = smoothstep( ( pixels[ i ] / 255 - lo ) / span ) * 255;
    }

    soft.updatePixels();
    mask = soft;
  }

  const subject = photo.img.get();

  subject.mask( mask );

  state.subject = subject;
  state.builtWith = {
    inverse,
    softness,
    expand
  };
}

/* ------------------------------------------------------------------ */
/*  Rendering                                                           */
/* ------------------------------------------------------------------ */

// Draw the full photo into the offscreen buffer and record where it landed.
function drawPhotoLayer( photo ) {
  const p = getP5();
  const {
    margin, scale, center, clip, fill
  } = photoSettings();
  const g = state.photoG;

  g.clear();
  imageUtils.marginImage( {
    img: photo.img,
    graphics: g,
    position: p.createVector(
      p.width / 2,
      p.height / 2
    ),
    margin: p.width * margin,
    scale,
    center,
    clip,
    fill,
    callback: (
      cx, cy, w, h
    ) => {
      state.photoRect = {
        x: center ? cx - w / 2 : cx,
        y: center ? cy - h / 2 : cy,
        w,
        h
      };
    }
  } );
}

function drawBackground(
  p, photo
) {
  const bg = options.sketch?.background ?? {};
  const mode = bg.mode ?? "transparent";

  if ( mode === "transparent" ) {
    return;
  }

  if ( mode === "color" ) {
    const color = resolveBackground(
      bg.color,
      {
        fallback: [
          0,
          0,
          0
        ]
      }
    );

    // A gradient is laid over the whole canvas, as the rectangle was.
    if ( color.spec ) {
      paintBackground( color );

      return;
    }

    p.push();
    p.noStroke();
    p.fill( ...color );
    p.rect(
      0,
      0,
      p.width,
      p.height
    );
    p.pop();

    return;
  }

  if ( mode === "original" ) {
    p.image(
      state.photoG,
      0,
      0
    );

    return;
  }

  // blur / dim: a full-bleed copy of the photo behind the cut-out.
  const g = state.bgG;

  g.clear();

  if ( mode === "blur" ) {
    g.drawingContext.filter = `blur(${ bg.blur ?? 0 }px)`;
  }

  imageUtils.marginImage( {
    img: photo.img,
    graphics: g,
    position: p.createVector(
      p.width / 2,
      p.height / 2
    ),
    margin: 0,
    scale: 1,
    center: true,
    fill: true
  } );

  g.drawingContext.filter = "none";

  p.image(
    g,
    0,
    0,
    p.width,
    p.height
  );

  if ( mode === "dim" ) {
    p.push();
    p.noStroke();
    p.fill(
      0,
      0,
      0,
      clamp(
        bg.dim ?? 0,
        0,
        1
      ) * 255
    );
    p.rect(
      0,
      0,
      p.width,
      p.height
    );
    p.pop();
  }
}

function drawSubject( p ) {
  if ( !state.subject ) {
    return;
  }

  const {
    margin, scale, center, fill
  } = photoSettings();
  const subjectScale = options.sketch?.subject?.scale ?? 1;
  const shadow = options.sketch?.subject?.shadow ?? {};

  p.push();

  if ( shadow.enabled ) {
    const [
      r = 0,
      g = 0,
      b = 0,
      a = 255
    ] = shadow.color ?? [];

    p.drawingContext.shadowColor = `rgba(${ r }, ${ g }, ${ b }, ${ a / 255 })`;
    p.drawingContext.shadowBlur = shadow.blur ?? 0;
    p.drawingContext.shadowOffsetX = shadow.offsetX ?? 0;
    p.drawingContext.shadowOffsetY = shadow.offsetY ?? 0;
  }

  imageUtils.marginImage( {
    img: state.subject,
    position: p.createVector(
      p.width / 2,
      p.height / 2
    ),
    margin: p.width * margin,
    scale: scale * subjectScale,
    center,
    clip: false,
    fill
  } );

  p.pop();
}

function drawMarker( p ) {
  const marker = options.sketch?.marker ?? {};

  if ( !marker.show ) {
    return;
  }

  const roi = state.roi;
  const {
    x, y, w, h
  } = state.photoRect;

  if ( w <= 0 || h <= 0 ) {
    return;
  }

  p.push();
  p.noFill();
  p.stroke( ...( marker.color ?? [
    255
  ] ) );
  p.strokeWeight( marker.weight ?? 3 );
  p.circle(
    x + roi.x * w,
    y + roi.y * h,
    ( marker.radius ?? 16 ) * 2
  );
  p.pop();
}

/* ------------------------------------------------------------------ */
/*  Lifecycle                                                           */
/* ------------------------------------------------------------------ */

sketch.setup( () => {
  const p = getP5();

  paintBackground( resolveBackground( options.sketch.backgroundColor ) );

  state.imagePath = resolveImagePath( options.sketch?.photo?.image );
  state.autoPickIndex = -1;
  state.seededWith = null;
  state.subject = null;
  state.builtVersion = -1;
  state.maskDirty = false;

  segmenter.reset();
  segmenter.setImage( state.imagePath );
  // Segments the default focus point as soon as the photo + processor are
  // ready (covers the auto-walk-disabled case).
  applyRoi( currentRoi() );

  subscribeSketchOptions( (
    newOptions, origin
  ) => {
    // Only react to user edits from the form; sketch-origin writes (the click
    // handler and the auto walk) are already applied locally.
    if ( origin !== "react" ) {
      return;
    }

    const sk = newOptions.sketch ?? {};
    const nextImage = resolveImagePath( sk.photo?.image );

    if ( nextImage !== state.imagePath ) {
      state.imagePath = nextImage;
      state.subject = null;
      segmenter.setImage( nextImage );

      return;
    }

    const roi = sk.segmentation?.roi;

    if (
      roi &&
      ( roi.x !== state.roi.x || roi.y !== state.roi.y )
    ) {
      applyRoi( {
        x: roi.x,
        y: roi.y
      } );
    }

    const seg = sk.segmentation ?? {};

    if (
      ( seg.inverse ?? true ) !== state.builtWith.inverse ||
      ( seg.edgeSoftness ?? 0 ) !== state.builtWith.softness ||
      ( seg.edgeExpand ?? 0 ) !== state.builtWith.expand
    ) {
      state.maskDirty = true;
    }
  } );

  // Fire-and-forget: awaiting init would block setup (and therefore the first
  // draw) on the ~4s model-load + prewarm. Instead the photo renders right away
  // and the draw loop kicks off segmentation the moment the processor is ready.
  mediapipeInit( {
    enableIdle: false,
    worker: false,
    enableCapture: false, // image-based interactive segmentation: no camera
    tasks: [
      "interactive"
    ]
  } ).catch( ( error ) => {
    console.error(
      "[photo-segmentation-v2-noise-reveal] mediapipe init failed",
      error
    );
  } );
} );

events.register(
  "engine-canvas-mouse-clicked",
  ( event ) => {
    handlePointerSelect( getInternalCanvasPoint( event ) );
  }
);

sketch.draw( () => {
  const p = getP5();

  paintBackground( resolveBackground( options.sketch.backgroundColor ) );

  const photo = common.getAsset( state.imagePath );

  if ( !photo?.img?.width ) {
    p.frameRate( 1 );
    string.write(
      "photo-segmentation\nv2-noise-reveal:\n\nadd a photo :)",
      0,
      0,
      {
        size: 72,
        stroke: p.color( 255 ),
        fill: p.color( 0 ),
        textHeight: p.height,
        font: string.fonts.martian,
        textAlign: [
          p.CENTER,
          p.CENTER
        ]
      }
    );

    return;
  }

  p.frameRate( options.animation.framerate );
  ensureCanvasGraphics( p );

  // The noise walk clicks around the photo on its own, one pick per loop
  // segment.
  runAutoFocus( p );

  // Pump the pending inference (one at a time) and rebuild once its mask is
  // in — until then the previous subject stays up, so the reveal never shows
  // a blank frame between picks.
  segmenter.update( photo );

  if (
    ( state.maskDirty || state.builtVersion !== segmenter.version ) &&
    segmenter.maskCount > 0
  ) {
    state.maskDirty = false;
    state.builtVersion = segmenter.version;
    rebuildSubject();
  }

  drawPhotoLayer( photo );
  drawBackground(
    p,
    photo
  );

  drawSubject( p );
  drawMarker( p );
} );
