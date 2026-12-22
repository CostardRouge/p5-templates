// ── The live loop, and the room it leaves the page ─────────────────────────
//
// A sketch that takes longer to draw than its frame lasts has its next frame
// due as soon as it ends, and the browser runs it at once: everything else on
// the page gets one task between two frames. React renders a navigation in
// slices of 5 ms and starts over whenever a more urgent update comes in — the
// transport's progress bar sends one per slow frame — so the navigation never
// ended, and a link did nothing until the sketch was paused.
//
// Four times a second, a sketch that uses up its frames therefore asks for the
// next one from the back of the queue, once the page has done what it had to
// do. Not after every frame: a request that comes late misses a refresh of the
// screen, which took a fifth of the frame rate of a sketch at 28 fps.

/** Share of the frame's time a draw may take before it has to make room. */
const BUSY_SHARE = 0.5;

/** How often a busy sketch makes room. */
const ROOM_INTERVAL_MS = 250;

/** The longest a sketch waits for a page that is never done. */
const LONGEST_WAIT_MS = 100;

/** Room left where a task cannot be put at the back of the queue (Safari). */
const FALLBACK_WAIT_MS = 16;

/** Run `next` once the page has nothing more urgent to do. */
function afterThePage( next ) {
  const scheduler = globalThis.scheduler;

  if ( typeof scheduler?.postTask !== "function" ) {
    setTimeout(
      next,
      FALLBACK_WAIT_MS
    );

    return;
  }

  let done = false;

  const once = () => {
    if ( !done ) {
      done = true;
      clearTimeout( timer );
      next();
    }
  };
  const timer = setTimeout(
    once,
    LONGEST_WAIT_MS
  );

  scheduler.postTask(
    once,
    {
      priority: "background"
    }
  );
}

/**
 * Drop the frame waiting to be drawn, whether it already has its animation
 * frame or is still behind the page's work.
 */
export function cancelNextFrame( p ) {
  if ( p._requestAnimId && typeof cancelAnimationFrame === "function" ) {
    cancelAnimationFrame( p._requestAnimId );
  }

  p._requestAnimId = 0;
  p._frameTurn = ( p._frameTurn ?? 0 ) + 1;
}

function requestNextFrame(
  p, makeRoom
) {
  const request = () => {
    p._requestAnimId = requestAnimationFrame( ( now ) => p._draw( now ) );
  };

  // Any earlier frame still waiting gives way to this one.
  const turn = p._frameTurn = ( p._frameTurn ?? 0 ) + 1;

  if ( !makeRoom ) {
    request();

    return;
  }

  // Nothing to cancel by its handle while it waits.
  p._requestAnimId = 0;

  afterThePage( () => {
    // Paused, removed, or already restarted by `loop()` in the meantime.
    if ( p._loop && p._frameTurn === turn ) {
      request();
    }
  } );
}

/**
 * p5's `_draw`, line for line but for the last one. It needs no `await`: the
 * `redraw()` of p5Compat.js has drawn the frame when it returns.
 */
function drawAndRequestNext( frameTime ) {
  if ( this.hitCriticalError ) {
    return;
  }

  const now = frameTime || performance.now();
  const frameDuration = 1000 / this._targetFrameRate;
  let makeRoom = false;

  if ( !this._loop || now - this._lastTargetFrameTime >= frameDuration - 5 ) {
    const startedAt = performance.now();

    this.deltaTime = now - this._lastRealFrameTime;
    this._frameRate = 1000 / this.deltaTime;
    this.redraw();
    this._lastTargetFrameTime = Math.max(
      this._lastTargetFrameTime + frameDuration,
      now
    );
    this._lastRealFrameTime = now;

    if ( typeof this._updateMouseCoords !== "undefined" ) {
      this._updateMouseCoords();
      this.movedX = 0;
      this.movedY = 0;
    }

    const endedAt = performance.now();

    makeRoom = endedAt - startedAt > frameDuration * BUSY_SHARE &&
      endedAt - ( this._lastRoomAt ?? -Infinity ) >= ROOM_INTERVAL_MS;

    if ( makeRoom ) {
      this._lastRoomAt = endedAt;
    }
  }

  if ( this._loop ) {
    requestNextFrame(
      this,
      makeRoom
    );
  }
}

export function installLoop( P5 ) {
  P5.prototype._draw = drawAndRequestNext;
}
