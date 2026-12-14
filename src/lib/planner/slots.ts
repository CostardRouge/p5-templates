/**
 * The free slots the plan fills: the rhythm's, week by week, by the gallery's
 * own rule (`freeSlots`: in the future, no post within the slot's window, no
 * live post that day — EVERY post of the account counts, another app's too).
 *
 * A rhythm set account by account is planned BY PIECE (lab 11, «publier en
 * volume», 2026-12-13): one sketch per day, unrolled over that day's sends —
 * Threads in the morning, Instagram at noon, TikTok in the evening. The plan
 * then has ONE line per free day, its id the day's first send still ahead,
 * and `pieceSends` lists every send that line goes out on. A day where a post
 * already sits on one of its sends is held by that piece and gives no line.
 */

import {
  addDays, freeSlots
} from "../gallery/calendar";
import {
  plannedInstants
} from "../postiz/plan";
import {
  daySends, localDay, manySendsADay, slotsWithState, weekOf, zonedInstant, type Rhythm
} from "../postiz/rhythm";
import {
  PLAN_WEEKS
} from "./planner";

type Posts = readonly { publishDate: string;
  state: string }[];

/** Midnight of `monday` (`YYYY-MM-DD`) in `tz`. */
function mondayStart(
  monday: string, tz: string
): Date {
  const [
    y,
    m,
    d
  ] = monday.split( "-" ).map( Number );

  return zonedInstant(
    y,
    m,
    d,
    0,
    0,
    tz
  );
}

/**
 * Every send of the weeks from this one on, each with its local day and
 * whether a post holds it — past ones included, so a piece already out this
 * morning still holds today.
 */
function sendsWithDays(
  rhythm: Rhythm, posts: Posts, now: Date, weeks: number
): { at: Date;
  day: string;
  taken: boolean }[] {
  const start = mondayStart(
    weekOf(
      now,
      rhythm.timeZone
    ),
    rhythm.timeZone
  );

  return slotsWithState(
    rhythm,
    plannedInstants( posts ),
    new Date( start.getTime() - 1 ),
    ( weeks + 1 ) * Math.max(
      1,
      rhythm.slots.length
    )
  ).map( ( s ) => ( {
    ...s,
    day: localDay(
      s.at,
      rhythm.timeZone
    )
  } ) );
}

export function planFreeSlots(
  rhythm: Rhythm,
  posts: Posts,
  now: Date,
  weeks = PLAN_WEEKS
): Date[] {
  if ( manySendsADay( rhythm ) ) {
    const sends = sendsWithDays(
      rhythm,
      posts,
      now,
      weeks
    );
    const held = new Set( sends.filter( ( s ) => s.taken ).map( ( s ) => s.day ) );
    const last = mondayStart(
      addDays(
        weekOf(
          now,
          rhythm.timeZone
        ),
        weeks * 7
      ),
      rhythm.timeZone
    );
    const anchors = new Map<string, Date>();

    for ( const s of sends ) {
      if ( s.at.getTime() > now.getTime() && s.at.getTime() < last.getTime() && !held.has( s.day ) && !anchors.has( s.day ) ) {
        anchors.set(
          s.day,
          s.at
        );
      }
    }

    return [
      ...anchors.values()
    ].sort( (
      a, b
    ) => a.getTime() - b.getTime() );
  }

  const monday = weekOf(
    now,
    rhythm.timeZone
  );
  const out: Date[] = [];

  for ( let w = 0; w < weeks; w++ ) {
    for ( const day of freeSlots(
      rhythm,
      posts,
      addDays(
        monday,
        w * 7
      ),
      now
    ).values() ) {
      out.push( ...day );
    }
  }

  return out.sort( (
    a, b
  ) => a.getTime() - b.getTime() );
}

/**
 * The sends a plan line goes out on: its day's sends (`daySends`, from the
 * rhythm alone) but those another post now holds — `planned` being the
 * calendar's live posts (`plannedInstants`). A send the line itself already
 * made holds its own instant, so it drops out too; the slot stays first.
 */
export function pieceSends(
  rhythm: Rhythm, planned: readonly Date[], slot: Date | string, now: Date
): Date[] {
  const [
    at,
    ...rest
  ] = daySends(
    rhythm,
    slot
  );

  if ( !rest.length ) {
    return [
      at
    ];
  }
  const taken = new Set( slotsWithState(
    rhythm,
    planned,
    new Date( Math.min(
      now.getTime(),
      at.getTime() - 1
    ) ),
    ( Math.ceil( ( at.getTime() - now.getTime() ) / ( 7 * 86_400_000 ) ) + 2 ) * Math.max(
      1,
      rhythm.slots.length
    )
  ).filter( ( s ) => s.taken )
    .map( ( s ) => s.at.getTime() ) );

  return [
    at,
    ...rest.filter( ( s ) => !taken.has( s.getTime() ) )
  ];
}
