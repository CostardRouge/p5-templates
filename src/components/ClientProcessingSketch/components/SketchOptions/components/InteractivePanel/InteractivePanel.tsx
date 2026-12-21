"use client";

import React, {
  useState
} from "react";
import {
  ChevronDown
} from "lucide-react";
import clsx from "clsx";

import {
  bindingSignalVarName
} from "@/lib/channelBridge";
import ControlledSliderInput
  from "../ContentItems/components/ControlledSliderInput/ControlledSliderInput";
import {
  bindingSourceLabel, humanizeTarget
} from "../ContentItems/components/BindingAffordance/bindingUtils";
import BindingGlyph from "../ContentItems/components/BindingAffordance/BindingGlyph";
import {
  isLayerSilent
} from "./bindingGroups";
import {
  MuteSoloButtons, RemoveLayerButton
} from "./LayerButtons";
import useBindingMixer from "./useBindingMixer";

type Props = {
  /** The sketch-settings scope whose bindings this manages ("sketch" or
   *  "slides.N.sketch") — mirrors the SketchSettings form's base path. */
  basePath: string;
};

/**
 * The central "Interactive" mixer of the FLOATING layout — a single overview of
 * every binding driving the active scope, grouped by parameter (each parameter
 * can be driven by several layered bindings). Each row is a mixer channel: a
 * live meter, the source, mute (the binding's `enabled`) and solo, a weight
 * fader, and remove. The docked layout shows the same mixer as a band across
 * the top (`InteractiveBand`); what they share is `useBindingMixer`.
 *
 * A plain flow child: the caller stacks it above the Controls card in one
 * bottom-anchored flex column (see SketchOptions.tsx) that owns placement,
 * width and the height the two share. Expanded, it gives way when the column
 * runs out of window — its header stays, its rows scroll. Hidden entirely when
 * the plugin is off or the scope has no bindings.
 */
export default function InteractivePanel( {
  basePath
}: Props ) {
  const [
    expanded,
    setExpanded
  ] = useState( false );
  const {
    bindingsPath, list, groups, anySolo, activeCount,
    toggleMute, toggleSolo, removeAt, clearSolos
  } = useBindingMixer( basePath );

  if ( list.length === 0 ) {
    return null;
  }

  return (
    <div
      className={ clsx(
        // Constant width and radius across expanded/collapsed: neither is
        // animatable, and swapping them snapped the panel into a pill.
        "flex w-full flex-col glass border border-theme shadow-lg overflow-hidden rounded-2xl text-xs",
        // Collapsed it is one row, which the column must never squash.
        expanded ? "min-h-24" : "shrink-0"
      ) }
    >
      <button
        type="button"
        onClick={ () => setExpanded( ( v ) => !v ) }
        className="flex shrink-0 items-center gap-2 px-3 py-2 text-foreground"
        aria-expanded={ expanded }
        aria-label={ expanded ? "Collapse interactive mixer" : "Expand interactive mixer" }
      >
        <BindingGlyph state={ activeCount > 0 ? "live" : "muted" } />
        <span>
          Interactive · {list.length} layer{list.length === 1 ? "" : "s"}
          {anySolo && ` · ${ activeCount } soloed`}
        </span>
        <ChevronDown
          className="h-3.5 w-3.5 transition-transform"
          style={ {
            transform: expanded ? "rotate(0deg)" : "rotate(180deg)"
          } }
        />
      </button>

      {expanded && (
        <div className="flex min-h-0 max-h-[60svh] flex-col gap-3 overflow-y-auto px-3 pb-3">
          {anySolo && (
            <button
              type="button"
              onClick={ clearSolos }
              className="shrink-0 self-start text-label transition-colors hover:text-foreground"
            >
              Clear solos
            </button>
          )}

          {groups.map( ( group ) => (
            <div key={ group.target } className="flex shrink-0 flex-col gap-1">
              <div className="flex items-center gap-2 px-1 pb-0.5">
                <span className="truncate text-[0.6875rem] uppercase tracking-[0.08em] text-label/70">
                  {humanizeTarget( group.target )}
                </span>
                <span className="text-[0.6875rem] tabular-nums text-label/50">
                  {group.items.length}
                </span>
              </div>

              {group.items.map( ( {
                binding, index
              } ) => {
                const silent = isLayerSilent(
                  binding,
                  anySolo
                );
                const source = bindingSourceLabel( binding );
                const layer = `${ source } on ${ humanizeTarget( group.target ) }`;

                return (
                  <div
                    key={ binding.id ?? index }
                    className={ clsx(
                      "flex flex-col gap-1.5 rounded-lg border border-theme px-2 py-1.5 transition-opacity",
                      silent && "opacity-50"
                    ) }
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="relative grid h-7 w-7 shrink-0 place-items-center rounded-md border border-theme">
                        <span
                          aria-hidden
                          className="pointer-events-none absolute inset-0 rounded-md bg-focus/30"
                          style={ {
                            opacity: `var(${ bindingSignalVarName( binding.id ?? group.target ) }, 0)`
                          } }
                        />
                        <BindingGlyph
                          state={ silent ? "muted" : "live" }
                          className="text-focus"
                        />
                      </span>

                      <span className="min-w-0 flex-1 truncate text-foreground">
                        {source}
                      </span>

                      <MuteSoloButtons
                        layer={ layer }
                        muted={ binding.enabled === false }
                        soloed={ Boolean( binding.solo ) }
                        onMute={ () => toggleMute( index ) }
                        onSolo={ () => toggleSolo( index ) }
                      />

                      <RemoveLayerButton
                        layer={ layer }
                        onRemove={ () => removeAt( index ) }
                      />
                    </div>

                    <ControlledSliderInput
                      name={ `${ bindingsPath }.${ index }.weight` }
                      label="Weight"
                      min={ 0 }
                      max={ 1 }
                      step={ 0.05 }
                    />
                  </div>
                );
              } )}
            </div>
          ) )}
        </div>
      )}
    </div>
  );
}
