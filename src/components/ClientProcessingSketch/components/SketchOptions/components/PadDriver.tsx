"use client";

import {
  useEffect, useRef
} from "react";
import {
  useFormContext
} from "react-hook-form";
import useSketch from "@/components/ClientProcessingSketch/components/SketchProvider/hooks/useSketch";
import {
  getChannelsSnapshot, getMidiPortName, subscribeChannels, type ChannelSnapshot
} from "@/lib/channelBridge";
import {
  interactionBindingsEnabled
} from "@/lib/interactionBindings";
import {
  publishPadLeds
} from "@/lib/padLedBridge";
import {
  resolveControl
} from "@/p5/utils/interaction/controllerMap.js";
import usePressButton from "../hooks/usePressButton";
import {
  collectPadLayout, type PadAction, type PadLayout
} from "../utils/padFields";
import {
  pickOption
} from "../utils/pickOption";

// A Schmitt trigger on the pad's 0..1 level: it fires past ON and re-arms below
// OFF, so neither a wavering hold nor a partial release counts as a press.
const ON = 0.5;
const OFF = 0.25;

const NO_PADS: PadLayout = {
  actions: new Map(),
  leds: []
};

function levelOf( channel: ChannelSnapshot[ string ] | undefined ): number {
  return channel?.type === "scalar" && Number.isFinite( channel.value ) ? channel.value : 0;
}

type PadDriverProps = {
  /** Form path of the sketch's parameters: `"sketch"` or `"slides.2.sketch"`. */
  basePath: string;
  /** An export is running, or the job owns the form: a pad must not edit it. */
  locked: boolean;
};

/**
 * The controller's pads, pressing the buttons this sketch declares on them.
 *
 * A pad press is an editor event, the same as a click and reaching the same
 * code, so it is read here from the snapshot the engine publishes every frame
 * and never runs in the engine: a headless render has no editor and no pads.
 * One driver for the page rather than one hook per field, so a pad does not
 * depend on its button being on screen.
 */
export default function PadDriver( {
  basePath, locked
}: PadDriverProps ) {
  const {
    getValues, setValue, watch
  } = useFormContext();
  const [
    {
      sketchFormConfiguration
    }
  ] = useSketch();
  const press = usePressButton();
  const layout = useRef( NO_PADS );
  const act = useRef<( action: PadAction ) => void>( () => {} );

  useEffect( () => {
    act.current = ( action ) => {
      if ( locked ) {
        return;
      }

      const path = `${ basePath }.${ action.path }`;

      if ( "button" in action ) {
        press(
          action.button,
          path
        );
      } else {
        pickOption(
          setValue,
          path,
          action.row,
          action.option
        );
      }
    };
  } );

  // Which pads exist and what they show. Both follow values (a group's branch,
  // the option a row holds), so they are read again on every edit, and the LEDs
  // are published only when they really differ: the engine sends what it is
  // given a new list of.
  useEffect(
    () => {
      if ( !interactionBindingsEnabled() ) {
        return;
      }

      let shown = "[]";

      const refresh = () => {
        layout.current = collectPadLayout(
          sketchFormConfiguration as Parameters<typeof collectPadLayout>[ 0 ],
          ( path ) => getValues( `${ basePath }.${ path }` )
        );

        const signature = JSON.stringify( layout.current.leds );

        if ( signature !== shown ) {
          shown = signature;
          publishPadLeds( layout.current.leds );
        }
      };

      refresh();

      const subscription = watch( refresh );

      return () => {
        subscription.unsubscribe();
        layout.current = NO_PADS;
        publishPadLeds( [] );
      };
    },
    [
      basePath,
      getValues,
      sketchFormConfiguration,
      watch
    ]
  );

  useEffect(
    () => {
      if ( !interactionBindingsEnabled() ) {
        return;
      }

      let port = "";
      let down = new Map<string, boolean>();

      const read = ( snapshot: ChannelSnapshot ) => {
        if ( getMidiPortName() !== port ) {
          port = getMidiPortName();
          down = new Map();
        }

        for ( const [
          pad,
          action
        ] of layout.current.actions ) {
          const channel = resolveControl(
            port,
            pad
          );

          if ( !channel ) {
            continue;
          }

          const level = levelOf( snapshot[ channel ] );
          const was = down.get( pad );

          // First sight of this pad: one already held is waited out, since
          // opening a sketch must not press its buttons.
          if ( was === undefined ) {
            down.set(
              pad,
              level > OFF
            );
          } else if ( !was && level > ON ) {
            down.set(
              pad,
              true
            );
            act.current( action );
          } else if ( was && level < OFF ) {
            down.set(
              pad,
              false
            );
          }
        }

        // A pad that left the layout is met afresh if it comes back.
        for ( const pad of down.keys() ) {
          if ( !layout.current.actions.has( pad ) ) {
            down.delete( pad );
          }
        }
      };

      read( getChannelsSnapshot() );

      return subscribeChannels( read );
    },
    []
  );

  return null;
}
