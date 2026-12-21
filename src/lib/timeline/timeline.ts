/**
 * The catalogue as a STORY: every sketch placed on the day it was made, read
 * as a series being born, iterated (`-vN-`), forked (a second sketch at the
 * same vN), ported to another engine (the same name under another engine) or
 * grown out of an older series (lineage). Pure — the `/timeline` page renders
 * what this returns, and nothing here touches the DOM or the disk.
 *
 * Everything comes from `metadata.json` alone: `createdAt` is the sketch's
 * first commit day (docs/memory/sketches.md), and a clone's git history is too
 * shallow to say more. Two of those days are not days of making but of
 * MOVING — the repository's first commit and the May 2026 migration gave
 * dozens of older sketches one date. A day that large is an «arrival»
 * (`ARRIVAL_MIN`): the page shows it as such rather than pretending a hundred
 * sketches were made in an afternoon.
 */

/** What the timeline reads of a catalogue entry. */
export type TimelineSketch = {
  name: string;
  engine: string;
  category: string | null;
  /** `YYYY-MM-DD`. */
  createdAt: string;
  favorite?: boolean;
  hasPreview?: boolean;
  description?: string;
};

/**
 * What a sketch did to its series on the day it appeared.
 * - `born`: the series' first sketch.
 * - `iteration`: a new version number.
 * - `fork`: a version number an earlier sibling already carries.
 * - `port`: the same sketch, already made under another engine.
 * - `addition`: a sketch with no version number joining the series.
 */
export type TimelineKind = "born" | "iteration" | "fork" | "port" | "addition";

export type TimelineEntry = {
  sketch: TimelineSketch;
  /** The series' key: the category, else the name before `-vN`, else the name. */
  series: string;
  version: number | null;
  /** What follows `-vN-` in the name (`pasta-fixer`), or null. */
  variant: string | null;
  kind: TimelineKind;
  /**
   * `fork`: the sibling's name it forks. `port`: the engine it came from.
   * `born`: the series it grew out of, when one is known. Otherwise null.
   */
  from: string | null;
  /** Its place in the whole catalogue, 1 = the oldest. */
  ordinal: number;
};

/** One series' sketches on one day. */
export type TimelineGroup = {
  series: string;
  /** The series was born on this day. */
  birth: boolean;
  /** The series it grew out of (only meaningful on its birth day). */
  parent: string | null;
  entries: TimelineEntry[];
  hasFavorite: boolean;
};

/** A round number of sketches reached, or an engine's first sketch. */
export type TimelineMilestone =
  | {
    kind: "count";
    count: number;
    name: string;
  }
  | {
    kind: "engine";
    engine: string;
    name: string;
  };

export type TimelineDay = {
  /** `YYYY-MM-DD`. */
  day: string;
  /** A day of moving, not of making (`ARRIVAL_MIN`). */
  arrival: boolean;
  count: number;
  groups: TimelineGroup[];
  milestones: TimelineMilestone[];
  hasFavorite: boolean;
};

export type TimelineMonth = {
  /** `YYYY-MM`. */
  month: string;
  count: number;
  /** Of `count`, how many are dated by an arrival day. */
  arrived: number;
  /** Newest day first. */
  days: TimelineDay[];
  hasFavorite: boolean;
};

/** A series from birth to its latest sketch, for the lineage chart. */
export type TimelineSeries = {
  series: string;
  first: string;
  last: string;
  parent: string | null;
  /** Oldest first. */
  entries: TimelineEntry[];
  versions: number;
  forks: number;
  ports: number;
  /** Its highest version number, or null when it has none. */
  latest: number | null;
  hasFavorite: boolean;
  /** Every sketch in it is dated by an arrival day. */
  arrivedOnly: boolean;
};

export type PulseMonth = {
  month: string;
  count: number;
  arrived: number;
};

export type TimelineStats = {
  total: number;
  series: number;
  favorites: number;
  /** Distinct days on which something was made (arrival days excluded). */
  makingDays: number;
  first: string;
  last: string;
  /** The month with the most sketches made, arrivals excluded. */
  busiestMonth: PulseMonth | null;
  /** The series with the most sketches. */
  longest: {
    series: string;
    count: number;
  } | null;
  /** The series with the most forks. */
  mostForked: {
    series: string;
    forks: number;
  } | null;
};

export type Timeline = {
  /** Newest month first. */
  months: TimelineMonth[];
  /** By birth, oldest first. */
  series: TimelineSeries[];
  /** Every month from the first to the last, empty ones included, oldest first. */
  pulse: PulseMonth[];
  stats: TimelineStats;
};

/** A day with at least this many sketches is a day of moving them in. */
export const ARRIVAL_MIN = 15;

/** Every this many sketches is a milestone. */
export const MILESTONE_EVERY = 50;

/**
 * Lineage the names do not say. A series named `<parent>-…` is read as grown
 * out of `<parent>` already (`peaks-shaders` ← `peaks`); these are the others,
 * from docs/memory: the iridescent material began as the peaks family drawn as
 * surfaces (`spikeMeshGpu` shares `peaksFieldGpu`'s field), and the flame that
 * opened `materials` began inside `iridescent`.
 */
export const LINEAGE: Readonly<Record<string, string>> = {
  iridescent: "peaks-shaders",
  materials: "iridescent"
};

const VERSION = /-v(\d+)(?:-(.+))?$/;

/** The version number and the variant a sketch's name carries. */
export function parseName( name: string ): {
  family: string;
  version: number | null;
  variant: string | null;
} {
  const match = VERSION.exec( name );

  if ( !match ) {
    return {
      family: name,
      version: null,
      variant: null
    };
  }

  return {
    family: name.slice(
      0,
      match.index
    ),
    version: Number( match[ 1 ] ),
    variant: match[ 2 ] ?? null
  };
}

/** The series a sketch belongs to. */
export function seriesOf( sketch: Pick<TimelineSketch, "name" | "category"> ): string {
  return sketch.category ?? parseName( sketch.name ).family;
}

/**
 * What a card says beside its version: the variant (`pasta-fixer`), else the
 * name without its series (`peaks-cone` → `cone`), else the whole name. Empty
 * for a bare `-vN` — the version badge says it all.
 */
export function cardWords( entry: Pick<TimelineEntry, "sketch" | "series" | "version" | "variant"> ): string {
  if ( entry.version !== null ) {
    return entry.variant ?? "";
  }

  const {
    name
  } = entry.sketch;

  return name.startsWith( `${ entry.series }-` ) ? name.slice( entry.series.length + 1 ) : name;
}

/** `2026-05` → «May 2026». */
export function monthLabel( month: string ): string {
  const [
    year,
    m
  ] = month.split( "-" ).map( Number );

  return new Date( Date.UTC(
    year,
    m - 1,
    1
  ) ).toLocaleDateString(
    "en-GB",
    {
      month: "long",
      year: "numeric",
      timeZone: "UTC"
    }
  );
}

/** `2026-05-27` → «27 May» and «Wednesday». */
export function dayLabel( day: string ): {
  date: string;
  weekday: string;
} {
  const at = new Date( `${ day }T12:00:00Z` );

  return {
    date: at.toLocaleDateString(
      "en-GB",
      {
        day: "numeric",
        month: "short",
        timeZone: "UTC"
      }
    ),
    weekday: at.toLocaleDateString(
      "en-GB",
      {
        weekday: "long",
        timeZone: "UTC"
      }
    )
  };
}

/** Months from `first` to `last` inclusive (`YYYY-MM`). */
export function monthsBetween(
  first: string, last: string
): string[] {
  const out: string[] = [];
  let [
    y,
    m
  ] = first.split( "-" ).map( Number );
  const [
    ly,
    lm
  ] = last.split( "-" ).map( Number );

  while ( y < ly || ( y === ly && m <= lm ) ) {
    out.push( `${ y }-${ String( m ).padStart(
      2,
      "0"
    ) }` );
    m += 1;
    if ( m > 12 ) {
      m = 1;
      y += 1;
    }
  }

  return out;
}

/**
 * The order things happened in: by day, then by version (v1 before v2 on the
 * same day), then by name. A sketch with no version comes after the versioned
 * ones of its day; the engine settles two sketches of one name (the original
 * engine is the one that came first in the catalogue — p5 before three.js).
 */
function compareSketches(
  a: TimelineSketch, b: TimelineSketch
): number {
  if ( a.createdAt !== b.createdAt ) {
    return a.createdAt < b.createdAt ? -1 : 1;
  }

  const va = parseName( a.name ).version ?? Number.POSITIVE_INFINITY;
  const vb = parseName( b.name ).version ?? Number.POSITIVE_INFINITY;

  if ( va !== vb ) {
    return va - vb;
  }

  if ( a.name !== b.name ) {
    return a.name < b.name ? -1 : 1;
  }

  return a.engine === "p5" ? -1 : b.engine === "p5" ? 1 : a.engine < b.engine ? -1 : 1;
}

function pushTo<K, V>(
  map: Map<K, V[]>, key: K, value: V
): void {
  const list = map.get( key );

  if ( list ) {
    list.push( value );
  } else {
    map.set(
      key,
      [
        value
      ]
    );
  }
}

/** The whole timeline from the catalogue's entries. */
export function buildTimeline( sketches: readonly TimelineSketch[] ): Timeline {
  const sorted = sketches.filter( ( s ) => /^\d{4}-\d{2}-\d{2}$/.test( s.createdAt ) ).sort( compareSketches );

  // Per day first: whether a day is an arrival is known before any series.
  const perDay = new Map<string, number>();

  for ( const s of sorted ) {
    perDay.set(
      s.createdAt,
      ( perDay.get( s.createdAt ) ?? 0 ) + 1
    );
  }
  const isArrival = ( day: string ) => ( perDay.get( day ) ?? 0 ) >= ARRIVAL_MIN;

  // Each series walked oldest first, so a kind is read against what came before.
  const bySeries = new Map<string, TimelineSketch[]>();

  for ( const s of sorted ) {
    pushTo(
      bySeries,
      seriesOf( s ),
      s
    );
  }
  const births = new Map<string, string>();

  for ( const [
    series,
    list
  ] of bySeries ) {
    births.set(
      series,
      list[ 0 ].createdAt
    );
  }

  const parentOf = ( series: string ): string | null => {
    const named = LINEAGE[ series ];

    if ( named && bySeries.has( named ) ) {
      return named;
    }

    // The longest older series whose name is this one's prefix.
    let best: string | null = null;

    for ( const other of bySeries.keys() ) {
      if (
        other !== series &&
        series.startsWith( `${ other }-` ) &&
        births.get( other )! <= births.get( series )! &&
        ( !best || other.length > best.length )
      ) {
        best = other;
      }
    }

    return best;
  };

  const entryOf = new Map<TimelineSketch, TimelineEntry>();
  const ordinal = new Map<TimelineSketch, number>();

  sorted.forEach( (
    s, i
  ) => ordinal.set(
    s,
    i + 1
  ) );

  for ( const [
    series,
    list
  ] of bySeries ) {
    const byVersion = new Map<number, string>();
    const byName = new Map<string, string>();

    list.forEach( (
      sketch, i
    ) => {
      const {
        version, variant
      } = parseName( sketch.name );
      let kind: TimelineKind;
      let from: string | null = null;

      if ( i === 0 ) {
        kind = "born";
        from = parentOf( series );
      } else if ( byName.has( sketch.name ) ) {
        kind = "port";
        from = byName.get( sketch.name )!;
      } else if ( version !== null && byVersion.has( version ) ) {
        kind = "fork";
        from = byVersion.get( version )!;
      } else if ( version !== null ) {
        kind = "iteration";
      } else {
        kind = "addition";
      }

      if ( version !== null && !byVersion.has( version ) ) {
        byVersion.set(
          version,
          sketch.name
        );
      }
      if ( !byName.has( sketch.name ) ) {
        byName.set(
          sketch.name,
          sketch.engine
        );
      }

      entryOf.set(
        sketch,
        {
          sketch,
          series,
          version,
          variant,
          kind,
          from,
          ordinal: ordinal.get( sketch )!
        }
      );
    } );
  }

  // Milestones: every MILESTONE_EVERY sketches, and each engine's first.
  const milestonesOn = new Map<string, TimelineMilestone[]>();
  const enginesSeen = new Set<string>();

  sorted.forEach( (
    s, i
  ) => {
    const n = i + 1;

    if ( n % MILESTONE_EVERY === 0 ) {
      pushTo(
        milestonesOn,
        s.createdAt,
        {
          kind: "count",
          count: n,
          name: s.name
        }
      );
    }
    if ( !enginesSeen.has( s.engine ) ) {
      enginesSeen.add( s.engine );
      if ( i > 0 ) {
        pushTo<string, TimelineMilestone>(
          milestonesOn,
          s.createdAt,
          {
            kind: "engine",
            engine: s.engine,
            name: s.name
          }
        );
      }
    }
  } );

  // Days, newest first, each day's series in the order they first appear.
  const dayGroups = new Map<string, Map<string, TimelineEntry[]>>();

  for ( const s of sorted ) {
    const entry = entryOf.get( s )!;
    let groups = dayGroups.get( s.createdAt );

    if ( !groups ) {
      groups = new Map();
      dayGroups.set(
        s.createdAt,
        groups
      );
    }
    pushTo(
      groups,
      entry.series,
      entry
    );
  }

  const days: TimelineDay[] = [
    ...dayGroups.entries()
  ]
    .sort( (
      [
        a
      ], [
        b
      ]
    ) => ( a < b ? 1 : -1 ) )
    .map( ( [
      day,
      groups
    ] ) => {
      const list: TimelineGroup[] = [
        ...groups.entries()
      ].map( ( [
        series,
        entries
      ] ) => ( {
        series,
        birth: births.get( series ) === day,
        parent: births.get( series ) === day ? parentOf( series ) : null,
        entries,
        hasFavorite: entries.some( ( e ) => e.sketch.favorite )
      } ) );

      // A birth reads first on its day; then the longer runs.
      list.sort( (
        a, b
      ) => Number( b.birth ) - Number( a.birth ) || b.entries.length - a.entries.length || ( a.series < b.series ? -1 : 1 ) );

      return {
        day,
        arrival: isArrival( day ),
        count: perDay.get( day ) ?? 0,
        groups: list,
        milestones: milestonesOn.get( day ) ?? [],
        hasFavorite: list.some( ( g ) => g.hasFavorite )
      };
    } );

  const monthMap = new Map<string, TimelineDay[]>();

  for ( const day of days ) {
    pushTo(
      monthMap,
      day.day.slice(
        0,
        7
      ),
      day
    );
  }

  const months: TimelineMonth[] = [
    ...monthMap.entries()
  ].map( ( [
    month,
    list
  ] ) => ( {
    month,
    count: list.reduce(
      (
        n, d
      ) => n + d.count,
      0
    ),
    arrived: list.reduce(
      (
        n, d
      ) => n + ( d.arrival ? d.count : 0 ),
      0
    ),
    days: list,
    hasFavorite: list.some( ( d ) => d.hasFavorite )
  } ) );

  const series: TimelineSeries[] = [
    ...bySeries.entries()
  ]
    .map( ( [
      key,
      list
    ] ) => {
      const entries = list.map( ( s ) => entryOf.get( s )! );
      const versions = new Set( entries.map( ( e ) => e.version ).filter( ( v ): v is number => v !== null ) );

      return {
        series: key,
        first: list[ 0 ].createdAt,
        last: list[ list.length - 1 ].createdAt,
        parent: parentOf( key ),
        entries,
        versions: versions.size,
        forks: entries.filter( ( e ) => e.kind === "fork" ).length,
        ports: entries.filter( ( e ) => e.kind === "port" ).length,
        latest: versions.size ? Math.max( ...versions ) : null,
        hasFavorite: entries.some( ( e ) => e.sketch.favorite ),
        arrivedOnly: list.every( ( s ) => isArrival( s.createdAt ) )
      };
    } )
    .sort( (
      a, b
    ) => ( a.first !== b.first ? ( a.first < b.first ? -1 : 1 ) : a.series < b.series ? -1 : 1 ) );

  const first = sorted[ 0 ]?.createdAt ?? "";
  const last = sorted[ sorted.length - 1 ]?.createdAt ?? "";
  const pulse: PulseMonth[] = first
    ? monthsBetween(
      first.slice(
        0,
        7
      ),
      last.slice(
        0,
        7
      )
    ).map( ( month ) => {
      const m = monthMap.has( month ) ? months.find( ( x ) => x.month === month )! : null;

      return {
        month,
        count: m?.count ?? 0,
        arrived: m?.arrived ?? 0
      };
    } )
    : [];

  let busiestMonth: PulseMonth | null = null;

  for ( const p of pulse ) {
    if ( p.count - p.arrived > 0 && ( !busiestMonth || p.count - p.arrived > busiestMonth.count - busiestMonth.arrived ) ) {
      busiestMonth = p;
    }
  }

  const longest = series.reduce<TimelineStats[ "longest" ]>(
    (
      best, s
    ) => ( !best || s.entries.length > best.count ? {
      series: s.series,
      count: s.entries.length
    } : best ),
    null
  );
  const mostForked = series.reduce<TimelineStats[ "mostForked" ]>(
    (
      best, s
    ) => ( s.forks > 0 && ( !best || s.forks > best.forks ) ? {
      series: s.series,
      forks: s.forks
    } : best ),
    null
  );

  return {
    months,
    series,
    pulse,
    stats: {
      total: sorted.length,
      series: series.length,
      favorites: sorted.filter( ( s ) => s.favorite ).length,
      makingDays: days.filter( ( d ) => !d.arrival ).length,
      first,
      last,
      busiestMonth,
      longest,
      mostForked
    }
  };
}
