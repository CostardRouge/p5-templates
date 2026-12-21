import buildStepsModel, {
  type BreakdownBuild
} from "../stepsModel";
import deriveBreakdownSteps from "@/p5/utils/slides/breakdown/deriveSteps";

const slider = (
  label: string, min: number, max: number
) => ( {
  component: "slider",
  label,
  min,
  max,
  step: 1
} );

const META = {
  formConfiguration: {
    count: slider(
      "Count",
      1,
      9
    ),
    body: {
      label: "Body",
      component: "nested-object",
      fields: {
        enabled: {
          component: "checkbox",
          label: "Draw the body?"
        },
        scale: slider(
          "Scale",
          0,
          10
        )
      }
    },
    glow: {
      label: "Glow",
      component: "nested-object",
      fields: {
        amount: slider(
          "Amount",
          0,
          100
        )
      }
    }
  },
  formValues: {
    count: 3,
    body: {
      enabled: true,
      scale: 4
    },
    glow: {
      amount: 50
    }
  }
};

const SKETCH = {
  count: 3,
  body: {
    enabled: true,
    scale: 7
  },
  glow: {
    amount: 80
  }
};

const model = ( build: BreakdownBuild ) => buildStepsModel(
  SKETCH,
  build,
  META
);

describe(
  "buildStepsModel",
  () => {
    it(
      "lists what the selection offers and counts both",
      () => {
        const changed = model( {} );
        const all = model( {
          selection: "all"
        } );

        expect( changed.rows.map( ( row ) => row.id ) ).toEqual( [
          "body",
          "glow"
        ] );
        expect( all.rows.map( ( row ) => row.id ) ).toEqual( [
          "count",
          "body",
          "glow"
        ] );
        expect( [
          changed.changedCount,
          changed.allCount,
          all.changedCount,
          all.allCount
        ] ).toEqual( [
          2,
          4,
          2,
          4
        ] );
        expect( all.rows[ 0 ].single ).toBe( true );
      }
    );

    it(
      "keeps what is left out in place, with its final value and no number",
      () => {
        const {
          rows, stepCount, parameterCount
        } = model( {
          selection: "all",
          excludeKeys: [
            "count",
            "body.scale"
          ]
        } );

        expect( rows.map( ( row ) => row.number ) ).toEqual( [
          null,
          1,
          2
        ] );
        expect( rows[ 0 ].startsAt ).toBeNull();
        expect( rows[ 1 ].keptCount ).toBe( 1 );
        expect( rows[ 1 ].parameters[ 1 ] ).toMatchObject( {
          name: "SCALE",
          kept: false,
          final: 7
        } );
        expect( [
          stepCount,
          parameterCount
        ] ).toEqual( [
          2,
          2
        ] );
      }
    );

    it(
      "shows where each value departs from",
      () => {
        const body = model( {
          selection: "all"
        } ).rows[ 1 ];

        expect( body.parameters.map( ( {
          start, final
        } ) => [
          start,
          final
        ] ) ).toEqual( [
          [
            false,
            true
          ],
          [
            0,
            7
          ]
        ] );
      }
    );

    it(
      "numbers and times the steps the engine plays, up to its cap",
      () => {
        const sketch = Object.fromEntries( Array.from(
          {
            length: 30
          },
          (
            _, i
          ) => [
            `p${ i }`,
            i
          ]
        ) );
        const build = {
          selection: "all" as const,
          excludeKeys: [
            "p2"
          ],
          introRatio: 0,
          outroRatio: 0
        };
        const {
          rows, stepCount, stepShare
        } = buildStepsModel(
          sketch,
          build,
          {}
        );
        const engine = deriveBreakdownSteps(
          sketch,
          build,
          {}
        ).filter( ( step ) => !step.overflow );

        expect( rows.filter( ( row ) => row.number !== null ).map( ( row ) => row.id ) )
          .toEqual( engine.map( ( step ) => step.id ) );
        expect( stepCount ).toBe( 24 );
        expect( stepShare ).toBeCloseTo( 1 / 24 );
        expect( rows[ 3 ].startsAt ).toBeCloseTo( 2 / 24 );
        expect( rows.filter( ( row ) => row.overflow ) ).toHaveLength( 5 );
      }
    );
  }
);
