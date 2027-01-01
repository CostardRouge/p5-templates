import { ContentItemSchema } from "@/types/sketch.types";
import { blur, meanColor, pixelate, saturate } from "../glass.js";
import { SLIDE_SECONDS, bandStrip, curtainTop, layoutBand, layoutPill, slideTop, sliderPosition } from "../layout.js";
import { MOMENTS, createLoopMemory } from "../loopMemory.js";
import { contrast, histogramOf, readPalette } from "../palette.js";
import { FLOOR_PART, FLOOR_WHOLE, chooseInk } from "../readable.js";
import { bandAddress } from "../readout.js";
import { createRange, placeBetween } from "../sliderEnds.js";
import { BAND_STYLES, bandStyleOf } from "../styles.js";
import { bandWords, formatNumber, sketchTitle, sliderControl } from "../words.js";

type Color = [number, number, number];

const BLACK: Color = [0, 0, 0];
const WHITE: Color = [255, 255, 255];

function flood(shares: [Color, number][]) {
  return new Uint8ClampedArray(
    shares.flatMap(([color, count]) => Array.from({ length: count }, () => [...color, 255]).flat()),
  );
}

describe("styles", () => {
  test("a band added blind is the Clear style, with no strip", () => {
    const item = ContentItemSchema.parse({
      type: "band",
    });

    expect(bandStyleOf(item)).toBe("clear");
    expect(item).toMatchObject({
      fill: "clear",
      edge: "none",
      slider: "none",
      readable: true,
    });
  });

  test("each style is recognised, and lost by a change that shows", () => {
    for (const { id, values } of BAND_STYLES) {
      expect(bandStyleOf(values)).toBe(id);
    }

    const [{ values }] = BAND_STYLES;

    expect(
      bandStyleOf({
        ...values,
        blur: 90,
      }),
    ).toBeNull();
    // The thickness of a strip there is none of shows nothing.
    expect(
      bandStyleOf({
        ...values,
        edgeSize: 9,
      }),
    ).toBe("clear");
  });
});

describe("palette", () => {
  test("the main colour is the vivid one, not the largest", () => {
    const palette = readPalette(
      histogramOf(
        flood([
          [[200, 205, 210], 700],
          [[220, 40, 90], 200],
          [[20, 20, 25], 100],
        ]),
      ),
    );

    expect(palette.five[palette.main]).toEqual([220, 40, 90]);
    expect(palette.five).toHaveLength(5);
  });

  test("a grey picture still answers five colours, dark to light", () => {
    const { five, main } = readPalette(histogramOf(flood([[[90, 90, 90], 50]])));

    expect(five).toHaveLength(5);
    expect(five[main]).toEqual([90, 90, 90]);
  });

  test("two equals do not swap from one reading to the next", () => {
    const first = readPalette(
      histogramOf(
        flood([
          [[220, 40, 40], 105],
          [[40, 40, 220], 100],
        ]),
      ),
    );
    const next = readPalette(
      histogramOf(
        flood([
          [[220, 40, 40], 100],
          [[40, 40, 220], 105],
        ]),
      ),
      first,
    );

    expect(next.five[next.main]).toEqual(first.five[first.main]);
  });
});

describe("glass", () => {
  const width = 12;
  const height = 8;
  const flat = new Float32Array(width * height * 3).fill(120);

  test("a flat picture stays flat to its very edges", () => {
    for (const value of blur(flat, width, height, 5)) {
      expect(value).toBeCloseTo(120, 3);
    }
  });

  // The pass was rewritten for speed: the glass must not move by one bit.
  test("the blur is the running sum it always was, to the last bit", () => {
    const pass = (
      source: Float32Array,
      lines: number,
      length: number,
      stride: number,
      lineStride: number,
      r: number,
    ) => {
      const target = new Float32Array(source.length);

      for (let line = 0; line < lines; line++) {
        for (let c = 0; c < 3; c++) {
          const base = line * lineStride * 3 + c;
          const at = (i: number) => source[base + Math.min(length - 1, Math.max(0, i)) * stride * 3];
          let sum = 0;

          for (let i = -r; i <= r; i++) {
            sum += at(i);
          }

          for (let i = 0; i < length; i++) {
            target[base + i * stride * 3] = sum / (2 * r + 1);
            sum += at(i + r + 1) - at(i - r);
          }
        }
      }

      return target;
    };

    for (const [w, h, r] of [
      [31, 17, 4],
      [7, 5, 9],
      [1, 1, 3],
    ]) {
      const source = Float32Array.from({ length: w * h * 3 }, (_, i) => (Math.imul(i + 7, 2654435761) >>> 8) & 255);
      let expected = source;

      for (let turn = 0; turn < 3; turn++) {
        expected = pass(pass(expected, h, w, 1, w, r), w, h, w, 1, r);
      }

      expect(Array.from(blur(source, w, h, r))).toEqual(Array.from(expected));
    }
  });

  test("the source is left as it was", () => {
    const source = Float32Array.from(flat, (_, i) => i % 255);
    const copy = source.slice();

    blur(source, width, height, 2);
    pixelate(source, width, height, 4);
    expect(source).toEqual(copy);
  });

  test("cells are counted from the bottom edge", () => {
    const rows = Float32Array.from(flat, (_, i) => (Math.floor(i / 3 / width) >= height - 3 ? 200 : 0));

    expect(meanColor(pixelate(rows, width, height, 3), width, height, 0, height - 3, width, 3)).toEqual([
      200, 200, 200,
    ]);
  });

  test("or from the top one, under a band that stands there", () => {
    const rows = Float32Array.from(flat, (_, i) => (Math.floor(i / 3 / width) < 3 ? 200 : 0));

    expect(meanColor(pixelate(rows, width, height, 3, true), width, height, 0, 0, width, 3)).toEqual([200, 200, 200]);
  });

  test("no vividness is grey", () => {
    const [r, g, b] = saturate(Float32Array.from([200, 40, 90]), 0);

    expect(r).toBeCloseTo(g, 3);
    expect(g).toBeCloseTo(b, 3);
  });
});

describe("readability", () => {
  const ask = (whole: Color[], parts: Color[], extra = {}) =>
    chooseInk({
      areas: {
        whole,
        parts,
      },
      fill: "clear",
      color: [220, 40, 90],
      amount: 0.55,
      ink: "plain",
      five: [BLACK, BLACK, BLACK, WHITE, WHITE],
      auto: true,
      ...extra,
    });

  test("nothing is added where the text already reads", () => {
    expect(ask([[230, 230, 235]], [[230, 230, 235]])).toMatchObject({
      side: "dark",
      veil: 0,
      good: true,
    });
    expect(ask([[12, 12, 20]], [[12, 12, 20]])).toMatchObject({
      side: "light",
      veil: 0,
    });
  });

  test("a part too weak brings a veil, and just enough of it", () => {
    const choice = ask([[128, 128, 128]], [BLACK, WHITE]);

    expect(choice.veil).toBeGreaterThan(0);
    expect(choice.whole).toBeGreaterThanOrEqual(FLOOR_WHOLE);
    expect(choice.part).toBeGreaterThanOrEqual(FLOOR_PART);
  });

  test("switched off, it adds nothing and says so", () => {
    expect(
      ask([[128, 128, 128]], [BLACK, WHITE], {
        auto: false,
      }),
    ).toMatchObject({
      veil: 0,
      good: false,
    });
  });

  test("an ink from the image stays readable", () => {
    const glass: Color = [210, 215, 230];
    const { ink, part } = ask([glass], [glass], {
      ink: "image",
      five: [[60, 20, 90], BLACK, BLACK, WHITE, WHITE],
    });

    expect(ink).toEqual([60, 20, 90]);
    expect(contrast(ink, glass)).toBeCloseTo(part, 1);
  });
});

describe("loop memory", () => {
  const dark = [BLACK, BLACK];
  const light = [WHITE, WHITE];

  test("a moment counts for the whole loop, until it is seen again without it", () => {
    const memory = createLoopMemory();
    const loop = (areas: Color[][]) => areas.forEach((colors, i) => memory.note(i / areas.length, colors));
    const calm = Array.from({ length: 24 }, () => dark);
    const flash = calm.map((colors, i) => (i === 10 ? light : colors));
    const bright = () => memory.seen.some((places) => places[0][0] === 255);

    loop(flash);
    expect(memory.learned).toBe(false);
    loop(calm);
    expect(memory.learned).toBe(true);
    expect(bright()).toBe(true);
    loop(calm);
    expect(bright()).toBe(false);
  });

  test("the picture's colours are counted once a moment", () => {
    const memory = createLoopMemory();
    const histogram = jest.fn(() => histogramOf(flood([[[220, 40, 90], 10]])));

    for (let i = 0; i < 120; i++) {
      memory.note(i / 120, dark, histogram);
    }

    expect(histogram).toHaveBeenCalledTimes(MOMENTS);
    expect(memory.palette?.five[memory.palette.main]).toEqual([220, 40, 90]);
  });
});

describe("layout", () => {
  const at = (width: number, height: number, extra = {}) =>
    layoutBand({
      width,
      height,
      bandHeight: 270,
      titleWidth: 400,
      labelWidth: 0,
      ...extra,
    });

  test("says the strip it rests on, for a layer that stands beside it", () => {
    for (const [width, height] of [
      [1080, 1350],
      [1080, 1920],
      [1920, 1080],
    ]) {
      for (const place of ["bottom", "top"] as const) {
        const laid = at(width, height, { place });
        const strip = bandStrip({ width, height, bandHeight: 270, place });

        expect(strip.y * height).toBeCloseTo(laid.top);
        expect((strip.y + strip.h) * height).toBeCloseTo(laid.bottom);
      }
    }

    // A document without a height reads the schema's.
    expect(bandStrip({ width: 1080, height: 1350 })).toEqual(bandStrip({ width: 1080, height: 1350, bandHeight: 270 }));
  });

  test("a band rests at the foot of a post, twice as tall on a phone screen", () => {
    expect(at(1080, 1350).top).toBe(1080);
    expect(at(1080, 1920).top).toBe(1380);
    expect(at(540, 675).top).toBe(540);
  });

  test("at the head of the picture it is the same band, turned over", () => {
    const head = (width: number, height: number, extra = {}) =>
      at(width, height, {
        place: "top",
        ...extra,
      });
    const post = head(1080, 1350, {
      slider: "notch",
      edge: "line",
      edgeSize: 20,
    });

    expect(post).toMatchObject({
      top: 0,
      bottom: 270,
      rest: 270,
    });
    expect(post.title.middle).toBe(135);
    // The strip stays inside the glass, the notch looks at the picture.
    expect(post.edge).toMatchObject({
      y: 250,
      h: 20,
    });
    expect(post.slider.notch.y).toBe(270);
    expect(post.slider.knob.y).toBe(260);
    // On a phone screen the words are as far from the edge as at the foot.
    const foot = at(1080, 1920);
    const phone = head(1080, 1920);

    expect(phone.bottom - phone.title.middle).toBe(foot.title.middle - foot.top);
    expect(
      head(1080, 1350, {
        phase: 0,
      }).bottom,
    ).toBe(1350);
    expect(
      head(1080, 1350, {
        phase: 2 / 6,
      }).bottom,
    ).toBe(270);
    expect(
      head(1080, 1350, {
        phase: 4 / 6,
      }).hidden,
    ).toBe(true);
  });

  test("a long title shrinks beside its label, down to a floor", () => {
    expect(
      at(1080, 1350, {
        titleWidth: 1100,
        labelWidth: 200,
      }).title.size,
    ).toBeCloseTo((88 * 732) / 1100);
    expect(
      at(1080, 1350, {
        titleWidth: 9000,
      }).title.size,
    ).toBe(48);
  });

  test("the curtain opens full, rests as a band, leaves, and closes the loop", () => {
    expect(curtainTop(0, 0.7)).toBe(0);
    expect(curtainTop(2 / 6, 0.7)).toBe(0.7);
    expect(curtainTop(4 / 6, 0.7)).toBe(1);
    expect(curtainTop(1, 0.7)).toBe(0);
    expect(
      at(1080, 1920, {
        phase: 4 / 6,
      }).hidden,
    ).toBe(true);
  });

  test("a sliding band is gone at both ends of the loop, and takes the same time in a long one", () => {
    for (const loop of [6, 30]) {
      const move = SLIDE_SECONDS / loop;

      expect(slideTop(0, 0.7, loop)).toBe(1);
      expect(slideTop(move / 2, 0.7, loop)).toBeCloseTo(0.85);
      expect(slideTop(move, 0.7, loop)).toBeCloseTo(0.7);
      expect(slideTop(0.5, 0.7, loop)).toBeCloseTo(0.7);
      expect(slideTop(1 - move / 2, 0.7, loop)).toBeCloseTo(0.85);
      // A capture's clock climbs past 1.
      expect(slideTop(1.5, 0.7, loop)).toBeCloseTo(0.7);
    }
  });

  describe("a pill", () => {
    const pill = (extra = {}) =>
      layoutPill({
        width: 1080,
        height: 1920,
        titleWidth: 3,
        labelWidth: 4,
        ...extra,
      });

    test("is as wide as its words, on the line a band writes them on", () => {
      const laid = pill();

      expect(laid.pill.w).toBeCloseTo(90 + 3 * 44 + 30 + 4 * 28);
      expect(laid.title.middle).toBe(at(1080, 1920).title.middle);
      expect(laid.label.right).toBeCloseTo(laid.pill.x + laid.pill.w - 45);
      expect(pill({ place: "top" }).title.middle).toBe(at(1080, 1920, { place: "top" }).title.middle);
      expect(pill({ width: 540, height: 960 }).pill.w).toBeCloseTo(laid.pill.w / 2);
      // One text alone leaves no gap for the other.
      expect(pill({ labelWidth: 0 }).pill.w).toBeCloseTo(90 + 3 * 44);
    });

    test("never leaves the picture for a long title", () => {
      const { pill: glass } = pill({ titleWidth: 25 });

      expect(glass.x + glass.w).toBeLessThanOrEqual(1080 - 56 + 0.001);
    });

    test("comes in from the left and leaves the same way, weighed where it rests", () => {
      const loopSeconds = 13.5;
      const move = SLIDE_SECONDS / loopSeconds;
      const rest = pill();

      expect(pill({ phase: 0, loopSeconds }).hidden).toBe(true);
      expect(pill({ phase: 0.5, loopSeconds }).pill.x).toBeCloseTo(rest.pill.x);

      for (const phase of [move / 3, 1 - move / 3]) {
        const moving = pill({ phase, loopSeconds });

        expect(moving.pill.x).toBeLessThan(0);
        expect(moving.title.x - moving.pill.x).toBeCloseTo(rest.title.x - rest.pill.x);
        expect(moving.parts).toEqual(rest.parts);
      }
    });

    test("without a word there is none", () => {
      expect(pill({ titleWidth: 0, labelWidth: 0 }).hidden).toBe(true);
    });
  });

  test("a slider stays between its ends", () => {
    expect(sliderPosition(30, 0, 60)).toBe(0.5);
    expect(sliderPosition(90, 0, 60)).toBe(1);
    expect(sliderPosition(5, 5, 5)).toBe(0);
  });
});

describe("slider ends", () => {
  const loop = (range: ReturnType<typeof createRange>, reach: number) => {
    for (let i = 0; i < 120; i++) {
      range.note(i / 120, reach * Math.sin((i / 120) * 2 * Math.PI));
    }
  };

  test("a control's own ends, under zero or not", () => {
    const form = {
      height: {
        component: "slider",
        min: -300,
        max: 300,
        step: 5,
      },
      drift: {
        component: "vector2d",
        yAxis: {
          max: 4,
        },
      },
      seed: {
        component: "number",
      },
    };

    expect(sliderControl("height", form, {})).toMatchObject({
      min: -300,
      max: 300,
      step: 5,
    });
    expect(placeBetween(-150, -300, 300)).toBe(0.25);
    // One axis of a pad: the pad holds the range.
    expect(sliderControl("drift.x", form, {})).toMatchObject({
      min: -1,
      max: 1,
    });
    expect(sliderControl("drift.y", form, {})).toMatchObject({
      min: -1,
      max: 4,
    });
    // Not known, and said so: never 0 to 1.
    expect(sliderControl("seed", form, {})).toMatchObject({
      min: null,
      max: null,
    });
  });

  test("a probe's ends are what it says, else nothing", () => {
    expect(sliderControl("probe:camera.yaw", {}, {})).toMatchObject({
      label: "Yaw",
      min: null,
      max: null,
    });
    expect(
      sliderControl(
        "probe:head",
        {},
        {},
        {
          label: "Head",
          min: -2,
          decimals: 1,
        },
      ),
    ).toEqual({
      label: "Head",
      min: -2,
      max: null,
      step: 0.1,
    });
  });

  test("the loop gives the lowest and the highest, and follows a value that shrinks", () => {
    const range = createRange();

    expect(range.ends).toBeNull();
    range.note(0, Number.NaN);
    expect(range.ends).toBeNull();
    loop(range, 40);
    expect(range.ends?.[0]).toBeCloseTo(-40);
    expect(range.ends?.[1]).toBeCloseTo(40);
    loop(range, 10);
    loop(range, 10);
    expect(range.ends?.[0]).toBeCloseTo(-10);
    expect(range.ends?.[1]).toBeCloseTo(10);
  });

  test("a value that does not move stands in the middle", () => {
    expect(placeBetween(5, 5, 5)).toBe(0.5);
    expect(placeBetween(0.1 + 0.2, 0.3, 0.1 + 0.2)).toBe(0.5);
  });
});

describe("words", () => {
  const item = {
    title: "",
    label: "",
    slider: "none",
  };

  test("typed, then the slide's name, then the sketch's", () => {
    const words = (extra: object) =>
      bandWords({
        item,
        sketchName: "iridescent/iridescent-v6-peaks-knot",
        slideName: undefined,
        ...extra,
      }).title;

    expect(words({})).toBe("Peaks knot");
    expect(
      words({
        slideName: "Acid",
      }),
    ).toBe("Acid");
    // The filmstrip's own letters are places, not names.
    expect(
      words({
        slideName: "B-1",
      }),
    ).toBe("Peaks knot");
    expect(
      words({
        slideName: "Acid",
        item: {
          ...item,
          title: "Knot",
        },
      }),
    ).toBe("Knot");
  });

  test("a slider says its control and its value", () => {
    const control = sliderControl("peaks.length", {
      peaks: {
        component: "nested-object",
        fields: {
          length: {
            label: "Spike length (px)",
            component: "slider",
            min: 0,
            max: 600,
            step: 10,
          },
        },
      },
    });

    expect(control).toMatchObject({
      min: 0,
      max: 600,
    });
    expect(
      bandWords({
        item: {
          ...item,
          slider: "knob",
        },
        slideName: "A",
        sketchName: "x",
        control,
        value: 340,
      }),
    ).toEqual({
      title: "Spike length",
      label: "340",
    });
  });

  test("follows the step on screen when asked, and keeps its own words for what the step leaves out", () => {
    const own = {
      ...item,
      title: "Line or monster?",
      label: "six steps",
    };
    const words = (follow: string, step: { title: string; label: string } | null) =>
      bandWords({
        item: {
          ...own,
          words: follow,
        },
        slideName: "Cover",
        sketchName: "x",
        step,
      });
    const body = {
      title: "Body",
      label: "",
    };

    expect(words("fixed", body)).toEqual({
      title: "Line or monster?",
      label: "six steps",
    });
    expect(words("steps", body)).toEqual({
      title: "Body",
      label: "six steps",
    });
    expect(words("steps", null).title).toBe("Line or monster?");
  });

  test("names and numbers", () => {
    expect(sketchTitle("sculpt-v4-sphere")).toBe("Sphere");
    expect(sketchTitle("text-dice")).toBe("Text dice");
    expect(formatNumber(0.30000000000000004, 0.1)).toBe("0.3");
    expect(formatNumber(12.7, 1)).toBe("13");
  });

  test("the panel finds its band by the form's path", () => {
    expect(bandAddress("content.2")).toBe("global:2");
    expect(bandAddress("slides.1.content.0.color")).toBe("slide:1:0");
  });
});
