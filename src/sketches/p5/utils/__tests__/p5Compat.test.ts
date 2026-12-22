/**
 * The p5 2.x compat layer against numbers recorded from p5 1.11.13 (the
 * fixture): same letters, same colours, same vectors. p5 itself is not loaded —
 * its class is stood in for by the few members each module replaces.
 */

import fs from "fs";
import path from "path";

import {
  installSketchColor
} from "../p5Color.js";
import {
  installFontLayout
} from "../p5Font.js";
import {
  createSketchVector
} from "../p5Vector.js";

import {
  installWebglShapes
} from "../p5Webgl.js";

import recorded from "./fixtures/p5v1.json";

const COLOR_MAXES = {
  rgb: [
    255,
    255,
    255,
    255
  ],
  hsb: [
    360,
    100,
    100,
    1
  ],
  hsl: [
    360,
    100,
    100,
    1
  ]
};

/** What p5's own parser answers for the strings the layer leaves to it. */
const NAMED: Record<string, number[]> = {
  "rgba(1,2,3,0.5)": [
    1 / 255,
    2 / 255,
    3 / 255,
    0.5
  ],
  tomato: [
    1,
    99 / 255,
    71 / 255,
    1
  ]
};

/** 1.x's constant for CENTER is what 2.x stores as "middle". */
const BASELINES: Record<string, string> = {
  center: "middle"
};

function createP5(): any {
  class P5 {
    _renderer: any;
  }

  class Graphics {}

  class Color {
    values: unknown[];

    constructor( values: unknown[] ) {
      this.values = values;
    }

    _getRGBA() {
      return NAMED[ this.values[ 0 ] as string ];
    }
  }

  class Font {
    data: any;
    _pInst: any;
  }

  class Renderer {
    states: any;

    _setTextSize( size: number ) {
      this.states.textSize = size;
    }
  }

  Object.assign(
    Renderer.prototype,
    {
      text: () => {},
      textWidth: () => {},
      textAscent: () => {},
      textDescent: () => {}
    }
  );
  Object.assign(
    Font.prototype,
    {
      textBounds: () => {},
      textToPoints: () => {}
    }
  );
  Object.assign(
    P5.prototype,
    {
      parseFontData: async() => {
        throw new Error( "unreadable" );
      },
      color: () => {},
      lerpColor: () => {}
    }
  );

  return Object.assign(
    P5,
    {
      Color,
      Font,
      Graphics,
      Renderer
    }
  );
}

describe(
  "text of a loaded font",
  () => {
    const P5 = createP5();

    installFontLayout( P5 );

    const fonts = new Map<string, any>();

    const load = ( name: string ) => {
      let font = fonts.get( name );

      if ( !font ) {
        font = new P5.Font();
        font.data = {
          _data: new Uint8Array( fs.readFileSync( path.join(
            process.cwd(),
            "public/assets/fonts",
            name
          ) ) )
        };
        fonts.set(
          name,
          font
        );
      }

      return font;
    };

    it.each( recorded.text.map( ( sample ) => [
      `${ sample.font } ${ sample.align.join( "/" ) } ${ JSON.stringify( sample.text ) }`,
      sample
    ] as const ) )(
      "is measured and sampled as 1.x did: %s",
      (
        _label, sample
      ) => {
        const font = load( sample.font );
        const renderer = new P5.Renderer();
        const [
          horizontal,
          vertical
        ] = sample.align;

        renderer.states = {
          textFont: {
            font
          },
          textAlign: horizontal,
          textBaseline: BASELINES[ vertical ] ?? vertical,
          leadingSet: false,
          setValue(
            key: string, value: unknown
          ) {
            this[ key ] = value;
          }
        };
        renderer._setTextSize( 50 );
        font._pInst = {
          _renderer: renderer
        };

        expect( renderer.textWidth( sample.text ) ).toBeCloseTo(
          sample.width,
          3
        );
        expect( renderer.textAscent() ).toBeCloseTo(
          sample.ascent,
          3
        );
        expect( renderer.textDescent() ).toBeCloseTo(
          sample.descent,
          3
        );

        const bounds = font.textBounds(
          sample.text,
          10,
          20,
          120
        );

        for ( const [
          key,
          value
        ] of Object.entries( sample.bounds ) ) {
          expect( bounds[ key ] ).toBeCloseTo(
            value,
            3
          );
        }

        const points = font.textToPoints(
          sample.text,
          10,
          20,
          120,
          {
            sampleFactor: 0.2
          }
        );

        expect( points ).toHaveLength( sample.count );

        for ( const [
          point,
          expected
        ] of [
            [
              points[ 0 ],
              sample.first
            ],
            [
              points[ points.length >> 1 ],
              sample.middle
            ],
            [
              points.at( -1 ),
              sample.last
            ]
          ] ) {
          expect( point.x ).toBeCloseTo(
            expected.x,
            2
          );
          expect( point.y ).toBeCloseTo(
            expected.y,
            2
          );
          expect( point.alpha ).toBeCloseTo(
            expected.alpha,
            1
          );
        }

        expect( font.textToPoints(
          sample.text,
          10,
          20,
          120,
          {
            sampleFactor: 0.2,
            simplifyThreshold: 0.05
          }
        ) ).toHaveLength( sample.simplified );
      }
    );

    it(
      "keeps the bytes of a file p5's reader rejects",
      async() => {
        const bytes = new Uint8Array( fs.readFileSync( path.join(
          process.cwd(),
          "public/assets/fonts/martian.ttf"
        ) ) );
        const data = await new P5().parseFontData( bytes );

        expect( data._data ).toBe( bytes );
        expect( data.head.unitsPerEm ).toBeGreaterThan( 0 );
        await expect( new P5().parseFontData( new Uint8Array() ) ).rejects.toThrow( "unreadable" );
      }
    );
  }
);

describe(
  "colours",
  () => {
    const P5 = createP5();

    installSketchColor( P5 );

    it.each( recorded.color.map( ( sample ) => [
      `${ sample.mode } ${ JSON.stringify( sample.args ) }`,
      sample
    ] as const ) )(
      "convert, print and mix as 1.x's: %s",
      (
        _label, sample
      ) => {
        const p = new P5();

        p._renderer = {
          states: {
            colorMode: sample.mode,
            colorMaxes: COLOR_MAXES
          }
        };

        const color = p.color( ...sample.args );
        const other = sample.mode === "rgb"
          ? [
            200,
            100,
            50
          ]
          : [
            340,
            20,
            50
          ];

        expect( color.levels ).toEqual( sample.levels );
        expect( color.toString() ).toBe( sample.css );
        expect( color._getHue() ).toBeCloseTo(
          sample.hue,
          3
        );
        expect( color._getSaturation() ).toBeCloseTo(
          sample.saturation,
          3
        );
        expect( color._getBrightness() ).toBeCloseTo(
          sample.brightness,
          3
        );
        expect( p.lerpColor(
          color,
          p.color( ...other ),
          0.3
        ).toString() ).toBe( sample.lerp );
      }
    );
  }
);

describe(
  "vectors",
  () => {
    class NativeVector {
      values: number[] = [];
    }

    for ( const name of [
      "add",
      "sub",
      "mult",
      "div",
      "rem",
      "lerp"
    ] ) {
      ( NativeVector.prototype as any )[ name ] = () => {};
    }

    const Vector = createSketchVector( NativeVector ) as any;

    it(
      "always have three dimensions, whatever they were given",
      () => {
        const flat = new Vector(
          1,
          2
        );

        flat.z = 5;
        expect( flat.z ).toBe( 5 );

        const sum = new Vector(
          1,
          2
        ).add( new Vector(
          1,
          1,
          1
        ) );

        expect( [
          sum.x,
          sum.y,
          sum.z
        ] ).toEqual( [
          2,
          3,
          1
        ] );

        const holed = new Vector(
          undefined,
          4
        );

        expect( [
          holed.x,
          holed.y,
          holed.z
        ] ).toEqual( [
          0,
          4,
          0
        ] );
      }
    );

    it(
      "pass p5's own instanceof checks",
      () => {
        expect( new Vector() ).toBeInstanceOf( NativeVector );
      }
    );
  }
);

describe(
  "WebGL shapes",
  () => {
    const COMBINE = "vec4 combineColors";
    const red = [
      1,
      0,
      0,
      1
    ];

    function createWebgl() {
      const P5 = createP5();

      installSketchColor( P5 );

      P5.Renderer3D = class {
        states: any = {
          curStrokeColor: red,
          curFillColor: red
        };

        getCommonVertexProperties(): any {
          return {
            stroke: null,
            fill: "its own"
          };
        }
      };
      P5.RendererGL = class extends P5.Renderer3D {
        _getLightShader() {
          return {
            hooks: {
              fragment: {
                [ COMBINE ]: "native"
              }
            }
          };
        }
      };
      P5.Shape = class {
        contours: any[] = [
          {
            primitives: []
          }
        ];
        closed = 0;

        endContour() {
          this.closed += 1;
        }
      };
      P5.Geometry = class {
        lineVertices = new Buffer32();
        lineTangentsIn = new Buffer32();
        lineTangentsOut = new Buffer32();
        lineSides = new Buffer32();
        lineVertexColors = new Buffer32();
      };
      installWebglShapes( P5 );

      return P5;
    }

    /** p5's DataArray, whose module p5 does not export. */
    class Buffer32 {
      length = 0;
      data = new Float32Array( 4 );

      ensureLength( target: number ) {
        while ( this.data.length < target ) {
          const next = new Float32Array( this.data.length * 2 );

          next.set( this.data );
          this.data = next;
        }
      }

      push( ...values: number[] ) {
        this.ensureLength( this.length + values.length );
        this.data.set(
          values,
          this.length
        );
        this.length += values.length;
      }

      read() {
        return Array.from( this.data.subarray(
          0,
          this.length
        ) );
      }
    }

    it(
      "writes a segment as p5 does: begin, end, begin, end, end, begin",
      () => {
        const geometry = new ( createWebgl() ).Geometry();
        const begin = {
          x: 1,
          y: 2,
          z: 3
        };
        const end = {
          x: 4,
          y: 5,
          z: 6
        };
        const a = Object.values( begin );
        const b = Object.values( end );
        const blue = [
          0,
          0,
          1,
          1
        ];

        // Twice, so the second one lands after the first in grown buffers.
        for ( let count = 0; count < 2; count++ ) {
          geometry._addSegment(
            begin,
            end,
            red,
            blue,
            {
              x: 1,
              y: 0,
              z: 0
            }
          );
        }

        const twice = ( values: number[] ) => [
          ...values,
          ...values
        ];

        expect( geometry.lineVertices.read() ).toEqual( twice( [
          a,
          b,
          a,
          b,
          b,
          a
        ].flat() ) );
        expect( geometry.lineVertexColors.read() ).toEqual( twice( [
          red,
          blue,
          red,
          blue,
          blue,
          red
        ].flat() ) );
        expect( geometry.lineTangentsIn.read() ).toEqual( geometry.lineTangentsOut.read() );
        expect( geometry.lineTangentsIn.length ).toBe( 36 );
        expect( geometry.lineSides.length ).toBe( 12 );
      }
    );

    it(
      "stamps a vertex with the last stroke when none is in force",
      () => {
        const P5 = createWebgl();
        const renderer = new P5.RendererGL();
        const properties = renderer.getCommonVertexProperties();

        expect( properties.stroke.array() ).toEqual( red );
        expect( properties.fill ).toBe( "its own" );
        // One object per colour, not one per vertex.
        expect( renderer.getCommonVertexProperties().stroke ).toBe( properties.stroke );
      }
    );

    it(
      "closes a shape only when it has something in it",
      () => {
        const P5 = createWebgl();
        const shape = new P5.Shape();

        shape.endContour();
        expect( shape.closed ).toBe( 0 );

        shape.contours[ 0 ].primitives.push( {} );
        shape.endContour();
        expect( shape.closed ).toBe( 1 );
      }
    );

    it(
      "reaches the light shader of the renderer that is really used",
      () => {
        const P5 = createWebgl();

        expect( new P5.RendererGL()._getLightShader().hooks.fragment[ COMBINE ] ).toContain( "uHasSetAmbient" );
      }
    );

    it(
      "flattens vectors into what the GPU takes",
      () => {
        const P5 = createWebgl();

        expect( Array.from( new P5.RendererGL()._vToNArray( [
          {
            x: 1,
            y: 2,
            z: 3
          },
          {
            x: 4,
            y: 5,
            z: 6
          }
        ] ) ) ).toEqual( [
          1,
          2,
          3,
          4,
          5,
          6
        ] );
      }
    );
  }
);

describe(
  "colours of a buffer",
  () => it(
    "are made as the sketch's own are",
    () => {
      const P5 = createP5();

      installSketchColor( P5 );

      expect( P5.Graphics.prototype.color ).toBe( P5.prototype.color );
      expect( P5.Graphics.prototype.lerpColor ).toBe( P5.prototype.lerpColor );
    }
  )
);
