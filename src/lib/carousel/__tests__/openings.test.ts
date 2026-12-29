import * as knot from "../../../sketches/p5/sketches/iridescent/iridescent-v6-peaks-knot/options";
import { OptionsSchema } from "@/types/sketch.types";
import { buildTimeline, openingOffset, resolveSequence, sceneOnScreen } from "@/p5/utils/sequence/timeline.js";
import { effectUniforms } from "@/p5/utils/sequence/transitionGlsl.js";
import montageStep from "@/p5/utils/slides/morph/montageStep.js";
import {
  buildCarousel,
  carouselChoices,
  defaultPicks,
  MAX_STEPS,
  type CarouselInput,
  type CarouselPicks,
} from "../carousel";
import { needsLayers, OPENINGS, OPENS_ON, REEL_TRANSITIONS, reelTransition, reelTransitionOf } from "../openings";

type Item = Record<string, any> & { type: string };
type Slide = { id: string; name: string; sketch: any; animation: any; content: Item[]; transition?: any };

const STEPS = ["knot.minorRadius", "peaks.spikeLengthMax", "peaks.spikeLengthMin"];

const input = (more: Partial<CarouselInput> = {}): CarouselInput => ({
  document: {
    name: "iridescent-v6-peaks-knot",
    size: { width: 1080, height: 1350 },
    animation: { framerate: 60, duration: 12 },
    sketch: knot.formValues,
    content: [],
    slides: [],
  },
  configuration: knot.formConfiguration,
  values: knot.formValues as Record<string, unknown>,
  canRepeat: true,
  catalogue: [
    { name: "iridescent-v6-peaks-knot", engine: "p5", category: "iridescent", createdAt: "2026-11-10" },
  ] as unknown as CarouselInput["catalogue"],
  ...more,
});

const picksFor = (picks: Partial<CarouselPicks>, from = input()) => ({
  ...defaultPicks("steps", carouselChoices(from.configuration, from.values), from),
  ...picks,
});

/** The slides as the studio holds them: every default filled. */
function build(picks: Partial<CarouselPicks> = {}, from = input()) {
  const result = buildCarousel("steps", picksFor(picks, from), from);

  if (!result.ok) {
    throw new Error(result.reason);
  }

  const slides = OptionsSchema.parse(result.document).slides as unknown as Slide[];

  return { slides, cover: slides[0] };
}

const layer = (slide: Slide, type: string) => slide.content.find((item) => item.type === type) as Item;

/** The scene seen at each of `count` moments of the loop. */
function seen(reel: Item, seconds: number, count = 600) {
  const timeline = buildTimeline(reel.scenes, seconds, reel.loop);
  const offset = openingOffset(timeline, reel.opensOn);

  return Array.from({ length: count }, (_, i) =>
    sceneOnScreen(resolveSequence(timeline, (i / count) * seconds + offset, reel.scenes) as any),
  );
}

describe("the openings of a step by step", () => {
  const steps = STEPS.filter((path) =>
    carouselChoices(input().configuration, input().values).steps.some((step) => step.path === path),
  );

  it("starts from what he chose: the result first, words that follow, six seconds", () => {
    const { cover, slides } = build({ steps });

    expect(cover.animation).toMatchObject({ framerate: 60, duration: 6 });
    expect(slides[1].animation.duration).toBe(12);
    expect(layer(cover, "band")).toMatchObject({ title: "Step by step", words: "steps" });
    expect(layer(cover, "sequence")).toMatchObject({ opensOn: 1 });
  });

  it.each(OPENINGS)("%s: slides the studio accepts, on either first image", (opening) => {
    for (const opensOn of OPENS_ON) {
      const { cover, slides } = build({ steps, opening, opensOn });

      expect(slides.map((slide) => slide.name).slice(0, 2)).toEqual(["Step by step", "Start"]);
      expect(cover.content.filter((item) => item.type === "band")).toHaveLength(1);
      expect(cover.content[cover.content.length - 1].type).toBe("band");
      expect(needsLayers(opening)).toBe(cover.content.length > 1);
    }
  });

  it.each([1, 2, 5, MAX_STEPS])("goes through %i steps, each seen, the opening one whole at once", (count) => {
    const all = carouselChoices(input().configuration, input().values).steps.map((step) => step.path);

    for (const opening of ["rush", ...REEL_TRANSITIONS] as const) {
      for (const opensOn of OPENS_ON) {
        const { cover } = build({ steps: all.slice(0, count), opening, opensOn });
        const reel = layer(cover, "sequence");
        const order = seen(reel, 6);

        expect(reel.scenes).toHaveLength(count + 1);
        expect(new Set(order).size).toBe(count + 1);
        expect(order[0]).toBe(opensOn === "start" ? 1 : 0);
        // The sketch is named as the scene's own picker names it.
        expect(reel.scenes[0].sketch).toBe("iridescent/iridescent-v6-peaks-knot");
        // The loop's opening image is the band's title, the others their step.
        expect(reel.scenes.map((scene: Item) => scene.title === "")).toEqual(
          reel.scenes.map((_: unknown, i: number) => i === order[0]),
        );
      }
    }
  });

  it("speeds up, and shows the result the longest", () => {
    const weights = layer(build({ steps, opening: "rush" }).cover, "sequence").scenes.map(
      (scene: Item) => scene.weight,
    );

    expect(weights[0]).toBe(Math.max(...weights));
    expect(weights.slice(1)).toEqual([...weights.slice(1)].sort((a, b) => b - a));
  });

  it("morphs between slides it can name, from the result and back", () => {
    const { cover, slides } = build({ steps, opening: "grow" });
    const ids = cover.transition.slideIds as string[];
    const words = (progression: number) => montageStep(cover as any, slides as any, progression);

    expect(ids).toEqual(
      slides
        .slice(1, steps.length + 2)
        .map((slide) => slide.id)
        .reverse(),
    );
    expect(new Set(slides.map((slide) => slide.id)).size).toBe(slides.length);
    // It opens under its own title, and names what it reaches.
    expect(words(0)).toEqual({});
    expect(words(0.5)).toEqual({ title: "Start", label: "" });
    expect(montageStep(slides[1] as any, slides as any, 0)).toBeNull();
  });

  it("keeps small pictures clear of the band, at the foot or at the head", () => {
    const all = carouselChoices(input().configuration, input().values).steps.map((step) => step.path);

    for (const count of [1, 5, MAX_STEPS]) {
      const at = (place: "top" | "bottom") =>
        build({ steps: all.slice(0, count), opening: "thumbs", place })
          .cover.content.filter((item) => item.type === "sketch")
          .map((item) => [item.position.y - item.scale / 2, item.position.y + item.scale / 2]);

      expect(at("bottom")).toHaveLength(count);
      expect(Math.max(...at("bottom").flat())).toBeLessThanOrEqual(0.78);
      expect(Math.min(...at("top").flat())).toBeGreaterThanOrEqual(0.22);
    }
  });

  it("fills a grid of two columns to its last cell", () => {
    const all = carouselChoices(input().configuration, input().values).steps.map((step) => step.path);

    for (const count of [1, 2, 5, MAX_STEPS]) {
      const { columns, rows, looks } = layer(
        build({ steps: all.slice(0, count), opening: "grid" }).cover,
        "frames",
      ) as Item;

      expect(columns * rows).toBe(looks.length);
      expect(looks[looks.length - 1]).toEqual({});
    }
  });

  it("asks no layer of a sketch that cannot be one", () => {
    const from = input({ canRepeat: false });

    expect(build({ steps }, from).cover.transition).toMatchObject({ enabled: true });
    expect(build({ steps, opening: "result" }, from).cover.name).toBe("Step by step");
    expect(build({ steps, opening: "cut" }, from).cover.name).toBe("Start");
  });

  it("refuses what it does not know, and keeps the duration in its bounds", () => {
    const refused = (picks: Partial<CarouselPicks>) => buildCarousel("steps", picksFor(picks), input()).ok;

    expect(refused({ opening: "curtain" as never })).toBe(false);
    expect(refused({ opensOn: "middle" as never })).toBe(false);
    expect(refused({ words: "none" as never })).toBe(false);
    expect(build({ seconds: Number.NaN }).cover.animation.duration).toBe(6);
    expect(build({ seconds: 900 }).cover.animation.duration).toBe(60);
  });
});

describe("one transition for a reel", () => {
  it.each(REEL_TRANSITIONS)("%s: is told back from its effect, which the compositor knows", (name) => {
    const { effect } = reelTransition(name) as { effect: { kind: string } };

    expect(reelTransitionOf(effect.kind)).toBe(name);
    expect(() => effectUniforms(effect)).not.toThrow();
  });

  it("leaves a scene the time to be seen", () => {
    expect(reelTransition("fade", 0.2)).toMatchObject({ duration: 0.2 });
    expect(reelTransition("fade")).toMatchObject({ duration: 0.5 });
  });
});
