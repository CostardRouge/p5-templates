import type {
  FieldConfig
} from "../../ContentItems/constants/field-config";
import type {
  Binding
} from "../../ContentItems/components/BindingAffordance/bindingUtils";
import {
  fieldsByTarget, groupBindings, isLayerSilent, orderGroupsByForm
} from "../bindingGroups";

const binding = (
  target: string, patch: Partial<Binding> = {}
) => ( {
  source: "mouse",
  target,
  ...patch
} as Binding );

const slider = {
  component: "slider",
  min: 0,
  max: 1,
  step: 0.1
} as FieldConfig;

const config = {
  radius: slider,
  ring: {
    component: "nested-object",
    fields: {
      count: slider
    }
  },
  scene: {
    component: "conditional-group",
    conditionalOn: "type",
    typeSelector: {
      options: []
    },
    configs: {
      calm: {
        speed: slider
      },
      storm: {
        speed: slider,
        wind: slider
      }
    }
  }
} as unknown as Record<string, FieldConfig>;

describe(
  "the mixer's groups",
  () => {
    it(
      "gathers a parameter's layers and keeps each one's place in the stored list",
      () => {
        const groups = groupBindings( [
          binding( "spin" ),
          binding( "radius" ),
          binding( "spin" )
        ] );

        expect( groups.map( ( group ) => [
          group.target,
          group.items.map( ( item ) => item.index )
        ] ) ).toEqual( [
          [
            "spin",
            [
              0,
              2
            ]
          ],
          [
            "radius",
            [
              1
            ]
          ]
        ] );
      }
    );

    it(
      "reads the form in the rail's order, through groups and every branch",
      () => {
        expect( [
          ...fieldsByTarget( config ).keys()
        ] ).toEqual( [
          "radius",
          "ring.count",
          "scene.speed",
          "scene.wind"
        ] );
        expect( fieldsByTarget( undefined ).size ).toBe( 0 );
      }
    );

    it(
      "orders the columns as the form does, and leaves what it does not know last",
      () => {
        const groups = groupBindings( [
          "photos.0.x",
          "scene.wind",
          "gone",
          "ring.count",
          "radius"
        ].map( ( target ) => binding( target ) ) );

        expect( orderGroupsByForm(
          groups,
          fieldsByTarget( config )
        ).map( ( group ) => group.target ) ).toEqual( [
          "radius",
          "ring.count",
          "scene.wind",
          "photos.0.x",
          "gone"
        ] );
      }
    );

    it(
      "silences a muted layer, and every layer a solo leaves out",
      () => {
        expect( isLayerSilent(
          binding( "radius" ),
          false
        ) ).toBe( false );
        expect( isLayerSilent(
          binding(
            "radius",
            {
              enabled: false
            }
          ),
          false
        ) ).toBe( true );
        expect( isLayerSilent(
          binding( "radius" ),
          true
        ) ).toBe( true );
        expect( isLayerSilent(
          binding(
            "radius",
            {
              solo: true
            }
          ),
          true
        ) ).toBe( false );
      }
    );
  }
);
