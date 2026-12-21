"use client";

import {
  useSyncExternalStore
} from "react";

import {
  clampPanel,
  DEFAULT_DOCKED_PANEL_SIZES,
  fitDockedPanelSizes,
  parseDockedPanelSizes,
  type DockedPanel,
  type DockedPanelSizes
} from "@/lib/studioLayout/dockedPanelSizes";

const STORAGE_KEY = "sketchbook:docked-panel-sizes";

// Module-level store, like `usePanelDock`: the sizes are read by separate
// trees — the rails and handles in SketchOptions, the CSS-variable publisher —
// and a drag must reach all of them without re-rendering the form above.
let sizes: DockedPanelSizes = DEFAULT_DOCKED_PANEL_SIZES;
let hydrated = false;
const listeners = new Set<() => void>();

function hydrate() {
  if ( hydrated || typeof window === "undefined" ) {
    return;
  }

  hydrated = true;

  try {
    const stored = localStorage.getItem( STORAGE_KEY );

    if ( stored !== null ) {
      sizes = parseDockedPanelSizes( JSON.parse( stored ) as unknown );
    }
  } catch( error ) {
    console.warn(
      `Failed to read ${ STORAGE_KEY } from localStorage:`,
      error
    );
  }
}

function emit() {
  listeners.forEach( ( listener ) => listener() );
}

function subscribe( listener: () => void ) {
  listeners.add( listener );

  return () => {
    listeners.delete( listener );
  };
}

function getSnapshot(): DockedPanelSizes {
  hydrate();

  return sizes;
}

function getServerSnapshot(): DockedPanelSizes {
  return DEFAULT_DOCKED_PANEL_SIZES;
}

/**
 * Sets one panel's size in memory — what a drag calls on every frame. It is
 * not written to storage until `commitDockedPanelSizes`, so a drag costs one
 * write, at its end.
 */
export function setDockedPanelSize(
  panel: DockedPanel, value: number
) {
  hydrate();

  const next = clampPanel(
    panel,
    value
  );

  if ( sizes[ panel ] === next ) {
    return;
  }

  sizes = {
    ...sizes,
    [ panel ]: next
  };
  emit();
}

/** Writes the current sizes to this browser's storage. */
export function commitDockedPanelSizes() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify( sizes )
    );
  } catch( error ) {
    console.warn(
      `Failed to save ${ STORAGE_KEY } to localStorage:`,
      error
    );
  }
}

/** Gives a panel back its original size, and keeps that. */
export function resetDockedPanelSize( panel: DockedPanel ) {
  setDockedPanelSize(
    panel,
    DEFAULT_DOCKED_PANEL_SIZES[ panel ]
  );
  commitDockedPanelSizes();
}

/** Test-only: reset the module-level store between test cases. */
export function __resetDockedPanelSizes() {
  sizes = DEFAULT_DOCKED_PANEL_SIZES;
  hydrated = false;
}

// The window's size, as a store of its own so the fitted sizes follow a
// resize. Serialised to a string so the snapshot is stable between events.
function subscribeWindow( listener: () => void ) {
  window.addEventListener(
    "resize",
    listener
  );

  return () => window.removeEventListener(
    "resize",
    listener
  );
}

function getWindowSnapshot(): string {
  return `${ window.innerWidth }x${ window.innerHeight }`;
}

function getWindowServerSnapshot(): string {
  return "";
}

/** The sizes this browser keeps for the docked panels, as stored. */
export function useDockedPanelSizes(): DockedPanelSizes {
  return useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  );
}

/**
 * The sizes as laid out in the current window: the stored ones, shrunk where
 * the window is too small to give the canvas its minimum room.
 */
export function useFittedDockedPanelSizes(): DockedPanelSizes {
  const stored = useDockedPanelSizes();
  const windowSize = useSyncExternalStore(
    subscribeWindow,
    getWindowSnapshot,
    getWindowServerSnapshot
  );

  if ( !windowSize ) {
    return stored;
  }

  const [
    width,
    height
  ] = windowSize.split( "x" ).map( Number );

  return fitDockedPanelSizes(
    stored,
    width,
    height
  );
}
