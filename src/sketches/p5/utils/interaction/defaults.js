// ── Default form values for the shared interaction block ──────────────────
// Import into any sketch's options.ts and spread/override as needed:
//   import { interactionFormValues, interactionFormConfiguration }
//     from "@/p5/utils/interaction/defaults.js";
export { inertInteractionFormValues, interactionFormValues } from "./formValues.js";

// ── Form configuration fragment ────────────────────────────────────────────
// Use as:  formConfiguration = { interaction: interactionFormConfiguration, ... }

export const interactionFormConfiguration = {
  component: "nested-object",
  label: "Interaction",
  fields: {
    enabled: {
      component: "checkbox",
      label: "Enabled",
    },

    mouse: {
      component: "nested-object",
      label: "Mouse",
      fields: {
        enabled: {
          component: "checkbox",
          label: "Enabled",
        },
        smoothing: {
          component: "slider",
          label: "Smoothing",
          min: 0,
          max: 0.99,
          step: 0.01,
        },
        offset: {
          component: "vector2d",
          label: "Offset",
          min: -500,
          max: 500,
          step: 1,
          yDown: true,
        },
      },
    },

    touch: {
      component: "nested-object",
      label: "Touch",
      fields: {
        enabled: {
          component: "checkbox",
          label: "Enabled",
        },
        maxTouches: {
          component: "slider",
          label: "Max touches",
          min: 1,
          max: 10,
          step: 1,
        },
      },
    },

    vision: {
      component: "nested-object",
      label: "Vision (Camera)",
      fields: {
        enabled: {
          component: "checkbox",
          label: "Enabled",
        },

        source: {
          component: "conditional-group",
          label: "Source",
          conditionalOn: "mode",
          hideNone: true,
          typeSelector: {
            label: "Source",
            options: [
              {
                label: "Webcam",
                value: "webcam",
              },
              {
                label: "Video asset",
                value: "video",
              },
              {
                label: "Image asset",
                value: "image",
              },
            ],
          },
          configs: {
            webcam: {
              deviceId: {
                component: "webcam-device-select",
                label: "Camera",
              },
              width: {
                component: "select",
                label: "Width",
                asNumber: true,
                options: [
                  {
                    label: "320",
                    value: "320",
                  },
                  {
                    label: "640",
                    value: "640",
                  },
                  {
                    label: "1280",
                    value: "1280",
                  },
                ],
              },
              height: {
                component: "select",
                label: "Height",
                asNumber: true,
                options: [
                  {
                    label: "240",
                    value: "240",
                  },
                  {
                    label: "480",
                    value: "480",
                  },
                  {
                    label: "720",
                    value: "720",
                  },
                ],
              },
              flip: {
                component: "checkbox",
                label: "Flip (mirror)",
                default: true,
              },
              showPreview: {
                component: "checkbox",
                label: "Show preview",
              },
            },
            video: {
              videos: {
                component: "asset-stack",
                kind: "videos",
                label: "Video (first one drives inference)",
              },
              flip: {
                component: "checkbox",
                label: "Flip (mirror)",
              },
              showPreview: {
                component: "checkbox",
                label: "Show preview",
              },
            },
            image: {
              image: {
                component: "image",
                label: "Image",
              },
              flip: {
                component: "checkbox",
                label: "Flip (mirror)",
              },
              showPreview: {
                component: "checkbox",
                label: "Show preview",
              },
            },
          },
        },

        hands: {
          component: "nested-object",
          label: "Hands",
          fields: {
            enabled: {
              component: "checkbox",
              label: "Enabled",
            },
            maxHands: {
              component: "slider",
              label: "Max hands",
              min: 1,
              max: 2,
              step: 1,
            },
            landmarks: {
              component: "nested-object",
              label: "Landmarks",
              fields: {
                fingertips: {
                  component: "checkbox",
                  label: "Fingertips (×5 per hand)",
                },
                palm: {
                  component: "checkbox",
                  label: "Palm center",
                },
              },
            },
            confidence: {
              component: "slider",
              label: "Min confidence",
              min: 0.1,
              max: 0.9,
              step: 0.05,
            },
            drawOverlay: {
              component: "checkbox",
              label: "Draw skeleton",
            },
          },
        },

        fingers: {
          component: "nested-object",
          label: "Fingers (per-finger joint chains)",
          fields: {
            enabled: {
              component: "checkbox",
              label: "Enabled",
            },
            maxHands: {
              component: "slider",
              label: "Max hands",
              min: 1,
              max: 2,
              step: 1,
            },
            thumb: {
              component: "checkbox",
              label: "Thumb",
            },
            index: {
              component: "checkbox",
              label: "Index",
            },
            middle: {
              component: "checkbox",
              label: "Middle",
            },
            ring: {
              component: "checkbox",
              label: "Ring",
            },
            pinky: {
              component: "checkbox",
              label: "Pinky",
            },
          },
        },

        face: {
          component: "nested-object",
          label: "Face",
          fields: {
            enabled: {
              component: "checkbox",
              label: "Enabled",
            },
            maxFaces: {
              component: "slider",
              label: "Max faces",
              min: 1,
              max: 4,
              step: 1,
            },
            confidence: {
              component: "slider",
              label: "Min confidence",
              min: 0.1,
              max: 0.9,
              step: 0.05,
            },
            drawOverlay: {
              component: "checkbox",
              label: "Draw bounding box",
            },
          },
        },

        faceMesh: {
          component: "nested-object",
          label: "Face mesh",
          fields: {
            enabled: {
              component: "checkbox",
              label: "Enabled",
            },
            maxFaces: {
              component: "slider",
              label: "Max faces",
              min: 1,
              max: 4,
              step: 1,
            },
            confidence: {
              component: "slider",
              label: "Min confidence",
              min: 0.1,
              max: 0.9,
              step: 0.05,
            },
            blendshapes: {
              component: "checkbox",
              label: "Expression blendshapes",
            },
            drawOverlay: {
              component: "checkbox",
              label: "Draw mesh",
            },
          },
        },

        body: {
          component: "nested-object",
          label: "Body",
          fields: {
            enabled: {
              component: "checkbox",
              label: "Enabled",
            },
            maxPoses: {
              component: "slider",
              label: "Max poses",
              min: 1,
              max: 2,
              step: 1,
            },
            model: {
              component: "select",
              label: "Model",
              options: [
                {
                  label: "Lite (fast)",
                  value: "lite",
                },
                {
                  label: "Heavy (accurate)",
                  value: "heavy",
                },
              ],
            },
            landmarks: {
              component: "nested-object",
              label: "Landmarks",
              fields: {
                wrists: {
                  component: "checkbox",
                  label: "Wrists",
                },
                elbows: {
                  component: "checkbox",
                  label: "Elbows",
                },
                shoulders: {
                  component: "checkbox",
                  label: "Shoulders",
                },
                hips: {
                  component: "checkbox",
                  label: "Hips",
                },
              },
            },
            confidence: {
              component: "slider",
              label: "Min confidence",
              min: 0.1,
              max: 0.9,
              step: 0.05,
            },
            drawOverlay: {
              component: "checkbox",
              label: "Draw skeleton",
            },
          },
        },

        performance: {
          component: "nested-object",
          label: "Performance",
          fields: {
            useWorker: {
              component: "checkbox",
              label: "Run inference in a worker",
            },
            inferenceInterval: {
              component: "slider",
              label: "Inference interval (ms)",
              min: 10,
              max: 200,
              step: 5,
            },
            idleInterval: {
              component: "slider",
              label: "Idle interval (ms)",
              min: 50,
              max: 1000,
              step: 10,
            },
            idleAfter: {
              component: "slider",
              label: "Idle after (ms)",
              min: 500,
              max: 10000,
              step: 100,
            },
          },
        },
      },
    },

    orbit: {
      component: "nested-object",
      label: "Orbit (virtual)",
      fields: {
        enabled: {
          component: "checkbox",
          label: "Enabled",
        },
        count: {
          component: "slider",
          label: "Count",
          min: 0,
          max: 24,
          step: 1,
        },
        margin: {
          component: "slider",
          label: "Margin",
          min: 0,
          max: 500,
          step: 1,
        },
        speed: {
          component: "slider",
          label: "Speed",
          min: 0.1,
          max: 5,
          step: 0.1,
        },
        sinAngleMultiplier: {
          component: "slider",
          label: "Sin angle ×",
          min: 0.1,
          max: 10,
          step: 0.1,
        },
        cosAngleMultiplier: {
          component: "slider",
          label: "Cos angle ×",
          min: 0.1,
          max: 10,
          step: 0.1,
        },
        sinProgressionMultiplier: {
          component: "slider",
          label: "Sin phase ×",
          min: 0.1,
          max: 10,
          step: 0.1,
        },
        cosProgressionMultiplier: {
          component: "slider",
          label: "Cos phase ×",
          min: 0.1,
          max: 10,
          step: 0.1,
        },
      },
    },

    perlinNoise: {
      component: "nested-object",
      label: "Perlin Noise (virtual)",
      fields: {
        enabled: {
          component: "checkbox",
          label: "Enabled",
        },
        count: {
          component: "slider",
          label: "Count",
          min: 1,
          max: 20,
          step: 1,
        },
        speed: {
          component: "slider",
          label: "Speed",
          min: 0.001,
          max: 0.05,
          step: 0.001,
        },
        margin: {
          component: "slider",
          label: "Margin",
          min: 0,
          max: 500,
          step: 1,
        },
        seed: {
          component: "slider",
          label: "Seed",
          min: 0,
          max: 9999,
          step: 1,
        },
      },
    },

    gyroscope: {
      component: "nested-object",
      label: "Gyroscope",
      fields: {
        enabled: {
          component: "checkbox",
          label: "Enabled",
        },
        // Each branch's `default`s mirror GYRO_MODE_DEFAULTS in gyroMath.js —
        // a mode switch rebuilds the object from them.
        source: {
          component: "conditional-group",
          label: "Signal",
          conditionalOn: "mode",
          hideNone: true,
          typeSelector: {
            label: "Mode",
            options: [
              {
                label: "Tilt (angles)",
                value: "tilt",
              },
              {
                label: "Gravity (marble)",
                value: "gravity",
              },
              {
                label: "Acceleration (shake)",
                value: "acceleration",
              },
              {
                label: "Rotation (joystick)",
                value: "rotation",
              },
            ],
          },
          configs: {
            tilt: {
              range: {
                component: "slider",
                label: "Range (° to the edge)",
                min: 5,
                max: 90,
                step: 5,
                default: 30,
              },
            },
            gravity: {
              range: {
                component: "slider",
                label: "Range (g to the edge)",
                min: 0.1,
                max: 1,
                step: 0.05,
                default: 0.5,
              },
            },
            acceleration: {
              range: {
                component: "slider",
                label: "Range (m/s² to the edge)",
                min: 1,
                max: 30,
                step: 1,
                default: 8,
              },
              release: {
                component: "slider",
                label: "Release (0 = instant, 0.99 = hold)",
                min: 0,
                max: 0.99,
                step: 0.01,
                default: 0.9,
              },
            },
            rotation: {
              range: {
                component: "slider",
                label: "Speed (°/s for centre → edge in 1 s)",
                min: 30,
                max: 720,
                step: 10,
                default: 180,
              },
              deadzone: {
                component: "slider",
                label: "Dead zone (°/s)",
                min: 0,
                max: 30,
                step: 1,
                default: 3,
              },
            },
          },
        },
        calibration: {
          component: "select",
          label: "Neutral pose",
          options: [
            {
              label: "Auto (pose when enabled)",
              value: "auto",
            },
            {
              label: "Flat (lying on a table)",
              value: "flat",
            },
            {
              label: "Custom angles",
              value: "custom",
            },
          ],
        },
        neutral: {
          component: "vector2d",
          label: "Custom neutral (° roll, ° pitch)",
          min: -90,
          max: 90,
          step: 1,
          yDown: true,
        },
        invert: {
          component: "nested-object",
          label: "Invert",
          fields: {
            x: {
              component: "checkbox",
              label: "Horizontal (X)",
            },
            y: {
              component: "checkbox",
              label: "Vertical (Y)",
            },
          },
        },
        smoothing: {
          component: "slider",
          label: "Smoothing",
          min: 0,
          max: 0.95,
          step: 0.05,
        },
        screenRotation: {
          component: "checkbox",
          label: "Follow screen rotation (landscape)",
        },
        offset: {
          component: "vector2d",
          label: "Offset",
          min: -500,
          max: 500,
          step: 1,
          yDown: true,
        },
      },
    },

    midi: {
      component: "nested-object",
      label: "MIDI",
      fields: {
        enabled: {
          component: "checkbox",
          label: "Enabled",
        },
        deviceId: {
          component: "midi-input-device-select",
          label: "Input device",
        },
        maxNotes: {
          component: "slider",
          label: "Max simultaneous notes",
          min: 1,
          max: 32,
          step: 1,
        },
      },
    },

    audio: {
      component: "nested-object",
      label: "Audio (Microphone)",
      fields: {
        enabled: {
          component: "checkbox",
          label: "Enabled",
        },
        deviceId: {
          component: "audio-input-device-select",
          label: "Input device",
        },
        count: {
          component: "slider",
          label: "Frequency bands",
          min: 1,
          max: 16,
          step: 1,
        },
        smoothing: {
          component: "slider",
          label: "Smoothing",
          min: 0,
          max: 0.99,
          step: 0.01,
        },
        fftSize: {
          component: "select",
          label: "FFT size",
          asNumber: true,
          options: [
            {
              label: "512",
              value: "512",
            },
            {
              label: "1024",
              value: "1024",
            },
            {
              label: "2048",
              value: "2048",
            },
          ],
        },
        margin: {
          component: "slider",
          label: "Margin",
          min: 0,
          max: 300,
          step: 1,
        },
        engine: {
          component: "select",
          label: "Recognition engine",
          options: [
            {
              label: "DSP (built-in)",
              value: "dsp",
            },
            {
              label: "YAMNet (ML, not yet implemented)",
              value: "ml-yamnet",
            },
            {
              label: "Custom TF.js model (not yet implemented)",
              value: "ml-custom",
            },
          ],
        },
        features: {
          component: "nested-object",
          label: "Recognition features (DSP)",
          fields: {
            bands: {
              component: "checkbox",
              label: "Named bands (sub/bass/mid/treble…)",
            },
            spectral: {
              component: "checkbox",
              label: "Spectral (centroid/rolloff/flatness)",
            },
            kick: {
              component: "checkbox",
              label: "Kick / bass-drum detection",
            },
            onset: {
              component: "checkbox",
              label: "Onset detection (spectral flux)",
            },
            pitch: {
              component: "checkbox",
              label: "Pitch tracking (YIN)",
            },
            voice: {
              component: "checkbox",
              label: "Voice activity detection",
            },
          },
        },
        kick: {
          component: "nested-object",
          label: "Kick detector",
          fields: {
            sensitivity: {
              component: "slider",
              label: "Sensitivity",
              min: 1.05,
              max: 3,
              step: 0.05,
            },
            refractoryMs: {
              component: "slider",
              label: "Refractory (ms)",
              min: 30,
              max: 500,
              step: 10,
            },
          },
        },
        onset: {
          component: "nested-object",
          label: "Onset detector",
          fields: {
            sensitivity: {
              component: "slider",
              label: "Sensitivity",
              min: 1.05,
              max: 3,
              step: 0.05,
            },
            refractoryMs: {
              component: "slider",
              label: "Refractory (ms)",
              min: 20,
              max: 300,
              step: 5,
            },
          },
        },
        pitch: {
          component: "nested-object",
          label: "Pitch tracker",
          fields: {
            minHz: {
              component: "slider",
              label: "Min Hz",
              min: 40,
              max: 400,
              step: 5,
            },
            maxHz: {
              component: "slider",
              label: "Max Hz",
              min: 400,
              max: 4000,
              step: 10,
            },
            everyNFrames: {
              component: "slider",
              label: "Run every N frames",
              min: 1,
              max: 8,
              step: 1,
            },
          },
        },
      },
    },

    joypad: {
      component: "nested-object",
      label: "Joypad / Gamepad",
      fields: {
        enabled: {
          component: "checkbox",
          label: "Enabled",
        },
        deviceId: {
          component: "joypad-device-select",
          label: "Device",
        },
        count: {
          component: "slider",
          label: "Max gamepads",
          min: 1,
          max: 4,
          step: 1,
        },
        deadzone: {
          component: "slider",
          label: "Deadzone",
          min: 0,
          max: 0.5,
          step: 0.01,
        },
      },
    },

    visualization: {
      component: "nested-object",
      label: "Visualization",
      fields: {
        enabled: {
          component: "checkbox",
          label: "Enabled",
        },
        showImages: {
          component: "checkbox",
          label: "Show pointer images",
        },
        showLines: {
          component: "checkbox",
          label: "Show crosshair lines",
        },
        showPointers: {
          component: "checkbox",
          label: "Show pointer markers",
        },
        showLegend: {
          component: "checkbox",
          label: "Show source legend",
        },
        linesStroke: {
          component: "color",
          label: "Lines color",
        },
        linesStrokeWeight: {
          component: "slider",
          label: "Lines weight",
          min: 0.5,
          max: 10,
          step: 0.5,
        },
      },
    },
  },
};
