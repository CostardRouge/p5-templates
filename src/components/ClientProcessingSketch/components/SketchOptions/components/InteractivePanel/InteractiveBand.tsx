"use client";

import React, {
  useEffect, useLayoutEffect, useMemo, useRef
} from "react";
import {
  ChevronDown
} from "lucide-react";
import clsx from "clsx";

import {
  bindingSignalVarName
} from "@/lib/channelBridge";
import {
  usePersistedToggle
} from "@/hooks/usePersistedToggle";
import useSketch from "@/components/ClientProcessingSketch/components/SketchProvider/hooks/useSketch";
import ControlledSliderInput
  from "../ContentItems/components/ControlledSliderInput/ControlledSliderInput";
import {
  type Binding, bindingSourceLabel, humanizeTarget
} from "../ContentItems/components/BindingAffordance/bindingUtils";
import BindingGlyph from "../ContentItems/components/BindingAffordance/BindingGlyph";
import {
  LEFT_RAIL_WIDTH, RIGHT_RAIL_WIDTH, STUDIO_INTERACTIVE_HEIGHT_VAR
} from "../../constants/drawer-events";
import {
  type BindingGroup, fieldsByTarget, isLayerSilent, orderGroupsByForm
} from "./bindingGroups";
import {
  MuteSoloButtons, RemoveLayerButton
} from "./LayerButtons";
import LiveParameterValue from "./LiveParameterValue";
import useBindingMixer from "./useBindingMixer";

const STORAGE_KEY = "sketchbook:interactive-band";

const HEIGHT = {
  open: "6.5rem",
  collapsed: "2.5rem"
};

const FOCUS_CLASS =
  "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus";

/** The signal a layer sends, as a thin line along the bottom of its box. */
function SignalLine( {
  binding
}: { binding: Binding } ) {
  return (
    <span
      aria-hidden
      className="binding-iridescent pointer-events-none absolute bottom-0 left-0 h-0.5"
      style={ {
        width: `clamp(0%, calc(var(${ bindingSignalVarName( binding.id ?? binding.target ) }, 0) * 100%), 100%)`
      } }
    />
  );
}

/**
 * The mixer of the DOCKED layout: a band across the top, between the two rails,
 * as the filmstrip is across the bottom. One column per driven parameter, in the
 * order the Controls rail lists them, one channel per layer. Collapsed it is a
 * single row of meters.
 *
 * It takes its room rather than covering the sketch: it publishes its height
 * through `STUDIO_INTERACTIVE_HEIGHT_VAR` and the viewport (SketchPage) starts
 * below it. A scope with no binding has no band, and gives the room back.
 */
export default function InteractiveBand( {
  basePath
}: {
  /** "sketch" or "slides.N.sketch", as for the Controls form. */
  basePath: string;
} ) {
  const mixer = useBindingMixer( basePath );
  const {
    list, anySolo, activeCount
  } = mixer;
  const [
    {
      sketchFormConfiguration
    }
  ] = useSketch();
  const fields = useMemo(
    () => fieldsByTarget( sketchFormConfiguration ),
    [
      sketchFormConfiguration
    ]
  );
  const [
    open,
    setOpen
  ] = usePersistedToggle( STORAGE_KEY );

  const present = list.length > 0;
  const height = open ? HEIGHT.open : HEIGHT.collapsed;

  useLayoutEffect(
    () => {
      if ( !present ) {
        return;
      }

      const root = document.documentElement;

      root.style.setProperty(
        STUDIO_INTERACTIVE_HEIGHT_VAR,
        height
      );

      return () => {
        root.style.removeProperty( STUDIO_INTERACTIVE_HEIGHT_VAR );
      };
    },
    [
      present,
      height
    ]
  );

  // Opening replaces the row that was clicked: the keyboard's place moves to
  // the band's own switch, and the clicked parameter's column into sight.
  const toggleRef = useRef<HTMLButtonElement>( null );
  const stripRef = useRef<HTMLDivElement>( null );
  const revealRef = useRef<string | null>( null );

  const openOn = ( target: string ) => {
    revealRef.current = target;
    setOpen( true );
  };

  useEffect(
    () => {
      const target = revealRef.current;

      if ( !open || target === null ) {
        return;
      }

      revealRef.current = null;
      toggleRef.current?.focus( {
        preventScroll: true
      } );
      [
        ...( stripRef.current?.children ?? [] )
      ].find( ( column ) => ( column as HTMLElement ).dataset.target === target )
        ?.scrollIntoView( {
          block: "nearest",
          inline: "nearest"
        } );
    },
    [
      open
    ]
  );

  if ( !present ) {
    return null;
  }

  const groups = orderGroupsByForm(
    mixer.groups,
    fields
  );
  const layerCount = `${ list.length } layer${ list.length === 1 ? "" : "s" }`;
  const count = anySolo ? `${ activeCount } of ${ list.length } solo` : layerCount;

  return (
    <section
      aria-label="Interactive"
      className="absolute top-12 z-40 flex glass border-b border-theme text-xs overflow-hidden transition-[height] duration-200 ease-out motion-reduce:transition-none"
      style={ {
        left: LEFT_RAIL_WIDTH,
        right: RIGHT_RAIL_WIDTH,
        height: `var(${ STUDIO_INTERACTIVE_HEIGHT_VAR }, 0px)`
      } }
    >
      {/* Fixed heights inside, one pixel short for the rule: the band's own
          height is what animates, and it uncovers its content. */}
      <button
        ref={ toggleRef }
        type="button"
        aria-expanded={ open }
        aria-label={ `Interactive, ${ count }` }
        title={ open ? "Collapse" : "Expand" }
        onClick={ () => setOpen( !open ) }
        className={ clsx(
          "relative w-28 shrink-0 border-r border-theme text-left text-foreground transition-colors hover:bg-hover",
          FOCUS_CLASS,
          open ? "h-[calc(6.5rem-1px)]" : "h-[calc(2.5rem-1px)]"
        ) }
      >
        <span
          className={ clsx(
            "absolute inset-x-3 flex items-center gap-1.5",
            open ? "top-2.5" : "inset-y-0"
          ) }
        >
          <BindingGlyph state={ activeCount > 0 ? "live" : "muted" } />
          <span className="truncate font-medium">{open ? "Interactive" : count}</span>
        </span>
        {open && (
          <span className="absolute left-8 top-7 text-label">{count}</span>
        )}
        <ChevronDown
          className={ clsx(
            "absolute right-2.5 h-3.5 w-3.5 text-label transition-transform",
            open ? "bottom-2.5 rotate-180" : "top-3"
          ) }
        />
      </button>

      {/* Beside the switch, not inside it: a button holds no button. */}
      {open && anySolo && (
        <button
          type="button"
          onClick={ mixer.clearSolos }
          className={ clsx(
            "absolute left-1.5 top-[4.375rem] h-7 rounded-md px-1.5 text-amber-400 transition-colors hover:bg-amber-400/15",
            FOCUS_CLASS
          ) }
        >
          Clear solo
        </button>
      )}

      <div
        ref={ stripRef }
        className="flex min-w-0 flex-1 overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:thin]"
      >
        {groups.map( ( group ) => ( open ? (
          <ParameterColumn
            key={ group.target }
            group={ group }
            basePath={ basePath }
            field={ fields.get( group.target ) }
            mixer={ mixer }
          />
        ) : (
          <ParameterCell
            key={ group.target }
            group={ group }
            anySolo={ anySolo }
            onOpen={ () => openOn( group.target ) }
          />
        ) ) )}
      </div>
    </section>
  );
}

/** Collapsed: a parameter, what drives it, and its first layer's signal. */
function ParameterCell( {
  group, anySolo, onOpen
}: {
  group: BindingGroup;
  anySolo: boolean;
  onOpen: () => void;
} ) {
  // The layer that is heard, so a muted first one does not leave a cell that
  // moves on the canvas with a flat meter.
  const shown = group.items.find( ( {
    binding
  } ) => !isLayerSilent(
    binding,
    anySolo
  ) ) ?? group.items[ 0 ];
  const silent = isLayerSilent(
    shown.binding,
    anySolo
  );

  return (
    <button
      type="button"
      onClick={ onOpen }
      className={ clsx(
        "relative flex h-[calc(2.5rem-1px)] flex-[1_0_auto] items-center gap-1.5 whitespace-nowrap border-r border-theme px-3 transition-colors last:border-r-0 hover:bg-hover",
        FOCUS_CLASS
      ) }
    >
      <span
        className={ clsx(
          "flex items-center gap-1.5",
          silent && "opacity-50"
        ) }
      >
        <span className="text-foreground">{humanizeTarget( group.target )}</span>
        <span className="text-label">
          {bindingSourceLabel( shown.binding )}
          {group.items.length > 1 && ` +${ group.items.length - 1 }`}
        </span>
      </span>
      {!silent && <SignalLine binding={ shown.binding } />}
    </button>
  );
}

/** Open: a parameter with its live value, and one channel per layer. */
function ParameterColumn( {
  group, basePath, field, mixer
}: {
  group: BindingGroup;
  basePath: string;
  field: React.ComponentProps<typeof LiveParameterValue>[ "field" ];
  mixer: ReturnType<typeof useBindingMixer>;
} ) {
  const label = humanizeTarget( group.target );

  return (
    <div
      role="group"
      aria-label={ label }
      data-target={ group.target }
      className="h-[calc(6.5rem-1px)] shrink-0 border-r border-theme px-2.5 pt-2"
    >
      <div className="flex h-4 items-center gap-1.5 text-[0.6875rem]">
        <span
          title={ label }
          className="min-w-0 truncate uppercase tracking-[0.08em] text-label"
        >
          {label}
        </span>
        {group.items.length > 1 && (
          <span className="tabular-nums text-label/70">{group.items.length}</span>
        )}
        <LiveParameterValue
          basePath={ basePath }
          target={ group.target }
          field={ field }
          bindings={ mixer.list }
          className="ml-auto max-w-[60%] shrink-0 truncate font-mono tabular-nums text-foreground"
        />
      </div>

      <div className="flex gap-4 pt-1">
        {group.items.map( ( {
          binding, index
        } ) => {
          const silent = isLayerSilent(
            binding,
            mixer.anySolo
          );
          const source = bindingSourceLabel( binding );
          const layer = `${ source } on ${ label }`;

          return (
            <div
              key={ binding.id ?? index }
              className={ clsx(
                "w-43 transition-opacity",
                silent && "opacity-50"
              ) }
            >
              <div className="flex items-center gap-1.5">
                <BindingGlyph state={ silent ? "muted" : "live" } />
                <span
                  title={ source }
                  className="min-w-0 flex-1 truncate text-foreground"
                >
                  {source}
                </span>
                <RemoveLayerButton
                  layer={ layer }
                  onRemove={ () => mixer.removeAt( index ) }
                />
              </div>

              <div className="flex items-center gap-0.5 pt-0.5">
                <div className="relative min-w-0 flex-1 overflow-hidden rounded-lg">
                  <ControlledSliderInput
                    name={ `${ mixer.bindingsPath }.${ index }.weight` }
                    label="Weight"
                    min={ 0 }
                    max={ 1 }
                    step={ 0.05 }
                  />
                  {!silent && <SignalLine binding={ binding } />}
                </div>
                <MuteSoloButtons
                  layer={ layer }
                  muted={ binding.enabled === false }
                  soloed={ Boolean( binding.solo ) }
                  onMute={ () => mixer.toggleMute( index ) }
                  onSolo={ () => mixer.toggleSolo( index ) }
                />
              </div>
            </div>
          );
        } )}
      </div>
    </div>
  );
}
