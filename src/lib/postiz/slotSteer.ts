/**
 * The slot DECIDES the send (lab 10, iteration 2, his «prends tout de A à E»,
 * 2026-12-07): a post that goes out on a send of the rhythm goes to that send's
 * accounts, each in the format its slot asks for — a Reel, a carousel of six
 * frames across the loop, a picture, a video, a story.
 *
 * What it says, per account: the VARIANT FORMAT it wants (`video 9:16`,
 * `picture 4:5`, `pictures 4:5` — the strings `variantFormat` gives, so a
 * variant is matched by equality), Instagram's kind, whether a story rides on
 * the post, and for a carousel where its frames come from. His own gestures
 * in Export (ticking accounts, picking a variant or a kind) stay first; off
 * the rhythm, or with a rhythm never set account by account, nothing changes.
 *
 * Pure and DOM-free.
 */

import {
  isRider, riderBase, type CarouselFrom, type SlotFormat
} from "./accountRhythm";
import {
  providerOf, type PostKind
} from "./client";
import {
  wallClock
} from "./rhythm";
import {
  connAccounts, type RhythmSource
} from "./slotAsks";

export interface SlotSteer {
  /** The accounts of the send, in the connection's order. */
  accounts: string[];
  /** The variant format each account wants. */
  want: Record<string, string>;
  /** The slot's format itself, for words and marks. */
  format: Record<string, SlotFormat>;
  /** Instagram's kind for each Instagram account of the send. */
  kind: Record<string, PostKind>;
  /** Accounts whose post carries a story (at the same instant, or `storyAfter` minutes later). */
  story: string[];
  /** Minutes after the post its riding story goes out (`RIDER_MINUTES` at most); absent = the same instant. */
  storyAfter: Record<string, number>;
  /** Accounts whose slot is a LINE: words alone, no file (lab 11). */
  text: string[];
  /** A carousel's source, by account. */
  from: Record<string, CarouselFrom>;
}

/** What a LINE asks for: no variant at all — the route carries words alone. */
export const TEXT_FORMAT = "text";

/** The variant format a slot format asks of an account, its usual format filling the ratio when it is of the same kind. */
export function wantedFormat(
  format: SlotFormat, usual: string | undefined
): string {
  if ( format === "line" ) {
    return TEXT_FORMAT;
  }
  if ( format === "detail" ) {
    return "picture 1:1";
  }
  if ( format === "reel" || format === "story" ) {
    return "video 9:16";
  }
  if ( format === "carousel" ) {
    return "pictures 4:5";
  }
  if ( format === "picture" ) {
    return usual && /^picture \d+:\d+$/.test( usual ) ? usual : "picture 4:5";
  }

  return usual && /^video \d+:\d+$/.test( usual ) ? usual : "video 9:16";
}

/** The send at `at` as it steers the post, or null when `at` is not on the rhythm. */
export function steerAt(
  conn: RhythmSource & { usual: Readonly<Record<string, string>> },
  at: Date | string | null | undefined
): SlotSteer | null {
  const instant = typeof at === "string" ? new Date( at ) : at;

  // Only a rhythm set account by account steers: the old one-for-all rhythm
  // (never edited in the matrix) keeps routing exactly as it did.
  if ( !conn.rhythm.accounts || !instant || Number.isNaN( instant.getTime() ) ) {
    return null;
  }
  const w = wallClock(
    instant,
    conn.rhythm.timeZone
  );
  const time = `${ String( w.h ).padStart(
    2,
    "0"
  ) }:${ String( w.mi ).padStart(
    2,
    "0"
  ) }`;
  const accounts = connAccounts( conn );
  const out: SlotSteer = {
    accounts: [],
    want: {},
    format: {},
    kind: {},
    story: [],
    storyAfter: {},
    text: [],
    from: {}
  };
  // TikTok that FOLLOWS Instagram goes out only on a day an Instagram account posts a Reel.
  const reelDay = conn.channels.some( ( c ) => providerOf( c.identifier ) === "instagram" && ( accounts[ c.id ]?.slots ?? [] ).some( ( s ) => s.day === w.wd && s.format === "reel" ) );

  for ( const channel of conn.channels ) {
    const own = accounts[ channel.id ]?.slots ?? [];
    const slots = own.filter( ( s ) => s.day === w.wd && s.time === time && !( isRider(
      own,
      s
    ) && riderBase(
      own,
      s
    )?.time !== time ) && !( s.follows === "instagram" && !reelDay ) );

    if ( !slots.length ) {
      continue;
    }
    const main = slots.find( ( s ) => s.format !== "story" ) ?? slots[ 0 ];
    const instagram = providerOf( channel.identifier ) === "instagram";

    out.accounts.push( channel.id );
    out.format[ channel.id ] = main.format;
    out.want[ channel.id ] = wantedFormat(
      main.format,
      conn.usual[ channel.id ]
    );
    if ( instagram ) {
      out.kind[ channel.id ] = main.format === "reel" ? "reel" : main.format === "carousel" ? "carousel" : main.format === "story" ? "story" : "post";
    }
    // A story at the same instant, or riding a few minutes later (`riderBase`).
    const rider = own.find( ( s ) => s.format === "story" && riderBase(
      own,
      s
    ) === main );

    if ( instagram && main.format !== "story" && rider ) {
      out.story.push( channel.id );

      const [
        h,
        mi
      ] = rider.time.split( ":" ).map( Number );
      const after = h * 60 + mi - ( w.h * 60 + w.mi );

      if ( after > 0 ) {
        out.storyAfter[ channel.id ] = after;
      }
    }
    if ( main.format === "line" ) {
      out.text.push( channel.id );
    }
    if ( main.format === "carousel" ) {
      out.from[ channel.id ] = main.from ?? "loop";
    }
  }

  return out.accounts.length ? out : null;
}
