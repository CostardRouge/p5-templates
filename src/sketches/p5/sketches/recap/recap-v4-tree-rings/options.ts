import { group, sharedFormConfiguration, sharedFormValues, slider, yearFormConfiguration } from "../_form";

export const formValues = {
  year: 2026,
  trunk: {
    heart: {
      x: 0,
      y: -0.1,
    },
    size: 1.6,
    hole: 0.02,
    lean: 0.16,
    leanTo: 105,
    hearts: 3,
    apart: 0.02,
    turn: 205,
    turns: 0,
  },
  bark: {
    rough: 0.33,
    detail: 1.4,
    sway: 1.49,
    seed: 39,
  },
  knots: {
    count: 5,
    size: 0.13,
    strength: 1.1,
    seed: 24,
  },
  cracks: {
    count: 0,
    width: 0,
    depth: 0.42,
  },
  ...sharedFormValues,
  colors: {
    ...sharedFormValues.colors,
    repeat: 1,
  },
};

export const formConfiguration: Record<string, any> = {
  year: yearFormConfiguration,
  trunk: group("Trunk", {
    heart: {
      component: "vector2d",
      label: "Where the heart is",
      min: -0.6,
      max: 0.6,
      step: 0.01,
      yDown: true,
    },
    size: slider("Size", 0.15, 1.6, 0.01),
    hole: slider("Hollow", 0, 0.7, 0.01),
    lean: slider("Lean (wider on one side)", 0, 0.7, 0.01),
    leanTo: slider("Leans to (degrees)", 0, 360, 1),
    hearts: slider("Hearts grown into one", 1, 4, 1),
    apart: slider("Hearts apart", 0.02, 0.45, 0.01),
    turn: slider("Hearts turned (degrees)", 0, 360, 1),
    turns: slider("Hearts go round (turns per loop)", -2, 2, 1),
  }),
  bark: group("Growth", {
    rough: slider("Irregular", 0, 1, 0.01),
    detail: slider("Detail", 0.3, 3, 0.05),
    sway: slider("Sway over the loop", 0, 1.5, 0.01),
    seed: slider("Another trunk", 0, 50, 1),
  }),
  knots: group("Knots", {
    count: slider("How many", 0, 6, 1),
    size: slider("Size", 0.02, 0.2, 0.005),
    strength: slider("Strength", 0, 3, 0.05),
    seed: slider("Another place", 0, 50, 1),
  }),
  cracks: group("Cracks", {
    count: slider("How many", 0, 9, 1),
    width: slider("Width", 0, 0.2, 0.005),
    depth: slider("Depth", 0.05, 1, 0.01),
  }),
  ...sharedFormConfiguration,
};
