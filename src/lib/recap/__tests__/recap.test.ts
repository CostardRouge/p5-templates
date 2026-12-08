import metadata from "@/sketches/metadata.json";

import {
  arrivalDays, buildRecap, wallColumns, type RecapSketch
} from "../recap";

function sketch(
  name: string, createdAt: string, more: Partial<RecapSketch> = {}
): RecapSketch {
  return {
    name,
    engine: "p5",
    category: null,
    createdAt,
    hasThumbnail: true,
    ...more
  };
}

const moved = Array.from(
  {
    length: 15
  },
  (
    _, index
  ) => sketch(
    `old-${ index }`,
    "2026-05-27"
  )
);

const catalogue: RecapSketch[] = [
  sketch(
    "rings-v2-letters",
    "2026-07-11",
    {
      category: "rings"
    }
  ),
  sketch(
    "rings-v1-flythrough",
    "2026-07-11",
    {
      category: "rings",
      favorite: true
    }
  ),
  sketch(
    "smoke",
    "2026-11-11"
  ),
  sketch(
    "flame",
    "2026-11-10",
    {
      favorite: true
    }
  ),
  sketch(
    "before",
    "2025-12-30"
  ),
  sketch(
    "hidden",
    "2026-03-01",
    {
      hiddenFromGallery: true
    }
  ),
  sketch(
    "no-thumbnail",
    "2026-03-02",
    {
      hasThumbnail: false
    }
  ),
  ...moved
];

describe(
  "buildRecap",
  () => {
    it(
      "leaves arrival days out of a year made, and keeps them in a year dated",
      () => {
        expect( [
          ...arrivalDays( catalogue )
        ] ).toEqual( [
          "2026-05-27"
        ] );
        expect( buildRecap(
          catalogue,
          {
            year: 2026
          }
        ).sketches.map( ( s ) => s.name ) ).toEqual( [
          "rings-v1-flythrough",
          "rings-v2-letters",
          "flame",
          "smoke"
        ] );
        expect( buildRecap(
          catalogue,
          {
            year: 2026,
            scope: "dated"
          }
        ).stats.sketches ).toBe( 19 );
        expect( buildRecap(
          catalogue,
          {
            year: 2026,
            scope: "all"
          }
        ).sketches[ 0 ].name ).toBe( "before" );
      }
    );

    it(
      "never shows a hidden sketch, one without a thumbnail, nor an excluded one",
      () => {
        const names = buildRecap(
          catalogue,
          {
            year: 2026,
            scope: "all",
            exclude: [
              "smoke"
            ]
          }
        ).sketches.map( ( s ) => s.name );

        expect( names ).not.toContain( "hidden" );
        expect( names ).not.toContain( "no-thumbnail" );
        expect( names ).not.toContain( "smoke" );
      }
    );

    it(
      "picks a month's favourite, else its last sketch, and leaves an empty month empty",
      () => {
        const recap = buildRecap(
          catalogue,
          {
            year: 2026
          }
        );

        expect( recap.months[ 6 ]?.name ).toBe( "rings-v1-flythrough" );
        expect( recap.months[ 10 ]?.name ).toBe( "flame" );
        expect( recap.months[ 2 ] ).toBeNull();
        expect( recap.perMonth[ 6 ] ).toBe( 2 );
        expect( buildRecap(
          [
            sketch(
              "a",
              "2026-02-01"
            ),
            sketch(
              "b",
              "2026-02-09"
            )
          ],
          {
            year: 2026
          }
        ).months[ 1 ]?.name ).toBe( "b" );
      }
    );

    it(
      "counts series, the ones born in the year, favourites and the busiest month",
      () => {
        const {
          stats
        } = buildRecap(
          catalogue,
          {
            year: 2026
          }
        );

        expect( stats ).toEqual( {
          sketches: 4,
          series: 3,
          newSeries: 3,
          favorites: 2,
          activeMonths: 2,
          busiestMonth: 6,
          busiestCount: 2
        } );
        expect( buildRecap(
          catalogue,
          {
            year: 2026,
            favoritesOnly: true
          }
        ).stats.sketches ).toBe( 2 );
        expect( buildRecap(
          catalogue,
          {
            year: 2031
          }
        ).stats.busiestMonth ).toBeNull();
      }
    );

    it(
      "reads the real catalogue: twelve months, every sketch once, oldest first",
      () => {
        const recap = buildRecap(
          metadata as RecapSketch[],
          {
            year: 2026,
            scope: "dated"
          }
        );
        const days = recap.sketches.map( ( s ) => s.createdAt );

        expect( recap.months ).toHaveLength( 12 );
        expect( recap.stats.sketches ).toBeGreaterThan( 0 );
        expect( new Set( recap.sketches.map( ( s ) => `${ s.engine }/${ s.name }` ) ).size ).toBe( recap.sketches.length );
        expect( [
          ...days
        ].sort() ).toEqual( days );
        expect( recap.perMonth.reduce(
          (
            a, b
          ) => a + b,
          0
        ) ).toBe( recap.stats.sketches );
      }
    );
  }
);

describe(
  "wallColumns",
  () => {
    it(
      "fills the area with the largest tiles that still fit",
      () => {
        expect( wallColumns(
          12,
          400,
          300,
          1,
          0
        ) ).toBe( 4 );
        expect( wallColumns(
          1,
          400,
          300,
          0.8,
          4
        ) ).toBe( 1 );
        expect( wallColumns(
          0,
          400,
          300,
          0.8,
          4
        ) ).toBe( 1 );

        const columns = wallColumns(
          158,
          950,
          1000,
          0.8,
          4
        );
        const rows = Math.ceil( 158 / columns );
        const tile = Math.min(
          ( 950 - 4 * ( columns - 1 ) ) / columns,
          ( ( 1000 - 4 * ( rows - 1 ) ) / rows ) * 0.8
        );

        expect( columns * tile + 4 * ( columns - 1 ) ).toBeLessThanOrEqual( 950 + 1e-6 );

        expect( rows * ( tile / 0.8 ) + 4 * ( rows - 1 ) ).toBeLessThanOrEqual( 1000 + 1e-6 );
      }
    );
  }
);
