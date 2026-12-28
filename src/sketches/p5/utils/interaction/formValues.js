// ── Default form values for the shared interaction block ──────────────────
// The values alone, apart from the ~800 lines of panel configuration in
// defaults.js (which re-exports them): an embed fills a shared link's
// interaction block from here without loading a form it never shows.

export const interactionFormValues = {
  enabled: true,

  mouse: {
    enabled: false,
    smoothing: 0,
    offset: {
      x: 0,
      y: 0,
    },
  },

  touch: {
    enabled: false,
    maxTouches: 5,
  },

  vision: {
    enabled: false,
    // What inference runs on. mode "webcam" uses the camera (deviceId picks
    // one of several attached cameras); mode "video" / "image" runs the same
    // trackers on a video or image asset instead — no webcam involved.
    source: {
      mode: "webcam",
      deviceId: "",
      width: 320,
      height: 240,
      flip: true,
      showPreview: false,
    },
    hands: {
      enabled: false,
      maxHands: 2,
      landmarks: {
        fingertips: true,
        palm: false,
      },
      confidence: 0.5,
      drawOverlay: false,
    },
    fingers: {
      enabled: false,
      maxHands: 2,
      thumb: true,
      index: true,
      middle: true,
      ring: true,
      pinky: true,
    },
    face: {
      enabled: false,
      maxFaces: 1,
      confidence: 0.5,
      drawOverlay: false,
    },
    faceMesh: {
      enabled: false,
      maxFaces: 1,
      confidence: 0.5,
      // The 468-point mesh always tracks; blendshapes add the expression
      // scores (mouth open, blink, smile, brow) as bindable face.* scalars.
      blendshapes: true,
      drawOverlay: false,
    },
    body: {
      enabled: false,
      maxPoses: 1,
      model: "lite",
      landmarks: {
        wrists: true,
        elbows: false,
        shoulders: false,
        hips: false,
      },
      confidence: 0.3,
      drawOverlay: false,
    },
    performance: {
      useWorker: true,
      inferenceInterval: 20,
      idleInterval: 280,
      idleAfter: 3000,
    },
  },

  orbit: {
    enabled: true,
    count: 1,
    margin: 150,
    speed: 1,
    sinAngleMultiplier: 2,
    cosAngleMultiplier: 1,
    sinProgressionMultiplier: 1,
    cosProgressionMultiplier: 4,
  },

  perlinNoise: {
    enabled: false,
    count: 3,
    speed: 0.005,
    margin: 50,
    seed: 0,
  },

  gyroscope: {
    enabled: false,
    // What the pointer follows (see gyroMath.js): the tilt angles, the
    // gravity vector they imply (a marble), the linear acceleration (a shake)
    // or the rotation rate integrated (a joystick). `range` is in the mode's
    // own unit — the excursion that reaches the canvas edge.
    source: {
      mode: "tilt",
      range: 30,
    },
    // Which pose reads as the centre: the pose the phone is held in when the
    // source is enabled, flat on a table, or the custom angles below.
    calibration: "auto",
    // Custom neutral pose, degrees: x = roll (gamma), y = pitch (beta). 40°
    // is a phone held in the hand at reading height.
    neutral: {
      x: 0,
      y: 40,
    },
    // Per-axis flip. Off, the pointer rolls toward the low edge like a marble
    // (raise the top edge → pointer down); `y` on gives the "aim" feel.
    invert: {
      x: false,
      y: false,
    },
    smoothing: 0.5,
    // Re-express the device axes in the viewport's frame when the phone is
    // held in landscape.
    screenRotation: true,
    offset: {
      x: 0,
      y: 0,
    },
  },

  midi: {
    enabled: false,
    // "" listens to every MIDI input; a specific input id restricts it to one.
    deviceId: "",
    maxNotes: 10,
  },

  audio: {
    enabled: false,
    // "" uses the browser's default microphone; a deviceId picks one of
    // several attached audio inputs.
    deviceId: "",
    count: 1,
    smoothing: 0.8,
    fftSize: 1024,
    margin: 50,
    engine: "dsp",
    features: {
      bands: false,
      spectral: false,
      kick: false,
      onset: false,
      pitch: false,
      voice: false,
    },
    kick: {
      sensitivity: 1.4,
      refractoryMs: 100,
    },
    onset: {
      sensitivity: 1.5,
      refractoryMs: 60,
    },
    pitch: {
      minHz: 60,
      maxHz: 1500,
      everyNFrames: 2,
    },
  },

  joypad: {
    enabled: false,
    // "" reads any connected gamepad; a specific gamepad id restricts it.
    deviceId: "",
    count: 1,
    deadzone: 0.1,
  },

  visualization: {
    enabled: true,
    showImages: false,
    showLines: true,
    showPointers: true,
    showLegend: true,
    linesStroke: [200, 200, 200],
    linesStrokeWeight: 1,
  },
};

// A clone of `interactionFormValues` with the top-level and orbit `enabled`
// flags forced off — the shape every panel control expects, but with nothing
// live: no interaction handler boot, no orbit virtual pointer. Seeding a
// sketch's `interaction` block with the raw defaults (enabled: true,
// orbit.enabled: true) would make it look and behave interactive before any
// binding actually needs it. Shared by the server-side seed (getSketchOptions
// .getSketchMeta, for sketches that ship default bindings) and the client
// seed (BindingAffordance, the first time a binding picks a live input
// source) so both start from the identical inert shape.
export function inertInteractionFormValues() {
  const values = structuredClone(interactionFormValues);

  values.enabled = false;
  values.orbit.enabled = false;

  return values;
}
