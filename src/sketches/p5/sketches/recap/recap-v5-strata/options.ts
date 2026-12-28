import { group, sharedFormConfiguration, sharedFormValues, slider, yearFormConfiguration } from "../_form";

export const formValues = {
  year: 2026,
  land: {
    height: 0.45,
    horizon: 0.46,
    depth: 0.39,
    detail: 2.4,
    change: 0.25,
    ridge: 0.53,
    busy: 0.06,
    haze: 0,
    seed: 24,
  },
  ground: {
    run: 0,
    swell: 0.35,
  },
  faults: {
    count: 0,
    throw: 0.06,
    slant: 0.35,
  },
  ...sharedFormValues,
  colors: {
    ...sharedFormValues.colors,
    repeat: 0.5,
  },
  motion: {
    ...sharedFormValues.motion,
    fill: true,
  },
};

export const formConfiguration: Record<string, any> = {
  year: yearFormConfiguration,
  land: group("Land", {
    height: slider("Height", 0, 0.6, 0.01),
    horizon: slider("Horizon (from the top)", 0, 0.8, 0.01),
    depth: slider("Depth (far layers thinner)", 0, 1, 0.01),
    detail: slider("Hills across", 0.3, 8, 0.1),
    change: slider("Change from layer to layer", 0, 1, 0.01),
    ridge: slider("Rolling to sharp", 0, 1, 0.01),
    busy: slider("Full days rise higher", 0, 1, 0.01),
    haze: slider("Haze over the far ones", 0, 1, 0.01),
    seed: slider("Another land", 0, 50, 1),
  }),
  ground: group("Movement", {
    run: slider("Fly through the year (times per loop)", -2, 2, 1),
    swell: slider("Swell", 0, 1.5, 0.01),
  }),
  faults: group("Faults", {
    count: slider("How many", 0, 12, 1),
    throw: slider("Slip", 0, 0.3, 0.005),
    slant: slider("Slant", -1.5, 1.5, 0.01),
  }),
  ...sharedFormConfiguration,
};
