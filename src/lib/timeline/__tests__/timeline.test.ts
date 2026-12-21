/**
 * The catalogue read as a story: births, iterations, forks, ports, lineage,
 * arrival days, milestones and the monthly pulse.
 */

import {
  ARRIVAL_MIN,
  buildTimeline,
  cardWords,
  monthLabel,
  monthsBetween,
  parseName,
  seriesOf,
  type TimelineSketch
} from "../timeline";

const sketch = (
  name: string, createdAt: string, patch: Partial<TimelineSketch> = {}
): TimelineSketch => ( {
  name,
  engine: "p5",
  category: parseName( name ).version === null ? null : parseName( name ).family,
  createdAt,
  ...patch
} );

describe(
  "reading a name",
  () => {
    it(
      "finds the version and the variant, and the series",
      () => {
        expect( parseName( "churros-v9-pasta-rgb-fixer" ) ).toEqual( {
          family: "churros",
          version: 9,
          variant: "pasta-rgb-fixer"
        } );
        expect( parseName( "ribbons-v14" ) ).toEqual( {
          family: "ribbons",
          version: 14,
          variant: null
        } );
        expect( parseName( "peaks-cone" ).version ).toBeNull();
        expect( [
          "churros-v9-pasta-fixer",
          "ribbons-v14",
          "peaks-cone",
          "neon-graffiti"
        ].map( ( name ) => {
          const {
            version, variant
          } = parseName( name );

          return cardWords( {
            sketch: sketch(
              name,
              "2026-01-01"
            ),
            series: name === "peaks-cone" ? "peaks" : name === "neon-graffiti" ? "neon" : parseName( name ).family,
            version,
            variant
          } );
        } ) ).toEqual( [
          "pasta-fixer",
          "",
          "cone",
          "graffiti"
        ] );
        expect( seriesOf( {
          name: "hand-tracking-v3-restore",
          category: "hand-capture"
        } ) ).toBe( "hand-capture" );
        expect( seriesOf( {
          name: "mask-v1",
          category: null
        } ) ).toBe( "mask" );
      }
    );

    it(
      "spells months and walks across a year",
      () => {
        expect( monthLabel( "2026-05" ) ).toBe( "May 2026" );
        expect( monthsBetween(
          "2025-11",
          "2026-02"
        ) ).toEqual( [
          "2025-11",
          "2025-12",
          "2026-01",
          "2026-02"
        ] );
      }
    );
  }
);

describe(
  "what each sketch did to its series",
  () => {
    const timeline = buildTimeline( [
      sketch(
        "peaks-sphere",
        "2025-05-01",
        {
          category: "peaks"
        }
      ),
      sketch(
        "peaks-shaders-v1-sphere",
        "2025-06-01"
      ),
      sketch(
        "churros-v2-twist",
        "2025-07-02"
      ),
      sketch(
        "churros-v1",
        "2025-07-02"
      ),
      sketch(
        "churros-v3-pasta",
        "2025-07-10",
        {
          favorite: true
        }
      ),
      sketch(
        "churros-v3-scanner",
        "2025-07-12"
      ),
      sketch(
        "churros-v3-pasta",
        "2025-08-01",
        {
          engine: "threejs"
        }
      ),
      sketch(
        "iridescent-v1-sphere",
        "2025-08-03"
      )
    ] );
    const entries = timeline.months.flatMap( ( m ) => m.days.flatMap( ( d ) => d.groups.flatMap( ( g ) => g.entries ) ) );
    const of = (
      name: string, engine = "p5"
    ) => entries.find( ( e ) => e.sketch.name === name && e.sketch.engine === engine )!;

    it(
      "orders a day by version, so v1 is the birth even when listed after v2",
      () => {
        expect( of( "churros-v1" ).kind ).toBe( "born" );
        expect( of( "churros-v2-twist" ).kind ).toBe( "iteration" );
        expect( of( "churros-v3-pasta" ).kind ).toBe( "iteration" );
      }
    );

    it(
      "calls a second sketch at the same version a fork, and the same name elsewhere a port",
      () => {
        expect( of( "churros-v3-scanner" ) ).toMatchObject( {
          kind: "fork",
          from: "churros-v3-pasta"
        } );
        expect( of(
          "churros-v3-pasta",
          "threejs"
        ) ).toMatchObject( {
          kind: "port",
          from: "p5"
        } );
      }
    );

    it(
      "reads lineage from the name, and from the known exceptions",
      () => {
        expect( of( "peaks-shaders-v1-sphere" ) ).toMatchObject( {
          kind: "born",
          from: "peaks"
        } );
        expect( of( "iridescent-v1-sphere" ) ).toMatchObject( {
          kind: "born",
          from: "peaks-shaders"
        } );
        expect( timeline.series.find( ( s ) => s.series === "churros" ) ).toMatchObject( {
          first: "2025-07-02",
          last: "2025-08-01",
          versions: 3,
          forks: 1,
          ports: 1,
          latest: 3,
          hasFavorite: true
        } );
      }
    );

    it(
      "lists the newest month first and every month in the pulse",
      () => {
        expect( timeline.months.map( ( m ) => m.month ) ).toEqual( [
          "2025-08",
          "2025-07",
          "2025-06",
          "2025-05"
        ] );
        expect( timeline.months[ 1 ].days.map( ( d ) => d.day ) ).toEqual( [
          "2025-07-12",
          "2025-07-10",
          "2025-07-02"
        ] );
        expect( timeline.pulse.map( ( p ) => p.count ) ).toEqual( [
          1,
          1,
          4,
          2
        ] );
        expect( timeline.stats ).toMatchObject( {
          total: 8,
          series: 4,
          favorites: 1,
          first: "2025-05-01",
          last: "2025-08-03",
          longest: {
            series: "churros",
            count: 5
          }
        } );
      }
    );
  }
);

describe(
  "days of moving",
  () => {
    it(
      "marks a day that large as an arrival, out of the busiest month",
      () => {
        const moved = Array.from(
          {
            length: ARRIVAL_MIN
          },
          (
            _, i
          ) => sketch(
            `old-v${ i + 1 }`,
            "2026-05-26"
          )
        );
        const timeline = buildTimeline( [
          ...moved,
          sketch(
            "new-v1",
            "2026-06-02"
          ),
          sketch(
            "new-v2",
            "2026-06-03"
          )
        ] );

        expect( timeline.months[ 1 ] ).toMatchObject( {
          month: "2026-05",
          count: ARRIVAL_MIN,
          arrived: ARRIVAL_MIN
        } );
        expect( timeline.months[ 1 ].days[ 0 ].arrival ).toBe( true );
        expect( timeline.stats.busiestMonth?.month ).toBe( "2026-06" );
        expect( timeline.stats.makingDays ).toBe( 2 );
        expect( timeline.series.find( ( s ) => s.series === "old" )?.arrivedOnly ).toBe( true );
      }
    );

    it(
      "marks each fiftieth sketch and an engine's first",
      () => {
        const many = Array.from(
          {
            length: 50
          },
          (
            _, i
          ) => sketch(
            `run-v${ i + 1 }`,
            `2026-01-${ String( 1 + Math.floor( i / 2 ) ).padStart(
              2,
              "0"
            ) }`
          )
        );
        const timeline = buildTimeline( [
          ...many,
          sketch(
            "hello-gsap",
            "2026-02-01",
            {
              engine: "gsap"
            }
          )
        ] );
        const milestones = timeline.months.flatMap( ( m ) => m.days.flatMap( ( d ) => d.milestones ) );

        expect( milestones ).toEqual( [
          {
            kind: "engine",
            engine: "gsap",
            name: "hello-gsap"
          },
          {
            kind: "count",
            count: 50,
            name: "run-v50"
          }
        ] );
      }
    );
  }
);
