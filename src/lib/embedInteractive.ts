/**
 * The modulations of a shared sketch, as the embed URL carries them (`#b=`).
 *
 * A binding lives beside the sketch's parameters, in `interactive`, so the
 * `#o=` delta never held it. Packing keeps what plays and only that: a muted
 * layer is left out, ids become ranks (they key the smoothing and trigger
 * state, a uuid is 36 characters of URL), the interaction block is a delta
 * over the inert defaults, and a `deviceId` stays home — it names one
 * browser's camera, not the viewer's.
 */
import type { Binding } from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/BindingAffordance/bindingUtils";
import { inertInteractionFormValues } from "@/p5/utils/interaction/formValues.js";
import { selectActiveBindings } from "@/p5/utils/interaction/bindings.js";
import { deepMerge } from "@/p5/shared/utils.js";
import { diffSketchOptions } from "@/lib/embedOptions";

type AnyRecord = Record<string, unknown>;

export type EmbedInteractive = {
  bindings?: Partial<Binding>[];
  interaction?: AnyRecord;
};

function isPlainObject(value: unknown): value is AnyRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function playing(list: unknown): Partial<Binding>[] {
  return (selectActiveBindings(list as Binding[]) as Binding[]).map((binding, rank) => ({
    ...binding,
    id: `b${rank}`,
  }));
}

function withoutDeviceIds(value: AnyRecord): AnyRecord {
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => key !== "deviceId")
      .map(([key, entry]) => [key, isPlainObject(entry) ? withoutDeviceIds(entry) : entry]),
  );
}

/**
 * What a link must say of `interactive`, or null when the embed would play the
 * same without it. `shipped` is the list the sketch comes with: unchanged it is
 * not repeated, emptied it is sent empty, or the embed would bring it back.
 */
export function packEmbedInteractive(interactive: AnyRecord | undefined, shipped?: unknown): EmbedInteractive | null {
  const packed: EmbedInteractive = {};
  const bindings = playing(interactive?.bindings ?? shipped);

  if (JSON.stringify(bindings) !== JSON.stringify(playing(shipped))) {
    packed.bindings = bindings;
  }

  if (isPlainObject(interactive?.interaction)) {
    const interaction = diffSketchOptions(withoutDeviceIds(interactive.interaction), inertInteractionFormValues());

    if (Object.keys(interaction).length > 0) {
      packed.interaction = interaction;
    }
  }

  return Object.keys(packed).length > 0 ? packed : null;
}

/**
 * The `interactive` namespace a link describes, over the sketch's own. Both
 * keys are always there, undefined when neither side has one: a later link
 * without a modulation has to clear the one that plays, and the option store
 * merges without ever deleting.
 */
export function unpackEmbedInteractive(
  packed: AnyRecord | null | undefined,
  base: AnyRecord | null | undefined,
): { bindings: unknown; interaction: unknown } {
  return {
    bindings: Array.isArray(packed?.bindings) ? packed.bindings.filter(isPlainObject) : base?.bindings,
    interaction: isPlainObject(packed?.interaction)
      ? deepMerge(inertInteractionFormValues(), packed.interaction)
      : base?.interaction,
  };
}
