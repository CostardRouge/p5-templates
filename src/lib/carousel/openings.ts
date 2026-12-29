/**
 * The OPENINGS of a step by step carousel: how its first slide goes through
 * the steps in one loop, so that a feed shows the result at once and the way
 * there right after.
 *
 * Each one is made of layers and settings the studio already has: a `sequence`
 * (the steps one after the other), a `frames` layer (several at once, or in a
 * window), small `sketch` layers, or the slide's own montage. So all of it
 * stays editable once built: the scenes, their words and lengths, which one
 * opens the loop, the band, the slide's duration.
 *
 * Pure. `docs/memory/carousel.md`, « The first slide of a step by step ».
 */

type Values = Record<string, unknown>;

/** How one scene replaces the last, everywhere in a reel. */
export const REEL_TRANSITIONS = ["cut", "swipe", "fade", "scan", "iris", "luma", "ripple", "dip", "flash"] as const;

export type ReelTransition = (typeof REEL_TRANSITIONS)[number];

export const REEL_TRANSITION_NAMES: Record<ReelTransition, string> = {
  cut: "Cut",
  swipe: "Swipe",
  fade: "Fade",
  scan: "Scanner",
  iris: "Iris",
  luma: "Through the light",
  ripple: "Ripple",
  dip: "Dip to black",
  flash: "Flash",
};

/** `rush` is a reel of cuts that go faster and faster; the rest of the list is not a reel. */
export const OPENINGS = [
  "rush",
  ...REEL_TRANSITIONS,
  "split",
  "grow",
  "window",
  "strips",
  "grid",
  "thumbs",
  "result",
] as const;

export type Opening = (typeof OPENINGS)[number];

/** Openings that need the sketch to run once more, as a layer. */
export const needsLayers = (opening: Opening) => opening !== "grow" && opening !== "result";

/** Openings that show one step at a time: they have a first image, and words to follow. */
export const playsSteps = (opening: Opening) => !["strips", "grid", "thumbs", "result"].includes(opening);

/** What the loop opens on: the finished piece, or where it starts from. */
export const OPENS_ON = ["result", "start"] as const;

export type OpensOn = (typeof OPENS_ON)[number];

/** Seconds an entrance takes. The scanner takes all there is: it never stops. */
const LENGTHS: Record<ReelTransition, number> = {
  cut: 0,
  swipe: 0.35,
  fade: 0.5,
  scan: 10,
  iris: 0.5,
  luma: 0.5,
  ripple: 0.5,
  dip: 0.5,
  flash: 0.4,
};

const EFFECTS: Record<ReelTransition, Values> = {
  cut: { kind: "cut" },
  swipe: { kind: "push", angle: 0, mode: "push" },
  fade: { kind: "fade" },
  scan: { kind: "wipe", angle: 270, softness: 0 },
  iris: { kind: "iris", softness: 0 },
  luma: { kind: "luma" },
  ripple: { kind: "ripple" },
  dip: { kind: "dip" },
  flash: { kind: "flash" },
};

/** The kind of effect → the reel transition that uses it, for a panel that names what is set. */
export const reelTransitionOf = (kind: unknown): ReelTransition | undefined =>
  REEL_TRANSITIONS.find((name) => EFFECTS[name].kind === kind);

/** A scene's entrance. `most` keeps it short enough for its scene to be seen still. */
export function reelTransition(name: ReelTransition, most = Number.POSITIVE_INFINITY): Values {
  return {
    duration: name === "scan" ? LENGTHS.scan : Math.min(LENGTHS[name], Math.round(most * 100) / 100),
    easing: name === "swipe" || name === "iris" ? "easeInOutCubic" : "linear",
    // The entrances have a coloured edge of their own by default: here the picture is alone.
    glow: 0,
    color: name === "flash" ? [255, 255, 255] : [0, 0, 0],
    effect: { ...EFFECTS[name] },
  };
}

/** One look of the piece on its way: what it is called, and what it lays over the slide's settings. */
export type Step = { name: string; look: Values };

type OpeningInput = {
  opening: Opening;
  opensOn: OpensOn;
  /** The loop of the slide, in seconds. */
  seconds: number;
  /** From the bare start to the finished piece, which is the last. */
  steps: Step[];
  /** The sketch as a scene or a layer names it, and the settings a look is laid over. */
  sketch: string;
  settingsOf: (look: Values) => Values;
  /** The band stands at the head of the picture. */
  head: boolean;
  /** The ids of the slides that show `steps`, in the same order. */
  slideIds: string[];
};

/** What the opening adds to its slide: layers under the band, and a montage when it is one. */
type OpeningParts = { layers: Values[]; transition?: Values };

/** The result stays this many times longer than a step. */
const HOLD = 3;

/** The lengths of a reel that goes faster and faster, the result aside. */
const RUSH = { result: 4, first: 2.4, last: 0.45 };

function weightsOf(opening: Opening, others: number): number[] {
  if (opening === "rush") {
    const ratio = others > 1 ? (RUSH.last / RUSH.first) ** (1 / (others - 1)) : 1;

    return [RUSH.result, ...Array.from({ length: others }, (_, i) => Math.round(RUSH.first * ratio ** i * 100) / 100)];
  }

  // The scanner moves all the time: the result has one turn to come and one to be seen.
  return [opening === "scan" ? 2 : HOLD, ...Array.from({ length: others }, () => 1)];
}

export function buildOpening(input: OpeningInput): OpeningParts {
  const { opening, opensOn, steps, sketch, settingsOf, head, slideIds } = input;
  const result = steps[steps.length - 1];
  // On screen the piece comes first, then the way to it.
  const reel = [result, ...steps.slice(0, -1)];
  const first = opensOn === "start" ? 2 : 1;
  // What opens the loop has no words: there the band says the cover's own title.
  const wordsOf = (index: number) => (index === first - 1 ? "" : reel[index].name);
  const sequence = (scenes: Values[]): Values => ({
    type: "sequence",
    loop: "cyclic",
    opensOn: first,
    scenes,
  });
  const scene = (index: number, weight: number, transition: Values): Values => ({
    kind: "sketch",
    sketch,
    settings: settingsOf(reel[index].look),
    title: wordsOf(index),
    weight,
    // On the slide's own clock: the piece goes on turning through a cut.
    loops: 0,
    transition,
  });

  switch (opening) {
    case "result":
      return { layers: [] };

    case "grow": {
      const ids = opensOn === "start" ? slideIds : [...slideIds].reverse();

      return {
        layers: [],
        transition: {
          enabled: true,
          sources: "selected",
          slideIds: ids,
          style: "morph",
          loop: "pingpong",
          holdRatio: 0.15,
          easing: "easeInOutCubic",
        },
      };
    }

    case "split": {
      const wipe = (angle: number) => ({
        ...reelTransition("scan"),
        easing: "easeInOutCubic",
        effect: { kind: "wipe", angle, softness: 0 },
      });

      return {
        layers: [sequence([scene(0, 1.7, wipe(180)), scene(1, 1.2, wipe(0))])],
      };
    }

    case "window":
      return {
        layers: [
          {
            type: "frames",
            layout: "inset",
            play: true,
            window: 0.62,
            center: { x: 0.5, y: head ? 0.6 : 0.4 },
            looks: reel.map((step) => step.look),
            opensOn: first,
            steps: reel.map((_, index) => ({ title: wordsOf(index) })),
          },
        ],
      };

    case "strips":
      return {
        layers: [{ type: "frames", layout: "strips", play: true, looks: steps.map((step) => step.look) }],
      };

    case "grid": {
      // Two columns read in order; an odd one out leaves its cell to the result.
      const looks = steps.length % 2 ? [...steps, result] : steps;

      return {
        layers: [
          {
            type: "frames",
            layout: "grid",
            columns: 2,
            rows: looks.length / 2,
            area: "fill",
            play: true,
            looks: looks.map((step) => step.look),
          },
        ],
      };
    }

    case "thumbs": {
      const small = steps.slice(0, -1);
      // A column that stays clear of the band, whatever its count.
      const size = Math.min(0.15, 0.75 / small.length);

      return {
        layers: small.map((step, index) => ({
          type: "sketch",
          sketch,
          settings: settingsOf(step.look),
          position: {
            x: 0.04 + size / 2,
            y: (head ? 0.225 : 0.025) + size * (index + 0.5),
          },
          scale: size,
          // The whole picture made small, not laid out again for a small one.
          sizing: "scale",
          drawBackground: true,
        })),
      };
    }

    default: {
      const weights = weightsOf(opening, reel.length - 1);
      const unit = (input.seconds * Math.min(...weights)) / weights.reduce((sum, weight) => sum + weight, 0);
      const transition = reelTransition(opening === "rush" ? "cut" : opening, unit * 0.7);

      return {
        layers: [sequence(reel.map((_, index) => scene(index, weights[index], transition)))],
      };
    }
  }
}
