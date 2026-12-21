/**
 * The rhythm ACCOUNT BY ACCOUNT (lab 10, his choice the matrix): each account
 * its own week of slots, each slot the FORMAT it takes (a Reel, a carousel, a
 * picture, a story, a video). Its slots ARE its week: there is no separate
 * ceiling to set (a stepper was built and dropped 2026-11-25 — it only fed a
 * warning, and he read it as a control that did nothing). The slots of
 * every account at one instant are ONE send, each account in its own format —
 * the routes `planPost` already makes.
 *
 * The rest of the app still reads the rhythm's `slots` and `perWeek`: they are
 * DERIVED here from the accounts (`withAccounts`), the union of their instants
 * and that union's size, so every reader keeps working unchanged. A rhythm
 * without `accounts` is the one-for-every-account rhythm it always was, and
 * `seedAccounts` turns it into accounts the first time the matrix opens.
 *
 * Pure and DOM-free.
 */

import type {
  Provider
} from "./client";
import type {
  Rhythm, RhythmSlot
} from "./rhythm";

/**
 * `detail` and `line` came with publishing in volume (lab 11, 2026-12-13): a
 * detail is a square picture of the piece (`picture 1:1`, a closer framing
 * than the 4:5), a line is words alone — a short text post on Threads, X or
 * Bluesky, carrying no file.
 */
export type SlotFormat = "reel" | "carousel" | "picture" | "story" | "video" | "detail" | "line";

export const SLOT_FORMATS: readonly SlotFormat[] = [
  "reel",
  "carousel",
  "picture",
  "story",
  "video",
  "detail",
  "line"
];

export const FORMAT_LABEL: Record<SlotFormat, string> = {
  reel: "Reel",
  carousel: "Carousel",
  picture: "Picture",
  story: "Story",
  video: "Video",
  detail: "Detail",
  line: "Line"
};

/** One account's slot: a weekday (0 = Sunday), a wall-clock time, a format. */
/**
 * What a carousel slot is made of (lab 10, iteration 2): six frames spread
 * over the loop (his default, 2026-12-07), the sketch's own slides, or «ask
 * me» — nothing rendered on its own, the line waits for him.
 */
export type CarouselFrom = "loop" | "slides" | "ask";

export const CAROUSEL_FROM: readonly CarouselFrom[] = [
  "loop",
  "slides",
  "ask"
];

export const CAROUSEL_FROM_LABEL: Record<CarouselFrom, string> = {
  loop: "6 frames across the loop",
  slides: "The sketch’s own slides",
  ask: "Ask me each time"
};

/** How many frames a «loop» carousel takes. */
export const LOOP_CAROUSEL_FRAMES = 6;

export interface AccountSlot extends RhythmSlot {
  format: SlotFormat;
  /** A carousel's content; absent = `loop`. Ignored on other formats. */
  from?: CarouselFrom;
  /**
   * A TikTok slot that FOLLOWS Instagram (lab 11): it goes out only on a day
   * an Instagram account's rhythm posts a Reel — the same 9:16 file, at its
   * own time. Ignored elsewhere.
   */
  follows?: "instagram";
}

export interface AccountRhythm {
  slots: AccountSlot[];
}

/** Keyed by the Postiz account (channel) id. */
export type AccountRhythms = Record<string, AccountRhythm>;

/** The most slots one account holds, and the most distinct sends a week. */
export const MAX_ACCOUNT_SLOTS = 14;
export const MAX_SENDS = 21;

/** What Sketchbook can send to each network, the first the usual. */
const FORMATS_BY_PROVIDER: Record<Provider, readonly SlotFormat[]> = {
  instagram: [
    "reel",
    "carousel",
    "picture",
    "story",
    "detail"
  ],
  tiktok: [
    "video"
  ],
  youtube: [
    "video"
  ],
  x: [
    "picture",
    "video",
    "detail",
    "line"
  ],
  threads: [
    "picture",
    "video",
    "detail",
    "line"
  ],
  bluesky: [
    "picture",
    "video",
    "detail",
    "line"
  ],
  other: []
};

export function formatsFor( provider: Provider ): readonly SlotFormat[] {
  return FORMATS_BY_PROVIDER[ provider ];
}

/** The format `want` becomes on `provider`: itself when allowed, a moving format stays moving, a still stays still. */
export function fitFormat(
  provider: Provider, want: SlotFormat
): SlotFormat | null {
  const ok = formatsFor( provider );

  if ( ok.includes( want ) ) {
    return want;
  }
  if ( want === "detail" && ok.includes( "picture" ) ) {
    return "picture";
  }
  if ( want === "line" ) {
    return null;
  }
  const moving = want === "reel" || want === "video" || want === "story";
  const pick = moving
    ? ok.find( ( f ) => f === "reel" || f === "video" )
    : ok.find( ( f ) => f === "picture" || f === "carousel" );

  return pick ?? ok[ 0 ] ?? null;
}

/** `video 9:16`, `picture 4:5` — an account's usual variant format — as a slot format for its network. */
export function formatFromUsual(
  provider: Provider, usual: string | undefined
): SlotFormat | null {
  const media = usual?.split( " " )[ 0 ];

  return fitFormat(
    provider,
    media === "video" ? "reel" : media === "picture" ? "picture" : formatsFor( provider )[ 0 ] ?? "picture"
  );
}

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Monday first, then by time. */
export function bySlot(
  a: RhythmSlot, b: RhythmSlot
): number {
  return ( a.day + 6 ) % 7 - ( b.day + 6 ) % 7 || a.time.localeCompare( b.time );
}

/** The accounts as stored, whatever an older or a hand-edited copy holds; null when there are none. */
export function readAccountRhythms( raw: unknown ): AccountRhythms | null {
  if ( !raw || typeof raw !== "object" || Array.isArray( raw ) ) {
    return null;
  }
  const out: AccountRhythms = {};

  for ( const [
    id,
    value
  ] of Object.entries( raw as Record<string, unknown> ).slice(
      0,
      40
    ) ) {
    if ( !id || !value || typeof value !== "object" ) {
      continue;
    }
    const v = value as Record<string, unknown>;
    const seen = new Set<string>();
    const slots = ( Array.isArray( v.slots ) ? v.slots : [] ).flatMap( ( s ): AccountSlot[] => {
      const o = ( s && typeof s === "object" ? s : {} ) as Record<string, unknown>;
      const key = `${ String( o.day ) }|${ String( o.time ) }|${ String( o.format ) }`;

      if ( !Number.isInteger( o.day ) || ( o.day as number ) < 0 || ( o.day as number ) > 6 || typeof o.time !== "string" || !TIME_RE.test( o.time ) || !SLOT_FORMATS.includes( o.format as SlotFormat ) || seen.has( key ) ) {
        return [];
      }
      seen.add( key );

      return [
        {
          day: o.day as number,
          time: o.time,
          format: o.format as SlotFormat,
          ...( o.format === "carousel" && ( o.from === "slides" || o.from === "ask" ) ? {
            from: o.from
          } : {} ),
          ...( o.format === "video" && o.follows === "instagram" ? {
            follows: "instagram" as const
          } : {} )
        }
      ];
    } )
      .slice(
        0,
        MAX_ACCOUNT_SLOTS
      )
      .sort( bySlot );

    // A stored `perWeek` (the dropped stepper's) is ignored.
    out[ id ] = {
      slots
    };
  }

  return Object.keys( out ).length ? out : null;
}

/**
 * Whether a slot goes out at all: a TikTok slot that FOLLOWS Instagram only on
 * a weekday some account posts a Reel (only Instagram takes a Reel).
 */
export function slotLive(
  accounts: AccountRhythms, slot: AccountSlot
): boolean {
  return slot.follows !== "instagram" || Object.values( accounts ).some( ( a ) => a.slots.some( ( s ) => s.day === slot.day && s.format === "reel" ) );
}

/** The distinct instants of every account's slots — the sends — Monday first. */
export function sendsOf( accounts: AccountRhythms ): RhythmSlot[] {
  const seen = new Map<string, RhythmSlot>();

  for ( const a of Object.values( accounts ) ) {
    // A story riding on a post a few minutes before goes out with that send;
    // a TikTok slot that follows Instagram on a day with no Reel is no send.
    for ( const s of countedSlots( a ).filter( ( slot ) => slotLive(
      accounts,
      slot
    ) ) ) {
      seen.set(
        `${ s.day }|${ s.time }`,
        {
          day: s.day,
          time: s.time
        }
      );
    }
  }

  return [
    ...seen.values()
  ].sort( bySlot ).slice(
    0,
    MAX_SENDS
  );
}

/**
 * The rhythm carrying these accounts, its `slots` and `perWeek` derived from
 * them: every send is a slot, and the week holds them all.
 */
export function withAccounts(
  rhythm: Rhythm, accounts: AccountRhythms
): Rhythm {
  const slots = sendsOf( accounts );

  return {
    timeZone: rhythm.timeZone,
    slots,
    perWeek: Math.min(
      21,
      Math.max(
        1,
        slots.length
      )
    ),
    accounts
  };
}

/** The accounts a rhythm stores, or the one-for-all rhythm spread over `channels` (each in its usual format) when it has none. */
export function seedAccounts(
  rhythm: Rhythm,
  channels: readonly { id: string;
    provider: Provider }[],
  defaultIds: readonly string[],
  usual: Readonly<Record<string, string>>
): AccountRhythms {
  const live = channels.filter( ( c ) => formatsFor( c.provider ).length > 0 );
  const out: AccountRhythms = {};

  if ( rhythm.accounts ) {
    for ( const c of live ) {
      const a = rhythm.accounts[ c.id ];

      out[ c.id ] = {
        slots: a ? a.slots.filter( ( s ) => formatsFor( c.provider ).includes( s.format ) ) : []
      };
    }

    return out;
  }
  const ticked = new Set( defaultIds.length ? defaultIds : live.map( ( c ) => c.id ) );

  for ( const c of live ) {
    const format = formatFromUsual(
      c.provider,
      usual[ c.id ]
    );

    out[ c.id ] = {
      slots: ticked.has( c.id ) && format ? rhythm.slots.map( ( s ) => ( {
        day: s.day,
        time: s.time,
        format
      } ) ).sort( bySlot ) : []
    };
  }

  return out;
}

/**
 * How long after its post a story may follow and still ride on it (lab 11,
 * his canvas: the story five minutes after its Reel, so the two do not land
 * on top of each other in his followers' feeds).
 */
export const RIDER_MINUTES = 5;

const minutesOf = ( time: string ) => {
  const [
    h,
    mi
  ] = time.split( ":" ).map( Number );

  return h * 60 + mi;
};

/**
 * The post a story rides on: another format of its account at the same
 * instant, or up to `RIDER_MINUTES` before it on the same day — the nearest.
 * Null for a story standing alone, or a slot that is no story.
 */
export function riderBase(
  slots: readonly AccountSlot[], slot: AccountSlot
): AccountSlot | null {
  if ( slot.format !== "story" ) {
    return null;
  }
  const at = minutesOf( slot.time );
  let best: AccountSlot | null = null;

  for ( const o of slots ) {
    const gap = at - minutesOf( o.time );

    if ( o !== slot && o.day === slot.day && o.format !== "story" && gap >= 0 && gap <= RIDER_MINUTES && ( !best || gap < at - minutesOf( best.time ) ) ) {
      best = o;
    }
  }

  return best;
}

/** A story riding on another format of its account (`riderBase`): that post's «+ Story», counted with it. */
export function isRider(
  slots: readonly AccountSlot[], slot: AccountSlot
): boolean {
  return riderBase(
    slots,
    slot
  ) !== null;
}

/** The slots of an account that count as posts: every one but a story riding on another. */
export function countedSlots( a: AccountRhythm ): AccountSlot[] {
  return a.slots.filter( ( s ) => !isRider(
    a.slots,
    s
  ) );
}

/** One send of the week: its instant, and which accounts take which formats. */
export interface WeekSend extends RhythmSlot {
  routes: { formats: SlotFormat[];
    ids: string[] }[];
}

/** The week's sends, each grouping the accounts that take the same formats. */
export function weekSends( accounts: AccountRhythms ): WeekSend[] {
  return sendsOf( accounts ).map( ( send ) => {
    const groups = new Map<string, { formats: SlotFormat[];
      ids: string[] }>();

    for ( const [
      id,
      a
    ] of Object.entries( accounts ) ) {
      const formats = a.slots.filter( ( s ) => slotLive(
        accounts,
        s
      ) ).filter( ( s ) => {
        const base = riderBase(
          a.slots,
          s
        ) ?? s;

        return base.day === send.day && base.time === send.time;
      } )
        .map( ( s ) => s.format )
        .sort( (
          x, y
        ) => Number( x === "story" ) - Number( y === "story" ) || SLOT_FORMATS.indexOf( x ) - SLOT_FORMATS.indexOf( y ) );

      if ( formats.length ) {
        const key = formats.join( "+" );
        const g = groups.get( key ) ?? {
          formats,
          ids: []
        };

        g.ids.push( id );
        groups.set(
          key,
          g
        );
      }
    }

    return {
      ...send,
      routes: [
        ...groups.values()
      ]
    };
  } );
}

const DAY_LONG = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday"
];

/**
 * How many posts a day each network takes well (lab 11, «publier en volume»,
 * 2026-12-13): Instagram splits its reach past one a day, Threads rewards a
 * second short post, TikTok and YouTube want one. A WARNING only, said in the
 * matrix's panel — never a refusal nor a per-account counter (he had the
 * «− 3 + a week» stepper removed, 2026-11-25).
 */
export const DAILY_CAP: Record<Provider, number> = {
  instagram: 1,
  threads: 2,
  tiktok: 1,
  youtube: 1,
  x: 3,
  bluesky: 3,
  other: 1
};

/** `Instagram 1 · Threads 2 · TikTok 1 a day` — the caps the panel says when nothing breaks them. */
export const DAILY_CAP_WORDS = "Instagram 1 · Threads 2 · TikTok 1 a day at most";

/**
 * What the rhythm breaks, said plainly per account (by `nameOf`) — never a
 * refusal: an account past its network's daily cap (`DAILY_CAP`; one a day
 * when `providerOf` cannot tell). Several sends a day are fine: the Plan
 * unrolls one piece over them (`planner/slots.ts`).
 */
export function accountWarnings(
  accounts: AccountRhythms, nameOf: ( id: string ) => string, providerOf?: ( id: string ) => Provider | null
): string[] {
  const out: string[] = [];

  for ( const [
    id,
    a
  ] of Object.entries( accounts ) ) {
    const counted = countedSlots( a );
    const provider = providerOf?.( id ) ?? null;
    const cap = provider ? DAILY_CAP[ provider ] : 1;

    for ( let day = 0; day < 7; day++ ) {
      const n = counted.filter( ( s ) => s.day === day ).length;

      if ( n > cap ) {
        out.push( provider
          ? `${ nameOf( id ) }: ${ n } posts on ${ DAY_LONG[ day ] } — ${ PROVIDER_NAME[ provider ] } takes ${ cap } a day well.`
          : `${ nameOf( id ) }: ${ n } posts on ${ DAY_LONG[ day ] }.` );
      }
    }
  }

  return out;
}

const PROVIDER_NAME: Record<Provider, string> = {
  instagram: "Instagram",
  threads: "Threads",
  tiktok: "TikTok",
  youtube: "YouTube",
  x: "X",
  bluesky: "Bluesky",
  other: "this network"
};
