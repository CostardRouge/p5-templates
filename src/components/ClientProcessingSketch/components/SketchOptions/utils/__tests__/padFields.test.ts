/** Which pad does what, read from a sketch's form and its values. */
import {
  formConfiguration, formValues
} from "@/p5/sketches/midi/pad-rack-v1-launchkey/options";
import type {
  FieldConfig
} from "../../components/ContentItems/constants/field-config";
import {
  collectPadLayout
} from "../padFields";

const read = ( values: unknown ) => ( path: string ) => path.split( "." ).reduce<any>(
  (
    node, key
  ) => node?.[ key ],
  values
);

const button = ( extra: object ) => ( {
  component: "button",
  label: "Go",
  effect: {
    kind: "reset",
    target: "a"
  },
  ...extra
} ) as unknown as FieldConfig;

describe(
  "collectPadLayout",
  () => {
    it(
      "gives the demo rack its eight effects and leaves the layer pads to the resolver",
      () => {
        const {
          actions, leds
        } = collectPadLayout(
          formConfiguration,
          read( {
            ...formValues,
            rack: {
              ...formValues.rack,
              effect: "vbr"
            }
          } )
        );

        expect( [
          ...actions.keys()
        ] ).toEqual( [
          1,
          2,
          3,
          4,
          5,
          6,
          7,
          8
        ].map( ( n ) => `pad.${ n }` ) );
        expect( leds.filter( ( {
          color
        } ) => color === 9 ) ).toEqual( [
          {
            control: "pad.3",
            color: 9
          }
        ] );
      }
    );

    it(
      "follows the live branch, and skips a field another one overrides",
      () => {
        const config = {
          mode: {
            component: "conditional-group",
            conditionalOn: "type",
            typeSelector: {
              options: []
            },
            configs: {
              a: {
                go: button( {
                  binding: {
                    control: "pad.1",
                    led: {
                      idle: 5
                    }
                  }
                } )
              },
              b: {
                go: button( {
                  binding: {
                    control: "pad.2"
                  },
                  inactiveUnless: {
                    field: "kind",
                    equals: "x"
                  }
                } )
              }
            }
          }
        } as unknown as Record<string, FieldConfig>;
        const pads = ( mode: object ) => collectPadLayout(
          config,
          read( {
            mode
          } )
        );

        expect( pads( {
          type: "a"
        } ).leds ).toEqual( [
          {
            control: "pad.1",
            color: 5
          }
        ] );
        expect( pads( {
          type: "b",
          kind: "x"
        } ).actions.has( "pad.2" ) ).toBe( true );
        expect( pads( {
          type: "b",
          kind: "y"
        } ).actions.size ).toBe( 0 );
      }
    );
  }
);
