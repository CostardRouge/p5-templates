import type {
  FieldConfig
} from "../components/ContentItems/constants/field-config";
import {
  bindingKindFor, makeDefaultBinding
} from
  "../components/ContentItems/components/BindingAffordance/bindingUtils";
import type {
  DeclaredBinding
} from "@/lib/declaredBindings";

import {
  walkLiveFields, type ReadValue
} from "./liveFields";
import {
  isButtonRow
} from "./padFields";

/**
 * Collects the fields a sketch declared a default control on
 * (`binding: { control: "knob.1" }`) and turns each into a binding descriptor
 * the engine can resolve.
 *
 * Deliberately a separate walk from `randomizeFields`, which is the only other
 * recursive pass over a form config: that one assigns values and picks a RANDOM
 * conditional branch, this one reads declarations and must follow the branch
 * that is actually live. Folding them into one visitor would entangle the two.
 */
function descriptorFor(
  field: FieldConfig, path: string
): DeclaredBinding | null {
  // A row of buttons is driven by the PADS, one per option (see padFields) —
  // not by a continuous enum binding on a single channel, which would fold a
  // pad's 0/1 onto the first and last options and ignore the rest.
  if ( !field.binding?.control || isButtonRow( field ) ) {
    return null;
  }

  // Null means nothing knows how to modulate this component (text, an asset
  // picker, a button, …). Skipping is right: the declaration is a hint.
  const kind = bindingKindFor( field.component );

  if ( !kind ) {
    return null;
  }

  // makeDefaultBinding is the one place that knows how to derive a mapping from
  // a field's own config — the slider's min/max, the select's option list, the
  // colour ramp. Its `source` (an oscillator) and its random `id` are
  // discarded: the engine supplies the source, and a per-frame uuid would break
  // the smoothing and trigger state keyed on it.
  const template = makeDefaultBinding(
    path,
    kind,
    field
  );

  return {
    target: path,
    control: field.binding.control,
    kind,
    // A declaration may narrow the derived mapping: a checkbox on a pad wants
    // `mode: "toggle"`, since the template's `gate` would hold the value only
    // while the pad is down. Partial, so a sketch states one key, not the lot.
    mapping: field.binding.mapping
      ? {
        ...( template.mapping as Record<string, unknown> ),
        ...field.binding.mapping
      }
      : template.mapping,
    smoothing: template.smoothing
  };
}

/**
 * Walk a sketch's form configuration and return one descriptor per declared
 * control. Paths come back SKETCH-RELATIVE (`"noise.speed"`), which is what a
 * binding `target` is.
 */
export function collectDeclaredBindings(
  config: Record<string, FieldConfig> | null | undefined,
  readValue: ReadValue
): DeclaredBinding[] {
  const out: DeclaredBinding[] = [];

  walkLiveFields(
    config,
    readValue,
    (
      field, path
    ) => {
      const descriptor = descriptorFor(
        field,
        path
      );

      if ( descriptor ) {
        out.push( descriptor );
      }
    }
  );

  return out;
}
