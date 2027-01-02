import { buildCloseUp, cardIn, cardOf, closeUpAt, MOVES, movesOf, PRESETS } from "../_closeUp.js";

const shots = [
  { point: { x: 0.24, y: 0.55 }, zoom: 2.3, hold: 1.2 },
  { point: { x: 0.7, y: 0.4 }, zoom: 2.6, hold: 0.9 },
  { point: { x: 0.35, y: 0.8 }, zoom: 1.7, hold: 0.9 },
];

export const formValues = {
  subject: {
    sketch: "flowers/flowers-v5-spiral",
    settings: {} as Record<string, unknown>,
    format: "4:5",
    turns: MOVES.subject.turns,
    start: 0,
    sharpness: 2,
  },
  shots,
  camera: MOVES.camera,
  timing: MOVES.timing,
  drift: MOVES.drift,
  frame: {
    size: 0.9,
    around: "tone",
    background: [0, 0, 0],
    border: 0,
    borderColor: [255, 255, 255],
  },
};

/** The camera of a preset's drawing, at even steps of its loop. */
const DRAWN = 60;
const REEL = 9 / 16;
const PICTURE = 4 / 5;
const round = (value: number) => Math.round(value * 1000) / 1000;
const card = cardOf(REEL, PICTURE, 0.9);

const presets = PRESETS.map((preset) => {
  const moves = movesOf(preset);
  const plan = buildCloseUp({ ...moves, shots, frame: { size: 0.9 } }, REEL, PICTURE);

  return {
    label: preset.label,
    short: preset.name,
    duration: preset.duration,
    set: Object.fromEntries(
      Object.entries(moves).flatMap(([group, values]) =>
        Object.entries(values).map(([key, value]) => [`${group}.${key}`, value]),
      ),
    ),
    picture: {
      cells: [{ x: round(card.x), y: round(card.y), w: round(card.w), h: round(card.h), lit: true }],
      camera: Array.from({ length: DRAWN + 1 }, (_, step) => {
        const { views } = closeUpAt(plan, Math.min(step / DRAWN, 0.9999));
        const view = views[views.length - 1];
        const at = cardIn(plan, view);
        // Back from where the card is in the picture to the window over the card.
        const w = card.w / at.w;

        return [card.x - at.x * w, card.y - at.y * w, w].map(round) as [number, number, number];
      }),
    },
  };
});

const CHANGES = [
  { value: "cut", label: "Cut" },
  { value: "glide", label: "Travel" },
  { value: "slide", label: "Slide" },
  { value: "fade", label: "Fade" },
];

export const formConfiguration: Record<string, any> = {
  preset: {
    component: "presets",
    label: "Preset",
    options: presets,
  },
  subject: {
    component: "nested-object",
    label: "Sketch",
    initialExpanded: true,
    fields: {
      sketch: {
        component: "sketch-picker",
        label: "Sketch",
      },
      format: {
        component: "select",
        display: "buttons",
        label: "Its format",
        options: ["4:5", "9:16", "1:1", "16:9"].map((value) => ({ value, label: value })),
      },
      turns: {
        component: "slider",
        label: "Its loops in one loop",
        min: 0,
        max: 4,
        step: 0.05,
      },
      start: {
        component: "slider",
        label: "Starts at",
        min: 0,
        max: 1,
        step: 0.01,
      },
      sharpness: {
        component: "slider",
        label: "Sharpness, at most",
        min: 1,
        max: 3,
        step: 0.5,
      },
    },
  },
  shots: {
    component: "close-ups",
    label: "Close-ups",
    sketch: "subject/sketch",
    format: "subject/format",
    inside: "camera/inside",
  },
  camera: {
    component: "nested-object",
    label: "Camera",
    fields: {
      between: {
        component: "select",
        display: "buttons",
        label: "Between close-ups",
        options: CHANGES,
      },
      reveal: {
        component: "select",
        display: "buttons",
        label: "To the whole sketch",
        options: CHANGES,
        visibleWhen: { field: "whole", in: ["last", "first"] },
      },
      whole: {
        component: "select",
        display: "buttons",
        label: "Whole sketch",
        options: [
          { value: "last", label: "At the end" },
          { value: "first", label: "First" },
          { value: "never", label: "Never" },
        ],
      },
      end: {
        component: "select",
        display: "buttons",
        label: "Loop end",
        options: [
          { value: "cut", label: "Cut" },
          { value: "back", label: "Same as the rest" },
        ],
      },
      arc: {
        component: "slider",
        label: "Pull back on the way",
        min: 0,
        max: 1,
        step: 0.05,
        visibleWhen: { field: "between", in: ["glide"] },
      },
      inside: {
        component: "checkbox",
        label: "Keep close-ups inside the sketch",
      },
      easeMove: {
        component: "easing",
        label: "Easing between close-ups",
        visibleWhen: { field: "between", in: ["glide", "slide", "fade"] },
      },
      easeReveal: {
        component: "easing",
        label: "Easing to the whole sketch",
        visibleWhen: { field: "reveal", in: ["glide", "slide", "fade"] },
      },
    },
  },
  timing: {
    component: "nested-object",
    label: "Timing, in shares of the loop",
    fields: {
      closeUp: {
        component: "slider",
        label: "Each close-up",
        min: 0.1,
        max: 5,
        step: 0.05,
      },
      move: {
        component: "slider",
        label: "Each move",
        min: 0,
        max: 5,
        step: 0.05,
      },
      whole: {
        component: "slider",
        label: "Whole sketch",
        min: 0,
        max: 8,
        step: 0.05,
      },
    },
  },
  drift: {
    component: "nested-object",
    label: "Slow zoom while held, in %",
    fields: {
      closeUp: {
        component: "slider",
        label: "Close-ups",
        min: -15,
        max: 15,
        step: 0.5,
      },
      whole: {
        component: "slider",
        label: "Whole sketch",
        min: -15,
        max: 15,
        step: 0.5,
      },
    },
  },
  frame: {
    component: "nested-object",
    label: "Around the sketch",
    fields: {
      size: {
        component: "slider",
        label: "Size once whole",
        min: 0.3,
        max: 1,
        step: 0.01,
      },
      around: {
        component: "select",
        display: "buttons",
        label: "Around",
        options: [
          { value: "tone", label: "Its tone" },
          { value: "edges", label: "Its edges" },
          { value: "soft", label: "Its blur" },
          { value: "background", label: "Background" },
        ],
      },
      background: {
        component: "background",
        label: "Background",
        visibleWhen: { field: "around", in: ["background"] },
      },
      border: {
        component: "slider",
        label: "Border",
        min: 0,
        max: 0.1,
        step: 0.005,
      },
      borderColor: {
        component: "color",
        label: "Border color",
      },
    },
  },
  own: {
    component: "nested-object",
    label: "The sketch's own settings",
    fields: {
      settings: {
        component: "sketch-settings",
        of: "../subject",
      },
    },
  },
};
