/**
 * What a year of the catalogue was, for the recap sketch
 * (`src/sketches/p5/sketches/recap/`): the sketches in the order they came,
 * one per month, and a handful of counts. Pure: it reads the catalogue's
 * entries and nothing else, so the sketch, its spec and an agent all get the
 * same year.
 *
 * `createdAt` is a first-commit day, and three days of the repository are
 * days of MOVING sketches in (the timeline's `ARRIVAL_MIN` rule). A year
 * "made" leaves those days out: counting them would call a migration a year
 * of work, in a picture meant to be published.
 */

import {
  ARRIVAL_MIN, parseName, seriesOf
} from "@/lib/timeline/timeline";

/** What the recap reads of a catalogue entry. */
export type RecapSketch = {
  name: string;
  engine: string;
  category: string | null;
  /** `YYYY-MM-DD`. */
  createdAt: string;
  favorite?: boolean;
  hasThumbnail?: boolean;
  hiddenFromGallery?: boolean;
};

/**
 * Which sketches a recap holds.
 * - `made`: dated in the year, arrival days left out.
 * - `dated`: dated in the year, arrival days included.
 * - `all`: everything dated up to the end of the year.
 */
export type RecapScope = "made" | "dated" | "all";

export const RECAP_SCOPES: readonly RecapScope[] = [
  "made",
  "dated",
  "all"
];

export type RecapStats = {
  sketches: number;
  /** Series with at least one sketch in the recap. */
  series: number;
  /** Series whose first sketch ever is in the recap. */
  newSeries: number;
  favorites: number;
  /** Months of the year with at least one sketch. */
  activeMonths: number;
  /** 0 = January. The month with the most sketches, or null for an empty year. */
  busiestMonth: number | null;
  busiestCount: number;
};

export type Recap = {
  year: number;
  scope: RecapScope;
  /** Oldest first; a day's sketches by series, then version, then name. */
  sketches: RecapSketch[];
  /** January to December: a favourite of that month, else its last sketch, else null. */
  months: ( RecapSketch | null )[];
  /** January to December: how many of `sketches` are dated in that month of the year. */
  perMonth: number[];
  stats: RecapStats;
};

export type RecapInput = {
  year: number;
  scope?: RecapScope;
  favoritesOnly?: boolean;
  /** Sketch names left out — the recap sketch leaves itself out. */
  exclude?: readonly string[];
};

function compare(
  a: RecapSketch, b: RecapSketch
): number {
  if ( a.createdAt !== b.createdAt ) {
    return a.createdAt < b.createdAt ? -1 : 1;
  }

  const sa = seriesOf( a );
  const sb = seriesOf( b );

  if ( sa !== sb ) {
    return sa < sb ? -1 : 1;
  }

  const va = parseName( a.name ).version ?? -1;
  const vb = parseName( b.name ).version ?? -1;

  if ( va !== vb ) {
    return va - vb;
  }

  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
}

/** The days on which sketches were moved in rather than made. */
export function arrivalDays( sketches: readonly RecapSketch[] ): Set<string> {
  const perDay = new Map<string, number>();

  for ( const sketch of sketches ) {
    perDay.set(
      sketch.createdAt,
      ( perDay.get( sketch.createdAt ) ?? 0 ) + 1
    );
  }

  return new Set( [
    ...perDay
  ].filter( ( [
    , count
  ] ) => count >= ARRIVAL_MIN ).map( ( [
    day
  ] ) => day ) );
}

export function buildRecap(
  catalogue: readonly RecapSketch[], input: RecapInput
): Recap {
  const scope = input.scope ?? "made";
  const year = String( input.year );
  const excluded = new Set( input.exclude ?? [] );
  const shown = catalogue.filter( ( sketch ) => !sketch.hiddenFromGallery && sketch.hasThumbnail !== false && !excluded.has( sketch.name ) );
  const arrivals = arrivalDays( shown );
  const firstOfSeries = new Map<string, string>();

  for ( const sketch of shown ) {
    const series = seriesOf( sketch );
    const first = firstOfSeries.get( series );

    if ( !first || sketch.createdAt < first ) {
      firstOfSeries.set(
        series,
        sketch.createdAt
      );
    }
  }

  const sketches = shown.filter( ( sketch ) => {
    if ( input.favoritesOnly && !sketch.favorite ) {
      return false;
    }
    if ( scope === "all" ) {
      return sketch.createdAt.slice(
        0,
        4
      ) <= year;
    }
    if ( !sketch.createdAt.startsWith( `${ year }-` ) ) {
      return false;
    }

    return scope === "dated" || !arrivals.has( sketch.createdAt );
  } ).sort( compare );

  const months: ( RecapSketch | null )[] = Array.from(
    {
      length: 12
    },
    () => null
  );
  const perMonth: number[] = Array.from(
    {
      length: 12
    },
    () => 0
  );

  for ( const sketch of sketches ) {
    if ( !sketch.createdAt.startsWith( `${ year }-` ) ) {
      continue;
    }

    const month = Number( sketch.createdAt.slice(
      5,
      7
    ) ) - 1;
    const held = months[ month ];

    perMonth[ month ] += 1;

    // Oldest first: a later favourite replaces an earlier one, and a plain
    // sketch never replaces a favourite.
    if ( !held || sketch.favorite || !held.favorite ) {
      months[ month ] = sketch;
    }
  }

  const series = new Set( sketches.map( seriesOf ) );
  const busiestCount = Math.max(
    0,
    ...perMonth
  );

  return {
    year: input.year,
    scope,
    sketches,
    months,
    perMonth,
    stats: {
      sketches: sketches.length,
      series: series.size,
      newSeries: [
        ...series
      ].filter( ( name ) => {
        const first = firstOfSeries.get( name ) ?? "";

        return scope === "all" ? first.slice(
          0,
          4
        ) <= year : first.startsWith( `${ year }-` ) && ( scope === "dated" || !arrivals.has( first ) );
      } ).length,
      favorites: sketches.filter( ( sketch ) => sketch.favorite ).length,
      activeMonths: perMonth.filter( ( count ) => count > 0 ).length,
      busiestMonth: busiestCount > 0 ? perMonth.indexOf( busiestCount ) : null,
      busiestCount
    }
  };
}

/**
 * The column count that fills a `width` × `height` area best with `count`
 * tiles of `aspect` (width / height) and a `gap` between them: the one whose
 * tiles are the largest while every row still fits.
 */
export function wallColumns(
  count: number, width: number, height: number, aspect: number, gap: number
): number {
  if ( count <= 0 || width <= 0 || height <= 0 ) {
    return 1;
  }

  let best = 1;
  let bestTile = 0;

  for ( let columns = 1; columns <= count; columns++ ) {
    const rows = Math.ceil( count / columns );
    const byWidth = ( width - gap * ( columns - 1 ) ) / columns;
    const byHeight = ( ( height - gap * ( rows - 1 ) ) / rows ) * aspect;
    const tile = Math.min(
      byWidth,
      byHeight
    );

    if ( tile > bestTile ) {
      bestTile = tile;
      best = columns;
    }
  }

  return best;
}
