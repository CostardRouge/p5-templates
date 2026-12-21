"use client";

import React from "react";
import {
  Play
} from "lucide-react";

import usePlaybackToggle from "../hooks/usePlaybackToggle";

/**
 * What stands over the canvas while a paused slide has no frame of its own yet
 * (`src/lib/slideFrame.ts`): its miniature, with the one gesture that brings
 * the real thing. Rendered into the layer `EngineSketchRenderer` keeps over
 * the canvas, so it takes the canvas's exact box, zoom and pan included; the
 * button undoes the zoom to keep one size on screen.
 */
export default function PausedSlidePoster( {
  src, name
}: {
  src: string;
  name: string;
} ) {
  const {
    toggle, locked
  } = usePlaybackToggle();

  return (
    <div data-slide-poster className="absolute inset-0 overflow-hidden">
      <img
        src={ src }
        alt={ `${ name }, paused` }
        className="absolute inset-0 h-full w-full object-cover"
        draggable={ false }
      />

      <div className="absolute inset-0 flex items-center justify-center">
        <button
          type="button"
          data-no-drag="true"
          onClick={ toggle }
          disabled={ locked }
          title="Play animation"
          aria-label="Play this slide"
          className="glass pointer-events-auto flex h-16 w-16 items-center justify-center rounded-full border border-theme text-foreground shadow-lg disabled:cursor-not-allowed disabled:opacity-50"
          style={ {
            transform: "scale(calc(1 / var(--viewport-scale, 1)))"
          } }
        >
          {/* Nudged right: a triangle centred on its box reads off-centre. */}
          <Play className="ml-1 h-7 w-7" fill="currentColor" />
        </button>
      </div>
    </div>
  );
}
