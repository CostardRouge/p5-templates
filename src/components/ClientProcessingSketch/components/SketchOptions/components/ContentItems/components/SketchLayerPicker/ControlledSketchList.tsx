"use client";

import React from "react";
import clsx from "clsx";
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Plus, Undo2, X } from "lucide-react";
import { useFormContext, useWatch } from "react-hook-form";

import { getMetadata } from "@/engines/metadata";
import {
  buildRecap,
  parseRecapKey,
  recapKey,
  recapSlices,
  type RecapSketch,
  type RecapSlicesView,
} from "@/lib/recap/recap";
import type { SketchChoice } from "@/lib/sketchLayerCatalogue";
import getSketchThumbnailURL from "@/utils/getSketchThumbnailURL";

import { CONTROL_CARD_CLASS, CONTROL_CARD_HEADER_CLASS } from "../../constants/control-bar";
import type { SketchListConfig } from "../../constants/field-config";
import SketchPickerDialog from "./SketchPickerDialog";
import { cleanNames, moveName, toggleName } from "./sketchList";

type ControlledSketchListProps = {
  /** Form path of the list: an array of sketch names (`recapKey`: another engine's has it in front). */
  name: string;
  config: SketchListConfig;
  label?: string;
};

const DEFAULT_LIMIT = 120;
const EMPTY: readonly string[] = [];

const HEADER_BUTTON_CLASS =
  "flex h-6 w-6 md:h-5 md:w-5 shrink-0 items-center justify-center rounded-md text-label transition-colors hover:bg-hover hover:text-foreground focus:outline-hidden focus-visible:ring-1 focus-visible:ring-focus";

/** The sketches a recap can show, by name: the catalogue less what it never shows. */
let shownByRecap: Map<string, RecapSketch> | null = null;

function recapCatalogue(): Map<string, RecapSketch> {
  shownByRecap ??= new Map(
    buildRecap(getMetadata() as RecapSketch[], {
      year: 9999,
      scope: "all",
    }).sketches.map((sketch) => [recapKey(sketch), sketch]),
  );

  return shownByRecap;
}

/**
 * A list of sketches, chosen by looking at them: thumbnails that are dragged
 * into order, taken out one by one, and added from the catalogue picker.
 *
 * With `rule: "recap"` an EMPTY list is not nothing: the recap then shows what
 * its view picks (a family, a month, the latest), and so does this control.
 * The first change keeps those sketches as his own list, which the view no
 * longer touches until he gives it back.
 */
export default function ControlledSketchList({ name, config, label }: ControlledSketchListProps) {
  const { control, setValue } = useFormContext();
  const parent = name.split(".").slice(0, -1).join(".");
  const sibling = (field: string) => (parent ? `${parent}.${field}` : field);

  const stored = useWatch({
    control,
    name,
  });
  // The recap's rule reads these; the last is the comma-separated text older
  // documents hold in place of the list.
  const [view, year, month, series, typed, quarter] = useWatch({
    control,
    name: [
      sibling("view"),
      sibling("year"),
      sibling("month"),
      sibling("series"),
      sibling("sketch"),
      sibling("quarter"),
    ],
  });

  const byRule = config.rule === "recap";
  const limit = config.limit ?? DEFAULT_LIMIT;

  const own = React.useMemo(() => {
    const picks = cleanNames(Array.isArray(stored) ? stored : EMPTY);

    return picks.length || !byRule ? picks : cleanNames(String(typed ?? "").split(","));
  }, [stored, typed, byRule]);

  const fromRule = React.useMemo(() => {
    if (!byRule || own.length) {
      return EMPTY;
    }

    return recapSlices(getMetadata() as RecapSketch[], {
      view: view as RecapSlicesView,
      year: Math.round(Number(year ?? 2026)),
      month: Math.round(Number(month ?? 1)),
      quarter: Math.round(Number(quarter ?? 1)),
      series: String(series ?? "")
        .trim()
        .toLowerCase(),
    }).sketches.map(recapKey);
  }, [byRule, own, view, year, month, series, quarter]);

  const isOwn = own.length > 0;
  const names = isOwn ? own : fromRule.slice(0, limit);

  const write = (next: readonly string[]) => {
    setValue(name, [...next], {
      shouldDirty: true,
      shouldTouch: true,
    });
  };

  const giveBack = () => {
    write([]);

    if (typed) {
      setValue(sibling("sketch"), "", {
        shouldDirty: true,
      });
    }
  };

  const offers = React.useCallback((choice: SketchChoice) => !byRule || recapCatalogue().has(choice.name), [byRule]);

  const state = isOwn ? "yours" : byRule ? "from the view" : null;

  return (
    <SketchThumbnailList
      label={label}
      names={names}
      strong={isOwn}
      state={state}
      empty={byRule ? "The view has no sketch to show." : "No sketch yet."}
      note={!isOwn && fromRule.length > limit ? `The first ${limit} of ${fromRule.length}.` : undefined}
      actions={
        isOwn && (
          <button
            type="button"
            title={byRule ? "Give the list back to the view" : "Empty the list"}
            aria-label={byRule ? "Give the list back to the view" : "Empty the list"}
            onClick={giveBack}
            className={HEADER_BUTTON_CLASS}
          >
            <Undo2 className="h-3.5 w-3.5 md:h-3 md:w-3" />
          </button>
        )
      }
      offers={offers}
      thumbnailsOnly
      onChange={write}
      onPick={(choice) => write(toggleName(names, choice.name))}
    />
  );
}

type SketchThumbnailListProps = {
  label?: string;
  names: readonly string[];
  /** The label in full ink: the list is his, not a rule's. */
  strong?: boolean;
  /** Said after the count. */
  state?: string | null;
  empty: string;
  note?: string;
  actions?: React.ReactNode;
  offers?: (choice: SketchChoice) => boolean;
  thumbnailsOnly?: boolean;
  /** A sketch was moved or taken out. */
  onChange: (names: string[]) => void;
  /** A sketch was ticked or unticked in the catalogue. */
  onPick: (choice: SketchChoice) => void;
};

/** The card itself: thumbnails to drag, take out and add, whatever holds the list. */
export function SketchThumbnailList({
  label,
  names,
  strong = true,
  state,
  empty,
  note,
  actions,
  offers,
  thumbnailsOnly,
  onChange,
  onPick,
}: SketchThumbnailListProps) {
  const [open, setOpen] = React.useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) {
      onChange(moveName(names, String(active.id), String(over.id)));
    }
  };

  return (
    <div className={CONTROL_CARD_CLASS}>
      <div className={CONTROL_CARD_HEADER_CLASS}>
        <span className="flex min-w-0 items-baseline gap-1.5">
          {label && (
            <span className={clsx("truncate", strong ? "font-medium text-foreground" : "text-label")}>{label}</span>
          )}
          <span className="shrink-0 tabular-nums text-label/70">
            {names.length}
            {state && ` · ${state}`}
          </span>
        </span>

        <span className="flex shrink-0 items-center gap-0.5">
          {actions}
          <button
            type="button"
            title="Add or remove sketches"
            aria-label="Add or remove sketches"
            onClick={() => setOpen(true)}
            className={HEADER_BUTTON_CLASS}
          >
            <Plus className="h-3.5 w-3.5 md:h-3 md:w-3" />
          </button>
        </span>
      </div>

      {names.length === 0 ? (
        <p className="px-2.5 py-2 text-label">{empty}</p>
      ) : (
        <DndContext collisionDetection={closestCenter} onDragEnd={onDragEnd} sensors={sensors}>
          <SortableContext items={[...names]} strategy={rectSortingStrategy}>
            <ul aria-label={label} className="grid max-h-60 grid-cols-5 gap-1 overflow-y-auto p-1.5">
              {names.map((entry) => (
                <SketchTile
                  key={entry}
                  name={entry}
                  onRemove={() => onChange(names.filter((other) => other !== entry))}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}

      {note && <p className="border-t border-theme px-2.5 py-1 text-[11px] text-label/70">{note}</p>}

      <SketchPickerDialog
        open={open}
        picked={names}
        offers={offers}
        thumbnailsOnly={thumbnailsOnly}
        onPick={onPick}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}

function SketchTile({ name, onRemove }: { name: string; onRemove: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: name,
  });
  const sketch = parseRecapKey(name);

  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={clsx("group relative list-none", isDragging && "z-10")}
    >
      <div
        {...attributes}
        {...listeners}
        title={name}
        aria-label={name}
        className={clsx(
          "block aspect-4/5 cursor-grab touch-none overflow-hidden rounded-sm bg-hover active:cursor-grabbing",
          "focus:outline-hidden focus-visible:ring-1 focus-visible:ring-focus",
          isDragging && "opacity-80 shadow-lg ring-1 ring-focus",
        )}
      >
        <img
          src={getSketchThumbnailURL(sketch.engine, sketch.name)}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className="h-full w-full object-cover"
        />
      </div>

      <button
        type="button"
        title={`Remove ${name}`}
        aria-label={`Remove ${name}`}
        onClick={onRemove}
        className={clsx(
          "absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-background/85 text-foreground shadow-sm",
          "opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 focus:outline-hidden focus-visible:opacity-100 focus-visible:ring-1 focus-visible:ring-focus",
        )}
      >
        <X className="h-2.5 w-2.5" strokeWidth={3} />
      </button>
    </li>
  );
}
