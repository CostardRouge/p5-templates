import {
  materialFormValues,
  materialFormConfiguration,
  backgroundFormValues,
  backgroundFormConfiguration,
  renderingFormValues,
  renderingFormConfiguration,
} from "../_form.js";

// A flat field of peaks and the fold that bends its far end up over the
// horizon. The defaults are the maintainer's (2026-12-24): the camera low
// among tall cones, no streets, no ground, no pillar, and a late, far fold
// that hangs the distant rows overhead as a dome. The other picture this form
// holds is a town seen from above folding into a star: streets, ground and
// pillar on, the camera high, and a reach of a few camera heights — which is
// what brings the far field back as large above the seam as the near field is
// below it. Plus the material,
// the background and the rendering blocks every iridescent sketch shares.
export const formValues = {
  fold: {
    amount: 0.56,
    angle: 170,
    start: 0,
    reach: 5950,
    curve: 3.35,
    animated: true,
    cycles: 1,
    hold: 0.8,
    easing: "easeInOutCubic",
  },
  lens: {
    fov: 55,
    fovFolded: 100,
    dolly: 1,
  },
  camera: {
    height: 190,
    distance: 910,
    tilt: -13,
    tiltFolded: 11,
    yawSway: 36,
    rollSway: 39,
    swayCycles: 2,
  },
  travel: {
    streetsPerLoop: -8,
  },
  field: {
    blocksAcross: 40,
    blocksAlong: 18,
    blockCells: 5,
    streetCells: 0,
    spacing: 140,
    crown: 0.5,
    behind: 1440,
  },
  peaks: {
    spikeLengthMax: 800,
    spikeLengthMin: 137,
    depthEasing: "easeOutQuad",
    point: {
      strokeWeightMin: 0.5,
      strokeWeightMax: 62,
      strokeWeightEasing: "easeOutQuad",
    },
  },
  hero: {
    enabled: false,
    height: 75,
    thickness: 0.85,
  },
  surface: {
    noiseScale: 9.4,
    contrast: 3.05,
    contrastEasing: "easeInOutQuad",
    noiseOffset: 0,
    animated: true,
    drift: 0.5,
  },
  ground: {
    enabled: false,
  },
  noise: {
    seed: 4259,
    detail: 4,
    falloff: 0.45,
  },
  material: {
    ...materialFormValues,
    fog: {
      amount: 1,
      start: 3500,
      end: 6500,
    },
  },
  background: backgroundFormValues,
  rendering: renderingFormValues,
};

export const formConfiguration: Record<string, any> = {
  fold: {
    component: "nested-object",
    label: "Fold (the far field bends up)",
    fields: {
      amount: {
        label: "Fold amount",
        component: "slider",
        min: 0,
        max: 1,
        step: 0.01,
      },
      angle: {
        label: "Angle at full fold (°, at the reach and beyond)",
        component: "slider",
        min: 0,
        max: 170,
        step: 1,
      },
      start: {
        label: "Fold starts at (px from the camera)",
        component: "slider",
        min: 0,
        max: 3000,
        step: 10,
      },
      reach: {
        label: "Fold completes at (px from the camera)",
        component: "slider",
        min: 500,
        max: 12000,
        step: 50,
      },
      curve: {
        label: "Curve (1 = an even bend, more = a wall far away)",
        component: "slider",
        min: 0.5,
        max: 4,
        step: 0.05,
      },
      animated: {
        label: "Fold and unfold over the loop?",
        component: "checkbox",
      },
      cycles: {
        label: "Folds per loop",
        component: "slider",
        min: 1,
        max: 4,
        step: 1,
      },
      hold: {
        label: "Rest at each end (share of a fold)",
        component: "slider",
        min: 0,
        max: 0.8,
        step: 0.01,
      },
      easing: {
        component: "easing",
        label: "Fold easing",
      },
    },
  },
  lens: {
    component: "nested-object",
    label: "Lens",
    fields: {
      fov: {
        label: "Field of view, flat (°)",
        component: "slider",
        min: 20,
        max: 150,
        step: 1,
      },
      fovFolded: {
        label: "Field of view, folded (°)",
        component: "slider",
        min: 20,
        max: 160,
        step: 1,
      },
      dolly: {
        label: "Dolly zoom (1 = the pillar keeps its size)",
        component: "slider",
        min: 0,
        max: 1,
        step: 0.01,
      },
    },
  },
  camera: {
    component: "nested-object",
    label: "Camera",
    fields: {
      height: {
        label: "Height above the ground",
        component: "slider",
        min: 60,
        max: 2000,
        step: 10,
      },
      distance: {
        label: "Distance behind the pillar",
        component: "slider",
        min: 100,
        max: 3000,
        step: 10,
      },
      tilt: {
        label: "Tilt down, flat (°)",
        component: "slider",
        min: -30,
        max: 80,
        step: 1,
      },
      tiltFolded: {
        label: "Tilt down, folded (°)",
        component: "slider",
        min: -30,
        max: 80,
        step: 1,
      },
      yawSway: {
        label: "Sway left ↔ right (°)",
        component: "slider",
        min: 0,
        max: 60,
        step: 1,
      },
      rollSway: {
        label: "Roll (°)",
        component: "slider",
        min: 0,
        max: 90,
        step: 1,
      },
      swayCycles: {
        label: "Sways per loop",
        component: "slider",
        min: 0,
        max: 4,
        step: 1,
      },
    },
  },
  travel: {
    component: "nested-object",
    label: "Travel",
    fields: {
      streetsPerLoop: {
        label: "Blocks passed per loop",
        component: "slider",
        min: -8,
        max: 8,
        step: 1,
      },
    },
  },
  field: {
    component: "nested-object",
    label: "Field (blocks and streets)",
    fields: {
      blocksAcross: {
        label: "Blocks across (even: a street runs down the middle)",
        component: "slider",
        min: 2,
        max: 40,
        step: 2,
      },
      blocksAlong: {
        label: "Blocks along",
        component: "slider",
        min: 2,
        max: 40,
        step: 1,
      },
      blockCells: {
        label: "Spikes per block side",
        component: "slider",
        min: 1,
        max: 8,
        step: 1,
      },
      streetCells: {
        label: "Street width (in spikes left out)",
        component: "slider",
        min: 0,
        max: 6,
        step: 1,
      },
      spacing: {
        label: "Spacing between spikes",
        component: "slider",
        min: 30,
        max: 300,
        step: 1,
      },
      crown: {
        label: "Crown (taller at the heart of a block)",
        component: "slider",
        min: 0,
        max: 1,
        step: 0.01,
      },
      behind: {
        label: "Field behind the pillar",
        component: "slider",
        min: 0,
        max: 4000,
        step: 10,
      },
    },
  },
  peaks: {
    component: "nested-object",
    label: "Peaks / Spikes",
    fields: {
      spikeLengthMax: {
        label: "Max spike length",
        component: "slider",
        min: 0,
        max: 800,
        step: 1,
      },
      spikeLengthMin: {
        label: "Min spike length",
        component: "slider",
        min: 0,
        max: 400,
        step: 1,
      },
      depthEasing: {
        component: "easing",
        label: "Depth easing (the spike's taper along its length)",
      },
      point: {
        component: "nested-object",
        label: "Thickness",
        fields: {
          strokeWeightMin: {
            label: "Thickness at the tip",
            component: "slider",
            min: 0.5,
            max: 300,
            step: 0.5,
          },
          strokeWeightMax: {
            label: "Thickness at the base",
            component: "slider",
            min: 0.5,
            max: 300,
            step: 0.5,
          },
          strokeWeightEasing: {
            component: "easing",
            label: "Thickness easing",
          },
        },
      },
    },
  },
  hero: {
    component: "nested-object",
    label: "Pillar (the one spike the camera follows)",
    fields: {
      enabled: {
        label: "Draw the pillar?",
        component: "checkbox",
      },
      height: {
        label: "Height",
        component: "slider",
        min: 50,
        max: 1500,
        step: 5,
      },
      thickness: {
        label: "Thickness (× a spike's)",
        component: "slider",
        min: 0.5,
        max: 6,
        step: 0.05,
      },
    },
  },
  surface: {
    component: "nested-object",
    label: "Terrain (which spikes are tall)",
    fields: {
      noiseScale: {
        label: "Noise scale",
        component: "slider",
        min: 0.1,
        max: 12,
        step: 0.1,
      },
      contrast: {
        label: "Contrast (height variation)",
        component: "slider",
        min: 0.1,
        max: 5,
        step: 0.01,
      },
      contrastEasing: {
        component: "easing",
        label: "Contrast easing",
      },
      noiseOffset: {
        label: "Noise offset (shift pattern)",
        component: "slider",
        min: 0,
        max: 200,
        step: 0.1,
      },
      animated: {
        label: "Animated?",
        component: "checkbox",
      },
      drift: {
        label: "Drift (how far the terrain circles per loop)",
        component: "slider",
        min: 0,
        max: 3,
        step: 0.01,
      },
    },
  },
  ground: {
    component: "nested-object",
    label: "Ground",
    fields: {
      enabled: {
        label: "Draw the ground?",
        component: "checkbox",
      },
    },
  },
  noise: {
    component: "nested-object",
    label: "Noise",
    fields: {
      seed: {
        label: "Seed",
        component: "slider",
        min: 0,
        max: 9999,
        step: 1,
      },
      detail: {
        label: "Detail (octaves)",
        component: "slider",
        min: 1,
        max: 8,
        step: 1,
      },
      falloff: {
        label: "Falloff",
        component: "slider",
        min: 0,
        max: 1,
        step: 0.01,
      },
    },
  },
  material: materialFormConfiguration({
    structureLabel: "Terrain height → colour",
    fogRange: {
      max: 16000,
      step: 50,
    },
  }),
  background: backgroundFormConfiguration,
  rendering: renderingFormConfiguration,
};
