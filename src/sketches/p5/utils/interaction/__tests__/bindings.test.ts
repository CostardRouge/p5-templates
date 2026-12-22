/**
 * Unit tests for the interactive-bindings mapping pipeline.
 *
 * These cover the PURE resolver (`bindings.js`) in isolation — channel
 * projection, curve shaping, all five mapping families (continuous, vector2d,
 * boolean, enum, color), the dotted-path writer, and the top-level
 * `resolveBindings` (clone, multi-binding, layering, graceful handling of
 * missing channels / no bindings).
 */
import {
  projectChannel,
  applyCurve,
  mapContinuous,
  mapVector,
  mapBoolean,
  mapEnum,
  mapColor,
  setPath,
  resolveBindings,
  waveValue,
  oscillatorValue,
  rampValue,
  sequenceValue,
  noiseValue,
  randomValue,
  shapedScalar,
  computeBindingSignals,
  computeBindingValues,
  forgetTriggers,
  mapVector3,
  isGenerator,
  selectActiveBindings,
  getPath,
  isBlendMode
} from "../bindings.js";

const vec = (
  x: number, y: number
) => ( {
  type: "vector2d" as const,
  x,
  y
} );
const scalar = ( value: number ) => ( {
  type: "scalar" as const,
  value
} );

describe(
  "projectChannel",
  () => {
    it(
      "passes a scalar channel through, clamped to 0..1",
      () => {
        expect( projectChannel(
          scalar( 0.4 ),
          undefined
        ) ).toBeCloseTo( 0.4 );
        expect( projectChannel(
          scalar( 2 ),
          undefined
        ) ).toBe( 1 );
        expect( projectChannel(
          scalar( -1 ),
          undefined
        ) ).toBe( 0 );
      }
    );

    it(
      "projects vector x / y",
      () => {
        expect( projectChannel(
          vec(
            0.3,
            0.8
          ),
          "x"
        ) ).toBeCloseTo( 0.3 );
        expect( projectChannel(
          vec(
            0.3,
            0.8
          ),
          "y"
        ) ).toBeCloseTo( 0.8 );
      }
    );

    it(
      "defaults to x projection when none is given",
      () => {
        expect( projectChannel(
          vec(
            0.25,
            0.9
          ),
          undefined
        ) ).toBeCloseTo( 0.25 );
      }
    );

    it(
      "projects magnitude from the center, normalized to 0..1",
      () => {
        // Center → 0
        expect( projectChannel(
          vec(
            0.5,
            0.5
          ),
          "mag"
        ) ).toBeCloseTo( 0 );
        // Corner → 1 (max distance √0.5)
        expect( projectChannel(
          vec(
            1,
            1
          ),
          "mag"
        ) ).toBeCloseTo( 1 );
      }
    );

    it(
      "projects angle into 0..1",
      () => {
        // Pointing left of center → atan2(0, -0.5) = π → (π+π)/2π = 1
        expect( projectChannel(
          vec(
            0,
            0.5
          ),
          "angle"
        ) ).toBeCloseTo( 1 );
        // Pointing right of center → atan2(0, +0.5) = 0 → 0.5
        expect( projectChannel(
          vec(
            1,
            0.5
          ),
          "angle"
        ) ).toBeCloseTo( 0.5 );
      }
    );

    it(
      "returns 0 for a missing channel",
      () => {
        expect( projectChannel(
          undefined,
          "x"
        ) ).toBe( 0 );
      }
    );
  }
);

describe(
  "applyCurve",
  () => {
    it(
      "linear is identity",
      () => {
        expect( applyCurve(
          0.3,
          "linear"
        ) ).toBeCloseTo( 0.3 );
        expect( applyCurve(
          0.3,
          undefined
        ) ).toBeCloseTo( 0.3 );
      }
    );

    it(
      "applies easing keys from the shared easing set",
      () => {
        // easeInQuad(0.5) = 0.25, easeOutQuad(0.5) = 0.75
        expect( applyCurve(
          0.5,
          "easeInQuad"
        ) ).toBeCloseTo( 0.25 );
        expect( applyCurve(
          0.5,
          "easeOutQuad"
        ) ).toBeCloseTo( 0.75 );
        // smoothstep(x) = x²(3 - 2x)
        expect( applyCurve(
          0.5,
          "smoothstep"
        ) ).toBeCloseTo( 0.5 );
        expect( applyCurve(
          0,
          "smoothstep"
        ) ).toBeCloseTo( 0 );
        expect( applyCurve(
          1,
          "smoothstep"
        ) ).toBeCloseTo( 1 );
      }
    );

    it(
      "falls through to identity for an unknown easing key",
      () => {
        expect( applyCurve(
          0.42,
          "not-an-easing"
        ) ).toBeCloseTo( 0.42 );
      }
    );
  }
);

describe(
  "mapContinuous",
  () => {
    it(
      "maps a projected 0..1 signal onto [min, max]",
      () => {
        const value = mapContinuous(
          vec(
            0.5,
            0
          ),
          {
            source: "mouse",
            project: "x",
            target: "radius",
            mapping: {
              min: 40,
              max: 360
            }
          } as any
        );

        expect( value ).toBeCloseTo( 200 ); // 0.5 across [40, 360]
      }
    );

    it(
      "honors invert",
      () => {
        const value = mapContinuous(
          vec(
            0,
            0.25
          ),
          {
            source: "mouse",
            project: "y",
            target: "w",
            mapping: {
              min: 0,
              max: 100,
              invert: true
            }
          } as any
        );

        expect( value ).toBeCloseTo( 75 ); // (1 - 0.25) * 100
      }
    );

    it(
      "defaults to a 0..1 range when mapping is omitted",
      () => {
        expect( mapContinuous(
          scalar( 0.6 ),
          {
            source: "osc",
            target: "x"
          } as any
        ) ).toBeCloseTo( 0.6 );
      }
    );
  }
);

describe(
  "mapVector",
  () => {
    it(
      "passes a vector2d channel through each axis range",
      () => {
        const value = mapVector(
          vec(
            0.25,
            0.75
          ),
          {
            source: "mouse",
            target: "pos",
            kind: "vector2d",
            mapping: {
              x: {
                min: 0,
                max: 200
              },
              y: {
                min: 0,
                max: 400
              }
            }
          } as any
        );

        expect( value.x ).toBeCloseTo( 50 );
        expect( value.y ).toBeCloseTo( 300 );
      }
    );

    it(
      "defaults to a 0..1 identity passthrough",
      () => {
        const value = mapVector(
          vec(
            0.4,
            0.6
          ),
          {
            source: "mouse",
            target: "pos",
            kind: "vector2d"
          } as any
        );

        expect( value.x ).toBeCloseTo( 0.4 );
        expect( value.y ).toBeCloseTo( 0.6 );
      }
    );
  }
);

describe(
  "setPath",
  () => {
    it(
      "writes a top-level key",
      () => {
        const obj: any = {};

        setPath(
          obj,
          "radius",
          12
        );
        expect( obj.radius ).toBe( 12 );
      }
    );

    it(
      "writes a nested key, creating intermediates",
      () => {
        const obj: any = {};

        setPath(
          obj,
          "ring.inner.radius",
          5
        );
        expect( obj.ring.inner.radius ).toBe( 5 );
      }
    );
  }
);

describe(
  "resolveBindings",
  () => {
    const channels = {
      mouse: vec(
        0.25,
        0.75
      ),
      osc: scalar( 1 )
    };

    it(
      "returns the base object untouched when there are no bindings",
      () => {
        const base = {
          radius: 100
        };

        expect( resolveBindings(
          base,
          channels,
          0
        ) ).toBe( base );
      }
    );

    it(
      "produces a modulated clone without mutating the base",
      () => {
        const base = {
          radius: 100,
          strokeWeight: 1,
          position: {
            x: 0.5,
            y: 0.5
          },
          bindings: [
            {
              source: "mouse",
              project: "x",
              target: "radius",
              kind: "continuous",
              mapping: {
                min: 0,
                max: 400
              }
            },
            {
              source: "osc",
              target: "strokeWeight",
              kind: "continuous",
              mapping: {
                min: 0,
                max: 10
              }
            },
            {
              source: "mouse",
              target: "position",
              kind: "vector2d"
            }
          ]
        };

        const out: any = resolveBindings(
          base,
          channels,
          1
        );

        // Modulated values
        expect( out.radius ).toBeCloseTo( 100 ); // 0.25 across [0, 400]
        expect( out.strokeWeight ).toBeCloseTo( 10 ); // osc = 1 across [0, 10]
        expect( out.position.x ).toBeCloseTo( 0.25 );
        expect( out.position.y ).toBeCloseTo( 0.75 );

        // Base is never mutated
        expect( base.radius ).toBe( 100 );
        expect( base.strokeWeight ).toBe( 1 );
        expect( base.position ).toEqual( {
          x: 0.5,
          y: 0.5
        } );
      }
    );

    it(
      "skips a binding whose channel is missing, keeping the base value",
      () => {
        const base = {
          radius: 42,
          bindings: [
            {
              source: "gyro",
              target: "radius",
              kind: "continuous",
              mapping: {
                min: 0,
                max: 1
              }
            }
          ]
        };

        const out: any = resolveBindings(
          base,
          channels,
          2
        );

        expect( out.radius ).toBe( 42 );
      }
    );

    it(
      "ignores disabled bindings",
      () => {
        const base = {
          radius: 7,
          bindings: [
            {
              source: "mouse",
              project: "x",
              target: "radius",
              kind: "continuous",
              enabled: false,
              mapping: {
                min: 0,
                max: 400
              }
            }
          ]
        };

        const out: any = resolveBindings(
          base,
          channels,
          3
        );

        expect( out.radius ).toBe( 7 );
      }
    );
  }
);

describe(
  "generators",
  () => {
    it(
      "flags oscillator / ramp as generators, inputs as not",
      () => {
        expect( isGenerator( "oscillator" ) ).toBe( true );
        expect( isGenerator( "ramp" ) ).toBe( true );
        expect( isGenerator( "mouse" ) ).toBe( false );
      }
    );

    it(
      "waveValue shapes one cycle per wave type",
      () => {
        // sine sweeps 0→1→0
        expect( waveValue(
          "sine",
          0
        ) ).toBeCloseTo( 0 );
        expect( waveValue(
          "sine",
          0.5
        ) ).toBeCloseTo( 1 );
        expect( waveValue(
          "sine",
          1
        ) ).toBeCloseTo( 0 );

        // triangle 0→1→0
        expect( waveValue(
          "triangle",
          0
        ) ).toBeCloseTo( 0 );
        expect( waveValue(
          "triangle",
          0.5
        ) ).toBeCloseTo( 1 );

        // square: low then high
        expect( waveValue(
          "square",
          0.25
        ) ).toBe( 0 );
        expect( waveValue(
          "square",
          0.75
        ) ).toBe( 1 );

        // sawtooth ramps with phase
        expect( waveValue(
          "sawtooth",
          0.3
        ) ).toBeCloseTo( 0.3 );
      }
    );

    it(
      "oscillatorValue applies cycles and phase against progression",
      () => {
        // sine, 1 cycle, progression 0.5 → peak
        expect( oscillatorValue(
          {
            wave: "sine",
            cycles: 1
          },
          {
            progression: 0.5
          }
        ) ).toBeCloseTo( 1 );

        // 2 cycles: progression 0.25 lands on the first peak
        expect( oscillatorValue(
          {
            wave: "sine",
            cycles: 2
          },
          {
            progression: 0.25
          }
        ) ).toBeCloseTo( 1 );

        // phase shifts the waveform
        expect( oscillatorValue(
          {
            wave: "sawtooth",
            cycles: 1,
            phase: 0.25
          },
          {
            progression: 0
          }
        ) ).toBeCloseTo( 0.25 );
      }
    );

    it(
      "rampValue eases a repeating sweep, optionally yoyo",
      () => {
        // linear ramp, count 1 → equals progression
        expect( rampValue(
          {
            easing: "linear",
            count: 1
          },
          {
            progression: 0.4
          }
        ) ).toBeCloseTo( 0.4 );

        // count 2 wraps
        expect( rampValue(
          {
            easing: "linear",
            count: 2
          },
          {
            progression: 0.75
          }
        ) ).toBeCloseTo( 0.5 );

        // yoyo folds 0→1→0: progression 0.5 → peak
        expect( rampValue(
          {
            easing: "linear",
            count: 1,
            yoyo: true
          },
          {
            progression: 0.5
          }
        ) ).toBeCloseTo( 1 );
      }
    );

    it(
      "resolves an oscillator binding from progression (no channel needed)",
      () => {
        const base = {
          radius: 0,
          bindings: [
            {
              source: "oscillator",
              target: "radius",
              kind: "continuous",
              oscillator: {
                wave: "sine",
                cycles: 1
              },
              mapping: {
                min: 0,
                max: 200
              }
            }
          ]
        };

        const out: any = resolveBindings(
          base,
          {},
          10,
          {
            progression: 0.5
          }
        );

        expect( out.radius ).toBeCloseTo( 200 ); // sine peak across [0, 200]
      }
    );

    it(
      "shapedScalar applies invert + curve on top of the generator",
      () => {
        const s = shapedScalar(
          {
            source: "oscillator",
            oscillator: {
              wave: "sawtooth",
              cycles: 1
            },
            mapping: {
              invert: true
            }
          },
          undefined,
          {
            progression: 0.25
          }
        );

        expect( s ).toBeCloseTo( 0.75 ); // 1 - 0.25
      }
    );

    it(
      "computeBindingSignals reports each binding's normalized signal by target",
      () => {
        const base = {
          bindings: [
            {
              source: "oscillator",
              target: "radius",
              kind: "continuous",
              oscillator: {
                wave: "sine",
                cycles: 1
              }
            },
            {
              source: "mouse",
              project: "x",
              target: "weight",
              kind: "continuous"
            }
          ]
        };

        const signals: any = computeBindingSignals(
          base,
          {
            mouse: vec(
              0.3,
              0.6
            )
          },
          {
            progression: 0.5
          }
        );

        expect( signals.radius ).toBeCloseTo( 1 ); // sine peak
        expect( signals.weight ).toBeCloseTo( 0.3 ); // mouse.x
      }
    );
  }
);

describe(
  "layering (multiple bindings per target)",
  () => {
    const channels = {
      half: scalar( 0.5 ),
      full: scalar( 1 ),
      none: scalar( 0 ),
      low: scalar( 0.2 ),
      high: scalar( 0.8 )
    };

    it(
      "folds layers in order: a later 'replace' wins, 'add' sums on top",
      () => {
        const base: any = {
          radius: 100,
          bindings: [
            {
              id: "a",
              source: "half",
              target: "radius",
              kind: "continuous",
              mapping: {
                min: 0,
                max: 100
              }
            },
            {
              id: "b",
              source: "full",
              target: "radius",
              kind: "continuous",
              blend: "add",
              mapping: {
                min: 0,
                max: 10
              }
            }
          ]
        };

        // layer a (replace, w1): base 100 → 50; layer b (add, w1): 50 + 10 = 60
        expect( ( resolveBindings(
          base,
          channels,
          101
        ) as any ).radius ).toBeCloseTo( 60 );
      }
    );

    it(
      "averages two layers",
      () => {
        const base: any = {
          v: 0,
          bindings: [
            {
              id: "a",
              source: "low",
              target: "v",
              kind: "continuous",
              mapping: {
                min: 0,
                max: 100
              }
            },
            {
              id: "b",
              source: "high",
              target: "v",
              kind: "continuous",
              blend: "average",
              mapping: {
                min: 0,
                max: 100
              }
            }
          ]
        };

        // a → 20, b average → (20 + 80) / 2 = 50
        expect( ( resolveBindings(
          base,
          channels,
          102
        ) as any ).v ).toBeCloseTo( 50 );
      }
    );

    it(
      "weight crossfades a single layer against the base value (dry/wet)",
      () => {
        const base: any = {
          radius: 100,
          bindings: [
            {
              id: "a",
              source: "full",
              target: "radius",
              kind: "continuous",
              weight: 0.5,
              mapping: {
                min: 0,
                max: 200
              }
            }
          ]
        };

        // layer value 200, weight 0.5 → lerp(base 100, 200, 0.5) = 150
        expect( ( resolveBindings(
          base,
          channels,
          103
        ) as any ).radius ).toBeCloseTo( 150 );
      }
    );

    it(
      "solo isolates: only soloed bindings play, others fall back to base",
      () => {
        const base: any = {
          radius: 5,
          weight: 5,
          bindings: [
            {
              id: "a",
              source: "full",
              target: "radius",
              kind: "continuous",
              mapping: {
                min: 0,
                max: 100
              }
            },
            {
              id: "b",
              source: "full",
              target: "weight",
              kind: "continuous",
              solo: true,
              mapping: {
                min: 0,
                max: 50
              }
            }
          ]
        };

        const out: any = resolveBindings(
          base,
          channels,
          104
        );

        expect( out.radius ).toBe( 5 ); // not soloed → untouched
        expect( out.weight ).toBeCloseTo( 50 ); // soloed → plays
      }
    );

    it(
      "computeBindingSignals emits a per-binding-id signal plus a per-target max",
      () => {
        const base: any = {
          bindings: [
            {
              id: "a1",
              source: "full",
              target: "radius",
              kind: "continuous"
            },
            {
              id: "b1",
              source: "low",
              target: "radius",
              kind: "continuous"
            }
          ]
        };

        const signals: any = computeBindingSignals(
          base,
          channels,
          {}
        );

        expect( signals.a1 ).toBeCloseTo( 1 );
        expect( signals.b1 ).toBeCloseTo( 0.2 );
        // The field pastille reads the aggregate (max of the active layers).
        expect( signals.radius ).toBeCloseTo( 1 );
      }
    );
  }
);

describe(
  "selectActiveBindings",
  () => {
    it(
      "drops disabled bindings",
      () => {
        const list = [
          {
            id: "a",
            enabled: true
          },
          {
            id: "b",
            enabled: false
          }
        ];

        expect( selectActiveBindings( list ).map( ( b ) => b.id ) ).toEqual( [
          "a"
        ] );
      }
    );

    it(
      "keeps only soloed bindings when any are soloed",
      () => {
        const list = [
          {
            id: "a"
          },
          {
            id: "b",
            solo: true
          },
          {
            id: "c",
            solo: true,
            enabled: false
          }
        ];

        // c is soloed but disabled — disabled wins, it drops first.
        expect( selectActiveBindings( list ).map( ( b ) => b.id ) ).toEqual( [
          "b"
        ] );
      }
    );

    it(
      "returns all enabled bindings when none are soloed",
      () => {
        const list = [
          {
            id: "a"
          },
          {
            id: "b"
          }
        ];

        expect( selectActiveBindings( list ) ).toHaveLength( 2 );
      }
    );
  }
);

describe(
  "getPath / isBlendMode",
  () => {
    it(
      "reads nested dotted paths and returns undefined for missing segments",
      () => {
        const obj = {
          ring: {
            inner: {
              radius: 7
            }
          }
        };

        expect( getPath(
          obj,
          "ring.inner.radius"
        ) ).toBe( 7 );
        expect( getPath(
          obj,
          "ring.outer.radius"
        ) ).toBeUndefined();
      }
    );

    it(
      "recognizes the supported blend modes",
      () => {
        expect( isBlendMode( "replace" ) ).toBe( true );
        expect( isBlendMode( "add" ) ).toBe( true );
        expect( isBlendMode( "average" ) ).toBe( true );
        expect( isBlendMode( "nonsense" ) ).toBe( false );
      }
    );
  }
);

describe(
  "sequence generator",
  () => {
    it(
      "is registered as a generator",
      () => {
        expect( isGenerator( "sequence" ) ).toBe( true );
      }
    );

    it(
      "steps through stops, normalized against [min, max]",
      () => {
        const seq = {
          stops: [
            0,
            50,
            100
          ],
          cycles: 1,
          mode: "step"
        };

        // progression 0 → first stop (0) → normalized 0
        expect( sequenceValue(
          seq,
          {
            progression: 0
          },
          0,
          100
        ) ).toBeCloseTo( 0 );

        // progression 0.5 → middle stop (50) → normalized 0.5
        expect( sequenceValue(
          seq,
          {
            progression: 0.5
          },
          0,
          100
        ) ).toBeCloseTo( 0.5 );

        // just past 2/3 → last stop (100) → normalized 1
        expect( sequenceValue(
          seq,
          {
            progression: 0.7
          },
          0,
          100
        ) ).toBeCloseTo( 1 );
      }
    );

    it(
      "interpolates between stops in smooth mode",
      () => {
        const value = sequenceValue(
          {
            stops: [
              0,
              100
            ],
            cycles: 1,
            mode: "smooth"
          },
          {
            progression: 0.25
          },
          0,
          100
        );

        // pos 0.5 between stop 0 (0) and stop 1 (100) → 50 → normalized 0.5
        expect( value ).toBeCloseTo( 0.5 );
      }
    );

    it(
      "eases each transition when smooth mode has an easing",
      () => {
        // easeInQuad at the segment midpoint (0.5) → 0.25
        const value = sequenceValue(
          {
            stops: [
              0,
              100
            ],
            cycles: 1,
            mode: "smooth",
            easing: "easeInQuad"
          },
          {
            progression: 0.25
          },
          0,
          100
        );

        expect( value ).toBeCloseTo( 0.25 ); // lerp(0,100, easeInQuad(0.5)) / 100
      }
    );

    it(
      "dwells on a stop for `hold` before transitioning",
      () => {
        const seq = {
          stops: [
            0,
            100
          ],
          cycles: 1,
          mode: "smooth",
          hold: 0.5
        };

        // Within the hold window (segment fraction 0.25 ≤ 0.5) → still stop 0
        expect( sequenceValue(
          seq,
          {
            progression: 0.125
          },
          0,
          100
        ) ).toBeCloseTo( 0 );

        // Past the hold: fraction 0.75 → remapped (0.75-0.5)/0.5 = 0.5 → 50
        expect( sequenceValue(
          seq,
          {
            progression: 0.375
          },
          0,
          100
        ) ).toBeCloseTo( 0.5 );
      }
    );

    it(
      "returns 0 with no stops",
      () => {
        expect( sequenceValue(
          {
            stops: []
          },
          {
            progression: 0.5
          },
          0,
          100
        ) ).toBe( 0 );
      }
    );

    it(
      "noise is deterministic, in 0..1, and smooth",
      () => {
        const a = noiseValue(
          {
            speed: 2,
            seed: 5
          },
          {
            progression: 0.3
          }
        );
        const aAgain = noiseValue(
          {
            speed: 2,
            seed: 5
          },
          {
            progression: 0.3
          }
        );

        expect( a ).toBe( aAgain ); // deterministic
        expect( a ).toBeGreaterThanOrEqual( 0 );
        expect( a ).toBeLessThanOrEqual( 1 );

        // A tiny progression step moves the value only a little (smooth).
        const b = noiseValue(
          {
            speed: 2,
            seed: 5
          },
          {
            progression: 0.301
          }
        );

        expect( Math.abs( b - a ) ).toBeLessThan( 0.1 );
      }
    );

    it(
      "random holds within a step and is deterministic",
      () => {
        const rnd = {
          steps: 4,
          seed: 1
        };

        // progression 0.1 and 0.2 are both in slot 0 → identical (held)
        expect( randomValue(
          rnd,
          {
            progression: 0.1
          }
        ) ).toBe( randomValue(
          rnd,
          {
            progression: 0.2
          }
        ) );

        // a value in 0..1
        const v = randomValue(
          rnd,
          {
            progression: 0.1
          }
        );

        expect( v ).toBeGreaterThanOrEqual( 0 );
        expect( v ).toBeLessThanOrEqual( 1 );

        // different seed → (almost surely) different value in the same slot
        expect( randomValue(
          {
            steps: 4,
            seed: 2
          },
          {
            progression: 0.1
          }
        ) ).not.toBe( v );
      }
    );

    it(
      "noise / random are registered as generators",
      () => {
        expect( isGenerator( "noise" ) ).toBe( true );
        expect( isGenerator( "random" ) ).toBe( true );
      }
    );

    it(
      "resolves a sequence binding back to the stop value (min/max = domain)",
      () => {
        const base = {
          radius: 0,
          bindings: [
            {
              source: "sequence",
              target: "radius",
              kind: "continuous",
              sequence: {
                stops: [
                  10,
                  90
                ],
                cycles: 1,
                mode: "step"
              },
              mapping: {
                min: 10,
                max: 90
              }
            }
          ]
        };

        // progression 0 → stop 10; the round-trip through min/max yields 10.
        expect( ( resolveBindings(
          base,
          {},
          1,
          {
            progression: 0
          }
        ) as any ).radius ).toBeCloseTo( 10 );

        // progression 0.5 → stop 90 → yields 90.
        expect( ( resolveBindings(
          base,
          {},
          2,
          {
            progression: 0.5
          }
        ) as any ).radius ).toBeCloseTo( 90 );
      }
    );
  }
);

describe(
  "boolean mapping",
  () => {
    it(
      "gates on the threshold",
      () => {
        const binding = {
          id: "gate-plain",
          target: "visible",
          kind: "boolean",
          mapping: {
            threshold: 0.5,
            hysteresis: 0
          }
        };

        expect( mapBoolean(
          0.2,
          binding
        ) ).toBe( false );
        expect( mapBoolean(
          0.5,
          binding
        ) ).toBe( true );
        expect( mapBoolean(
          0.49,
          binding
        ) ).toBe( false );
      }
    );

    it(
      "holds through a dip smaller than the hysteresis",
      () => {
        const binding = {
          id: "gate-hysteresis",
          target: "visible",
          kind: "boolean",
          mapping: {
            threshold: 0.5,
            hysteresis: 0.1
          }
        };

        expect( mapBoolean(
          0.6,
          binding
        ) ).toBe( true );

        // Below the threshold, but inside the hysteresis band: still high.
        expect( mapBoolean(
          0.45,
          binding
        ) ).toBe( true );

        // Past the lower edge: it finally falls.
        expect( mapBoolean(
          0.39,
          binding
        ) ).toBe( false );
      }
    );

    it(
      "flips once per rising edge in toggle mode",
      () => {
        const binding = {
          id: "gate-toggle",
          target: "visible",
          kind: "boolean",
          mapping: {
            threshold: 0.5,
            hysteresis: 0,
            mode: "toggle"
          }
        };

        // A rise flips it on and it stays on while the signal stays high…
        expect( mapBoolean(
          0.9,
          binding
        ) ).toBe( true );
        expect( mapBoolean(
          0.8,
          binding
        ) ).toBe( true );

        // …a fall alone changes nothing…
        expect( mapBoolean(
          0.1,
          binding
        ) ).toBe( true );

        // …and the next rise flips it back off.
        expect( mapBoolean(
          0.9,
          binding
        ) ).toBe( false );
      }
    );
  }
);

describe(
  "pad toggles",
  () => {
    const press = (
      base: boolean, level: number | null, binding: Record<string, unknown> = {}
    ) => ( resolveBindings(
      {
        kick: base,
        bindings: [
          {
            id: "declared:pad.9:kick",
            source: "midi.note112",
            target: "kick",
            kind: "boolean",
            relative: true,
            enabled: true,
            mapping: {
              threshold: 0.5,
              mode: "toggle"
            },
            ...binding
          }
        ]
      },
      level === null
        ? {}
        : {
          "midi.note112": {
            type: "scalar",
            value: level
          }
        },
      undefined,
      {}
    ) as any ).kick;

    beforeEach( () => forgetTriggers( "declared:" ) );

    it(
      "show their first press whichever way the switch starts",
      () => {
        for ( const base of [
          true,
          false
        ] ) {
          forgetTriggers( "declared:" );
          expect( press(
            base,
            0
          ) ).toBe( base );
          expect( press(
            base,
            1
          ) ).toBe( !base );
          expect( press(
            base,
            0
          ) ).toBe( !base );
          // The switch still answers a click under a pad that flipped it.
          expect( press(
            !base,
            0
          ) ).toBe( base );
          expect( press(
            base,
            1
          ) ).toBe( base );
        }
      }
    );

    it(
      "leave a hand-made toggle replacing the value, as it always has",
      () => {
        const handMade = {
          id: "hand-made",
          relative: undefined
        };

        expect( press(
          true,
          0,
          handMade
        ) ).toBe( false );
        expect( press(
          true,
          1,
          handMade
        ) ).toBe( true );
      }
    );

    it(
      "fire on the next press after a channel that vanished while held",
      () => {
        press(
          false,
          1
        );
        expect( press(
          false,
          null
        ) ).toBe( false );
        expect( press(
          false,
          1
        ) ).toBe( false );
      }
    );
  }
);

describe(
  "enum mapping",
  () => {
    const binding = {
      id: "enum-basic",
      target: "mode",
      kind: "enum",
      mapping: {
        values: [
          "a",
          "b",
          "c"
        ]
      }
    };

    it(
      "quantizes the signal across the value list",
      () => {
        expect( mapEnum(
          0,
          binding
        ) ).toBe( "a" );
        expect( mapEnum(
          0.5,
          binding
        ) ).toBe( "b" );
        expect( mapEnum(
          0.99,
          binding
        ) ).toBe( "c" );
      }
    );

    it(
      "keeps the last value at a saturated signal",
      () => {
        expect( mapEnum(
          1,
          binding
        ) ).toBe( "c" );
        expect( mapEnum(
          5,
          binding
        ) ).toBe( "c" );
      }
    );

    it(
      "is a no-op with nothing to choose from",
      () => {
        expect( mapEnum(
          0.5,
          {
            id: "enum-empty",
            target: "mode",
            kind: "enum",
            mapping: {
              values: []
            }
          }
        ) ).toBeNull();
      }
    );
  }
);

describe(
  "color mapping",
  () => {
    const binding = {
      id: "color-basic",
      target: "fill",
      kind: "color",
      mapping: {
        from: [
          0,
          0,
          0,
          255
        ],
        to: [
          255,
          100,
          0,
          0
        ]
      }
    };

    it(
      "crossfades both stops component by component, alpha included",
      () => {
        expect( mapColor(
          0,
          binding
        ) ).toEqual( [
          0,
          0,
          0,
          255
        ] );
        expect( mapColor(
          1,
          binding
        ) ).toEqual( [
          255,
          100,
          0,
          0
        ] );
        expect( mapColor(
          0.5,
          binding
        ) ).toEqual( [
          128,
          50,
          0,
          128
        ] );
      }
    );

    it(
      "falls back to an opaque black → white ramp",
      () => {
        expect( mapColor(
          1,
          {
            id: "color-default",
            target: "fill",
            kind: "color"
          }
        ) ).toEqual( [
          255,
          255,
          255,
          255
        ] );
      }
    );
  }
);

describe(
  "resolveBindings — the scalar-driven families",
  () => {
    it(
      "writes a real boolean from a square-wave oscillator",
      () => {
        const base = {
          visible: false,
          bindings: [
            {
              id: "resolve-boolean",
              source: "oscillator",
              target: "visible",
              kind: "boolean",
              oscillator: {
                wave: "square",
                cycles: 1,
                phase: 0
              },
              mapping: {
                threshold: 0.5,
                hysteresis: 0
              }
            }
          ]
        };

        // First half of the loop the square wave is low, second half high.
        expect( ( resolveBindings(
          base,
          {},
          1,
          {
            progression: 0.2
          }
        ) as any ).visible ).toBe( false );

        expect( ( resolveBindings(
          base,
          {},
          2,
          {
            progression: 0.75
          }
        ) as any ).visible ).toBe( true );
      }
    );

    it(
      "walks a select's options in order from a sawtooth",
      () => {
        const base = {
          mode: "a",
          bindings: [
            {
              id: "resolve-enum",
              source: "oscillator",
              target: "mode",
              kind: "enum",
              oscillator: {
                wave: "sawtooth",
                cycles: 1,
                phase: 0
              },
              mapping: {
                values: [
                  "a",
                  "b",
                  "c"
                ]
              }
            }
          ]
        };

        expect( ( resolveBindings(
          base,
          {},
          3,
          {
            progression: 0.1
          }
        ) as any ).mode ).toBe( "a" );

        expect( ( resolveBindings(
          base,
          {},
          4,
          {
            progression: 0.9
          }
        ) as any ).mode ).toBe( "c" );
      }
    );

    it(
      "writes an [r, g, b, a] tuple for a colour target",
      () => {
        const base = {
          fill: [
            0,
            0,
            0,
            255
          ],
          bindings: [
            {
              id: "resolve-color",
              source: "mouse",
              project: "x",
              target: "fill",
              kind: "color",
              mapping: {
                from: [
                  0,
                  0,
                  0,
                  255
                ],
                to: [
                  200,
                  100,
                  50,
                  255
                ]
              }
            }
          ]
        };

        expect( ( resolveBindings(
          base,
          {
            mouse: vec(
              1,
              0.5
            )
          },
          5,
          {}
        ) as any ).fill ).toEqual( [
          200,
          100,
          50,
          255
        ] );
      }
    );

    it(
      "layers booleans logically — max is OR",
      () => {
        // The two layers read the same channel, the second one inverted, so
        // exactly one of them is high at any mouse position.
        const layer = (
          id: string, invert: boolean
        ) => ( {
          id,
          source: "mouse",
          project: "x",
          target: "visible",
          kind: "boolean",
          blend: "max",
          mapping: {
            threshold: 0.5,
            hysteresis: 0,
            invert
          }
        } );

        const base = {
          visible: false,
          bindings: [
            layer(
              "or-a",
              false
            ),
            layer(
              "or-b",
              true
            )
          ]
        };

        // Mouse hard right: the first layer is high, the inverted one is low —
        // OR keeps it on.
        expect( ( resolveBindings(
          base,
          {
            mouse: vec(
              1,
              0.5
            )
          },
          6,
          {}
        ) as any ).visible ).toBe( true );

        // Mouse hard left: the inverted layer is the high one now, and OR still
        // keeps it on.
        expect( ( resolveBindings(
          base,
          {
            mouse: vec(
              0,
              0.5
            )
          },
          7,
          {}
        ) as any ).visible ).toBe( true );
      }
    );

    it(
      "layers colours per component — multiply darkens",
      () => {
        const base = {
          fill: [
            255,
            255,
            255,
            255
          ],
          bindings: [
            {
              id: "color-layer-a",
              source: "mouse",
              project: "x",
              target: "fill",
              kind: "color",
              mapping: {
                from: [
                  255,
                  255,
                  255,
                  255
                ],
                to: [
                  255,
                  255,
                  255,
                  255
                ]
              }
            },
            {
              id: "color-layer-b",
              source: "mouse",
              project: "x",
              target: "fill",
              kind: "color",
              blend: "multiply",
              mapping: {
                from: [
                  0,
                  0,
                  0,
                  1
                ],
                to: [
                  0,
                  0,
                  0,
                  1
                ]
              }
            }
          ]
        };

        // White × black = black; the alpha multiplies the same way (255 × 1).
        expect( ( resolveBindings(
          base,
          {
            mouse: vec(
              1,
              0.5
            )
          },
          8,
          {}
        ) as any ).fill ).toEqual( [
          0,
          0,
          0,
          255
        ] );
      }
    );
  }
);

describe(
  "computeBindingValues",
  () => {
    it(
      "reads each driven target off the resolved clone: a number, an option index, 0/1, bytes, a pair",
      () => {
        const resolved = {
          grid: {
            rows: 287.5
          },
          palette: "purple",
          stroke: true,
          tint: [
            1.4,
            300,
            -2
          ],
          orientation: {
            x: 0.25,
            y: -0.5,
            z: 9
          }
        };
        const values = computeBindingValues(
          resolved,
          [
            {
              source: "oscillator",
              target: "grid.rows",
              kind: "continuous"
            },
            {
              source: "ramp",
              target: "palette",
              kind: "enum",
              mapping: {
                values: [
                  "rainbow",
                  "purple",
                  "green"
                ]
              }
            },
            {
              source: "oscillator",
              target: "stroke",
              kind: "boolean"
            },
            {
              source: "oscillator",
              target: "tint",
              kind: "color"
            },
            {
              source: "orbit",
              target: "orientation",
              kind: "vector2d"
            }
          ]
        );

        expect( values ).toEqual( {
          "grid.rows": 287.5,
          palette: 1,
          stroke: 1,
          // Whole bytes, clamped, alpha defaulting to opaque.
          tint: [
            1,
            255,
            0,
            255
          ],
          // Only the pair the pad edits, whatever rides along.
          orientation: {
            x: 0.25,
            y: -0.5
          }
        } );
      }
    );

    it(
      "leaves out what does not play, and an enum value off its own list",
      () => {
        const values = computeBindingValues(
          {
            a: 1,
            b: 2,
            palette: "gone"
          },
          [
            {
              source: "oscillator",
              target: "a",
              kind: "continuous",
              enabled: false
            },
            {
              source: "oscillator",
              target: "b",
              kind: "continuous"
            },
            {
              source: "ramp",
              target: "palette",
              kind: "enum",
              mapping: {
                values: [
                  "rainbow"
                ]
              }
            }
          ]
        );

        expect( values ).toEqual( {
          b: 2
        } );
      }
    );

    it(
      "honours solo across the whole scope",
      () => {
        const values = computeBindingValues(
          {
            a: 1,
            b: 2
          },
          [
            {
              source: "oscillator",
              target: "a",
              kind: "continuous"
            },
            {
              source: "oscillator",
              target: "b",
              kind: "continuous",
              solo: true
            }
          ]
        );

        expect( values ).toEqual( {
          b: 2
        } );
      }
    );
  }
);

describe(
  "vector3d bindings",
  () => {
    const sweep = {
      source: "oscillator",
      target: "light",
      kind: "vector3d",
      mapping: {
        x: {
          min: -1,
          max: 1
        },
        y: {
          min: 0,
          max: 2
        },
        z: {
          min: 4,
          max: -4
        }
      }
    };

    it(
      "sweeps every axis from its min to its max on one signal",
      () => {
        expect( mapVector3(
          0.25,
          sweep
        ) ).toEqual( {
          x: -0.5,
          y: 0.5,
          z: 2
        } );
        expect( mapVector3(
          2,
          sweep
        ) ).toEqual( {
          x: 1,
          y: 2,
          z: -4
        } );
      }
    );

    it(
      "resolves onto the target triple, keeping the keys stored beside it",
      () => {
        const resolved = resolveBindings(
          {
            light: {
              x: 0,
              y: 0,
              z: 0,
              label: "key"
            },
            bindings: [
              {
                ...sweep,
                oscillator: {
                  wave: "sine",
                  cycles: 1
                }
              }
            ]
          },
          {},
          -1,
          {
            progression: 0.5
          }
        ) as Record<string, any>;

        // The sine wave peaks at half a cycle: every axis at its max.
        expect( resolved.light.x ).toBeCloseTo( 1 );
        expect( resolved.light.y ).toBeCloseTo( 2 );
        expect( resolved.light.z ).toBeCloseTo( -4 );
        expect( resolved.light.label ).toBe( "key" );

        expect( ( computeBindingValues(
          resolved,
          resolved.bindings
        ) as Record<string, unknown> ).light ).toEqual( {
          x: resolved.light.x,
          y: resolved.light.y,
          z: resolved.light.z
        } );
      }
    );
  }
);
