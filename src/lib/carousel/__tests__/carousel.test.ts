import * as knot from "../../../sketches/p5/sketches/iridescent/iridescent-v6-peaks-knot/options";
import { OptionsSchema } from "@/types/sketch.types";
import {
  buildCarousel,
  CAROUSEL_KINDS,
  carouselChoices,
  defaultPicks,
  kindsOf,
  MAX_RECAP,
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
  const result = buildCarousel(kind, { ...defaultPicks(kind, choices, from.values), ...picks }, from);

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

    expect(build("steps", {}, from).slides[0].name).toBe("Start");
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
    expect(slides[1].sketch).toMatchObject({ view: "one", sketch: "waves-v1-swell" });
    expect(slides[MAX_RECAP].sketch.sketch).toBe("waves-v25-swell");
    // The first one plays, the others are their thumbnail.
    expect(slides.filter((slide) => layer(slide, "sketch"))).toHaveLength(1);
  });

  it("shows one sketch a month for a year", () => {
    const { slides } = build("year", { end: false }, from);

    expect(slides.map((slide) => layer(slide, "band")?.label)).toEqual(["30 sketches", "March", "April"]);
  });

  it("refuses a family and a month that hold nothing", () => {
    const picks = defaultPicks("family", carouselChoices({}, {}), from.values);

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
