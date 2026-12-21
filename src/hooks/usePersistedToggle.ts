"use client";

import {
  useCallback, useLayoutEffect, useState
} from "react";

/**
 * One open/closed choice, remembered per browser under `storageKey`.
 *
 * For a choice a single component owns; a flag several React trees read
 * together wants a shared store instead (`usePanelDock`). The first render is
 * always `defaultValue`, so server and client markup agree; the stored value
 * lands in a layout effect, before anything is painted. Only a choice is ever
 * written — a default nobody touched stays out of the storage, and so stays
 * free to change.
 */
export function usePersistedToggle(
  storageKey: string, defaultValue = false
): [ boolean, ( next: boolean ) => void ] {
  const [
    value,
    setValue
  ] = useState( defaultValue );

  useLayoutEffect(
    () => {
      try {
        const parsed = JSON.parse( localStorage.getItem( storageKey ) ?? "null" ) as unknown;

        if ( typeof parsed === "boolean" ) {
          setValue( parsed );
        }
      } catch( error ) {
        console.warn(
          `Failed to read ${ storageKey } from localStorage:`,
          error
        );
      }
    },
    [
      storageKey
    ]
  );

  const store = useCallback(
    ( next: boolean ) => {
      setValue( next );

      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify( next )
        );
      } catch( error ) {
        console.warn(
          `Failed to save ${ storageKey } to localStorage:`,
          error
        );
      }
    },
    [
      storageKey
    ]
  );

  return [
    value,
    store
  ];
}
