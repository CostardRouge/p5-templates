import clsx from "clsx";
import dynamic from "next/dynamic";
import { useWatch } from "react-hook-form";
import type { ReactNode } from "react";
import type {
  FieldConfig,
  VisibleWhen,
} from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/constants/field-config";
import { interactiveScopeFor } from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/BindingAffordance/bindingUtils";

// FieldRenderer is the heavy hub of the option form: it statically pulls in all
// nine Controlled* inputs and recurses through ItemListRenderer (a large
// subtree). Every always-mounted panel — RootSettings (general settings),
// SketchSettings, and the mobile drawer — reaches it through this single
// import, so a *static* import here drags the whole subtree into the sketch
// page's initial compile even though all three panels gate their forms behind a
// collapsed-by-default CollapsibleItem. Loading it as a separate chunk lets the
// dev server skip compiling it until a settings section is actually expanded —
// the same code-split rationale as OptionsPanel's collapsed sections. The
// CollapsibleItem chrome stays static, so there is no loading flash on open.
const FieldRenderer = dynamic(
  () => import("@/components/ClientProcessingSketch/components/SketchOptions/components/FieldRenderer"),
);

// A field renders as a full-bleed band, rather than a padded leaf, when it is
// itself a collapsible group of other fields — a nested-object, or an
// item-list (a collection is a group too, just a homogeneous one). Both
// components self-pad their own header/body with `leafPaddingClassName` (see
// FieldRenderer's nested-object case and ItemListRenderer), so wrapping either
// in the leaf padding here would double it up.
const BAND_COMPONENTS = new Set(["nested-object", "item-list"]);

type GenericObjectFormProps = {
  basePath?: string;
  config: Record<string, FieldConfig>;
  /** Nesting level handed to each field: 0 renders top-level groups as banded
   *  sub-sections (see FieldRenderer's nested-object case). */
  depth?: number;
  /** Horizontal padding applied to LEAF fields only. Groups stay unpadded so
   *  their header band spans the panel edge to edge — the padding lives on the
   *  leaves precisely so the bands don't have to claw it back with negative
   *  margins, which never lined up with the panel's real content box. */
  leafPaddingClassName?: string;
};

// The plugin-INJECTED Interaction panel (config.managed — see getSketchMeta).
// Its field descriptor is present in `config` unconditionally (a static,
// cheap schema), but the panel only shows while the plugin-managed block
// actually exists in the scope's `interactive` namespace — seeded the first
// time a binding picks a live input source, pruned when the last such binding
// goes (see BindingAffordance) — so its lifecycle exactly tracks the value
// block it edits, and a sketch with zero bindings never shows a giant
// "Interaction" settings group. It edits the `interactive` namespace, never
// the sketch parameters.
//
// A sketch-DECLARED interaction config (no `managed` flag — hand-tracking,
// audio, …) never routes through here: it is a real sketch parameter, edited
// at the sketch scope and rendered unconditionally like any other field.
function ManagedInteractionField({
  sketchBasePath,
  fieldName,
  config,
}: {
  sketchBasePath: string;
  fieldName: string;
  config: FieldConfig;
}) {
  const interactiveScope = interactiveScopeFor(sketchBasePath);
  const interaction = useWatch({
    name: `${interactiveScope}.interaction`,
  });

  if (interaction === undefined) {
    return null;
  }

  return <FieldRenderer fieldBasePath={interactiveScope} fieldName={fieldName} config={config} />;
}

// `visibleWhen` in a sketch's own form: a field that only means something for
// some values of a sibling (the recap's month, for the month view) is not
// drawn otherwise. Hiding never clears the value, and a sibling a document
// does not hold hides nothing.
function WhenVisible({
  basePath,
  conditions,
  children,
}: {
  basePath: string;
  conditions: readonly VisibleWhen[];
  children: ReactNode;
}) {
  const values = useWatch({
    name: conditions.map((condition) => (basePath ? `${basePath}.${condition.field}` : condition.field)),
  });

  if (conditions.some((condition, index) => values[index] !== undefined && !condition.in.includes(values[index]))) {
    return null;
  }

  return children;
}

export default function GenericObjectForm({
  basePath = "",
  config,
  depth = 0,
  leafPaddingClassName = "px-3",
}: GenericObjectFormProps) {
  const keys = Object.keys(config);

  // A trailing band ends on its own edge and must sit flush against the
  // section's hairline; a trailing leaf needs a little room under it. The
  // form owns this because the section cannot know how its content ends.
  const endsWithBand = depth === 0 && BAND_COMPONENTS.has(config[keys[keys.length - 1]]?.component ?? "");

  return (
    <div className={clsx("flex flex-col", !endsWithBand && "pb-2")}>
      {keys.map((fieldName, index) => {
        const fieldConfig = config[fieldName];

        if (!fieldConfig) {
          console.warn(`No form config found for field "${fieldName}".`);
          return null;
        }

        if (fieldName === "interaction" && fieldConfig.managed) {
          return (
            <ManagedInteractionField
              key={fieldName}
              sketchBasePath={basePath}
              fieldName={fieldName}
              config={fieldConfig}
            />
          );
        }

        const isBand = depth === 0 && BAND_COMPONENTS.has(fieldConfig.component);
        const previousIsBand =
          depth === 0 && index > 0 && BAND_COMPONENTS.has(config[keys[index - 1]]?.component ?? "");

        // A rule marks every boundary a band takes part in: above a band, and
        // above the field that follows one. Two plain fields in a row are just
        // a list and need none. It lives on the OUTER, unpadded wrapper so it
        // spans the panel even when the field inside carries padding.
        const showRule = index > 0 && (isBand || previousIsBand);

        // A band is full-bleed and sits flush against that hairline; a leaf
        // carries the panel's padding and its own vertical rhythm. The spacing
        // cannot come from a container `gap`: that would also push the bands
        // apart, leaving every separator floating in dead space instead of
        // reading as the top edge of the group it introduces.
        const field = (
          <div key={fieldName} className={clsx(showRule && "border-t border-theme")}>
            <div className={isBand ? undefined : clsx(leafPaddingClassName, "py-1")}>
              <FieldRenderer
                fieldBasePath={basePath}
                fieldName={fieldName}
                config={fieldConfig}
                depth={depth}
                leafPaddingClassName={leafPaddingClassName}
              />
            </div>
          </div>
        );

        if (!fieldConfig.visibleWhen) {
          return field;
        }

        return (
          <WhenVisible
            key={fieldName}
            basePath={basePath}
            conditions={([] as VisibleWhen[]).concat(fieldConfig.visibleWhen)}
          >
            {field}
          </WhenVisible>
        );
      })}
    </div>
  );
}
