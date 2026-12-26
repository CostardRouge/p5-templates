import { fontNames } from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/constants/field-config";
import { group, select, sharedFormConfiguration, sharedFormValues, slider, yearFormConfiguration } from "../_form";

export const formValues = {
  year: 2026,
  shape: {
    angle: -36,
    curve: 0.085,
    waves: 0.8,
    drape: 1.95,
    travel: -2,
    fan: 0.31,
  },
  word: {
    text: "",
    font: "peix",
    size: 0.4,
    does: "turn",
    turn: 90,
    lift: 0.07,
    softness: 0.01,
    offset: {
      x: 0.15,
      y: -0.04,
    },
  },
  glass: {
    ribs: 0,
    bend: -0.29,
  },
  ...sharedFormValues,
  motion: {
    ...sharedFormValues.motion,
    fill: true,
  },
};

export const formConfiguration: Record<string, any> = {
  year: yearFormConfiguration,
  shape: group("Lines", {
    angle: slider("Angle (degrees)", -90, 90, 1),
    curve: slider("Curve", 0, 0.4, 0.005),
    waves: slider("Waves along a line", 0.2, 4, 0.05),
    drape: slider("Drape", 0, 3, 0.05),
    travel: slider("Waves passing per loop", -3, 3, 1),
    fan: slider("Fan (all from one point)", 0, 1, 0.01),
  }),
  word: group("Word in the lines", {
    text: {
      component: "text",
      label: "Word (empty for none, / for a new line)",
    },
    font: select("Font", Object.fromEntries(fontNames.map((name) => [name, name]))),
    does: select("What it does", {
      turn: "Turns the lines inside it",
      lift: "Lifts the lines over it",
    }),
    turn: slider("Turned by (degrees)", -90, 90, 1),
    size: slider("Height", 0.05, 1, 0.01),
    lift: slider("Lift", -0.3, 0.3, 0.005),
    softness: slider("Softness", 0.005, 0.2, 0.005),
    offset: {
      component: "vector2d",
      label: "Position",
      min: -0.5,
      max: 0.5,
      step: 0.01,
      yDown: true,
    },
  }),
  glass: group("Ribbed glass", {
    ribs: slider("Ribs (0 for none)", 0, 40, 1),
    bend: slider("Bend", -0.5, 0.5, 0.01),
  }),
  ...sharedFormConfiguration,
};
