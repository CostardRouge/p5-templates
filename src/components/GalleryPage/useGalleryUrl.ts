"use client";

import {
  useCallback, useMemo
} from "react";
import {
  useSearchParams
} from "next/navigation";

import {
  galleryPlaceQuery, readGalleryPlace, type GalleryPlace, type GallerySheet
} from "@/lib/gallery/sheetUrl";

/** Marks a history entry that opening a sheet added, so closing it can step back over it. */
const SHEET_ENTRY = "gallerySheet";

/**
 * Where the gallery is, read from the address and written to it — the native
 * history calls, which Next feeds back into `useSearchParams` without asking
 * the server for the page again. Opening a sheet ADDS an entry (Back closes
 * it, and Back from a sketch finds it open); paging the calendar replaces.
 */
export function useGalleryUrl() {
  const params = useSearchParams();
  const place = useMemo(
    () => readGalleryPlace( params ),
    [
      params
    ]
  );

  const openSheet = useCallback(
    ( sheet: GallerySheet ) => write(
      {
        sheet
      },
      true
    ),
    []
  );

  const closeSheet = useCallback(
    () => {
      if ( window.history.state?.[ SHEET_ENTRY ] ) {
        window.history.back();
      } else {
        // The address was opened or shared with its sheet: nothing of ours is behind it.
        write( {
          sheet: null
        } );
      }
    },
    []
  );

  /** From the address as it is NOW: two quick clicks both count, before React has rendered the first. */
  const page = useCallback(
    ( change: ( now: GalleryPlace ) => Partial<GalleryPlace> ) => write( change( here() ) ),
    []
  );

  return {
    place,
    openSheet,
    closeSheet,
    page
  };
}

function here(): GalleryPlace {
  return readGalleryPlace( new URLSearchParams( window.location.search ) );
}

function write(
  change: Partial<GalleryPlace>, push = false
): void {
  const url = window.location.pathname + galleryPlaceQuery(
    {
      ...here(),
      ...change
    },
    new URLSearchParams( window.location.search )
  );

  if ( push ) {
    window.history.pushState(
      {
        [ SHEET_ENTRY ]: true
      },
      "",
      url
    );
  } else {
    window.history.replaceState(
      null,
      "",
      url
    );
  }
}
