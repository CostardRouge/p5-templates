// ── p5 2.x under sketches written for p5 1.x ───────────────────────────────
//
// Everything this runtime changes on the p5 class, in one place, installed once
// by `loadP5Class()` before the first instance exists. Three kinds of patch:
// what 2.x removed and sketches still read, what 2.x does per call or per frame
// that a studio has no use for, and what 2.x left out of the buffers' life.
// Why each one is here, with its measurements: docs/memory/p5-runtime.md.

import {
  installCanvas2dDrawing
} from "./p5Canvas2d.js";
import {
  installSketchColor
} from "./p5Color.js";
import {
  installFontLayout
} from "./p5Font.js";
import {
  installLoop
} from "./p5Loop.js";
import {
  installWebglPoints
} from "./p5Points.js";
import {
  createSketchVector
} from "./p5Vector.js";
import {
  installWebglShapes
} from "./p5Webgl.js";

/**
 * p5 1.x's frame step. 2.x's `redraw()` awaits two lifecycle hooks and the draw
 * itself, so the frame is NOT on the canvas when it returns, a redraw asked for
 * while an async draw is pending is dropped, and a draw that throws or never
 * settles stops the loop for good. Capture reads the canvas right after
 * `redraw()`; the studio redraws a paused sketch in place. Both need it
 * synchronous, and a rejected draw must cost its own frame and nothing else.
 *
 * The two hooks are skipped: in the build we load only the SVG exporter uses
 * them, and nothing here exports SVG through p5.
 */
function redrawNow( count ) {
  if ( !this._setupDone || typeof this.draw !== "function" ) {
    return;
  }

  const times = Math.max(
    1,
    parseInt(
      count,
      10
    ) || 1
  );

  for ( let index = 0; index < times; index++ ) {
    this.resetMatrix();

    if ( this._renderer.isP3D ) {
      this._renderer._update();
    }

    this.frameCount += 1;
    this.draw();
  }
}

/**
 * 1.x's `p5.Graphics` carried every `p5.prototype` member (constants such as
 * LEFT, helpers such as createVector); 2.x delegates only the drawing ones.
 * Sketch layers rest on a buffer being a drop-in p5 surface (nestedSketch.js).
 */
function backfillGraphics( P5 ) {
  const target = P5.Graphics.prototype;

  for ( const key of Object.getOwnPropertyNames( P5.prototype ) ) {
    if ( key.startsWith( "_" ) || key === "constructor" || key in target ) {
      continue;
    }

    Object.defineProperty(
      target,
      key,
      Object.getOwnPropertyDescriptor(
        P5.prototype,
        key
      )
    );
  }
}

function rootInstance( instance ) {
  let root = instance;

  while ( root && !Array.isArray( root._elements ) && root._pInst ) {
    root = root._pInst;
  }

  return Array.isArray( root?._elements ) ? root : null;
}

/**
 * 1.x recorded every buffer in its instance's `_elements`, so `remove()` took
 * their canvases out of the page and `releaseInstanceContexts` found their
 * WebGL contexts. 2.x forgets them: a sketch left would keep both.
 */
function trackGraphics( P5 ) {
  const proto = P5.Graphics.prototype;
  const initialize = proto._initializeInstanceVariables;
  const remove = proto.remove;

  proto._initializeInstanceVariables = function() {
    initialize.call( this );
    rootInstance( this._pInst )?._elements.push( this );
  };

  proto.remove = function() {
    const elements = rootInstance( this._pInst )?._elements;
    const index = elements?.indexOf( this ) ?? -1;

    if ( index !== -1 ) {
      elements.splice(
        index,
        1
      );
    }

    // Removed twice (a sketch's own cleanup, then the instance's): 2.x throws.
    if ( this._renderer ) {
      remove.call( this );
    }
  };
}

/**
 * After `buffer.resizeCanvas( w, h )`, 1.x left `buffer.width` at the old size,
 * so code written for it assigns the new one. 2.x reads it off the renderer and
 * throws on the assignment, which here has nothing left to do.
 */
function acceptGraphicsSize( P5 ) {
  for ( const side of [
    "width",
    "height"
  ] ) {
    const descriptor = Object.getOwnPropertyDescriptor(
      P5.Graphics.prototype,
      side
    );

    Object.defineProperty(
      P5.Graphics.prototype,
      side,
      {
        ...descriptor,
        set() {}
      }
    );
  }
}

/**
 * A piece cut out of a canvas (`get()`) can measure a fraction of a pixel: 540
 * wide at density 0.06 is 32.4. 1.x kept that size; 2.x recomputes it from the
 * canvas, which only holds whole pixels, and draws the piece a little too big.
 */
function keepImageSize( P5 ) {
  P5.Image.prototype.pixelDensity = function( density ) {
    if ( density === undefined ) {
      return this._pixelDensity;
    }

    const next = density > 0 ? density : 1;

    this._pixelDensity = next;
    this.width /= next;
    this.height /= next;

    return this;
  };
}

export function installP5Compat( P5 ) {
  // 2.x wraps every prototype method in an argument validator, applied by the
  // first instance from this list. The flag alone leaves the wrapper on the
  // path of every call; emptying the list leaves the methods themselves. The
  // other entries are the loading star, the "experimental" warnings, and the
  // operand handling of vector arithmetic, which createSketchVector gives back.
  P5.disableFriendlyErrors = true;
  P5.decorations?.clear();

  // The studio has its own loading screen. 2.x's covers the canvas with a
  // white veil and the p5 star while setup runs.
  P5.loadingAnimation = false;

  P5.prototype.redraw = redrawNow;
  installLoop( P5 );
  P5.Vector = createSketchVector( P5.Vector );
  installSketchColor( P5 );
  installCanvas2dDrawing( P5 );
  installWebglPoints( P5 );
  installWebglShapes( P5 );
  installFontLayout( P5 );
  keepImageSize( P5 );
  acceptGraphicsSize( P5 );

  backfillGraphics( P5 );
  trackGraphics( P5 );
}

/**
 * 2.x sets `touch-action: none` on every canvas of the DOCUMENT once setup
 * resolves, ours or not: a finger on an embedded sketch would no longer scroll
 * the page that frames it. Call this at the end of setup; the function it
 * returns puts the inline values back, and belongs before the first frame.
 */
export function snapshotTouchActions() {
  const values = Array.from(
    document.getElementsByTagName( "canvas" ),
    ( canvas ) => [
      canvas,
      canvas.style.touchAction
    ]
  );

  return () => values.forEach( ( [
    canvas,
    touchAction
  ] ) => {
    canvas.style.touchAction = touchAction;
  } );
}

/**
 * Importing 2.x asks for the translations of its error messages: first
 * `./<language>.json` on our own origin (a 404 on every page), then the same
 * from a public CDN — a third party told about each visit, for messages that
 * are switched off. There is no setting for it, so the import runs with that
 * one request answered here. p5 keeps the empty answer in localStorage and
 * does not ask again.
 */
export async function importWithoutTranslations( load ) {
  const nativeFetch = window.fetch;
  const wanted = `./${ navigator.language }.json`;

  const guarded = function(
    input, init
  ) {
    return input === wanted
      ? Promise.resolve( new Response( "{}" ) )
      : nativeFetch.call(
        window,
        input,
        init
      );
  };

  window.fetch = guarded;

  try {
    return await load();
  } finally {
    if ( window.fetch === guarded ) {
      window.fetch = nativeFetch;
    }
  }
}
