/**
 * @jest-environment jsdom
 */

/**
 * Buttons and pads over a real form and its real history: what one press writes,
 * and what one undo takes back.
 */
process.env.NEXT_PUBLIC_INTERACTION_BINDINGS = "true";

import React from "react";
import {
  act, render, screen
} from "@testing-library/react";
import {
  FormProvider, useForm, type UseFormReturn
} from "react-hook-form";
import SketchContext from "@/components/ClientProcessingSketch/components/SketchProvider/contexts/SketchContext";
import {
  publishChannels, publishMidiPortName
} from "@/lib/channelBridge";
import {
  getPadLeds
} from "@/lib/padLedBridge";
import EffectButton from "../ContentItems/components/EffectButton";
import type {
  ButtonConfig
} from "../ContentItems/constants/field-config";
import {
  FormUndoRedo, useFormUndoRedo
} from "../FormUndoRedo";
import usePressButton, {
  EmbeddedSketchFormProvider
} from "../../hooks/usePressButton";
import PadDriver from "../PadDriver";

const DAW_PORT = "Launchkey Mini MK3 DAW Port";

const button = (
  kind: string, target: string, extra: object = {}
) => ( {
  component: "button",
  label: target,
  effect: {
    kind,
    target,
    ...extra
  }
} ) as unknown as ButtonConfig;

const CONFIGURATION = {
  effect: {
    component: "select",
    display: "buttons",
    options: [
      "a",
      "b",
      "c"
    ].map( ( value ) => ( {
      label: value,
      value
    } ) ),
    binding: {
      control: "pad.1"
    }
  },
  size: {
    component: "slider",
    min: 0,
    max: 10
  },
  next: {
    ...button(
      "cycle",
      "size",
      {
        values: [
          1,
          2,
          3
        ]
      }
    ),
    binding: {
      control: "pad.9"
    }
  }
};
const DEFAULTS = {
  effect: "a",
  size: 1
};

// What the components under test hand out, written as they render.
const studio = {} as {
  form: UseFormReturn<any>;
  history: ReturnType<typeof useFormUndoRedo>;
  press: ReturnType<typeof usePressButton>;
};

function Probe() {
  Object.assign(
    studio,
    {
      history: useFormUndoRedo(),
      press: usePressButton()
    }
  );

  return null;
}

function Studio( {
  basePath = "sketch", locked = false, values
}: { basePath?: string;
  locked?: boolean;
  values: object } ) {
  const form = useForm( {
    defaultValues: values
  } );

  Object.assign(
    studio,
    {
      form
    }
  );

  return (
    <SketchContext.Provider
      value={ [
        {
          sketchFormConfiguration: CONFIGURATION,
          sketchFormValues: DEFAULTS
        } as any,
        () => {}
      ] }
    >
      <FormProvider { ...form }>
        <FormUndoRedo autoCapture="debounced">
          <PadDriver basePath={ basePath } locked={ locked } />
          <Probe />
        </FormUndoRedo>
      </FormProvider>
    </SketchContext.Provider>
  );
}

const values = () => ( {
  sketch: {
    ...DEFAULTS
  }
} );

const pads = ( levels: Record<number, number> ) => act( () => publishChannels( Object.fromEntries( Object.entries( levels ).map( ( [
  note,
  value
] ) => [
  `midi.note${ note }`,
  {
    type: "scalar" as const,
    value
  }
] ) ) ) );
const settle = () => act( async() => {
  await Promise.resolve();
} );

beforeEach( () => {
  publishMidiPortName( DAW_PORT );
  publishChannels( {} );
} );

describe(
  "a pad",
  () => {
    it(
      "picks its option once per press, and moves the light with it",
      () => {
        render( <Studio values={ values() } /> );

        const set = jest.spyOn(
          studio.form.control._subjects.state,
          "next"
        );

        pads( {
          97: 1
        } );
        expect( studio.form.getValues( "sketch.effect" ) ).toBe( "b" );
        expect( getPadLeds().find( ( {
          color
        } ) => color === 9 )?.control ).toBe( "pad.2" );

        // Held, or held less hard: not another press.
        const writes = set.mock.calls.length;

        pads( {
          97: 0.4
        } );
        pads( {
          97: 1
        } );
        expect( set.mock.calls ).toHaveLength( writes );
      }
    );

    it(
      "presses a button once per press, never on release",
      () => {
        render( <Studio values={ values() } /> );
        pads( {
          112: 1
        } );
        pads( {
          112: 1
        } );
        pads( {
          112: 0
        } );
        expect( studio.form.getValues( "sketch.size" ) ).toBe( 2 );
        pads( {
          112: 1
        } );
        expect( studio.form.getValues( "sketch.size" ) ).toBe( 3 );
      }
    );

    it(
      "already down when the sketch opens, or when the port changes, does nothing",
      () => {
        publishChannels( {
          "midi.note97": {
            type: "scalar",
            value: 1
          },
          "midi.note41": {
            type: "scalar",
            value: 1
          }
        } );
        render( <Studio values={ values() } /> );
        pads( {
          97: 1,
          41: 1
        } );
        publishMidiPortName( "Launchkey Mini MK3 MIDI Port" );
        pads( {
          97: 1,
          41: 1
        } );
        expect( studio.form.getValues( "sketch.effect" ) ).toBe( "a" );

        pads( {
          41: 0
        } );
        pads( {
          41: 1
        } );
        expect( studio.form.getValues( "sketch.effect" ) ).toBe( "b" );
      }
    );

    it(
      "writes to the open slide, and not at all while an export owns the form",
      () => {
        const slides = {
          ...values(),
          slides: [
            {
              sketch: {
                ...DEFAULTS
              }
            }
          ]
        };
        const {
          rerender
        } = render( <Studio values={ slides } basePath="slides.0.sketch" /> );

        pads( {
          97: 1
        } );
        expect( studio.form.getValues( "slides.0.sketch.effect" ) ).toBe( "b" );
        expect( studio.form.getValues( "sketch.effect" ) ).toBe( "a" );

        rerender( <Studio values={ slides } basePath="slides.0.sketch" locked /> );
        pads( {
          98: 1
        } );
        rerender( <Studio values={ slides } basePath="slides.0.sketch" /> );
        // Held through the export: letting it end is not a press either.
        pads( {
          98: 1
        } );
        expect( studio.form.getValues( "slides.0.sketch.effect" ) ).toBe( "b" );
      }
    );

    it(
      "goes dark when the sketch is left",
      () => {
        const {
          unmount
        } = render( <Studio values={ values() } /> );

        expect( getPadLeds() ).toHaveLength( 4 );
        unmount();
        expect( getPadLeds() ).toEqual( [] );
      }
    );
  }
);

describe(
  "a button press",
  () => {
    it(
      "is one undo step, even right after another edit",
      async() => {
        render( <Studio values={ values() } /> );
        act( () => studio.form.setValue(
          "sketch.size",
          7
        ) );
        act( () => studio.press(
          button(
            "set",
            "size",
            {
              value: 9
            }
          ),
          "sketch.x"
        ) );
        act( () => studio.press(
          button(
            "set",
            "size",
            {
              value: 4
            }
          ),
          "sketch.x"
        ) );

        for ( const expected of [
          9,
          7,
          1
        ] ) {
          act( () => studio.history.undo() );
          await settle();
          expect( studio.form.getValues( "sketch.size" ) ).toBe( expected );
        }
      }
    );

    it(
      "resets to what the sketch ships with, whatever the form was restored to",
      async() => {
        render( <Studio values={ values() } /> );
        // What undo, the draft and a reopened piece all do.
        act( () => studio.form.reset( {
          sketch: {
            effect: "c",
            size: 8
          }
        } ) );
        act( () => studio.press(
          button(
            "reset",
            "effect"
          ),
          "sketch.x"
        ) );
        expect( studio.form.getValues( "sketch.effect" ) ).toBe( "a" );
      }
    );

    it(
      "acts on the embedded sketch it belongs to, not on the page's",
      () => {
        function Page() {
          const methods = useForm( {
            defaultValues: {
              sketch: {
                speed: 1
              },
              content: [
                {
                  settings: {
                    speed: 5
                  }
                }
              ]
            }
          } );

          Object.assign(
            studio,
            {
              form: methods
            }
          );

          return (
            <SketchContext.Provider
              value={ [
                {} as any,
                () => {}
              ] }
            >
              <FormProvider { ...methods }>
                <FormUndoRedo>
                  <EmbeddedSketchFormProvider
                    value={ {
                      basePath: "content.0.settings",
                      configuration: {},
                      defaults: {
                        speed: 2
                      }
                    } }
                  >
                    <Probe />
                  </EmbeddedSketchFormProvider>
                </FormUndoRedo>
              </FormProvider>
            </SketchContext.Provider>
          );
        }

        render( <Page /> );
        act( () => studio.press(
          button(
            "reset",
            "speed"
          ),
          "content.0.settings.go"
        ) );
        expect( studio.form.getValues( "content.0.settings.speed" ) ).toBe( 2 );
        expect( studio.form.getValues( "sketch.speed" ) ).toBe( 1 );
      }
    );

    it(
      "is named for a screen reader by what it does and to what",
      () => {
        const onPress = jest.fn();

        render( <EffectButton
          id="x"
          config={ button(
            "randomize",
            "Seed"
          ) }
          label="Seed"
          onPress={ onPress }
        /> );
        screen.getByRole(
          "button",
          {
            name: "Randomize Seed"
          }
        ).click();
        expect( onPress ).toHaveBeenCalledTimes( 1 );
      }
    );
  }
);
