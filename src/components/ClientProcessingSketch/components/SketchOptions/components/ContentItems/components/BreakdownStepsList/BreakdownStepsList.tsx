"use client";

import React, {
  useMemo
} from "react";
import {
  useFormContext, useWatch
} from "react-hook-form";
import clsx from "clsx";
import {
  ChevronDown
} from "lucide-react";
import {
  resolveAnimation
} from "@/lib/animationConfig";
import {
  getAnimationBridge
} from "@/lib/animationBridge";
import {
  getEffectiveSlideSettings
} from "@/lib/effectiveSlideSettings";
import useSketch from "@/components/ClientProcessingSketch/components/SketchProvider/hooks/useSketch";
import {
  collectAnimatableKeyPaths
} from "@/p5/utils/slides/breakdown/deriveSteps";
import {
  leaveOut, putBack
} from "@/p5/utils/slides/breakdown/exclusions";
import {
  formatValue
} from "@/p5/utils/slides/breakdown/format";
import {
  useCollapsibleContext
} from "../../../../hooks/useCollapsibleStates";
import {
  usePlayingBreakdown
} from "../../../../hooks/useBreakdownExclusion";
import buildStepsModel, {
  type BreakdownBuild, type StepParameter, type StepRow
} from "./stepsModel";
import useCurrentStep from "./useCurrentStep";

const SELECTIONS = [
  {
    value: "changed",
    label: "Changed"
  },
  {
    value: "all",
    label: "All"
  }
] as const;

const EMPTY_BUILD: BreakdownBuild = {};

// The panel writes its names in capitals; here they read as on the controls,
// which is also what fits the rail.
const NAME_CLASS = "min-w-0 truncate lowercase first-letter:uppercase";

// Just inside a step's window: its exact start still rounds to the one before.
const INSIDE = 1e-4;

function plural(
  count: number, word: string
): string {
  return `${ count } ${ word }${ count === 1 ? "" : "s" }`;
}

function Tick( {
  checked,
  mixed = false,
  label,
  onChange
}: {
  checked: boolean;
  mixed?: boolean;
  label: string;
  onChange: ( checked: boolean ) => void;
} ) {
  return (
    <input
      type="checkbox"
      aria-label={ label }
      checked={ checked }
      ref={ ( element ) => {
        if ( element ) {
          element.indeterminate = mixed;
        }
      } }
      onChange={ ( event ) => onChange( event.target.checked ) }
      className="h-4 w-4 md:h-3.5 md:w-3.5 shrink-0 cursor-pointer accent-foreground"
    />
  );
}

/** One value, drawn as the panel draws it: a box for a switch, a swatch for a colour. */
function Value( {
  value, cls
}: { value: unknown;
  cls: string } ) {
  if ( cls === "booleans" ) {
    return (
      <svg
        viewBox="0 0 10 10"
        role="img"
        aria-label={ value ? "on" : "off" }
        className="h-2.5 w-2.5 shrink-0"
        fill="none"
        stroke="currentColor"
      >
        <rect
          x="0.5"
          y="0.5"
          width="9"
          height="9"
        />
        {value ? <path d="M0.5 0.5 9.5 9.5M9.5 0.5 0.5 9.5" /> : null}
      </svg>
    );
  }

  if ( cls === "colors" && Array.isArray( value ) ) {
    const [
      red,
      green,
      blue,
      alpha = 255
    ] = value as number[];

    return (
      <span
        role="img"
        aria-label={ formatValue( value ) ?? undefined }
        title={ formatValue( value ) ?? undefined }
        className="h-2.5 w-2.5 shrink-0 border border-theme"
        style={ {
          backgroundColor: `rgba(${ red }, ${ green }, ${ blue }, ${ alpha / 255 })`
        } }
      />
    );
  }

  return <span className="truncate">{formatValue( value )}</span>;
}

function Travel( {
  parameter
}: { parameter: StepParameter } ) {
  const still = JSON.stringify( parameter.start ) === JSON.stringify( parameter.final );

  return (
    <span className="ml-auto flex max-w-[50%] shrink-0 items-center gap-1 font-mono tabular-nums text-label">
      {parameter.kept && !still && (
        <>
          <Value value={ parameter.start } cls={ parameter.cls } />
          <span aria-hidden>→</span>
        </>
      )}
      <Value value={ parameter.final } cls={ parameter.cls } />
    </span>
  );
}

type Props = {
  /** Form path of the breakdown's `excludeKeys`. */
  name: string;
  label?: string;
};

/**
 * What the breakdown plays, step by step, and the place to leave things out.
 * It lists the engine's own steps (see stepsModel), in the order they play: an
 * unticked one stays where it is, and clicking a step sends the loop to it.
 *
 * It edits two values: `excludeKeys`, its own field, and the sibling
 * `selection`, whose switch sits in the header because it decides what is
 * listed.
 */
export default function BreakdownStepsList( {
  name,
  label
}: Props ) {
  const {
    control, setValue
  } = useFormContext();
  const [
    {
      activeSlideIndex, sketchFormValues, sketchFormConfiguration
    }
  ] = useSketch();
  const {
    getExpanded, setExpanded
  } = useCollapsibleContext();
  const playing = usePlayingBreakdown()?.path === name;
  const buildPath = name.slice(
    0,
    name.lastIndexOf( "." )
  );
  const build = useWatch( {
    control,
    name: buildPath,
    defaultValue: EMPTY_BUILD
  } ) as BreakdownBuild;

  // A breakdown owned by a slide plays that slide's parameters, a shared one
  // those of whichever slide is open.
  const ownSlide = /^slides\.(\d+)\./.exec( name );
  const slideIndex = ownSlide ? Number( ownSlide[ 1 ] ) : activeSlideIndex;
  const [
    rootSketch,
    slides,
    animation
  ] = useWatch( {
    control,
    name: [
      "sketch",
      "slides",
      "animation"
    ]
  } );
  const slideSketch = slideIndex === undefined ? undefined : slides?.[ slideIndex ]?.sketch;
  const sketch = useMemo(
    () => ( {
      ...rootSketch,
      ...slideSketch
    } ),
    [
      rootSketch,
      slideSketch
    ]
  );
  const model = useMemo(
    () => buildStepsModel(
      sketch,
      build,
      {
        formValues: sketchFormValues,
        formConfiguration: sketchFormConfiguration
      }
    ),
    [
      sketch,
      build,
      sketchFormValues,
      sketchFormConfiguration
    ]
  );
  const current = useCurrentStep(
    playing,
    model.stepCount,
    build
  );

  const {
    duration
  } = resolveAnimation( getEffectiveSlideSettings(
    {
      animation,
      slides
    },
    slideIndex
  ).animation );
  const selection = build.selection ?? "changed";
  const excludeKeys = build.excludeKeys ?? [];
  const listedLeftOut = model.rows.some( ( row ) => row.keptCount < row.parameters.length );

  const write = (
    path: string, value: unknown
  ) => setValue(
    path,
    value,
    {
      shouldDirty: true,
      shouldValidate: true
    }
  );

  // A step stands for its whole group, listed or not: the parameters the
  // « changed » view hides follow the group they belong to.
  const toggle = (
    key: string, kept: boolean
  ) => {
    if ( !kept ) {
      write(
        name,
        leaveOut(
          excludeKeys,
          key
        )
      );

      return;
    }

    const allPaths = collectAnimatableKeyPaths( sketch );

    write(
      name,
      putBack(
        excludeKeys,
        allPaths.filter( ( path ) => path === key || path.startsWith( `${ key }.` ) ),
        allPaths
      )
    );
  };

  const goTo = ( row: StepRow ) => {
    const bridge = getAnimationBridge();

    if ( bridge && row.startsAt !== null ) {
      bridge.setProgression( row.startsAt + INSIDE );
      bridge.redraw();
    }
  };

  const renderParameter = ( parameter: StepParameter ) => (
    <label
      key={ parameter.path }
      title={ parameter.name }
      className="flex min-h-9 md:min-h-6 cursor-pointer select-none items-center gap-2 py-0.5 pl-7 pr-2.5 transition-colors hover:bg-hover/50"
    >
      <Tick
        checked={ parameter.kept }
        label={ parameter.name }
        onChange={ ( kept ) => toggle(
          parameter.path,
          kept
        ) }
      />
      <span
        className={ clsx(
          NAME_CLASS,
          !parameter.kept && "text-label line-through"
        ) }
      >
        {parameter.name}
        {selection === "all" && parameter.changed && <span title="Changed from the default"> *</span>}
      </span>
      <Travel parameter={ parameter } />
    </label>
  );

  const renderRow = ( row: StepRow ) => {
    const expandedKey = `${ buildPath }-step-${ row.id }`;
    const expanded = !row.single && getExpanded(
      expandedKey,
      false
    );
    const lit = row.number !== null && row.number === current;
    const kept = row.keptCount > 0;
    const title = row.overflow
      ? "too many steps, this one stays at its final value"
      : kept
        ? "play from this step"
        : "left out, it stays at its final value";

    return (
      <li key={ row.id }>
        <div
          aria-current={ lit ? "step" : undefined }
          className={ clsx(
            "flex min-h-10 md:min-h-7 items-center gap-2 px-2.5 transition-colors",
            lit ? "bg-foreground/10" : "hover:bg-hover/50"
          ) }
        >
          <Tick
            checked={ kept }
            mixed={ kept && row.keptCount < row.parameters.length }
            label={ row.label }
            onChange={ ( next ) => toggle(
              row.id,
              next
            ) }
          />

          <button
            type="button"
            title={ `${ row.label } — ${ title }` }
            disabled={ row.startsAt === null }
            onClick={ () => goTo( row ) }
            className="flex min-w-0 flex-1 items-center gap-2 self-stretch text-left enabled:cursor-pointer"
          >
            <span className="w-4 shrink-0 text-right font-mono tabular-nums text-label">
              {row.number ?? "–"}
            </span>
            <span
              className={ clsx(
                NAME_CLASS,
                !kept && "text-label line-through",
                row.overflow && "text-label"
              ) }
            >
              {row.label}
              {row.single && selection === "all" && row.parameters[ 0 ].changed && <span title="Changed from the default"> *</span>}
            </span>
            {row.single && <Travel parameter={ row.parameters[ 0 ] } />}
          </button>

          {!row.single && (
            <button
              type="button"
              aria-expanded={ expanded }
              aria-label={ `Parameters of ${ row.label }` }
              onClick={ () => setExpanded(
                expandedKey,
                !expanded
              ) }
              className="-mr-1 flex shrink-0 cursor-pointer items-center gap-1 self-stretch px-1 font-mono tabular-nums text-label hover:text-foreground"
            >
              {row.keptCount < row.parameters.length
                ? `${ row.keptCount }/${ row.parameters.length }`
                : row.parameters.length}
              <ChevronDown
                className={ clsx(
                  "h-4 w-4 md:h-3 md:w-3 transition-transform",
                  !expanded && "-rotate-90"
                ) }
              />
            </button>
          )}
        </div>

        {expanded && row.parameters.map( renderParameter )}
      </li>
    );
  };

  return (
    <div className="overflow-hidden rounded-lg border border-theme bg-background">
      <div className="flex items-center justify-between gap-2 border-b border-theme bg-foreground/5 px-2.5 py-1.5 md:py-1">
        <span className="min-w-0 truncate text-label">{label}</span>
        <span
          role="radiogroup"
          aria-label="Parameters to play"
          className="flex shrink-0 gap-0.5"
        >
          {SELECTIONS.map( ( option ) => (
            <button
              key={ option.value }
              type="button"
              role="radio"
              aria-checked={ selection === option.value }
              onClick={ () => write(
                `${ buildPath }.selection`,
                option.value
              ) }
              className={ clsx(
                "cursor-pointer rounded-md px-2 py-1.5 md:py-0.5 transition-colors",
                selection === option.value
                  ? "bg-foreground text-background"
                  : "text-label hover:bg-hover hover:text-foreground"
              ) }
            >
              {option.label}
              {" "}
              <span className="font-mono tabular-nums">
                {option.value === "all" ? model.allCount : model.changedCount}
              </span>
            </button>
          ) )}
        </span>
      </div>

      {model.rows.length === 0 ? (
        <p className="px-2.5 py-2 text-label">
          Nothing differs from the sketch&apos;s defaults yet. Change a parameter, or play All.
        </p>
      ) : (
        <>
          <div className="flex min-h-9 md:min-h-6 items-center justify-between gap-2 px-2.5 text-label">
            <span className="min-w-0 truncate tabular-nums">
              {model.stepCount === 0
                ? "Everything is left out"
                : `${ plural(
                  model.stepCount,
                  "step"
                ) } · ${ plural(
                  model.parameterCount,
                  "parameter"
                ) } · ${ ( model.stepShare * duration ).toFixed( 1 ) } s each`}
            </span>
            {listedLeftOut && (
              <button
                type="button"
                onClick={ () => write(
                  name,
                  []
                ) }
                className="shrink-0 cursor-pointer underline-offset-2 hover:text-foreground hover:underline"
              >
                Put all back
              </button>
            )}
          </div>
          <ol className="border-t border-theme pb-1">
            {model.rows.map( renderRow )}
          </ol>
          {selection === "all" && model.changedCount > 0 && model.changedCount < model.allCount && (
            <p className="border-t border-theme px-2.5 py-1.5 md:py-1 text-label">
              * changed from the default
            </p>
          )}
        </>
      )}
    </div>
  );
}
