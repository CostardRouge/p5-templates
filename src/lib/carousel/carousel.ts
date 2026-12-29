/**
 * CAROUSELS made from the open sketch: a document of slides, each showing the
 * same piece another way. Five kinds: its steps, one slider moved, its
 * palettes, its loop as a contact sheet, and one frame cut into a panorama.
 * The recap sketch has three of its own: a family, a month, a year.
 *
 * It writes slides and layers the person could have added by hand (`band`,
 * `frames`, `sketch`), so everything stays editable once built and nothing at
 * run time knows a carousel exists.
 *
 * The steps open on a cover that goes through them in one loop
 * (`openings.ts`). It can close on a signed slide: seven endings, with or without a QR code to
 * the sketch (`ENDINGS`, `QR_PLACES`).
 *
 * Pure: a form, its values and a few picks in, a document out.
 * `docs/memory/carousel.md`.
 */

import { BAND_PLACES, BAND_WORDS } from "@/p5/utils/band/styles.js";
import { sketchTitle } from "@/p5/utils/band/words.js";
import { FRAMES_AREA, FRAMES_AREAS, withLook } from "@/p5/utils/frames/cells.js";
import { nameOf, nested, onStep, options, PALETTE_KEY, STRUCTURAL, walk, type Leaf } from "@/lib/variations/propose";
import {
  buildRecap,
  monthName,
  recapKey,
  recapSlices,
  seriesTitle,
  sketchLabel,
  type RecapSketch,
} from "@/lib/recap/recap";
import { seriesOf } from "@/lib/timeline/timeline";
import { SITE_AUTHOR, SITE_URL } from "@/config/site";
import {
  buildOpening,
  needsLayers,
  OPENINGS,
  OPENS_ON,
  type Opening,
  type OpensOn,
  type Step,
} from "@/lib/carousel/openings";
import { resolveRelativePath } from "@/components/ClientProcessingSketch/components/SketchOptions/utils/resolveRelativePath";

export const CAROUSEL_KINDS = ["steps", "slider", "palettes", "sheet", "panorama"] as const;

/** What the recap sketch makes of the catalogue instead: a cover, then a sketch a slide. */
export const RECAP_KINDS = ["family", "month", "year"] as const;

export type CarouselKind = (typeof CAROUSEL_KINDS)[number] | (typeof RECAP_KINDS)[number];

type Values = Record<string, unknown>;

/** Instagram takes twenty, a phone patience fewer. */
export const MAX_STEPS = 8;
export const MAX_PALETTES = 8;
/** A frame cut in more would be drawn larger than a GL canvas goes. */
export const MAX_PANELS = 4;
/** Looks on the grid that closes the palettes. */
const MAX_LOOKS = 20;

/** Sketches after a recap's cover: with it and the end, what a post takes. */
export const MAX_RECAP = 18;

/** The sketch that cuts the catalogue in slices: the recaps' own, and the wall the last slide shows. */
const RECAP = "recap/recap-v2-slices";

/**
 * What the last slide shows, under the band that signs it: the latest sketches
 * travelling right to left, or filling a grid tile by tile; the piece soft
 * with nothing over it, or small on its own blur; the slides gone through
 * again in that window; two other sketches; or the code that opens this one.
 */
export const ENDINGS = ["wall", "grid", "signature", "thumbnail", "replay", "next", "code"] as const;

export type Ending = (typeof ENDINGS)[number];

/** Which edge of the picture the bands stand on. */
export type BandPlace = (typeof BAND_PLACES)[number];

/** Whose words a cover's band says: its title, or each step's as it comes. */
export type BandWords = (typeof BAND_WORDS)[number];

/** A cover's loop, in seconds: what a phone sees whole, and what a video may last. */
export const COVER_SECONDS = { min: 1, max: 60, default: 6 };

/** How a contact sheet stands with its band: under it, or beside it with full cells or whole frames. */
export type SheetArea = (typeof FRAMES_AREAS)[number];

/** Where a QR code to the sketch stands on the last slide, over whatever it shows. */
export const QR_PLACES = ["none", "top", "center", "top-left", "top-right", "bottom-left", "bottom-right"] as const;

export type QrPlace = (typeof QR_PLACES)[number];

/** The middle of the code for a band at the foot, as shares of the canvas; a band at the head turns them over. */
const QR_AT: Record<Exclude<QrPlace, "none">, { x: number; y: number }> = {
  top: { x: 0.5, y: 0.2 },
  center: { x: 0.5, y: 0.4 },
  "top-left": { x: 0.2, y: 0.16 },
  "top-right": { x: 0.8, y: 0.16 },
  "bottom-left": { x: 0.2, y: 0.64 },
  "bottom-right": { x: 0.8, y: 0.64 },
};

const QR_ALONE_TOP = { x: 0.5, y: 0.27 };

/** Its side, as a share of the canvas' short side: in a corner, in the middle, and when it is the slide. */
const QR_SIZE = {
  corner: 0.28,
  middle: 0.36,
  alone: 0.5,
};

/** The window a piece is shown in on its own blur: its width, and where its middle is. */
const WINDOW = {
  size: 0.6,
  center: { x: 0.5, y: 0.4 },
  // With a code in a corner, it stands in the opposite one.
  aside: 0.54,
};

/** The kinds the open sketch can make. */
export function kindsOf(sketchName: unknown): readonly CarouselKind[] {
  return String(sketchName).split("/").pop() === RECAP.split("/").pop() ? RECAP_KINDS : CAROUSEL_KINDS;
}

export type CarouselStep = {
  path: string;
  name: string;
  /** The group of the form it sits in, as the inspector names it; empty at the root. */
  group: string;
  /** The value it starts from, before its slide. */
  rest: number | boolean;
};

export type CarouselSlider = {
  path: string;
  name: string;
  value: number;
  min: number;
  max: number;
  step: number | undefined;
};

/** What a palette looks like, for a swatch: its ramp, how hard its bands are, its paper. */
export type CarouselLook = {
  stops?: number[][];
  hardness?: number;
  paper?: { top?: number[]; bottom?: number[] };
};

export type CarouselPalette = {
  path: string;
  name: string;
  value: unknown;
  /** `look` is there when the form says what the palette is made of. */
  options: { value: unknown; label: string; look?: CarouselLook }[];
};

/** What the sketch's form lets each kind work with. */
export type CarouselChoices = {
  steps: CarouselStep[];
  sliders: CarouselSlider[];
  palettes: CarouselPalette[];
};

export type CarouselPicks = {
  /** The title of a cover slide. Empty: none, for the kinds that can do without. */
  cover: string;
  /** The edge every band stands on. */
  place: BandPlace;
  /** Close on a signed slide. */
  end: boolean;
  /** What that slide shows. */
  ending: Ending;
  /** A QR code to the sketch on it, and where. */
  qr: QrPlace;
  /** Steps: the controls, in the order they come. */
  steps: string[];
  /** Steps: how the cover goes through them, and what its loop opens on. */
  opening: Opening;
  opensOn: OpensOn;
  /** Steps: whose words the cover's band says, and how long its loop is. */
  words: BandWords;
  seconds: number;
  /** One slider: the control, its two ends and how many slides. */
  slider: string;
  from: number;
  to: number;
  count: number;
  /** Palettes: the control and the values shown. */
  palette: string;
  looks: unknown[];
  /** Contact sheet: its grid, and the frame it keeps, counted from 1. */
  columns: number;
  rows: number;
  keep: number;
  /** Contact sheet: under its band, or beside it (`fill`, `whole`). */
  area: SheetArea;
  /** Panorama: how many slides one frame runs over. */
  panels: number;
  /** Recaps: the family's key, the month (1 = January), the year. */
  series: string;
  month: number;
  year: number;
};

export type CarouselInput = {
  /** The document as the form holds it. */
  document: Values;
  /** The sketch's form (`formConfiguration`). */
  configuration: unknown;
  /** The parameters on screen: the active slide's, or the root's. */
  values: Values;
  /** The sketch can run as a layer of itself (`frames`). */
  canRepeat: boolean;
  /** Every sketch, for a recap. */
  catalogue?: readonly RecapSketch[];
  /** Whether a sketch can play inside a slide; its thumbnail stands in when not. */
  canPlay?: (sketch: RecapSketch) => boolean;
};

export type CarouselResult = { ok: true; document: Values } | { ok: false; reason: string };

const isRecord = (value: unknown): value is Values =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isSlider = ({ field, value }: Leaf) =>
  (field.component === "slider" || field.component === "number") &&
  typeof value === "number" &&
  typeof field.min === "number" &&
  typeof field.max === "number" &&
  field.max > field.min;

/** The value at a dotted path, or undefined. */
const at = (values: unknown, path: string | null): unknown =>
  path === null
    ? undefined
    : path.split(".").reduce<unknown>((value, key) => (isRecord(value) ? value[key] : undefined), values);

/** The form's own name for the group a control sits in: what the inspector prints over it. */
function groupOf(configuration: unknown, path: string): string {
  const [top, ...rest] = path.split(".");
  const group = rest.length && isRecord(configuration) ? configuration[top] : undefined;

  if (!rest.length) {
    return "";
  }

  return isRecord(group) && typeof group.label === "string" && group.label ? group.label : top;
}

/**
 * What each palette of a picker is made of. A preset carries it; the one made
 * by hand is read from where the form keeps it, relative to the picker's
 * parent as its `custom` paths say.
 */
function looksOf({ field, path }: Leaf, values: unknown): Map<unknown, CarouselLook> {
  const looks = new Map<unknown, CarouselLook>();

  if (field.component !== "palette-picker" || !Array.isArray(field.options)) {
    return looks;
  }

  const custom = isRecord(field.custom) ? field.custom : {};
  const held = (key: string) => {
    const relative = custom[key];

    return typeof relative === "string" ? at(values, resolveRelativePath(path, relative)) : undefined;
  };
  const stops = held("stops");
  const hardness = held("hardness");
  const paper = held("paper");
  const own: CarouselLook = {
    stops: Array.isArray(stops) ? (stops as number[][]) : undefined,
    hardness: typeof hardness === "number" ? hardness : undefined,
    paper: isRecord(paper) ? (paper as CarouselLook["paper"]) : undefined,
  };

  for (const option of field.options) {
    if (!isRecord(option)) {
      continue;
    }

    const made = Array.isArray(option.stops);

    if (made || own.stops) {
      looks.set(
        option.value,
        made
          ? {
              stops: option.stops as number[][],
              hardness: typeof option.hardness === "number" ? option.hardness : undefined,
              paper: isRecord(option.paper) ? (option.paper as CarouselLook["paper"]) : undefined,
            }
          : own,
      );
    }
  }

  return looks;
}

export function carouselChoices(configuration: unknown, values: unknown): CarouselChoices {
  const leaves = walk(configuration, values, "", []);
  const out: CarouselChoices = {
    steps: [],
    sliders: [],
    palettes: [],
  };

  for (const leaf of leaves) {
    const { field, path, key, value } = leaf;
    const name = nameOf(leaf, leaves);

    if (isSlider(leaf) && !/seed/i.test(key)) {
      const min = field.min as number;
      const max = field.max as number;
      const step = typeof field.step === "number" ? field.step : undefined;
      const rest = onStep(Math.min(max, Math.max(min, 0)), min, max, step);

      out.sliders.push({
        path,
        name,
        value: value as number,
        min,
        max,
        step,
      });

      if (rest !== value) {
        out.steps.push({
          path,
          name,
          group: groupOf(configuration, path),
          rest,
        });
      }
    } else if (field.component === "checkbox" && value === true) {
      out.steps.push({
        path,
        name,
        group: groupOf(configuration, path),
        rest: false,
      });
    } else if (field.component === "palette-picker" || (field.component === "select" && PALETTE_KEY.test(key))) {
      const list = options(field);

      if (list.length > 1) {
        const looks = looksOf(leaf, values);

        out.palettes.push({
          path,
          name,
          value,
          options: list.map((option) => ({
            ...option,
            look: looks.get(option.value),
          })),
        });
      }
    }
  }

  return out;
}

/** `list` with `first` moved to its head. */
const leading = <T>(list: readonly T[], first: (item: T) => boolean): T[] => [
  ...list.filter(first),
  ...list.filter((item) => !first(item)),
];

/** The document's own band, whose look the carousel keeps. */
const bandOf = (document: Values): Values | undefined =>
  (Array.isArray(document.content) ? (document.content as Values[]) : []).find((item) => item?.type === "band");

/** A set of picks that makes a carousel at once, whatever the sketch. */
export function defaultPicks(
  kind: CarouselKind,
  choices: CarouselChoices,
  {
    values = {},
    document = {},
    canRepeat = true,
  }: Partial<Pick<CarouselInput, "values" | "document" | "canRepeat">> = {},
): CarouselPicks {
  // His pick for a carousel of one sketch: the piece small on its own blur,
  // a code to it in the opposite corner. A recap closes on the latest
  // sketches, and so does a sketch that cannot be drawn twice.
  const small = canRepeat && !(RECAP_KINDS as readonly string[]).includes(kind);
  // What can go down to nothing shows the most when it comes in.
  const shaping = choices.steps.filter((step) => step.rest === 0 && STRUCTURAL.test(step.path));
  const steps = (shaping.length > 1 ? shaping : choices.steps).slice(0, 4);
  const slider = choices.sliders.find((entry) => STRUCTURAL.test(entry.path)) ?? choices.sliders[0];
  const palette = choices.palettes[0];

  return {
    cover:
      {
        steps: "Step by step",
        slider: "",
        palettes: "Palette switch",
        sheet: "One loop",
        panorama: "Close-up",
      }[kind as string] ?? "",
    place: bandOf(document)?.place === "top" ? "top" : "bottom",
    end: kind !== "panorama",
    ending: small ? "thumbnail" : "wall",
    qr: small ? "bottom-right" : "none",
    steps: steps.map((step) => step.path),
    // A sketch that cannot be a layer still changes shape by itself.
    opening: canRepeat ? "rush" : "grow",
    opensOn: "result",
    words: "steps",
    seconds: COVER_SECONDS.default,
    slider: slider?.path ?? "",
    from: slider?.min ?? 0,
    to: slider?.max ?? 1,
    count: 4,
    palette: palette?.path ?? "",
    // "Custom" holds the stops someone set by hand: a look only when it is on.
    looks: palette
      ? leading(
          palette.options.filter((option) => option.value !== "custom" || palette.value === "custom"),
          (option) => option.value === palette.value,
        )
          .slice(0, 5)
          .map((option) => option.value)
      : [],
    columns: 5,
    rows: 5,
    keep: 14,
    area: FRAMES_AREA,
    panels: 3,
    series: typeof values.series === "string" ? values.series : "",
    month: typeof values.month === "number" ? values.month : 1,
    year: typeof values.year === "number" ? values.year : 2026,
  };
}

/** At most `limit` of them, the starred first, then the newest, back in their own order. */
function pickOf(sketches: readonly RecapSketch[], limit: number): RecapSketch[] {
  if (sketches.length <= limit) {
    return [...sketches];
  }

  const kept = new Set(leading([...sketches].reverse(), (sketch) => sketch.favorite === true).slice(0, limit));

  return sketches.filter((sketch) => kept.has(sketch));
}

/**
 * Two sketches to point to from `name`'s last slide: of two other families
 * than its own, the starred first, then the newest.
 */
function nextOf(catalogue: readonly RecapSketch[], name: unknown): RecapSketch[] {
  const bare = String(name ?? "")
    .split("/")
    .pop();
  const latest = recapSlices(catalogue, {
    view: "wall",
    year: 0,
  }).sketches;
  const own = catalogue.find((sketch) => sketch.name === bare);
  const taken = new Set(own ? [seriesOf(own)] : []);
  const out: RecapSketch[] = [];

  for (const sketch of leading(latest, (entry) => entry.favorite === true)) {
    const family = seriesOf(sketch);

    if (sketch.name !== bare && !taken.has(family)) {
      taken.add(family);
      out.push(sketch);
    }
    if (out.length === 2) {
      break;
    }
  }

  return out;
}

/** A sketch as a layer names it, "<category>/<name>"; its name alone when the catalogue has none. */
function pathOf(catalogue: readonly RecapSketch[], name: unknown): string {
  const bare =
    String(name ?? "")
      .split("/")
      .pop() ?? "";
  const category = catalogue.find((sketch) => sketch.name === bare)?.category;

  return category ? `${category}/${bare}` : String(name ?? "");
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const clampInt = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(Number.isFinite(value) ? value : min)));

const refuse = (reason: string): CarouselResult => ({
  ok: false,
  reason,
});

/** Build the document of a `kind` of carousel, or say why this sketch cannot have one. */
export function buildCarousel(kind: CarouselKind, picks: CarouselPicks, input: CarouselInput): CarouselResult {
  const { canRepeat } = input;
  const { id: _id, slides: _slides, ...base } = clone(input.document);
  const values = clone(input.values);
  const choices = carouselChoices(input.configuration, values);
  const content = (Array.isArray(base.content) ? base.content : []) as Values[];

  if (!BAND_PLACES.includes(picks.place)) {
    return refuse(`No place "${String(picks.place)}" for the band: ${BAND_PLACES.join(", ")}.`);
  }

  // His own band keeps its look; what it says and the edge it is on are the carousel's.
  const style: Values = {
    ...bandOf(base),
    type: "band",
    enabled: true,
    place: picks.place,
    title: "",
    label: "",
    words: "fixed",
    slider: "none",
    source: "",
  };
  const slides: Values[] = [];
  // The looks the slides wear, each once, in the order they come: what « replay » goes through.
  const worn = new Map<string, Values>();
  const cover = picks.cover.trim();

  const slide = (name: string, look?: Values, layers: Values[] = [], own: Values = {}) => {
    if (look) {
      worn.set(JSON.stringify(look), look);
    }

    slides.push({
      name,
      sketch: look ? withLook(values, look) : values,
      size: base.size,
      animation: base.animation,
      content: layers,
      ...own,
    });
  };
  const band = (title: string, label = "") => ({
    ...style,
    title,
    label,
  });
  const frames = (seed: Values) => ({
    type: "frames",
    ...seed,
  });
  // Beside a sheet the glass has only the sheet's soft ground to blur, which
  // reads as a fault: there the band is a flat colour, whatever his own is.
  const flat = (own: Values) => ({
    ...own,
    fill: "flat",
  });

  let shared: Values = style;

  if (kind === "family" || kind === "month" || kind === "year") {
    const catalogue = input.catalogue ?? [];
    // The list he made by hand on this view is the recap: sketches taken out
    // of it are in no slide. Another view asked for here starts from its rule.
    const own =
      values.view === kind && Array.isArray(values.picks)
        ? values.picks.filter((name): name is string => typeof name === "string")
        : [];
    const look = {
      view: kind,
      series: picks.series,
      month: picks.month,
      year: picks.year,
      picks: own,
    };
    const sheet = recapSlices(catalogue, look);

    if (!sheet.sketches.length) {
      return refuse(kind === "family" ? "No family of that name." : `No sketch made in ${sheet.title}.`);
    }

    const months = kind === "year" ? buildRecap(catalogue, look).months : [];
    const shown = kind === "year" ? months.filter((entry) => entry !== null) : pickOf(sheet.sketches, MAX_RECAP);

    slide(cover || sheet.title, look, [band(cover || sheet.title, sheet.label)]);
    shown.forEach((entry) => {
      const path = entry.category ? `${entry.category}/${entry.name}` : entry.name;
      const label =
        kind === "year"
          ? monthName(months.indexOf(entry))
          : kind === "family"
            ? (sketchLabel(entry, picks.series).split(" · ")[0] ?? "")
            : seriesTitle(seriesOf(entry));

      slide(
        sketchTitle(entry.name),
        {
          view: "one",
          picks: [recapKey(entry)],
        },
        [
          // Its thumbnail lies under it, for the time it takes to start.
          ...(input.canPlay?.(entry)
            ? [
                {
                  type: "sketch",
                  sketch: path,
                  settings: {},
                  drawBackground: true,
                },
              ]
            : []),
          band(sketchTitle(entry.name), label),
        ],
      );
    });
  } else if (kind === "steps") {
    const chosen = picks.steps
      .map((path) => choices.steps.find((step) => step.path === path))
      .filter((step): step is CarouselStep => step !== undefined)
      .slice(0, MAX_STEPS);

    if (!chosen.length) {
      return refuse(
        choices.steps.length ? "Pick at least one control." : "This sketch has no control that starts from nothing.",
      );
    }

    const restOf = (steps: CarouselStep[]) =>
      steps.reduce<Values>((look, step) => withLook(look, nested(step.path, step.rest)), {});

    const { opening, opensOn, words } = picks;

    if (!OPENINGS.includes(opening)) {
      return refuse(`No opening "${String(opening)}": ${OPENINGS.join(", ")}.`);
    }
    if (!OPENS_ON.includes(opensOn)) {
      return refuse(`The cover cannot open on "${String(opensOn)}": ${OPENS_ON.join(", ")}.`);
    }
    if (!BAND_WORDS.includes(words)) {
      return refuse(`No words "${String(words)}" for the cover's band: ${BAND_WORDS.join(", ")}.`);
    }

    const steps: Step[] = [
      {
        name: "Start",
        look: restOf(chosen),
      },
      ...chosen.map((step, index) => ({
        name: step.name,
        look: restOf(chosen.slice(index + 1)),
      })),
    ];
    const grown = Boolean(cover) && opening === "grow";
    // A montage names the slides it goes through, so those need an id.
    const slideIds = steps.map((_, index) => `carousel-step-${index + 1}`);

    if (cover && (canRepeat || !needsLayers(opening))) {
      const seconds = Number.isFinite(picks.seconds)
        ? Math.min(COVER_SECONDS.max, Math.max(COVER_SECONDS.min, picks.seconds))
        : COVER_SECONDS.default;
      const { layers, transition } = buildOpening({
        opening,
        opensOn,
        seconds,
        steps,
        sketch: pathOf(input.catalogue ?? [], base.name),
        settingsOf: (look) => withLook(values, look) as Values,
        head: picks.place === "top",
        slideIds,
      });
      const own = {
        ...band(cover),
        words,
      };

      slide(cover, undefined, [...layers, opening === "grid" ? flat(own) : own], {
        animation: {
          ...(isRecord(base.animation) ? base.animation : {}),
          duration: seconds,
        },
        ...(transition ? { transition } : {}),
      });
    }
    steps.forEach((step, index) => {
      slide(step.name, step.look, [], grown ? { id: slideIds[index] } : {});
    });
  } else if (kind === "slider") {
    const control = choices.sliders.find((entry) => entry.path === picks.slider);

    if (!control) {
      return refuse(choices.sliders.length ? "Pick a slider." : "This sketch has no slider.");
    }

    const count = clampInt(picks.count, 3, MAX_STEPS);
    const at = Array.from(
      {
        length: count,
      },
      (_, i) =>
        onStep(picks.from + ((picks.to - picks.from) * i) / (count - 1), control.min, control.max, control.step),
    );

    if (new Set(at).size < count) {
      return refuse(`${control.name} has too few steps between ${at[0]} and ${at[count - 1]} for ${count} slides.`);
    }

    // One band for all: it reads the control on each slide.
    shared = {
      ...style,
      slider: "knob",
      source: control.path,
    };

    if (cover && canRepeat) {
      slide(cover, undefined, [
        frames({
          layout: "strips",
          looks: at.map((value) => nested(control.path, value)),
        }),
        band(cover),
      ]);
    }
    at.forEach((value) => {
      slide(`${control.name} ${value}`, nested(control.path, value));
    });
  } else if (kind === "palettes") {
    const control = choices.palettes.find((entry) => entry.path === picks.palette);

    if (!control) {
      return refuse(choices.palettes.length ? "Pick a palette control." : "This sketch has no palette to switch.");
    }

    const chosen = picks.looks
      .map((value) => control.options.find((option) => option.value === value))
      .filter((option) => option !== undefined)
      .slice(0, MAX_PALETTES);

    if (chosen.length < 2) {
      return refuse("Pick at least two palettes.");
    }

    const look = (option: { value: unknown }) => nested(control.path, option.value);

    if (cover && canRepeat) {
      slide(cover, undefined, [
        frames({
          layout: "strips",
          looks: chosen.map(look),
          // Every palette on the same moment: the cover is a video by itself.
          play: true,
        }),
      ]);
    }
    chosen.forEach((option) => {
      slide(option.value === "custom" ? "Original" : option.label, look(option));
    });

    const others = control.options
      .filter((option) => option.value !== "custom" && !chosen.includes(option))
      .slice(0, MAX_LOOKS);

    if (others.length > 3 && canRepeat) {
      slide("And so on", undefined, [
        frames({
          layout: "grid",
          columns: 4,
          rows: 4,
          looks: others.map(look),
        }),
        // A grid stands beside its band unless told otherwise: its own, flat.
        // No word typed: it says the slide's name, as the shared one would.
        flat(style),
      ]);
    }
  } else {
    if (!canRepeat) {
      return refuse("This sketch draws asynchronously, so it cannot be shown several times on one picture yet.");
    }

    if (kind === "sheet") {
      const columns = clampInt(picks.columns, 2, 10);
      const rows = clampInt(picks.rows, 2, 10);
      const total = columns * rows;
      const keep = clampInt(picks.keep, 1, total);
      const moment = (keep - 1) / total;
      const area = picks.area;

      if (!FRAMES_AREAS.includes(area)) {
        return refuse(`No way "${String(area)}" to set the sheet with its band: ${FRAMES_AREAS.join(", ")}.`);
      }

      const grid = {
        layout: "grid",
        columns,
        rows,
        area,
      };
      const beside = (own: Values) => (area === "under" ? own : flat(own));

      slide(cover || "One loop", undefined, [frames(grid), beside(band(cover || "One loop", `${total} frames`))]);
      slide("This one", undefined, [
        frames({
          ...grid,
          keep,
        }),
        beside(band("This one", `frame ${keep}`)),
      ]);
      slide(`Frame ${keep}`, undefined, [
        frames({
          layout: "single",
          moment,
        }),
        band(sketchTitle(base.name), `frame ${keep}`),
      ]);
      slide("Closer", undefined, [
        frames({
          layout: "single",
          moment,
          zoom: 3,
        }),
        band("Closer", `frame ${keep}`),
      ]);
    } else {
      const panels = clampInt(picks.panels, 2, MAX_PANELS);

      for (let i = 0; i < panels; i++) {
        slide(`${cover || "Close-up"} ${i + 1}`, undefined, [
          frames({
            layout: "single",
            zoom: panels,
            center: {
              x: (i + 0.5) / panels,
              y: 0.5,
            },
          }),
          // Only the first one speaks: the others are the picture going on.
          i === 0
            ? band(cover || "Close-up")
            : {
                ...style,
                enabled: false,
              },
        ]);
      }
    }
  }

  if (picks.end) {
    const { ending, qr } = picks;

    if (!ENDINGS.includes(ending)) {
      return refuse(`No ending "${String(ending)}": ${ENDINGS.join(", ")}.`);
    }
    if (!QR_PLACES.includes(qr)) {
      return refuse(`No place "${String(qr)}" for the QR code: ${QR_PLACES.join(", ")}.`);
    }

    const head = picks.place === "top";
    const turned = ({ x, y }: { x: number; y: number }) => ({
      x,
      y: head ? 1 - y : y,
    });
    // The catalogue drawn by the recap sketch, as a layer: it moves only when asked to.
    const catalogueLayer = (settings: Values) => ({
      type: "sketch",
      sketch: RECAP,
      settings,
      play: settings.motion !== undefined,
    });
    // The piece itself, soft over the whole slide. A sketch that cannot be
    // drawn twice keeps its slide as it is under what comes over it.
    const soft = canRepeat
      ? [
          frames({
            layout: "inset",
            window: 0,
          }),
        ]
      : [];
    // Alone it is the slide; with something else it stays out of its way.
    const where = ending === "code" && qr === "none" ? "top" : qr;
    const corner = where.includes("-");
    const code =
      where === "none"
        ? []
        : [
            {
              type: "qrcode",
              // Larger, it is set lower so that it stays off the edge.
              position: turned(ending === "code" && where === "top" ? QR_ALONE_TOP : QR_AT[where]),
              size: ending === "code" ? QR_SIZE.alone : corner ? QR_SIZE.corner : QR_SIZE.middle,
              quietZone: 2,
              // The band says where it leads.
              showUrl: false,
            },
          ];
    const windowed = (extra: Values = {}) =>
      frames({
        layout: "inset",
        window: corner ? WINDOW.aside : WINDOW.size,
        center: turned(
          corner
            ? {
                x: where.endsWith("left") ? 1 - WINDOW.aside / 2 - 0.04 : WINDOW.aside / 2 + 0.04,
                y: where.startsWith("top") ? 0.5 : 0.3,
              }
            : WINDOW.center,
        ),
        ...extra,
      });
    let layers: Values[];
    let title: string = SITE_AUTHOR;
    let label = new URL(SITE_URL).host;

    if (ending === "wall" || ending === "grid") {
      layers = [
        // A grid is bare until it fills: the piece shows through, soft.
        ...(ending === "grid" ? soft : []),
        catalogueLayer({
          view: "wall",
          motion: ending === "wall" ? "scroll" : "fill",
          wall: {
            columns: 5,
            skip: 0,
            shift: ending === "wall",
          },
        }),
      ];
    } else if (ending === "signature" || ending === "code") {
      layers = soft;
    } else if (ending === "thumbnail" || ending === "replay") {
      if (!canRepeat) {
        return refuse(
          "This sketch draws asynchronously, so it cannot be shown small on its own blur yet. Pick another ending.",
        );
      }
      if (ending === "replay" && worn.size < 2) {
        return refuse("These slides show one look: there is nothing to replay. Pick another ending.");
      }

      layers = [
        windowed(
          ending === "replay"
            ? {
                play: true,
                looks: [...worn.values()].slice(0, MAX_LOOKS),
              }
            : {},
        ),
      ];
    } else {
      const others = nextOf(input.catalogue ?? [], base.name);

      if (others.length < 2) {
        return refuse("There are not two other sketches to point to. Pick another ending.");
      }

      layers = [
        ...soft,
        catalogueLayer({
          view: "few",
          picks: others.map(recapKey),
        }),
      ];
      // Two names leave no room for a third thing: here the band names them.
      title = others.map((entry) => sketchTitle(entry.name)).join(" · ");
      label = "";
    }

    slide("End", undefined, [...layers, ...code, band(title, label)]);
  }

  return {
    ok: true,
    document: {
      ...base,
      sketch: values,
      // Over the slides' own layers, whatever they are.
      content: [...content.filter((item) => item?.type !== "band"), shared],
      slides,
    },
  };
}

/** The parameters on screen: the active slide's own, else the root's. */
export function valuesOnScreen(document: Values, slide: number | undefined): Values {
  const list = Array.isArray(document.slides) ? (document.slides as Values[]) : [];
  const own = slide === undefined ? undefined : list[slide]?.sketch;
  const root = document.sketch;

  return isRecord(own) && Object.keys(own).length ? own : isRecord(root) ? root : {};
}
