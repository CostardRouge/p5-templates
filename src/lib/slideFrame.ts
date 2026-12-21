import {
  useSyncExternalStore
} from "react";

import type {
  SketchEngine
} from "@/engines/types";
import {
  getAnimationBridge
} from "@/lib/animationBridge";

/**
 * Whether the canvas holds the slide the studio says it shows.
 *
 * Switching slides resizes the canvas, and resizing a canvas clears it. While
 * the loop runs the next frame repaints it; paused, nothing does on p5, and
 * the canvas stays blank until something draws (play, a scrub, an edit). That
 * gap is what this module names: the slide is PENDING from the switch to the
 * first frame drawn. Three.js and GSAP repaint inside `setSlide`, so they are
 * never pending.
 *
 * While a slide is pending the studio shows its miniature over the canvas
 * (`PausedSlidePoster`) and nothing may read the canvas for a picture: it is
 * empty. Code that must have the pixels calls `ensureSlideFrame` first.
 */

/** The surface an engine stamps with the slide it last drew. */
const STAMPED = ".sketch-canvas-container [data-slide]";

/** How long `ensureSlideFrame` waits for the frame it asked for. */
const ENSURE_TIMEOUT_MS = 1000;

let pending: number | null = null;
let stopWaiting: ( () => void ) | null = null;
const listeners = new Set<() => void>();

function setPending( next: number | null ): void {
  if ( next === pending ) {
    return;
  }

  pending = next;
  for ( const listener of [
    ...listeners
  ] ) {
    listener();
  }
}

function subscribe( listener: () => void ): () => void {
  listeners.add( listener );

  return () => {
    listeners.delete( listener );
  };
}

/** Stop waiting: the frame came, or the page is leaving. */
export function settleSlideFrame(): void {
  stopWaiting?.();
  stopWaiting = null;
  setPending( null );
}

/**
 * Switch the engine to a slide. `paused` says whether the loop is stopped:
 * then the slide is pending until the engine draws a frame.
 */
export function showSlide(
  index: number, paused: boolean
): void {
  if ( typeof window.setSlide !== "function" ) {
    return;
  }

  if ( !paused ) {
    settleSlideFrame();
    window.setSlide( index );

    return;
  }

  stopWaiting?.();
  stopWaiting = null;

  // The stamp names the slide that was DRAWN. Taking it off is what tells an
  // engine that repaints inside `setSlide` (it stamps again) from one that
  // only cleared its canvas, whose old stamp would go on naming a slide that
  // is no longer there.
  document.querySelector( STAMPED )?.removeAttribute( "data-slide" );
  window.setSlide( index );

  const bridge = document.querySelector( STAMPED ) ? null : getAnimationBridge();

  if ( !bridge ) {
    setPending( null );

    return;
  }

  stopWaiting = bridge.subscribe( settleSlideFrame );
  setPending( index );
}

export function isSlideFramePending(): boolean {
  return pending !== null;
}

/**
 * Have the current slide on the canvas before reading it: draws the paused
 * frame when the slide has none yet, and answers once it is there.
 */
export async function ensureSlideFrame( engine: Pick<SketchEngine, "redraw"> | null | undefined ): Promise<void> {
  if ( pending === null || !engine ) {
    return;
  }

  await new Promise<void>( ( resolve ) => {
    const finish = () => {
      clearTimeout( timer );
      off();
      resolve();
    };
    const timer = setTimeout(
      finish,
      ENSURE_TIMEOUT_MS
    );
    const off = subscribe( () => {
      if ( pending === null ) {
        finish();
      }
    } );

    engine.redraw();
  } );
}

/** The slide waiting for its first frame, or null when the canvas is current. */
export function usePendingSlide(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => pending,
    () => null
  );
}
