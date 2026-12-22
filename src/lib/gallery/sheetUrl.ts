import type {
  Month
} from "./calendar";

/**
 * What the gallery's address says beyond its view (the view is a cookie's,
 * `view.ts`): the side sheet that is open and the month or week behind it.
 * It lives in the query so that Back from a sketch — or a reload — finds the
 * gallery as it was left. Pure; `useGalleryUrl` is what touches the history.
 */

/** What opens the sketch sheet: a sketch, and the piece or send that was clicked. */
export interface SheetTarget {
  sketchKey: string;
  pieceId: string | null;
  sendKey: string | null;
}

export type GallerySheet =
  | ( { kind: "sketch" } & SheetTarget )
  /** Everything a calendar day holds, `YYYY-MM-DD`. */
  | { kind: "day";
    day: string };

export interface GalleryPlace {
  sheet: GallerySheet | null;
  /** Null: the current month. */
  month: Month | null;
  /** Weeks from the current one. */
  week: number;
}

const SKETCH_KEY = /^[\w-]+\/[\w-]+$/;
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const WEEK = /^-?\d{1,4}$/;

/** The address is anybody's to type: whatever does not read as one of ours is left out. */
export function readGalleryPlace( params: Pick<URLSearchParams, "get"> ): GalleryPlace {
  const sketchKey = params.get( "sketch" ) ?? "";
  const day = params.get( "day" ) ?? "";
  const month = MONTH.exec( params.get( "month" ) ?? "" );
  const week = params.get( "week" ) ?? "";

  return {
    sheet: SKETCH_KEY.test( sketchKey )
      ? {
        kind: "sketch",
        sketchKey,
        pieceId: params.get( "piece" ) || null,
        sendKey: params.get( "send" ) || null
      }
      : DAY.test( day )
        ? {
          kind: "day",
          day
        }
        : null,
    month: month
      ? {
        y: Number( month[ 1 ] ),
        mo: Number( month[ 2 ] )
      }
      : null,
    week: WEEK.test( week ) ? Number( week ) : 0
  };
}

/** The query for a place, `""` for the gallery as it opens; parameters that are not the gallery's are kept. */
export function galleryPlaceQuery(
  place: GalleryPlace, current: URLSearchParams = new URLSearchParams()
): string {
  const params = new URLSearchParams( current );
  const put = (
    key: string, value: string | null
  ) => {
    if ( value ) {
      params.set(
        key,
        value
      );
    } else {
      params.delete( key );
    }
  };
  const {
    sheet, month, week
  } = place;

  put(
    "month",
    month ? `${ month.y }-${ String( month.mo ).padStart(
      2,
      "0"
    ) }` : null
  );
  put(
    "week",
    week ? String( week ) : null
  );
  put(
    "day",
    sheet?.kind === "day" ? sheet.day : null
  );
  put(
    "sketch",
    sheet?.kind === "sketch" ? sheet.sketchKey : null
  );
  put(
    "piece",
    sheet?.kind === "sketch" ? sheet.pieceId : null
  );
  put(
    "send",
    sheet?.kind === "sketch" ? sheet.sendKey : null
  );

  const query = params.toString();

  return query ? `?${ query }` : "";
}
