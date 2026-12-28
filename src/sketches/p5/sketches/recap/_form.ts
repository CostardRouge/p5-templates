// The blocks the thread sketches (recap-v3 to v6) share. Data only: an
// options.ts never reaches the p5 runtime (docs/memory/sketches.md).

type Fields = Record<string, any>;

const slider = (label: string, min: number, max: number, step: number) => ({
  component: "slider",
  label,
  min,
  max,
  step,
});

const select = (label: string, options: Record<string, string>) => ({
  component: "select",
  label,
  options: Object.entries(options).map(([value, text]) => ({
    value,
    label: text,
  })),
});

const group = (label: string, fields: Fields) => ({
  component: "nested-object",
  label,
  fields,
});

export { group, select, slider };

export const sharedFormValues = {
  order: {
    by: "date",
    reverse: false,
  },
  weight: {
    by: "same",
    amount: 1,
  },
  lens: {
    amount: 3,
    width: 7,
    position: 0.1,
    turns: 1,
  },
  focus: {
    by: "none",
    family: "iridescent",
    month: 6,
    dim: 0.85,
    widen: 2,
  },
  colors: {
    source: "palette",
    count: 3,
    blend: 0.8,
    vivid: 1.4,
    repeat: 0.5,
    offset: 1,
    flow: 1,
  },
  material: {
    relief: 0.65,
    gloss: 0.6,
    gap: 0,
    light: 115,
    lightTurns: 0,
  },
  motion: {
    mode: "loop",
    share: 0.6,
    easing: "easeInOutSine",
    fill: false,
  },
  background: [0, 0, 0] as number[],
  quality: {
    samples: 2,
  },
};

export const yearFormConfiguration = slider("Year", 2025, 2035, 1);

export const sharedFormConfiguration: Fields = {
  order: group("Order", {
    by: select("One after the other", {
      date: "By date",
      hue: "By hue",
      light: "Dark to light",
      family: "By family",
    }),
    reverse: {
      component: "checkbox",
      label: "Backwards",
    },
  }),
  weight: group("Width of each sketch", {
    by: select("Wide when", {
      same: "All the same",
      quiet: "It came after a long silence",
      busy: "Few others came around it",
      vivid: "Its colors are vivid",
      light: "It is light",
    }),
    amount: slider("How much it counts", 0, 1, 0.01),
  }),
  lens: group("Lens through the year", {
    amount: slider("Magnification", 0, 16, 0.1),
    width: slider("Reach (sketches)", 1, 40, 0.5),
    position: slider("Position in the year", 0, 1, 0.005),
    turns: slider("Trips through the year per loop", -2, 2, 1),
  }),
  focus: group("Bring some forward", {
    by: select("Which ones", {
      none: "None",
      family: "One family",
      month: "One month",
      favorites: "The favorites",
    }),
    family: {
      component: "text",
      label: "Family",
    },
    month: slider("Month", 1, 12, 1),
    dim: slider("Dim the others", 0, 1, 0.01),
    widen: slider("Widen them", 1, 8, 0.1),
  }),
  colors: group("Colors", {
    source: select("Taken from", {
      palette: "The colors of the sketch",
      slice: "A real slice of its picture",
    }),
    count: slider("Colors per sketch", 1, 6, 1),
    blend: slider("Blend (hard to soft)", 0, 1, 0.01),
    vivid: slider("Vividness", 0, 2.5, 0.01),
    repeat: slider("Repeats along a thread", 0.5, 8, 0.5),
    offset: slider("Scatter from thread to thread", 0, 1, 0.01),
    flow: slider("Flow (whole turns per loop)", -4, 4, 1),
  }),
  material: group("Material", {
    relief: slider("Relief (flat to round)", 0, 1, 0.01),
    gloss: slider("Gloss", 0, 1.5, 0.01),
    gap: slider("Gap", 0, 0.9, 0.01),
    light: slider("Light from (degrees)", 0, 360, 1),
    lightTurns: slider("Light goes round (turns per loop)", -3, 3, 1),
  }),
  motion: group("Motion", {
    mode: select("Over the loop", {
      loop: "The whole year, always there",
      grow: "The year grows, sketch by sketch",
    }),
    share: slider("Share of the loop spent growing", 0.2, 0.85, 0.01),
    easing: {
      component: "easing",
      label: "Growth easing",
    },
    fill: {
      component: "checkbox",
      label: "Those there take all the room",
    },
  }),
  background: {
    component: "background",
    label: "Background",
  },
  quality: group("Quality", {
    samples: slider("Smoothing (samples a side)", 1, 3, 1),
  }),
};
