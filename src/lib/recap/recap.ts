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

import { ARRIVAL_MIN, parseName, seriesOf } from "@/lib/timeline/timeline";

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

export const RECAP_SCOPES: readonly RecapScope[] = ["made", "dated", "all"];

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
  months: (RecapSketch | null)[];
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

function compare(a: RecapSketch, b: RecapSketch): number {
  if (a.createdAt !== b.createdAt) {
    return a.createdAt < b.createdAt ? -1 : 1;
  }

  const sa = seriesOf(a);
  const sb = seriesOf(b);

  if (sa !== sb) {
    return sa < sb ? -1 : 1;
  }

  const va = parseName(a.name).version ?? -1;
  const vb = parseName(b.name).version ?? -1;

  if (va !== vb) {
    return va - vb;
  }

  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
}

/** The days on which sketches were moved in rather than made. */
export function arrivalDays(sketches: readonly RecapSketch[]): Set<string> {
  const perDay = new Map<string, number>();

  for (const sketch of sketches) {
    perDay.set(sketch.createdAt, (perDay.get(sketch.createdAt) ?? 0) + 1);
  }

  return new Set([...perDay].filter(([, count]) => count >= ARRIVAL_MIN).map(([day]) => day));
}

export function buildRecap(catalogue: readonly RecapSketch[], input: RecapInput): Recap {
  const scope = input.scope ?? "made";
  const year = String(input.year);
  const excluded = new Set(input.exclude ?? []);
  const shown = catalogue.filter(
    (sketch) =>
      !sketch.hiddenFromGallery &&
      sketch.hasThumbnail !== false &&
      // A recap shows the work, not the sheets that show it.
      sketch.category !== "recap" &&
      !excluded.has(sketch.name),
  );
  const arrivals = arrivalDays(shown);
  const firstOfSeries = new Map<string, string>();

  for (const sketch of shown) {
    const series = seriesOf(sketch);
    const first = firstOfSeries.get(series);

    if (!first || sketch.createdAt < first) {
      firstOfSeries.set(series, sketch.createdAt);
    }
  }

  const sketches = shown
    .filter((sketch) => {
      if (input.favoritesOnly && !sketch.favorite) {
        return false;
      }
      if (scope === "all") {
        return sketch.createdAt.slice(0, 4) <= year;
      }
      if (!sketch.createdAt.startsWith(`${year}-`)) {
        return false;
      }

      return scope === "dated" || !arrivals.has(sketch.createdAt);
    })
    .sort(compare);

  const months: (RecapSketch | null)[] = Array.from(
    {
      length: 12,
    },
    () => null,
  );
  const perMonth: number[] = Array.from(
    {
      length: 12,
    },
    () => 0,
  );

  for (const sketch of sketches) {
    if (!sketch.createdAt.startsWith(`${year}-`)) {
      continue;
    }

    const month = Number(sketch.createdAt.slice(5, 7)) - 1;
    const held = months[month];

    perMonth[month] += 1;

    // Oldest first: a later favourite replaces an earlier one, and a plain
    // sketch never replaces a favourite.
    if (!held || sketch.favorite || !held.favorite) {
      months[month] = sketch;
    }
  }

  const series = new Set(sketches.map(seriesOf));
  const busiestCount = Math.max(0, ...perMonth);

  return {
    year: input.year,
    scope,
    sketches,
    months,
    perMonth,
    stats: {
      sketches: sketches.length,
      series: series.size,
      newSeries: [...series].filter((name) => {
        const first = firstOfSeries.get(name) ?? "";

        return scope === "all"
          ? first.slice(0, 4) <= year
          : first.startsWith(`${year}-`) && (scope === "dated" || !arrivals.has(first));
      }).length,
      favorites: sketches.filter((sketch) => sketch.favorite).length,
      activeMonths: perMonth.filter((count) => count > 0).length,
      busiestMonth: busiestCount > 0 ? perMonth.indexOf(busiestCount) : null,
      busiestCount,
    },
  };
}

/**
 * The column count that fills a `width` × `height` area best with `count`
 * tiles of `aspect` (width / height) and a `gap` between them: the one whose
 * tiles are the largest while every row still fits.
 */
export function wallColumns(count: number, width: number, height: number, aspect: number, gap: number): number {
  if (count <= 0 || width <= 0 || height <= 0) {
    return 1;
  }

  let best = 1;
  let bestTile = 0;

  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const byWidth = (width - gap * (columns - 1)) / columns;
    const byHeight = ((height - gap * (rows - 1)) / rows) * aspect;
    const tile = Math.min(byWidth, byHeight);

    if (tile > bestTile) {
      bestTile = tile;
      best = columns;
    }
  }

  return best;
}

/* ------------------------------------------------------------------ */
/*  Series                                                             */
/* ------------------------------------------------------------------ */

export type RecapSeries = {
  /** The series' key, as the timeline names it (`seriesOf`). */
  name: string;
  /** Its sketches in the recap, by version, then day, then name. */
  sketches: RecapSketch[];
  /** The one that stands for it: the override, else its last favourite, else its last sketch. */
  cover: RecapSketch;
  /** `YYYY-MM-DD` of its first and last sketch in the recap. */
  first: string;
  last: string;
};

export type RecapSeriesInput = {
  /** Series to show, in this order; empty or absent: every series of the recap, oldest first. */
  list?: readonly string[];
  /** `series → sketch name` for a cover chosen by hand. */
  covers?: Readonly<Record<string, string>>;
  /** Series with fewer sketches in the recap are left out of the default list. */
  min?: number;
};

function byVersion(a: RecapSketch, b: RecapSketch): number {
  const va = parseName(a.name).version;
  const vb = parseName(b.name).version;

  if (va !== vb) {
    // Unversioned sketches come first: they are usually the series' origin.
    return (va ?? -1) - (vb ?? -1);
  }

  return compare(a, b);
}

/** A series' name as words: `animated-text-points` → `Animated text points`. */
export function seriesTitle(name: string): string {
  const words = name.replace(/-/g, " ");

  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** What a sketch is called inside its series: `v3 · letter orbit`, or its own words. */
export function sketchLabel(sketch: Pick<RecapSketch, "name" | "category">, series: string): string {
  const { version, variant } = parseName(sketch.name);
  const words = (text: string) => text.replace(/-/g, " ");

  if (version !== null) {
    return variant ? `v${version} · ${words(variant)}` : `v${version}`;
  }

  return words(sketch.name.startsWith(`${series}-`) ? sketch.name.slice(series.length + 1) : sketch.name);
}

/**
 * The series of a recap. A name in `list` that the recap does not hold is
 * skipped, never invented: a typo shows one series fewer, not an empty tile.
 */
export function recapSeries(recap: Pick<Recap, "sketches">, input: RecapSeriesInput = {}): RecapSeries[] {
  const groups = new Map<string, RecapSketch[]>();

  for (const sketch of recap.sketches) {
    const series = seriesOf(sketch);

    groups.set(series, [...(groups.get(series) ?? []), sketch]);
  }

  const build = (name: string): RecapSeries | null => {
    const members = groups.get(name);

    if (!members) {
      return null;
    }

    const sketches = [...members].sort(byVersion);
    const days = members.map((sketch) => sketch.createdAt).sort();
    const chosen = input.covers?.[name];
    const favourites = sketches.filter((sketch) => sketch.favorite);

    return {
      name,
      sketches,
      cover:
        sketches.find((sketch) => sketch.name === chosen) ??
        favourites[favourites.length - 1] ??
        sketches[sketches.length - 1],
      first: days[0],
      last: days[days.length - 1],
    };
  };

  const asked = (input.list ?? []).filter((name, index, all) => name && all.indexOf(name) === index);
  const names = asked.length
    ? asked
    : [...groups.keys()].filter((name) => (groups.get(name)?.length ?? 0) >= (input.min ?? 1));
  const series = names.map(build).filter((entry): entry is RecapSeries => entry !== null);

  return asked.length
    ? series
    : series.sort((a, b) => (a.first !== b.first ? (a.first < b.first ? -1 : 1) : a.name < b.name ? -1 : 1));
}

/**
 * Where a series comes from and what grew out of it, among `names`: its
 * ancestors oldest first, itself, then its children. The timeline's rule —
 * `LINEAGE`, else the longest other series whose name is its prefix.
 */
export function seriesLineage(
  name: string,
  names: readonly string[],
  lineage: Readonly<Record<string, string>>,
): { before: string[]; after: string[] } {
  const known = new Set(names);
  const parentOf = (series: string): string | null => {
    const named = lineage[series];

    if (named && known.has(named)) {
      return named;
    }

    let best: string | null = null;

    for (const other of known) {
      if (other !== series && series.startsWith(`${other}-`) && (!best || other.length > best.length)) {
        best = other;
      }
    }

    return best;
  };
  const before: string[] = [];
  let cursor = parentOf(name);

  while (cursor && !before.includes(cursor) && cursor !== name) {
    before.unshift(cursor);
    cursor = parentOf(cursor);
  }

  return {
    before,
    after: names.filter((other) => other !== name && parentOf(other) === name),
  };
}

/** `"a, b ,c"` → `[ "a", "b", "c" ]`: how the sketch's form writes a list of series. */
export function parseList(text: string | undefined): string[] {
  return (text ?? "")
    .split(/[,\n]/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/** `"rings=rings-v5-constellation, flip=flip-v2-grid-cascade"` → a covers record. */
export function parseCovers(text: string | undefined): Record<string, string> {
  const covers: Record<string, string> = {};

  for (const part of parseList(text)) {
    const at = part.indexOf("=");

    if (at > 0) {
      covers[part.slice(0, at).trim()] = part.slice(at + 1).trim();
    }
  }

  return covers;
}

/* ------------------------------------------------------------------ */
/*  Slices: a family, a month or a year side by side                   */
/* ------------------------------------------------------------------ */

export const RECAP_SLICES = ["family", "month", "quarter", "year", "favorites", "wall", "one", "few"] as const;

export type RecapSlicesView = (typeof RECAP_SLICES)[number];

/** How many sketches "a few" shows at most. */
export const RECAP_FEW = 3;

export type RecapSlicesInput = {
  view: RecapSlicesView;
  year: number;
  /** 1 = January. */
  month?: number;
  /** 1 = January to March. */
  quarter?: number;
  /** The family's key, as `seriesOf` names it. */
  series?: string;
  /**
   * Sketches chosen by hand (`recapKey`), in the order to show them. Not
   * empty: they are the sheet, whatever the view's own rule would have
   * picked. One the catalogue does not show is skipped.
   */
  picks?: readonly string[];
};

export type RecapSlices = {
  /** Oldest first, a family by version, the wall and the favorites newest first; the picks in their own order. */
  sketches: RecapSketch[];
  /** What a slide says of them. */
  title: string;
  label: string;
  /** Whether the sketches are the picks, not the view's rule. */
  own: boolean;
};

/** 0 = January. */
export function monthName(month: number): string {
  return new Date(Date.UTC(2000, month, 1)).toLocaleString("en-US", {
    month: "long",
    timeZone: "UTC",
  });
}

/** 0 = January to March. */
export function quarterName(quarter: number): string {
  return `${monthName(quarter * 3)} to ${monthName(quarter * 3 + 2)}`;
}

/** What the rule reads of a form's values: numbers that may be fractions, a family typed by hand. */
export function recapInput(values: Record<string, unknown> | null | undefined): RecapSlicesInput {
  const { view, year, month, quarter, series, picks } = values ?? {};

  return {
    view: RECAP_SLICES.find((name) => name === view) ?? "year",
    year: Math.round(Number(year ?? 2026)),
    month: Math.round(Number(month ?? 1)),
    quarter: Math.round(Number(quarter ?? 1)),
    series: String(series ?? "")
      .trim()
      .toLowerCase(),
    picks: Array.isArray(picks) ? picks.map(String) : [],
  };
}

/**
 * How a pick names a sketch: its name, with its engine in front when it is not
 * p5 (`threejs:dragon-corridor-v1`). Two engines hold a sketch of the same
 * name, and a list of picks must tell them apart.
 */
export function recapKey(sketch: Pick<RecapSketch, "name" | "engine">): string {
  return sketch.engine === "p5" ? sketch.name : `${sketch.engine}:${sketch.name}`;
}

/** The engine and the name a pick stands for. */
export function parseRecapKey(key: string): Pick<RecapSketch, "name" | "engine"> {
  const at = key.indexOf(":");

  return at < 0
    ? {
        engine: "p5",
        name: key,
      }
    : {
        engine: key.slice(0, at),
        name: key.slice(at + 1),
      };
}

/**
 * The sketches a sheet of slices shows, and its words. A family is shown
 * whole, whatever the year; a month, a quarter and a year hold what was MADE
 * in them, and the favorites are the starred ones of a year; one and a few are
 * the latest. `picks` replaces any of them: the list is
 * then his, in his order.
 */
export function recapSlices(catalogue: readonly RecapSketch[], input: RecapSlicesInput): RecapSlices {
  const { year } = input;
  const made = () => buildRecap(catalogue, { year }).sketches;
  let whole: Recap | undefined;
  const all = () => {
    whole ??= buildRecap(catalogue, {
      year: 9999,
      scope: "all",
    });

    return whole;
  };
  const latest = () => [...all().sketches].reverse();
  let sketches: RecapSketch[];
  let title = String(year);

  if (input.view === "family") {
    const [family] = recapSeries(all(), {
      list: [input.series ?? ""],
    });

    sketches = family?.sketches ?? [];
    title = seriesTitle(input.series ?? "");
  } else if (input.view === "month") {
    const month = Math.min(12, Math.max(1, Math.round(input.month ?? 1)));

    sketches = made().filter((sketch) => Number(sketch.createdAt.slice(5, 7)) === month);
    title = monthName(month - 1);
  } else if (input.view === "quarter") {
    const quarter = Math.min(4, Math.max(1, Math.round(input.quarter ?? 1)));

    sketches = made().filter((sketch) => Math.ceil(Number(sketch.createdAt.slice(5, 7)) / 3) === quarter);
    title = quarterName(quarter - 1);
  } else if (input.view === "favorites") {
    sketches = made()
      .filter((sketch) => sketch.favorite)
      .reverse();
    title = "Favorites";
  } else if (input.view === "wall") {
    sketches = latest();
    title = "Latest";
  } else if (input.view === "one" || input.view === "few") {
    sketches = latest().slice(0, input.view === "one" ? 1 : RECAP_FEW);
    title = "Latest";
  } else {
    sketches = made();
  }

  const picks = (input.picks ?? []).map((name) => String(name).trim()).filter(Boolean);
  const own = picks.length > 0;

  if (own) {
    const known = new Map(all().sketches.map((sketch) => [recapKey(sketch), sketch]));
    const seen = new Set<RecapSketch>();

    sketches = picks.flatMap((pick) => {
      // A bare name with no p5 sketch behind it is another engine's, as the
      // text field older documents hold named it.
      const sketch = known.get(pick) ?? all().sketches.find((entry) => entry.name === pick);

      if (!sketch || seen.has(sketch)) {
        return [];
      }

      seen.add(sketch);

      return [sketch];
    });
  }

  return {
    sketches,
    title,
    label: `${sketches.length} ${sketches.length === 1 ? "sketch" : "sketches"}`,
    own,
  };
}
