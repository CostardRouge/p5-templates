import {
  MAX_ANIM_STEPS, listBreakdownSteps
} from "@/p5/utils/slides/breakdown/deriveSteps";
import buildStartValues from "@/p5/utils/slides/breakdown/startValues";
import {
  buildBreakdownSchedule
} from "@/p5/utils/slides/breakdown/schedule";
import {
  matchesKeyList
} from "@/p5/utils/slides/keyMatch";

export type BreakdownBuild = {
  selection?: "changed" | "all";
  excludeKeys?: string[];
  snapKeys?: string[];
  [ key: string ]: unknown;
};

export type StepParameter = {
  path: string;
  name: string;
  cls: string;
  changed: boolean;
  /** Ticked: the breakdown plays it. */
  kept: boolean;
  start: unknown;
  final: unknown;
};

export type StepRow = {
  id: string;
  label: string;
  parameters: StepParameter[];
  /** A lone top-level parameter is its own step: nothing to unfold. */
  single: boolean;
  keptCount: number;
  /** The step's number on the panel, null when it is left out or too many. */
  number: number | null;
  /** Past the engine's cap: ticked, but it stays at its final value. */
  overflow: boolean;
  /** Where in the loop it starts, 0..1. */
  startsAt: number | null;
};

export type StepsModel = {
  rows: StepRow[];
  /** Parameters each selection offers. */
  changedCount: number;
  allCount: number;
  /** What the breakdown plays: steps, parameters, share of the loop per step. */
  stepCount: number;
  parameterCount: number;
  stepShare: number;
};

type Leaf = Pick<StepParameter, "path" | "name" | "cls" | "changed"> & { value: unknown };

function valueAt(
  values: unknown, path: string
): unknown {
  return path.split( "." ).reduce<unknown>(
    (
      level, segment
    ) => ( level as Record<string, unknown> | undefined )?.[ segment ],
    values
  );
}

/**
 * The breakdown's steps as the form lists them: the engine's own derivation,
 * with what is left out kept in its place. Everything the panel over the canvas
 * shows — order, names, numbers, departure values — is read from the modules
 * that draw it, so the list cannot say something else.
 */
export default function buildStepsModel(
  sketch: Record<string, unknown>,
  build: BreakdownBuild,
  formMeta: { formValues?: unknown;
    formConfiguration?: unknown }
): StepsModel {
  const everything = listBreakdownSteps(
    sketch,
    {
      ...build,
      selection: "all"
    },
    formMeta
  ) as Array<{ id: string;
    label: string;
    leaves: Leaf[] }>;
  const startValues = buildStartValues(
    sketch,
    {
      ...build,
      excludeKeys: []
    } as Parameters<typeof buildStartValues>[ 1 ],
    formMeta
  );
  const allLeaves = everything.flatMap( ( step ) => step.leaves );
  const changedOnly = ( build.selection ?? "changed" ) === "changed";

  let position = 0;

  const rows = everything
    .map( ( step ) => ( {
      ...step,
      leaves: changedOnly ? step.leaves.filter( ( leaf ) => leaf.changed ) : step.leaves
    } ) )
    .filter( ( step ) => step.leaves.length > 0 )
    .map( ( step ): StepRow => {
      const parameters = step.leaves.map( ( leaf ) => ( {
        path: leaf.path,
        name: leaf.name,
        cls: leaf.cls,
        changed: leaf.changed,
        kept: !matchesKeyList(
          leaf.path,
          build.excludeKeys
        ),
        start: valueAt(
          startValues,
          leaf.path
        ),
        final: leaf.value
      } ) );
      const keptCount = parameters.filter( ( parameter ) => parameter.kept ).length;

      if ( keptCount > 0 ) {
        position += 1;
      }

      const overflow = keptCount > 0 && position > MAX_ANIM_STEPS;

      return {
        id: step.id,
        label: step.label,
        parameters,
        single: step.leaves[ 0 ].path === step.id,
        keptCount,
        number: keptCount > 0 && !overflow ? position : null,
        overflow,
        startsAt: null
      };
    } );

  const played = rows.filter( ( row ) => row.number !== null );
  const {
    windows
  } = buildBreakdownSchedule(
    played.length,
    build
  ) as { windows: Array<{ start: number;
    end: number }> };

  played.forEach( (
    row, index
  ) => {
    row.startsAt = windows[ index ].start;
  } );

  return {
    rows,
    changedCount: allLeaves.filter( ( leaf ) => leaf.changed ).length,
    allCount: allLeaves.length,
    stepCount: played.length,
    parameterCount: played.reduce(
      (
        sum, row
      ) => sum + row.keptCount,
      0
    ),
    stepShare: windows.length ? windows[ 0 ].end - windows[ 0 ].start : 0
  };
}
