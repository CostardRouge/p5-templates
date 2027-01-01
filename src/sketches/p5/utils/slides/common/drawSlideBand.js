// ── The band: a strip of glass over the foot or the head of the picture ──────
//
// Its words are on it. It blurs whatever the frame holds below it in the layer
// order — the sketch and the layers under it — read off the canvas the way the
// scene cut does. Everything is laid out, coloured and painted by the pure
// modules in ../../band; this file reads the frame, keeps what the loop has
// shown, and puts the result back. The band is painted into a P2D buffer of its
// own, so a WEBGL host gets one flat picture and both hosts the same one.

import options from "../../options.js";
import sketch, { getP5 } from "../../sketch.js";
import string from "../../string.js";
import time from "../../time.js";
import { isPaused } from "../../loopControl.js";
import { getSketchOptions } from "../../../shared/syncSketchOptions.js";
import { withHudTransform } from "../../hud/widgets/common.js";
import { resolveAnimation, totalFramesFor } from "@/lib/animationConfig";
import { notePendingLayer } from "@/lib/assets/pendingLayers";
import { isScoutingLoop, requestLoopScout } from "@/lib/export/loopScout";
import { isProbeSource } from "../../hud/keyPaths.js";
import { probeSourceMeta } from "../../probe.js";
import { resolveValue } from "../../hud/sources.js";
import { sceneGraphics } from "../../sequence/sceneCanvas.js";
import {
  LABEL_SIZE,
  LABEL_SPACING,
  OVERHANG,
  TITLE_SIZE,
  TITLE_SPACING,
  layoutBand,
  layoutPill,
  sliderPosition,
} from "../../band/layout.js";
import { lettering } from "../../band/lettering.js";
import { createLoopMemory } from "../../band/loopMemory.js";
import { canvasOf, makeGlass, paintBand, readsPalette } from "../../band/paint.js";
import { histogramOf, readPalette } from "../../band/palette.js";
import { chooseInk } from "../../band/readable.js";
import { offerBandPicture, publishBandReadout } from "../../band/readout.js";
import { createRange, isClock, placeBetween, stepFor } from "../../band/sliderEnds.js";
import { bandWords, sliderControl } from "../../band/words.js";
import getFormMeta from "../breakdown/formMeta.js";
import { layersBelow, noteLayer, pictureVersion } from "../picture.js";
import { stepOnScreen } from "../step.js";
import { reportItemBounds } from "./itemBoundsRegistry.js";

/** Width of the small copy the glass is worked out on. */
const SMALL = 270;
const MEMORIES = 128;
const NO_PALETTE = readPalette(new Float64Array(0));

const memories = new Map();

function memoryOf(key) {
  let memory = memories.get(key);

  if (!memory) {
    if (memories.size >= MEMORIES) {
      memories.delete(memories.keys().next().value);
    }

    memory = createLoopMemory();
    memories.set(key, memory);
  }

  return memory;
}

/** address → the memory its band last used, whose picture is let go when another takes over. */
const inUse = new Map();

function useMemory(address, key) {
  const memory = memoryOf(key);
  const before = inUse.get(address);

  if (before && before !== memory) {
    before.still = null;
  }

  inUse.set(address, memory);

  return memory;
}

let shrunk = null;
let readable = null;

/** buffer → the painting it holds: one buffer serves a shared band on every slide. */
const painted = new WeakMap();
let paintings = 0;

// The frame, `SMALL` px wide. In two steps because reading pixels back moves a
// canvas to the CPU, and drawing the full frame onto a CPU canvas would read
// all of it back first: the shrinking stays on the GPU.
function readSmall(source, width, height) {
  shrunk = canvasOf(shrunk, width, height);
  readable = canvasOf(readable, width, height, {
    willReadFrequently: true,
  });

  // A transparent picture is read over black: glass has no see-through hole.
  shrunk.fillStyle = "#000";
  shrunk.fillRect(0, 0, width, height);
  shrunk.imageSmoothingEnabled = true;
  shrunk.imageSmoothingQuality = "high";
  shrunk.drawImage(source, 0, 0, width, height);
  readable.drawImage(shrunk.canvas, 0, 0);

  return {
    pixels: readable.getImageData(0, 0, width, height).data,
    width,
    height,
  };
}

/** The ranges seen over a loop: while it plays, then once and for all by an export. */
const played = new Map();
const scouted = new Map();

function keep(ranges, key) {
  if (ranges.size >= MEMORIES) {
    ranges.delete(ranges.keys().next().value);
  }

  const range = createRange();

  ranges.set(key, range);

  return range;
}

/**
 * The ends of a value that has none of its own: the lowest and highest it
 * reaches over the loop. An export goes round the loop before its first frame
 * (loopScout.ts) and keeps to what that round found, so nothing moves inside
 * the file and the same piece always gives the same one.
 */
function endsOverLoop(source, value, slide, slideIndex) {
  const p = getP5();
  const place = `${options.name}|${source}|${slideIndex ?? "-"}`;

  if (!time.isRecording) {
    const range = played.get(place) ?? keep(played, place);

    // Held, or moved by hand: only a loop that runs says how far a value goes.
    if (!isPaused(p) || !range.ends) {
      range.note(time.phase(), value);
    }

    return range.ends;
  }

  const document = getSketchOptions();
  const key = JSON.stringify([
    place,
    p.width,
    p.height,
    document?.sketch,
    document?.interactive,
    document?.animation,
    slide?.sketch,
    slide?.interactive,
    slide?.animation,
  ]);
  let range = scouted.get(key);

  if (!range) {
    range = keep(scouted, key);
    requestLoopScout({
      totalFrames: totalFramesFor(sketch.sketchOptions?.animation),
      onEnd: (whole) => {
        if (!whole) {
          scouted.delete(key);
        }
      },
    });
  }

  if (isScoutingLoop() || !range.ends) {
    range.note(time.phase(), value);
  }

  return range.ends;
}

function sliderOf(item, slide, slideIndex) {
  if (item.slider === "none") {
    return {
      control: null,
      value: null,
      position: 0,
    };
  }

  const { source } = item;
  const read = Number(source ? resolveValue(source) : item.value);
  const value = Number.isFinite(read) ? read : 0;

  if (!source) {
    return {
      control: null,
      value,
      position: sliderPosition(value, item.min, item.max),
    };
  }

  const meta = isProbeSource(source) ? probeSourceMeta(source) : null;
  const control = sliderControl(source, getFormMeta().formConfiguration, options.sketch, meta);

  if (isClock(source)) {
    return {
      control,
      value,
      position: time.phase(),
    };
  }

  const seen = control.min === null || control.max === null ? endsOverLoop(source, read, slide, slideIndex) : null;
  const min = control.min ?? seen?.[0] ?? value;
  const max = control.max ?? seen?.[1] ?? value;

  return {
    control: {
      ...control,
      step: control.step ?? stepFor(min, max),
    },
    value,
    position: placeBetween(value, min, max),
  };
}

/** What the loop was seen with: change any of it and it has to be seen again. */
function signatureOf(item, title, slide) {
  return JSON.stringify([
    title,
    item.place,
    item.shape,
    item.height,
    item.blur,
    item.vivid,
    item.texture,
    item.slider,
    getSketchOptions()?.sketch,
    slide?.sketch,
  ]);
}

/**
 * The grounds the text must be read on, and the colours of the picture: the
 * whole loop's while it plays or records, this frame's alone while it is held.
 */
function lookBack({ memory, item, title, slide, areas, picture, paused }) {
  const histogram = readsPalette(item) ? () => histogramOf(picture.pixels, 4) : null;

  if (paused) {
    return {
      seen: [areas],
      palette: histogram && readPalette(histogram(), memory.palette),
    };
  }

  if (!time.isRecording) {
    const signature = signatureOf(item, title, slide);

    if (memory.signature !== signature) {
      memory.reset();
      memory.signature = signature;
    }
  }

  // A recording of a loop already seen starts settled, and stays so.
  if (!time.isRecording || !memory.learned) {
    memory.note(time.phase(), areas, histogram);
  }

  return {
    seen: memory.seen,
    palette: memory.palette,
  };
}

/** A pill holds words and nothing else: no slider, no strip on an edge it does not have. */
const asPill = (item) => ({
  ...item,
  slider: "none",
  edge: "none",
});

export default function drawSlideBand(asked, address) {
  const isPill = asked.shape === "pill";
  const item = isPill ? asPill(asked) : asked;
  const p = getP5();
  const canvas = sketch.getCanvasElement?.() ?? p?.canvas;

  if (!p || !canvas || !(p.width > 0) || !(p.height > 0)) {
    return;
  }

  const { width, height } = p;
  const { slide, index: slideIndex } = window.getCurrentSlide?.() ?? {};
  const { control, value, position } = sliderOf(item, slide, slideIndex);
  const step = stepOnScreen();
  const words = bandWords({
    item,
    slideName: slide?.name,
    sketchName: options.name,
    control,
    value,
    step,
  });
  const big = string.fonts.archivoExtraBold;
  const isNumber = item.slider === "number";
  const title = lettering(big, words.title, TITLE_SPACING);
  const label = isNumber
    ? lettering(big, words.label, TITLE_SPACING)
    : lettering(string.fonts.archivoBold, words.label, LABEL_SPACING);
  // A curtain is a full plate drawn back: a pill only slides.
  const curtain = item.motion === "curtain" && !isPill;
  const moves = item.motion === "curtain" || item.motion === "slide";

  if ((words.title && !title) || (words.label && !label)) {
    // Its font is still coming.
    notePendingLayer();
  }

  const stands = {
    width,
    height,
    bandHeight: item.height,
    place: item.place,
    phase: moves ? time.phase() : null,
    loopSeconds: resolveAnimation(sketch.sketchOptions?.animation).duration,
  };
  const layout = isPill
    ? layoutPill({
        ...stands,
        titleWidth: title?.width ?? 0,
        labelWidth: label?.width ?? 0,
      })
    : layoutBand({
        ...stands,
        titleWidth: (title?.width ?? 0) * TITLE_SIZE,
        labelWidth: (label?.width ?? 0) * (isNumber ? TITLE_SIZE : LABEL_SIZE),
        slider: item.slider,
        position,
        edge: item.edge,
        edgeSize: item.edgeSize,
        motion: item.motion,
      });

  if (layout.hidden) {
    return;
  }

  // A band that follows a reel decides once per SKETCH: one ink for a white
  // sheet and a black one can only be read through a veil that greys both.
  const seenOn = item.words === "steps" ? (step?.sketch ?? "") : "";
  const memory = useMemory(address, `${address}|${slideIndex ?? "-"}|${(width / height).toFixed(2)}|${seenOn}`);
  // Under a sheet held still the canvas answers the same every time, and the
  // answer is dear: reading it back waits for the GPU, blurring it is the
  // band's whole cost. Read and blurred again only when something under the
  // band says it drew, or when the band asks for another glass.
  const under = `${pictureVersion()}|${layersBelow()}|${width}x${height}`;
  const still = memory.still?.under === under ? memory.still : null;
  const picture = still?.picture ?? readSmall(canvas, SMALL, Math.max(1, Math.round((SMALL * height) / width)));
  const glassKey = JSON.stringify([
    item.blur,
    item.texture,
    item.fill,
    item.vivid,
    isPill,
    layout.top,
    layout.bottom,
    layout.u,
    layout.whole,
    layout.parts,
  ]);
  const glass =
    still?.glassKey === glassKey
      ? still.glass
      : makeGlass(picture, {
          width,
          item,
          layout,
        });
  const paused = !time.isRecording && isPaused(p);
  const { seen, palette: read } = lookBack({
    memory,
    item,
    // Words that change with the steps are part of the loop, not another loop to see.
    title: item.words === "steps" ? "" : words.title,
    slide,
    areas: glass.areas,
    picture,
    paused,
  });
  // No colour shows without one: any five will do.
  const palette = read ?? NO_PALETTE;
  const color = palette.five[item.color >= 0 ? item.color : palette.main];
  const choice = chooseInk({
    areas: {
      whole: seen.map((places) => places[0]),
      parts: seen.flatMap((places) => places.slice(1)),
    },
    fill: item.fill,
    color,
    amount: item.amount / 100,
    ink: item.ink,
    five: palette.five,
    auto: item.readable,
    // The ink never changes sides inside a file.
    side: time.isRecording ? memory.side : null,
  });

  if (!paused) {
    memory.side = choice.side;
  }

  // A resting band needs only its own end of the frame, plus its knob's room.
  const over = OVERHANG * layout.u;
  const top = curtain || layout.atTop ? 0 : Math.max(0, Math.floor(layout.rest - over));
  const bottom = curtain || !layout.atTop ? height : Math.min(height, Math.ceil(layout.rest + over));
  const buffer = sceneGraphics(`${address}:band`, width, bottom - top);

  if (!buffer) {
    return;
  }

  // Painted again only when it would not be the same painting.
  const paintKey = JSON.stringify([
    glassKey,
    item,
    layout,
    palette.five,
    color,
    choice,
    words,
    Boolean(title),
    Boolean(label),
    top,
    bottom,
  ]);
  let painting = still?.painting;

  if (!still || still.glass !== glass || still.paintKey !== paintKey || painted.get(buffer) !== painting) {
    const ctx = buffer.drawingContext;

    ctx.save();
    ctx.clearRect(0, 0, width, bottom - top);
    ctx.translate(0, -top);
    paintBand(ctx, {
      width,
      height,
      item,
      layout,
      glass,
      five: palette.five,
      color,
      choice,
      title,
      label,
    });
    ctx.restore();
    painting = ++paintings;
    painted.set(buffer, painting);
  }

  memory.still = {
    under,
    picture,
    glassKey,
    glass,
    paintKey,
    painting,
  };
  // A band over this one reads this painting: a new one is a change under it.
  noteLayer(`band#${painting}`);

  withHudTransform((host) => {
    host.blendMode(host.BLEND);
    host.noTint();
    host.imageMode(host.CORNER);
    host.image(buffer, 0, top, width, bottom - top);
  });

  reportItemBounds(layout.pill?.x ?? 0, layout.top, layout.pill?.w ?? width, layout.bottom - layout.top);
  offerBandPicture(picture, big);
  publishBandReadout(address, {
    five: palette.five,
    main: palette.main,
    tint: Math.round(choice.tint * 100),
    veil: Math.round(choice.veil * 100),
    weakest: Math.round(choice.part * 10) / 10,
    good: choice.good,
  });
}
