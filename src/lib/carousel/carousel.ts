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
 * Pure: a form, its values and a few picks in, a document out.
 * `docs/memory/carousel.md`.
 */

import { sketchTitle } from "@/p5/utils/band/words.js";
import { withLook } from "@/p5/utils/frames/cells.js";
import { nameOf, nested, onStep, options, PALETTE_KEY, STRUCTURAL, walk, type Leaf } from "@/lib/variations/propose";
import { buildRecap, monthName, recapSlices, seriesTitle, sketchLabel, type RecapSketch } from "@/lib/recap/recap";
import { seriesOf } from "@/lib/timeline/timeline";
import { SITE_AUTHOR, SITE_URL } from "@/config/site";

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

/** The kinds the open sketch can make. */
export function kindsOf(sketchName: unknown): readonly CarouselKind[] {
  return String(sketchName).split("/").pop() === RECAP.split("/").pop() ? RECAP_KINDS : CAROUSEL_KINDS;
}

export type CarouselStep = {
  path: string;
  name: string;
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

export type CarouselPalette = {
  path: string;
  name: string;
  value: unknown;
  options: { value: unknown; label: string }[];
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
  /** Close on a wall of the latest sketches, signed. */
  end: boolean;
  /** Steps: the controls, in the order they come. */
  steps: string[];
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
          rest,
        });
      }
    } else if (field.component === "checkbox" && value === true) {
      out.steps.push({
        path,
        name,
        rest: false,
      });
    } else if (field.component === "palette-picker" || (field.component === "select" && PALETTE_KEY.test(key))) {
      const list = options(field);

      if (list.length > 1) {
        out.palettes.push({
          path,
          name,
          value,
          options: list,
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

/** A set of picks that makes a carousel at once, whatever the sketch. */
export function defaultPicks(kind: CarouselKind, choices: CarouselChoices, values: Values = {}): CarouselPicks {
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
    end: kind !== "panorama",
    steps: steps.map((step) => step.path),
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
  // His own band keeps its look; what it says is the carousel's.
  const style: Values = {
    ...content.find((item) => item?.type === "band"),
    type: "band",
    enabled: true,
    title: "",
    label: "",
    slider: "none",
    source: "",
  };
  const slides: Values[] = [];
  const cover = picks.cover.trim();

  const slide = (name: string, look?: Values, layers: Values[] = []) => {
    slides.push({
      name,
      sketch: look ? withLook(values, look) : values,
      size: base.size,
      animation: base.animation,
      content: layers,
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

  let shared: Values = style;

  if (kind === "family" || kind === "month" || kind === "year") {
    const catalogue = input.catalogue ?? [];
    const look = {
      view: kind,
      series: picks.series,
      month: picks.month,
      year: picks.year,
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
          sketch: entry.name,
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

    if (cover && canRepeat) {
      slide(cover, undefined, [
        frames({
          layout: "strips",
          looks: [restOf(chosen), {}, restOf(chosen), {}, restOf(chosen)],
        }),
      ]);
    }
    slide("Start", restOf(chosen));
    chosen.forEach((step, index) => {
      slide(step.name, restOf(chosen.slice(index + 1)));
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
      const grid = {
        layout: "grid",
        columns,
        rows,
      };

      slide(cover || "One loop", undefined, [frames(grid), band(cover || "One loop", `${total} frames`)]);
      slide("This one", undefined, [
        frames({
          ...grid,
          keep,
        }),
        band("This one", `frame ${keep}`),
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
    slide("End", undefined, [
      {
        type: "sketch",
        sketch: RECAP,
        settings: {
          view: "wall",
        },
        play: false,
      },
      band(SITE_AUTHOR, new URL(SITE_URL).host),
    ]);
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
