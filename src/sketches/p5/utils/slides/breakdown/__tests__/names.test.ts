import nameParameters, {
  panelLabel
} from "../names.js";
import {
  formConfigAt
} from "../formConfigAt.js";
import buildStartValues from "../startValues.js";
import {
  listBreakdownSteps
} from "../deriveSteps.js";

const CONFIG = {
  body: {
    label: "Body (the tube under the spikes)",
    component: "nested-object",
    fields: {
      enabled: {
        label: "Draw the body",
        component: "checkbox"
      },
      weight: {
        label: "Weight",
        component: "slider"
      }
    }
  },
  rotation: {
    label: "Rotation",
    component: "nested-object",
    fields: {
      enabled: {
        label: "Enabled",
        component: "checkbox"
      },
      weight: {
        label: "Weight",
        component: "slider"
      },
      center: {
        label: "Center",
        component: "vector2d"
      }
    }
  },
  layout: {
    label: "Layout",
    component: "conditional-group",
    conditionalOn: "type",
    typeSelector: {
      label: "Arrangement",
      options: []
    },
    configs: {
      grid: {
        count: {
          label: "Cells per side",
          component: "slider",
          min: 2,
          max: 20,
          step: 1
        }
      },
      ring: {
        count: {
          label: "Items on the ring",
          component: "slider",
          min: 3,
          max: 90,
          step: 1
        }
      }
    }
  }
};

const VALUES = {
  body: {
    enabled: true,
    weight: 2
  },
  rotation: {
    enabled: true,
    weight: 3,
    center: {
      x: 0.5,
      y: 0.5
    }
  },
  layout: {
    type: "ring",
    count: 12
  }
};

const nameAll = ( paths: string[] ) => Object.fromEntries( nameParameters(
  paths,
  CONFIG,
  VALUES
) );

describe(
  "panelLabel",
  () => {
    it(
      "keeps the words and drops what only a form needs",
      () => {
        expect( panelLabel( "Draw the body" ) ).toBe( "DRAW THE BODY" );
        expect( panelLabel( "Base hue (°)" ) ).toBe( "BASE HUE" );
        expect( panelLabel( "Mirror?" ) ).toBe( "MIRROR" );
        expect( panelLabel( "Head — the front's position, 0 → 1" ) ).toBe( "HEAD" );
        expect( panelLabel( "Terrain height → colour" ) ).toBe( "TERRAIN HEIGHT TO COLOUR" );
      }
    );

    it(
      "gives up on a sentence and on nothing at all",
      () => {
        expect( panelLabel( "How far each of the letters travels before it turns" ) ).toBeNull();
        expect( panelLabel( "(px)" ) ).toBeNull();
        expect( panelLabel( undefined ) ).toBeNull();
      }
    );
  }
);

describe(
  "nameParameters",
  () => {
    it(
      "uses the control's own words, with the heading only where two would read alike",
      () => {
        expect( nameAll( [
          "body.enabled",
          "body.weight",
          "rotation.weight"
        ] ) ).toEqual( {
          "body.enabled": "DRAW THE BODY",
          "body.weight": "BODY WEIGHT",
          "rotation.weight": "ROTATION WEIGHT"
        } );
      }
    );

    it(
      "never leaves « enabled » or an axis on its own",
      () => {
        expect( nameAll( [
          "rotation.enabled",
          "rotation.center.x"
        ] ) ).toEqual( {
          "rotation.enabled": "ROTATION ENABLED",
          "rotation.center.x": "CENTER X"
        } );
      }
    );

    it(
      "reads the branch a conditional group is in, its selector included",
      () => {
        expect( nameAll( [
          "layout.type",
          "layout.count"
        ] ) ).toEqual( {
          "layout.type": "ARRANGEMENT",
          "layout.count": "ITEMS ON THE RING"
        } );
      }
    );

    it(
      "falls back to the keys, down to the full path, and never gives a name twice",
      () => {
        const paths = [
          "a.grid.size",
          "b.grid.size",
          "strokeWeight",
          "x.size",
          "x_size"
        ];
        const names = nameParameters( paths );

        expect( names.get( "a.grid.size" ) ).toBe( "A GRID SIZE" );
        expect( names.get( "strokeWeight" ) ).toBe( "STROKE WEIGHT" );
        expect( new Set( names.values() ).size ).toBe( paths.length );
      }
    );
  }
);

describe(
  "formConfigAt",
  () => {
    it(
      "finds a conditional group's field in the branch in play, or in any that has it",
      () => {
        expect( formConfigAt(
          CONFIG,
          "layout.count",
          VALUES
        )?.max ).toBe( 90 );
        expect( formConfigAt(
          CONFIG,
          "layout.count"
        )?.max ).toBe( 20 );
        expect( formConfigAt(
          CONFIG,
          "layout.nothing",
          VALUES
        ) ).toBeUndefined();
      }
    );

    it(
      "lets such a field start from its own minimum, a value its control accepts",
      () => {
        expect( buildStartValues(
          VALUES,
          {},
          {
            formConfiguration: CONFIG
          }
        ).layout ).toEqual( {
          type: "ring",
          count: 3
        } );
      }
    );
  }
);

describe(
  "listBreakdownSteps",
  () => {
    it(
      "keeps what is left out in its place, and says what changed",
      () => {
        const steps = listBreakdownSteps(
          VALUES,
          {
            selection: "all",
            excludeKeys: [
              "body"
            ]
          },
          {
            formConfiguration: CONFIG,
            formValues: {
              ...VALUES,
              body: {
                enabled: true,
                weight: 1
              }
            }
          }
        );

        expect( steps.map( ( step ) => step.label ) ).toEqual( [
          "BODY",
          "ROTATION",
          "LAYOUT"
        ] );
        expect( steps[ 0 ].leaves.map( ( leaf ) => leaf.changed ) ).toEqual( [
          false,
          true
        ] );
      }
    );
  }
);
