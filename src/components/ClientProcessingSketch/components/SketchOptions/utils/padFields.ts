import {
  PAD_COLORS, padRun
} from "@/p5/utils/interaction/controllerMap.js";
import type {
  PadLedEntry
} from "@/lib/padLedBridge";
import type {
  ButtonConfig, FieldConfig, SelectConfig
} from "../components/ContentItems/constants/field-config";
import {
  walkLiveFields, type ReadValue
} from "./liveFields";
import {
  isFieldInactive, resolveRelativePath
} from "./resolveRelativePath";

/** A select every option of which is a button on screen. */
export function isButtonRow( field: FieldConfig ): field is SelectConfig & { display: "buttons" } {
  return field.component === "select" && field.display === "buttons";
}

/** What one pad does: press a button, or pick one option of a row. */
export type PadAction =
  | { path: string;
    button: ButtonConfig }
  | { path: string;
    row: SelectConfig;
    option: SelectConfig[ "options" ][ number ] };

export type PadLayout = {
  /** By abstract pad control (`"pad.3"`). A pad two fields claim goes to the last. */
  actions: Map<string, PadAction>;
  leds: PadLedEntry[];
};

/**
 * Which pad does what on this sketch, and what each should show: a button's pad
 * glows idle, a row lights the pad of the option it holds.
 *
 * Read from the form's CONFIGURATION, not from what is mounted: a pad answers
 * with its group folded, the phone drawer shut or the interface hidden, which is
 * when someone playing the pads is least likely to have the panel open.
 */
export function collectPadLayout(
  config: Record<string, FieldConfig> | null | undefined,
  readValue: ReadValue
): PadLayout {
  const actions: PadLayout[ "actions" ] = new Map();
  const leds = new Map<string, PadLedEntry>();

  const light = (
    pad: string, field: FieldConfig, lit: boolean
  ) => leds.set(
    pad,
    {
      control: pad,
      color: lit
        ? field.binding?.led?.active ?? PAD_COLORS.active
        : field.binding?.led?.idle ?? PAD_COLORS.idle
    }
  );

  walkLiveFields(
    config,
    readValue,
    (
      field, path
    ) => {
      const control = field.binding?.control;

      if ( !control || isOverridden(
        field,
        path,
        readValue
      ) ) {
        return;
      }

      if ( field.component === "button" ) {
        for ( const pad of padRun(
          control,
          1
        ) ) {
          actions.set(
            pad,
            {
              path,
              button: field
            }
          );
          light(
            pad,
            field,
            false
          );
        }
      } else if ( isButtonRow( field ) ) {
        const held = String( readValue( path ) ?? "" );

        padRun(
          control,
          field.options.length
        ).forEach( (
          pad, index
        ) => {
          const option = field.options[ index ];

          actions.set(
            pad,
            {
              path,
              row: field,
              option
            }
          );
          light(
            pad,
            field,
            String( option.value ) === held
          );
        } );
      }
    }
  );

  return {
    actions,
    leds: [
      ...leds.values()
    ]
  };
}

// Greyed out and inert on screen, so inert on its pad.
function isOverridden(
  field: FieldConfig, path: string, readValue: ReadValue
): boolean {
  const decider = field.inactiveUnless && resolveRelativePath(
    path,
    field.inactiveUnless.field
  );

  return Boolean( decider ) && isFieldInactive(
    field.inactiveUnless,
    readValue( decider as string )
  );
}
