import * as knot from "../../../sketches/p5/sketches/iridescent/iridescent-v6-peaks-knot/options";
import { OptionsSchema } from "@/types/sketch.types";
import {
  buildCarousel,
  CAROUSEL_KINDS,
  carouselChoices,
  defaultPicks,
  ENDINGS,
  kindsOf,
  MAX_RECAP,
  QR_PLACES,
  RECAP_KINDS,
  valuesOnScreen,
  type CarouselInput,
  type CarouselKind,
  type CarouselPicks,
} from "../carousel";

type Item = Record<string, unknown> & { type: string };
type Slide = { name: string; sketch: Record<string, any>; content: Item[] };

const input = (more: Partial<CarouselInput> = {}): CarouselInput => ({
  document: {
    id: "a job",
    name: "iridescent-v6-peaks-knot",
    size: { width: 1080, height: 1350 },
    animation: { framerate: 60, duration: 12 },
    sketch: knot.formValues,
    content: [],
    slides: [{ name: "A" }],
  },
  configuration: knot.formConfiguration,
  values: knot.formValues as Record<string, unknown>,
  canRepeat: true,
  ...more,
});

function build(kind: CarouselKind, picks: Partial<CarouselPicks> = {}, from = input()) {
  const choices = carouselChoices(from.configuration, from.values);
  const result = buildCarousel(kind, { ...defaultPicks(kind, choices, from), ...picks }, from);

  if (!result.ok) {
    throw new Error(result.reason);
  }

  return {
    document: result.document,
    slides: result.document.slides as Slide[],
    shared: result.document.content as Item[],
  };
}

const layer = (slide: Slide, type: string) => slide.content.find((item) => item.type === type);

describe("carousels of a sketch", () => {
  it.each(CAROUSEL_KINDS)("%s: every band stands where it is asked to, from the one on the page by default", (kind) => {
    const places = (picks: Partial<CarouselPicks>, from = input()) => {
      const { slides, shared } = build(kind, picks, from);

      return [
        ...new Set(
          [...shared, ...slides.flatMap((slide) => slide.content)].filter((i) => i.type === "band").map((i) => i.place),
        ),
      ];
    };
    const headed = input({ document: { ...input().document, content: [{ type: "band", place: "top" }] } });

    expect(places({})).toEqual(["bottom"]);
    expect(places({ place: "top" })).toEqual(["top"]);
    expect(places({}, headed)).toEqual(["top"]);
    expect(places({ place: "bottom" }, headed)).toEqual(["bottom"]);
  });

  it("plays the palettes side by side on the cover, and holds the grid that closes them", () => {
    const { slides } = build("palettes");

    expect(layer(slides[0], "frames")).toMatchObject({ layout: "strips", play: true });
    expect(layer(slides.find((slide) => slide.name === "And so on") as Slide, "frames")?.play).toBeUndefined();
    expect(layer(build("slider", { cover: "Moved" }).slides[0], "frames")?.play).toBeUndefined();
  });

  it("refuses a place the band does not have", () => {
    const from = input();
    const picks = defaultPicks("steps", carouselChoices(from.configuration, from.values), from);

    expect(buildCarousel("steps", { ...picks, place: "left" as never }, from)).toMatchObject({ ok: false });
  });

  it.each(CAROUSEL_KINDS)("%s: a document the studio accepts, replacing the slides", (kind) => {
    const { document, slides } = build(kind);

    expect(document.id).toBeUndefined();
    expect(slides.length).toBeGreaterThan(2);
    expect(slides.some((slide) => slide.name === "A")).toBe(false);
    expect(() => OptionsSchema.parse(document)).not.toThrow();
    // Each slide keeps the canvas and the clock, or the inspector shows none.
    expect(slides.every((slide) => slide.sketch && "size" in slide && "animation" in slide)).toBe(true);
  });

  it("brings one control in per slide, and ends on the sketch as it is", () => {
    const { slides } = build("steps", {
      steps: ["knot.minorRadius", "peaks.spikeLengthMax"],
      end: false,
    });

    expect(slides.map((slide) => slide.name)).toEqual(["Step by step", "Start", "Winding radius", "Max spike length"]);
    expect(slides.slice(1).map((slide) => [slide.sketch.knot.minorRadius, slide.sketch.peaks.spikeLengthMax])).toEqual([
      [0, 0],
      [130, 0],
      [130, 240],
    ]);
  });

  it("moves one slider, with a band that reads it on every slide", () => {
    const { slides, shared } = build("slider", {
      slider: "peaks.spikeLengthMax",
      from: 0,
      to: 600,
      count: 4,
      end: false,
    });

    expect(slides.map((slide) => slide.sketch.peaks.spikeLengthMax)).toEqual([0, 200, 400, 600]);
    expect(shared).toEqual([expect.objectContaining({ type: "band", slider: "knob", source: "peaks.spikeLengthMax" })]);
  });

  it("files every step under the group the inspector shows it in", () => {
    const from = input();
    const { steps } = carouselChoices(from.configuration, from.values);
    const configuration = from.configuration as Record<string, { label?: string }>;

    expect(steps.length).toBeGreaterThan(8);

    for (const step of steps) {
      const top = step.path.split(".")[0];

      expect(step.group).toBe(step.path.includes(".") ? (configuration[top].label ?? top) : "");
    }

    expect(new Set(steps.map((step) => step.group)).size).toBeGreaterThan(3);
  });

  it("says what each palette is made of, the one set by hand included", () => {
    const from = input();
    const [palette] = carouselChoices(from.configuration, from.values).palettes;
    const custom = palette.options.find((option) => option.value === "custom");
    const preset = palette.options.find((option) => option.value !== "custom");

    expect(preset?.look?.stops?.length).toBeGreaterThan(1);
    // Its stops are the ones the form holds, not a preset's.
    expect(custom?.look?.stops).toEqual((from.values as any).material.ramp.stops);
    expect(palette.options.every((option) => option.look)).toBe(true);
  });

  it("refuses more slides than the slider has steps", () => {
    const from = input();
    const picks = defaultPicks("slider", carouselChoices(from.configuration, from.values));

    expect(buildCarousel("slider", { ...picks, slider: "knot.p", from: 1, to: 2, count: 4 }, from).ok).toBe(false);
  });

  it("shows the kept frame of a sheet at the moment it has on the sheet", () => {
    const { slides } = build("sheet", { columns: 5, rows: 5, keep: 14 });

    expect(layer(slides[1], "frames")).toMatchObject({ keep: 14 });
    expect(layer(slides[2], "frames")).toMatchObject({ layout: "single", moment: 13 / 25 });
    expect(layer(slides[2], "band")).toMatchObject({ title: "Peaks knot", label: "frame 14" });
  });

  it("sets a sheet beside a flat band unless asked under it, where the band keeps its look", () => {
    const beside = build("sheet").slides;

    expect(beside.slice(0, 2).map((slide) => layer(slide, "frames")?.area)).toEqual(["fill", "fill"]);
    expect(beside.map((slide) => layer(slide, "band")?.fill)).toEqual([
      "flat",
      "flat",
      undefined,
      undefined,
      undefined,
    ]);
    expect(build("sheet", { area: "whole" }).slides.map((slide) => layer(slide, "frames")?.area)).toEqual([
      "whole",
      "whole",
      undefined,
      undefined,
      undefined,
    ]);

    const under = build("sheet", { area: "under" }).slides;

    expect(layer(under[0], "frames")).toMatchObject({ area: "under" });
    expect(under.map((slide) => layer(slide, "band")?.fill)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);

    const from = input();
    const picks = defaultPicks("sheet", carouselChoices(from.configuration, from.values), from);

    expect(buildCarousel("sheet", { ...picks, area: "around" as never }, from).ok).toBe(false);
  });

  it("gives the grid that closes the palettes a flat band of its own, with the slide's name", () => {
    const { slides } = build("palettes");
    const last = slides.find((slide) => slide.name === "And so on");

    expect(last && layer(last, "frames")).toMatchObject({ layout: "grid" });
    expect(last && layer(last, "band")).toMatchObject({ fill: "flat", title: "" });
  });

  it("speaks on the first panel of a panorama only", () => {
    const { slides } = build("panorama", { panels: 3 });

    expect(slides.map((slide) => layer(slide, "band")?.enabled)).toEqual([true, false, false]);
  });

  it("keeps the band's look and the other shared layers", () => {
    const from = input();

    from.document.content = [
      { type: "band", fill: "tinted", height: 300, title: "Mine" },
      { type: "text", content: "kept" },
    ];

    const { shared, slides } = build("palettes", {}, from);

    expect(shared.map((item) => item.type)).toEqual(["text", "band"]);
    expect(shared[1]).toMatchObject({ fill: "tinted", height: 300, title: "" });
    expect(layer(slides[slides.length - 1], "band")).toMatchObject({ fill: "tinted", title: "Steeve Pommier" });
  });

  it("leaves covers out and refuses sheets when the sketch cannot run as a layer", () => {
    const from = input({ canRepeat: false });

    expect(build("palettes", {}, from).slides[0].name).not.toBe("Palette switch");
    expect(buildCarousel("sheet", defaultPicks("sheet", carouselChoices({}, {})), from).ok).toBe(false);
  });
});

describe("carousels of the catalogue", () => {
  const catalogue = Array.from({ length: 30 }, (_, i) => ({
    name: `waves-v${i + 1}-swell`,
    engine: "p5",
    category: "waves",
    createdAt: `2026-${i < 25 ? "03" : "04"}-${String((i % 25) + 1).padStart(2, "0")}`,
    hasThumbnail: true,
    favorite: i === 0,
  }));
  const from = input({
    document: { name: "recap-v2-slices", sketch: {} },
    configuration: {},
    values: { view: "family", series: "waves", month: 3, year: 2026 },
    catalogue,
    canPlay: (sketch) => sketch.name.startsWith("waves-v1-"),
  });

  it("are the recap sketch's, and only its", () => {
    expect(kindsOf("recap/recap-v2-slices")).toBe(RECAP_KINDS);
    expect(kindsOf("iridescent-v6-peaks-knot")).toBe(CAROUSEL_KINDS);
  });

  it("counts them all on the cover, and shows the starred and the newest", () => {
    const { slides } = build("month", { end: false }, from);

    expect(layer(slides[0], "band")).toMatchObject({ title: "March", label: "25 sketches" });
    expect(slides).toHaveLength(MAX_RECAP + 1);
    expect(slides[1].sketch).toMatchObject({ view: "one", picks: ["waves-v1-swell"] });
    expect(slides[MAX_RECAP].sketch.picks).toEqual(["waves-v25-swell"]);
    // The first one plays, the others are their thumbnail.
    expect(slides.filter((slide) => layer(slide, "sketch"))).toHaveLength(1);
  });

  it("shows one sketch a month for a year", () => {
    const { slides } = build("year", { end: false }, from);

    expect(slides.map((slide) => layer(slide, "band")?.label)).toEqual(["30 sketches", "March", "April"]);
  });

  it("shows his own list, on the view he made it for", () => {
    const own = input({
      document: { name: "recap-v2-slices", sketch: {} },
      configuration: {},
      values: { view: "family", series: "waves", picks: ["waves-v3-swell", "waves-v1-swell"] },
      catalogue,
    });
    const family = build("family", { end: false, series: "waves" }, own).slides;

    expect(layer(family[0], "band")).toMatchObject({ label: "2 sketches" });
    expect(family[0].sketch.picks).toEqual(["waves-v3-swell", "waves-v1-swell"]);
    expect(family.slice(1).map((slide) => slide.sketch.picks)).toEqual([["waves-v3-swell"], ["waves-v1-swell"]]);
    // A month asked for from there follows the month, not the family's list.
    expect(layer(build("month", { end: false, month: 3 }, own).slides[0], "band")).toMatchObject({
      label: "25 sketches",
    });
  });

  it("refuses a family and a month that hold nothing", () => {
    const picks = defaultPicks("family", carouselChoices({}, {}), from);

    expect(buildCarousel("family", { ...picks, series: "nope" }, from).ok).toBe(false);
    expect(buildCarousel("month", { ...picks, month: 7 }, from).ok).toBe(false);
  });
});

describe("valuesOnScreen", () => {
  it("is the active slide's, else the root's", () => {
    const document = { sketch: { a: 1 }, slides: [{ sketch: { a: 2 } }, { sketch: {} }] };

    expect(valuesOnScreen(document, 0)).toEqual({ a: 2 });
    expect(valuesOnScreen(document, 1)).toEqual({ a: 1 });
    expect(valuesOnScreen(document, undefined)).toEqual({ a: 1 });
  });
});

describe("the last slide", () => {
  const catalogue = [
    ["iridescent-v6-peaks-knot", "iridescent", "2026-11-10", false],
    ["iridescent-v5-spiral-bloom", "iridescent", "2026-11-09", true],
    ["braid-v3-chainmail", "braid", "2026-07-01", true],
    ["materials-v6-lava", "materials", "2026-11-11", false],
    ["sculpt-v5-letter-pinch", "sculpt", "2026-09-23", false],
  ].map(([name, category, createdAt, favorite]) => ({
    name,
    engine: "p5",
    category,
    createdAt,
    favorite,
    hasThumbnail: true,
    tags: [],
  })) as unknown as NonNullable<CarouselInput["catalogue"]>;
  const from = (more: Partial<CarouselInput> = {}) => input({ catalogue, ...more });
  // Each ending is looked at alone: the default one is tested by name below.
  const plain: Partial<CarouselPicks> = { ending: "wall", qr: "none" };
  const end = (picks: Partial<CarouselPicks> = {}, kind: CarouselKind = "steps", source = from()) => {
    const { slides, document } = build(kind, { ...plain, ...picks }, source);

    expect(() => OptionsSchema.parse(document)).not.toThrow();

    return slides[slides.length - 1];
  };
  const refusal = (picks: Partial<CarouselPicks>, kind: CarouselKind = "steps", source = from()) => {
    const choices = carouselChoices(source.configuration, source.values);
    const result = buildCarousel(kind, { ...defaultPicks(kind, choices, source), ...plain, ...picks }, source);

    return result.ok ? "" : result.reason;
  };

  it("is by default the piece small on its blur, a code in the opposite corner", () => {
    const choices = carouselChoices(from().configuration, from().values);
    const picks = defaultPicks("steps", choices, from());
    const { slides } = build("steps", {}, from());
    const slide = slides[slides.length - 1];
    const window = layer(slide, "frames") as Record<string, any>;
    const code = layer(slide, "qrcode") as Record<string, any>;

    expect(picks).toMatchObject({ ending: "thumbnail", qr: "bottom-right" });
    expect(window.layout).toBe("inset");
    expect(window.center.x).toBeLessThan(0.5);
    expect(code.position.x).toBeGreaterThan(0.5);
    expect(code.position.y).toBeGreaterThan(window.center.y);
    // A sketch drawn once, and a recap, close on the latest sketches.
    expect(defaultPicks("steps", choices, from({ canRepeat: false }))).toMatchObject({ ending: "wall", qr: "none" });
    expect(defaultPicks("month", choices, from())).toMatchObject({ ending: "wall", qr: "none" });
  });

  it.each(ENDINGS)("%s: one signed slide the studio accepts, the band last", (ending) => {
    const slide = end({ ending });

    expect(slide.name).toBe("End");
    expect(slide.content[slide.content.length - 1]).toMatchObject({ type: "band", title: expect.any(String) });
    expect(slide.content.filter((item) => item.type === "band")).toHaveLength(1);
  });

  it("shows the latest sketches travelling, with no code", () => {
    const slide = end();

    expect(layer(slide, "sketch")).toMatchObject({
      sketch: "recap/recap-v2-slices",
      play: true,
      settings: { view: "wall", motion: "scroll" },
    });
    expect(layer(slide, "qrcode")).toBeUndefined();
  });

  it("fills an unshifted grid over the piece gone soft", () => {
    const slide = end({ ending: "grid" });

    expect(slide.content.map((item) => item.type)).toEqual(["frames", "sketch", "band"]);
    expect(layer(slide, "sketch")).toMatchObject({ settings: { motion: "fill", wall: { shift: false } } });
  });

  it("shows the piece soft, and small in a window that stays clear of the band", () => {
    expect(layer(end({ ending: "signature" }), "frames")).toMatchObject({ layout: "inset", window: 0 });

    const small = layer(end({ ending: "thumbnail" }), "frames") as Record<string, any>;

    expect(small).toMatchObject({ layout: "inset" });
    expect(small.play ?? false).toBe(false);
    expect(small.center.y + small.window / 2).toBeLessThanOrEqual(0.8);
  });

  it("replays the looks its slides wore, each once, and refuses when there is one", () => {
    const { slides } = build("steps", { ending: "replay" }, from());
    const replay = layer(slides[slides.length - 1], "frames") as Record<string, any>;

    expect(replay).toMatchObject({ layout: "inset", play: true });
    expect(replay.looks.length).toBeGreaterThan(1);
    expect(new Set(replay.looks.map((look: unknown) => JSON.stringify(look))).size).toBe(replay.looks.length);
    expect(refusal({ ending: "replay" }, "sheet")).toMatch(/nothing to replay/);
  });

  it("points to two sketches of two other families, the starred first, and names them", () => {
    const slide = end({ ending: "next" });

    expect(layer(slide, "sketch")).toMatchObject({
      play: false,
      settings: { view: "few", picks: ["braid-v3-chainmail", "materials-v6-lava"] },
    });
    expect(layer(slide, "band")).toMatchObject({ title: "Chainmail · Lava", label: "" });
    expect(refusal({ ending: "next" }, "steps", input({ catalogue: catalogue.slice(0, 3) }))).toMatch(/two other/);
  });

  it("puts a code on any ending where it is asked, and is one alone at the top", () => {
    const placed = Object.fromEntries(
      QR_PLACES.filter((qr) => qr !== "none").map((qr) => [qr, layer(end({ qr }), "qrcode") as Record<string, any>]),
    );

    expect(Object.keys(placed)).toHaveLength(6);
    expect(placed.top.position).toEqual({ x: 0.5, y: 0.2 });
    expect(placed["top-left"].position.x).toBeLessThan(0.5);
    expect(placed["bottom-right"].position.y).toBeGreaterThan(placed["top-right"].position.y);
    // In a corner it is smaller than in the middle, and always clear of the band.
    expect(placed["top-left"].size).toBeLessThan(placed.center.size);
    Object.values(placed).forEach((code) => expect(code.position.y + code.size / 2).toBeLessThan(0.8));

    const alone = layer(end({ ending: "code" }), "qrcode") as Record<string, any>;

    expect(alone.size).toBeGreaterThan(placed.top.size);
    // Larger, it is lower: on a 4:5 canvas its top edge stays off the canvas' own.
    expect(alone.position.x).toBe(0.5);
    expect(alone.position.y * 1350 - (alone.size * 1080) / 2).toBeGreaterThan(60);
    expect(layer(end({ ending: "code", qr: "center" }), "qrcode")).toMatchObject({ position: { x: 0.5, y: 0.4 } });
  });

  it("moves the window to the corner opposite the code", () => {
    const window = (qr: CarouselPicks["qr"]) =>
      layer(end({ ending: "thumbnail", qr }), "frames") as Record<string, any>;

    expect(window("bottom-right").center.x).toBeLessThan(0.5);
    expect(window("bottom-right").center.y).toBeLessThan(window("top-right").center.y);
    expect(window("top-left").center.x).toBeGreaterThan(0.5);
  });

  it("turns everything over for a band at the head", () => {
    const top = from({
      document: { ...from().document, content: [{ type: "band", place: "top" }] },
    });
    const slide = end({ ending: "thumbnail", qr: "top" }, "steps", top);

    expect((layer(slide, "qrcode") as Record<string, any>).position.y).toBeCloseTo(0.8);
    expect((layer(slide, "frames") as Record<string, any>).center.y).toBeCloseTo(0.6);
  });

  it("refuses what a sketch drawn once cannot show, and what it does not know", () => {
    const once = from({ canRepeat: false });

    expect(refusal({ ending: "thumbnail" }, "steps", once)).toMatch(/asynchronously/);
    expect(refusal({ ending: "signature" }, "steps", once)).toBe("");
    expect(layer(end({ ending: "code" }, "steps", once), "frames")).toBeUndefined();
    expect(refusal({ ending: "confetti" as CarouselPicks["ending"] })).toMatch(/No ending/);
    expect(refusal({ qr: "left" as CarouselPicks["qr"] })).toMatch(/No place/);
  });

  it("is left out when not asked for", () => {
    const { slides } = build("steps", { end: false, ending: "code" }, from());

    expect(slides.some((slide) => slide.name === "End")).toBe(false);
  });
});
