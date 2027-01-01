import React from "react";
import clsx from "clsx";
import { useController, useFormContext, useWatch } from "react-hook-form";

import { getMetadata } from "@/engines/metadata";
import { recapInput, recapSlices, type RecapSketch } from "@/lib/recap/recap";
import getSketchThumbnailURL from "@/utils/getSketchThumbnailURL";
import { resolveRelativePath } from "../../../../utils/resolveRelativePath";
import { useConditions } from "../../../WhenVisible";
import { CONTROL_CARD_CLASS } from "../../constants/control-bar";
import type { CellPickerConfig, VisibleWhen } from "../../constants/field-config";
import { CardLabelHeader } from "../ControlChrome";

type ControlledCellPickerProps = {
  name: string;
  config: CellPickerConfig;
  label?: string;
  isModified: boolean;
  onReset: (event: React.MouseEvent) => void;
};

const side = (value: unknown) => Math.min(10, Math.max(1, Math.round(Number(value) || 1)));

/** The cells after a press: that one alone, or added to the others, or taken out while one is left. */
export function pressCell(picked: readonly string[], cell: string, many: boolean): string[] {
  if (!many) {
    return [cell];
  }

  return picked.includes(cell)
    ? picked.length > 1
      ? picked.filter((other) => other !== cell)
      : [...picked]
    : [...picked, cell];
}

/**
 * A cell of a grid picked on the grid itself, drawn with the sketches it
 * holds; or several, numbered in the order the camera goes through them.
 */
export default function ControlledCellPicker({ name, config, label, isModified, onReset }: ControlledCellPickerProps) {
  const { control } = useFormContext();
  const { field } = useController({ control, name });
  const parent = name.split(".").slice(0, -1).join(".");
  const path = (relative: string | undefined) => (relative && resolveRelativePath(name, relative)) || name;
  const [columnCount, rowCount, rule] = useWatch({
    control,
    name: [path(config.columns), path(config.rows), path(config.sketches)],
  });
  const conditions = ([] as VisibleWhen[]).concat(config.many ?? []);
  const many = useConditions(parent, conditions) && conditions.length > 0;
  const columns = side(columnCount);
  const rows = side(rowCount);

  const sketches = React.useMemo(
    () => (config.sketches ? recapSlices(getMetadata() as RecapSketch[], recapInput(rule)).sketches : []),
    [config.sketches, rule],
  );

  const cells = Array.from(
    { length: columns * rows },
    (_, index) => `${index % columns},${Math.floor(index / columns)}`,
  );
  const stored = (Array.isArray(field.value) ? field.value : []).filter((cell) => cells.includes(cell));
  const picked: string[] = many ? stored : stored.slice(0, 1);
  // What a smaller grid left out falls back to the first cell, as the sketch does.
  const shown = picked.length ? picked : [cells[0]];
  const fills = rule?.missing !== "empty";

  return (
    <div className={CONTROL_CARD_CLASS}>
      <CardLabelHeader label={label} isModified={isModified} onReset={onReset} holdResetPlace />
      <div
        role="group"
        aria-label={config.label}
        className="mx-auto grid gap-0.5 p-1.5"
        style={{
          gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
          // Never taller than it is wide, whatever the grid.
          maxWidth: `${Math.min(100, (columns / rows) * 80)}%`,
        }}
      >
        {cells.map((cell, index) => {
          const at = shown.indexOf(cell);
          const entry =
            sketches.length && (fills || index < sketches.length) ? sketches[index % sketches.length] : null;
          const [column, row] = cell.split(",").map(Number);

          return (
            <button
              key={cell}
              type="button"
              aria-pressed={at >= 0}
              aria-label={`Column ${column + 1}, row ${row + 1}${many && at >= 0 ? `, stop ${at + 1}` : ""}`}
              title={entry?.name}
              onClick={() => field.onChange(pressCell(shown, cell, many))}
              className={clsx(
                "relative aspect-4/5 min-w-0 rounded-xs bg-foreground/10 bg-cover bg-center transition-opacity focus:outline-hidden focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-focus",
                at >= 0 ? "z-10 ring-2 ring-focus" : "opacity-45 hover:opacity-80",
              )}
              style={
                entry ? { backgroundImage: `url("${getSketchThumbnailURL(entry.engine, entry.name)}")` } : undefined
              }
            >
              {many && at >= 0 && shown.length > 1 && (
                <span className="absolute left-0 top-0 min-w-3.5 bg-focus px-0.5 text-center text-[10px] leading-3.5 tabular-nums text-background">
                  {at + 1}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
