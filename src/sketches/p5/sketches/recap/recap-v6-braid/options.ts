import { group, select, sharedFormConfiguration, sharedFormValues, slider, yearFormConfiguration } from "../_form";

export const formValues = {
  year: 2026,
  rope: {
    form: "rope",
    thickness: 0.66,
    spread: 0.42,
    crossings: 0.85,
    travel: 1,
    tilt: 14,
    center: {
      x: 0,
      y: 0,
    },
  },
  strands: {
    count: 3,
    deal: "dealt",
    twist: 0.7,
    wraps: 1,
    swell: 0.12,
    pull: 0,
    shade: 0.75,
  },
  ends: {
    fray: 0,
    radius: 0.32,
  },
  ...sharedFormValues,
  lens: {
    ...sharedFormValues.lens,
    amount: 0,
  },
  motion: {
    ...sharedFormValues.motion,
    fill: true,
  },
};

export const formConfiguration: Record<string, any> = {
  year: yearFormConfiguration,
  rope: group("Rope", {
    form: select("Form", {
      rope: "A rope across the frame",
      wreath: "A wreath, closed on itself",
    }),
    thickness: slider("Thickness", 0.1, 1.6, 0.01),
    spread: slider("How far the strands swing", 0, 1.2, 0.01),
    crossings: slider("Crossings", 0, 4, 0.05),
    travel: slider("Turns per loop", -3, 3, 1),
    tilt: slider("Tilt (degrees)", -90, 90, 1),
    center: {
      component: "vector2d",
      label: "Center",
      min: -0.5,
      max: 0.5,
      step: 0.01,
      yDown: true,
    },
  }),
  strands: group("Strands", {
    count: slider("How many", 1, 6, 1),
    deal: select("Sketches dealt out", {
      dealt: "One by one to each strand",
      runs: "A stretch of the year each",
    }),
    twist: slider("Twist", -3, 3, 0.05),
    wraps: slider("Threads shown (half, all, twice)", 1, 4, 1),
    swell: slider("Swell", 0, 0.5, 0.01),
    pull: slider("Pulled tight where they cross", 0, 0.7, 0.01),
    shade: slider("Shadow between them", 0, 1, 0.01),
  }),
  ends: group("Rope end and wreath", {
    fray: slider("Comes undone at the top (rope)", 0, 1, 0.01),
    radius: slider("Radius (wreath)", 0.12, 0.6, 0.01),
  }),
  ...sharedFormConfiguration,
};
