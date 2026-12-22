"use client";

import { useFormContext, useWatch } from "react-hook-form";

import { interactionBindingsEnabled } from "@/lib/interactionBindings";
import { type Binding, interactiveScopeFor } from "../ContentItems/components/BindingAffordance/bindingUtils";
import { writeBindingList } from "../ContentItems/components/BindingAffordance/bindingWrites";
import { groupBindings, isLayerSilent } from "./bindingGroups";

/**
 * What the two faces of the mixer share — the floating card and the docked
 * band: the active scope's bindings grouped by parameter, and the gestures on
 * them (mute, solo, remove; the weight is a form field and writes itself).
 *
 * Read and written through the shared form context, so an edit persists, undoes
 * and exports like any other control. Solo follows the usual mixer rule, which
 * the resolver applies: solo anything and only the soloed layers play.
 */
export default function useBindingMixer(basePath: string) {
  const { setValue, getValues } = useFormContext();
  // Binding data lives in the `interactive` namespace paired with the scope's
  // sketch settings ("sketch" → "interactive", "slides.N.sketch" →
  // "slides.N.interactive") — never inside the sketch parameters.
  const interactiveScope = interactiveScopeFor(basePath);
  const bindingsPath = `${interactiveScope}.bindings`;
  const stored = useWatch({
    name: bindingsPath,
  }) as Binding[] | undefined;

  const list: Binding[] = interactionBindingsEnabled() && Array.isArray(stored) ? stored.filter(Boolean) : [];
  const anySolo = list.some((binding) => binding.solo);

  // Through the affordance's own write path, so removing the scope's last
  // live source here also prunes the interaction block it had switched on.
  const write = (next: Binding[]) =>
    writeBindingList(
      {
        getValues,
        setValue: (path, value) =>
          setValue(path, value, {
            shouldDirty: true,
          }),
      },
      interactiveScope,
      next,
    );

  const patchAt = (index: number, patch: Partial<Binding>) =>
    write(
      list.map((binding, j) =>
        j === index
          ? {
              ...binding,
              ...patch,
            }
          : binding,
      ),
    );

  return {
    bindingsPath,
    list,
    groups: groupBindings(list),
    anySolo,
    activeCount: list.filter((binding) => !isLayerSilent(binding, anySolo)).length,
    toggleMute: (index: number) =>
      patchAt(index, {
        enabled: list[index].enabled === false,
      }),
    toggleSolo: (index: number) =>
      patchAt(index, {
        solo: !list[index].solo,
      }),
    removeAt: (index: number) => write(list.filter((_, j) => j !== index)),
    clearSolos: () =>
      write(
        list.map((binding) =>
          binding.solo
            ? {
                ...binding,
                solo: false,
              }
            : binding,
        ),
      ),
  };
}

export type BindingMixer = ReturnType<typeof useBindingMixer>;
