import {
  clampStart, clock, fitWindow, maxStart, peaksOf, repeatsFor
} from "../fit";
import {
  readSound
} from "@/lib/postiz/publishStore";

const RATE = 10;

function ramp( length: number ): Float32Array {
  return Float32Array.from(
    {
      length
    },
    (
      _, i
    ) => i
  );
}

describe(
  "fitting a sound under a loop",
  () => {
    it(
      "keeps the window inside the file",
      () => {
        expect( maxStart(
          34,
          12
        ) ).toBe( 22 );
        expect( clampStart(
          30,
          34,
          12
        ) ).toBe( 22 );
        expect( clampStart(
          -3,
          34,
          12
        ) ).toBe( 0 );
        expect( clampStart(
          Number.NaN,
          34,
          12
        ) ).toBe( 0 );
        expect( clampStart(
          5,
          8,
          12
        ) ).toBe( 0 );
      }
    );

    it(
      "reads the window from its start, the loop's exact length",
      () => {
        const [
          out
        ] = fitWindow( {
          channels: [
            ramp( 100 )
          ],
          sampleRate: RATE,
          start: 2,
          seconds: 3,
          fade: 0
        } );

        expect( out.length ).toBe( 30 );
        expect( out[ 0 ] ).toBe( 20 );
        expect( out[ 29 ] ).toBe( 49 );
      }
    );

    it(
      "repeats a short sound from its beginning until the loop is full",
      () => {
        const [
          out
        ] = fitWindow( {
          channels: [
            ramp( 10 )
          ],
          sampleRate: RATE,
          start: 0,
          seconds: 2.5,
          fade: 0
        } );

        expect( Array.from( out.slice(
          8,
          13
        ) ) ).toEqual( [
          8,
          9,
          0,
          1,
          2
        ] );
        expect( repeatsFor(
          1,
          2.5
        ) ).toBe( 3 );
        expect( repeatsFor(
          34,
          12
        ) ).toBe( 1 );
      }
    );

    it(
      "fades both ends to silence",
      () => {
        const [
          out
        ] = fitWindow( {
          channels: [
            new Float32Array( 100 ).fill( 1 )
          ],
          sampleRate: RATE,
          start: 0,
          seconds: 4,
          fade: 1
        } );

        expect( out[ 0 ] ).toBe( 0 );
        expect( out[ 39 ] ).toBe( 0 );
        expect( out[ 5 ] ).toBeCloseTo( 0.5 );
        expect( out[ 20 ] ).toBe( 1 );
      }
    );

    it(
      "gives silence for an empty source and keeps every channel",
      () => {
        const out = fitWindow( {
          channels: [
            new Float32Array( 0 ),
            new Float32Array( 0 )
          ],
          sampleRate: RATE,
          start: 0,
          seconds: 1
        } );

        expect( out ).toHaveLength( 2 );
        expect( Array.from( out[ 1 ] ).every( ( v ) => v === 0 ) ).toBe( true );
      }
    );

    it(
      "draws peaks over every channel",
      () => {
        const peaks = peaksOf(
          [
            Float32Array.from( [
              0.1,
              -0.5,
              0,
              0
            ] ),
            Float32Array.from( [
              0,
              0,
              0.2,
              -2
            ] )
          ],
          2
        );

        expect( peaks ).toEqual( [
          0.5,
          1
        ] );
      }
    );

    it(
      "says seconds as a clock",
      () => {
        expect( clock( 7.5 ) ).toBe( "0:07.5" );
        expect( clock( 72 ) ).toBe( "1:12.0" );
      }
    );
  }
);

describe(
  "a stored sound choice",
  () => {
    it(
      "reads back a file, none, or the sketch's own for anything else",
      () => {
        expect( readSound( {
          source: "file",
          id: "abc",
          name: "Glass",
          start: 6.5
        } ) ).toEqual( {
          source: "file",
          id: "abc",
          name: "Glass",
          start: 6.5
        } );
        expect( readSound( {
          source: "none"
        } ) ).toEqual( {
          source: "none"
        } );
        expect( readSound( {
          source: "file",
          start: 2
        } ) ).toBeNull();
        expect( readSound( "x" ) ).toBeNull();
        expect( readSound( {
          source: "file",
          id: "a",
          start: -4
        } ) ).toMatchObject( {
          start: 0
        } );
      }
    );
  }
);
