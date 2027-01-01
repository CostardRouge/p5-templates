"use client";

import { ChevronDown } from "lucide-react";
import { useFormContext, useWatch } from "react-hook-form";

import { REEL_TRANSITION_NAMES, REEL_TRANSITIONS, reelTransition, reelTransitionOf } from "@/lib/carousel/openings";
import type { ReelTransition } from "@/lib/carousel/openings";
import { listEmbeddableSketches } from "@/lib/sketchLayerCatalogue";
import { SequenceTransitionSchema } from "@/types/sketch.types";
import { CONTROL_BAR_CLASS, CONTROL_CHEVRON_CLASS } from "../../constants/control-bar";
import { BarLabelSegment } from "../ControlChrome";
import { SketchThumbnailList } from "../SketchLayerPicker/ControlledSketchList";
import { movedOpening, reelNames, reelWith, type ReelScene } from "../SketchLayerPicker/reelSketches";

type ControlProps = {
  name: string;
  itemPath: string;
  label?: string;
  isModified?: boolean;
  onReset?: (event: React.MouseEvent) => void;
};

type Option = { value: string; label: string; disabled?: boolean };

/** The one-line bar with a native select laid over it, as every select of the form. */
function BarSelect({
  label,
  value,
  options,
  onChange,
  isModified,
  onReset,
}: {
  label?: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  isModified?: boolean;
  onReset?: (event: React.MouseEvent) => void;
}) {
  return (
    <div className={`${CONTROL_BAR_CLASS} focus-within:ring-1 focus-within:ring-focus`}>
      <BarLabelSegment label={label} isModified={isModified} onReset={onReset} />
      <span className="pointer-events-none flex min-w-0 flex-1 items-center justify-between gap-1 px-2.5">
        <span className="truncate">{options.find((option) => option.value === value)?.label ?? "--"}</span>
        <ChevronDown className={CONTROL_CHEVRON_CLASS} />
      </span>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

const named = (entry: unknown): string => {
  const title = (entry as { title?: unknown } | undefined)?.title;

  return typeof title === "string" ? title.trim() : "";
};

/**
 * What the loop opens on: one of a reel's scenes, or one of the looks a window
 * goes through, by the words they carry. The first image of a slide is what a
 * still, a thumbnail and a feed show.
 */
export function OpensOnPicker({ name, itemPath, label, isModified, onReset }: ControlProps) {
  const { setValue, control } = useFormContext();
  const item = useWatch({
    control,
    name: itemPath,
  }) as { type?: string; scenes?: unknown[]; looks?: unknown[]; steps?: unknown[]; opensOn?: number } | undefined;
  const reel = item?.type === "sequence";
  const count = (reel ? item?.scenes : item?.looks)?.length ?? 0;
  const words = (reel ? item?.scenes : item?.steps) ?? [];
  const held = item?.opensOn ?? 0;

  return (
    <BarSelect
      label={label}
      // One that is no longer there plays as if none had been picked.
      value={String(held > count ? 0 : held)}
      options={[
        {
          value: "0",
          label: reel ? "The start of the reel" : "The first one",
        },
        ...Array.from(
          {
            length: count,
          },
          (_, index) => ({
            value: String(index + 1),
            // Without words of its own, the band's stand there.
            label: `${index + 1}. ${named(words[index]) || "The band's title"}`,
          }),
        ),
      ]}
      onChange={(value) =>
        setValue(name, Number(value), {
          shouldDirty: true,
          shouldTouch: true,
        })
      }
      isModified={isModified}
      onReset={onReset}
    />
  );
}

/**
 * One transition for the whole reel, written on each of its scenes: it holds
 * nothing itself, and says "Mixed" when the scenes do not agree. Each scene
 * keeps its own settings below, for one that should stand out.
 */
export function ReelTransitionPicker({ itemPath, label }: Pick<ControlProps, "itemPath" | "label">) {
  const { setValue, getValues, control } = useFormContext();
  const scenes = useWatch({
    control,
    name: `${itemPath}.scenes`,
  }) as { transition?: { effect?: { kind?: string } } }[] | undefined;
  const kinds = new Set((scenes ?? []).map((scene) => scene?.transition?.effect?.kind));
  const [kind] = kinds;
  const shared = kinds.size === 1 ? reelTransitionOf(kind) : undefined;

  if (!scenes?.length) {
    return null;
  }

  return (
    <BarSelect
      label={label}
      value={shared ?? ""}
      options={[
        // Never a choice: what the scenes say when it is none of these.
        ...(shared
          ? []
          : [
              {
                value: "",
                label: kinds.size > 1 ? "Mixed" : "Set on each scene",
                disabled: true,
              },
            ]),
        ...REEL_TRANSITIONS.map((entry) => ({
          value: entry,
          label: REEL_TRANSITION_NAMES[entry],
        })),
      ]}
      onChange={(value) => {
        const held = getValues(`${itemPath}.scenes`) as Record<string, unknown>[];

        // The whole list at once: one change, one undo.
        setValue(
          `${itemPath}.scenes`,
          held.map((scene) => ({
            ...scene,
            transition: SequenceTransitionSchema.parse(reelTransition(value as ReelTransition)),
          })),
          {
            shouldDirty: true,
            shouldTouch: true,
          },
        );
      }}
    />
  );
}

const pathOf = (name: string) => listEmbeddableSketches().find((choice) => choice.name === name)?.path ?? name;

/**
 * The sketches of a reel by their thumbnails: dragged into order, taken out,
 * added from the catalogue. It holds nothing of its own: it writes the scenes,
 * which keep their settings below. The loop keeps its length, so fewer
 * sketches stay on screen longer.
 */
export function ReelSketchList({ itemPath, label }: Pick<ControlProps, "itemPath" | "label">) {
  const { setValue, getValues, control } = useFormContext();
  const scenes = useWatch({
    control,
    name: `${itemPath}.scenes`,
  }) as ReelScene[] | undefined;
  const names = reelNames(scenes ?? []);

  if (!names) {
    return null;
  }

  const write = (next: string[]) => {
    // A reel with no sketch left has no list to add one back from.
    if (!next.length) {
      return;
    }

    const held = getValues(`${itemPath}.scenes`) as ReelScene[];
    const opensOn = Number(getValues(`${itemPath}.opensOn`)) || 0;
    const made = reelWith(held, next, pathOf);
    const opening = movedOpening(held, made, opensOn);
    const touched = {
      shouldDirty: true,
      shouldTouch: true,
    };

    setValue(`${itemPath}.scenes`, made, touched);

    if (opening !== opensOn) {
      setValue(`${itemPath}.opensOn`, opening, touched);
    }
  };

  return (
    <SketchThumbnailList
      label={label}
      names={names}
      empty="No sketch yet."
      onChange={write}
      onPick={(choice) =>
        write(names.includes(choice.name) ? names.filter((name) => name !== choice.name) : [...names, choice.name])
      }
    />
  );
}
