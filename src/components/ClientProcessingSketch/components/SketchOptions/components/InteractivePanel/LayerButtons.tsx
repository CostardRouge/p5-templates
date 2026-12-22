"use client";

import React from "react";
import {
  Trash2
} from "lucide-react";
import clsx from "clsx";

const BUTTON_CLASS =
  "grid h-7 w-7 shrink-0 place-items-center rounded-md transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus";
const LETTER_CLASS = "text-[0.65rem] font-bold";
const IDLE_CLASS = "text-label hover:bg-hover hover:text-foreground";

/** A layer's mute and solo, as both faces of the mixer show them. `layer` names
 *  the layer for a screen reader, since a letter does not. */
export function MuteSoloButtons( {
  layer, muted, soloed, onMute, onSolo
}: {
  layer: string;
  muted: boolean;
  soloed: boolean;
  onMute: () => void;
  onSolo: () => void;
} ) {
  return (
    <>
      <button
        type="button"
        title="Mute"
        aria-label={ `Mute ${ layer }` }
        aria-pressed={ muted }
        onClick={ onMute }
        className={ clsx(
          BUTTON_CLASS,
          LETTER_CLASS,
          muted ? "bg-hover text-foreground" : IDLE_CLASS
        ) }
      >
        M
      </button>

      <button
        type="button"
        title="Solo"
        aria-label={ `Solo ${ layer }` }
        aria-pressed={ soloed }
        onClick={ onSolo }
        className={ clsx(
          BUTTON_CLASS,
          LETTER_CLASS,
          soloed ? "bg-amber-400/15 text-amber-400" : IDLE_CLASS
        ) }
      >
        S
      </button>
    </>
  );
}

export function RemoveLayerButton( {
  layer, onRemove
}: {
  layer: string;
  onRemove: () => void;
} ) {
  return (
    <button
      type="button"
      title="Remove"
      aria-label={ `Remove ${ layer }` }
      onClick={ onRemove }
      className={ clsx(
        BUTTON_CLASS,
        "text-label hover:bg-hover hover:text-red-500"
      ) }
    >
      <Trash2 className="h-3.5 w-3.5" />
    </button>
  );
}
