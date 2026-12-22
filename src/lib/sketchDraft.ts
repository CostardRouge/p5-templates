/**
 * The draft of a sketch page: the document as it was last edited, kept in this
 * browser so a refresh, a closed tab or a crash loses nothing. The gallery is
 * for the pieces a person chose to keep; this is what was on the page, one per
 * sketch, overwritten by the next edit.
 *
 * Two stores, for two questions:
 * - WHAT was edited: `localStorage`, one key per sketch. Synchronous, so the
 *   last write lands while the page is going away, where IndexedDB's may not.
 * - Whether THIS TAB was showing it: `sessionStorage`, which survives a refresh
 *   and nothing else. It is what tells a refresh (the page comes back as it
 *   was) from a sketch opened again (it opens on its defaults, and the draft
 *   is offered). The filmstrip's miniatures ride there too: too heavy for
 *   `localStorage`, whose few megabytes every other store of the app shares.
 */
const DRAFT_PREFIX = "sketchbook.draft.v1:";
const TAB_KEY = "sketchbook.draft.tab.v1";

/** Past it the oldest drafts go. */
export const DRAFT_CAP = 20;
/** A document past this many characters is not drafted (a pasted-in dataset, an inlined image). */
export const DRAFT_MAX_CHARS = 400_000;

export type SketchDraft = {
  at: number;
  options: Record<string, unknown>;
};

export type TabDraft = {
  sketch: string;
  /** One per slide, by position. */
  thumbnails: Array<string | null>;
};

function local(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function session(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

function parseDraft( raw: string | null ): SketchDraft | null {
  try {
    const draft = JSON.parse( raw ?? "null" ) as Partial<SketchDraft> | null;

    return draft && typeof draft.at === "number" && draft.options && typeof draft.options === "object" && !Array.isArray( draft.options )
      ? {
        at: draft.at,
        options: draft.options
      }
      : null;
  } catch {
    return null;
  }
}

export function readSketchDraft( sketch: string ): SketchDraft | null {
  try {
    return parseDraft( local()?.getItem( DRAFT_PREFIX + sketch ) ?? null );
  } catch {
    return null;
  }
}

export function removeSketchDraft( sketch: string ): void {
  try {
    local()?.removeItem( DRAFT_PREFIX + sketch );
  } catch {
    // Storage refused: there is no draft to remove either.
  }
}

/** Every draft's key but `sketch`'s, the oldest first. */
function otherDrafts(
  store: Storage, sketch: string
): string[] {
  const found: Array<{ key: string;
    at: number }> = [];

  for ( let i = 0; i < store.length; i++ ) {
    const key = store.key( i );

    if ( key?.startsWith( DRAFT_PREFIX ) && key !== DRAFT_PREFIX + sketch ) {
      found.push( {
        key,
        at: parseDraft( store.getItem( key ) )?.at ?? 0
      } );
    }
  }

  return found.sort( (
    a, b
  ) => a.at - b.at ).map( ( draft ) => draft.key );
}

/** Store a sketch's draft, over its last one. False when it could not be (too big, storage full or refused). */
export function writeSketchDraft(
  sketch: string, options: Record<string, unknown>, at: number = Date.now()
): boolean {
  const store = local();
  const raw = JSON.stringify( {
    at,
    options
  } satisfies SketchDraft );

  if ( !store || raw.length > DRAFT_MAX_CHARS ) {
    return false;
  }

  try {
    const known = store.getItem( DRAFT_PREFIX + sketch ) !== null;

    if ( !known ) {
      const others = otherDrafts(
        store,
        sketch
      );

      others.slice(
        0,
        Math.max(
          0,
          others.length - ( DRAFT_CAP - 1 )
        )
      ).forEach( ( key ) => store.removeItem( key ) );
    }
    store.setItem(
      DRAFT_PREFIX + sketch,
      raw
    );

    return true;
  } catch {
    return false;
  }
}

/** The sketch whose draft this tab was showing, or null. */
export function readTabDraft(): TabDraft | null {
  try {
    const tab = JSON.parse( session()?.getItem( TAB_KEY ) ?? "null" ) as Partial<TabDraft> | null;

    return tab && typeof tab.sketch === "string"
      ? {
        sketch: tab.sketch,
        thumbnails: Array.isArray( tab.thumbnails )
          ? tab.thumbnails.map( ( url ) => typeof url === "string" && url.startsWith( "data:image/" ) ? url : null )
          : []
      }
      : null;
  } catch {
    return null;
  }
}

export function writeTabDraft( tab: TabDraft ): void {
  const store = session();

  // The miniatures are a comfort: without room for them, the mark alone.
  for ( const thumbnails of [
    tab.thumbnails,
    []
  ] ) {
    try {
      store?.setItem(
        TAB_KEY,
        JSON.stringify( {
          sketch: tab.sketch,
          thumbnails
        } satisfies TabDraft )
      );

      return;
    } catch {
      // Full: try again without the pictures.
    }
  }
}

export function clearTabDraft(): void {
  try {
    session()?.removeItem( TAB_KEY );
  } catch {
    // Storage refused: nothing was marked.
  }
}
