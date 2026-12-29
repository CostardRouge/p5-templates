"use client";

import React from "react";
import clsx from "clsx";

import { FavoriteStar } from "@/components/Favorites/FavoritesEditor";
import { Check, Search, X } from "lucide-react";
import { createPortal } from "react-dom";

import { listEmbeddableSketches, type SketchChoice } from "@/lib/sketchLayerCatalogue";

type SketchPickerDialogProps = {
  open: boolean;
  /** Highlighted on open, so "change the sketch" starts from where you are. */
  value?: string;
  onPick: (choice: SketchChoice) => void;
  onClose: () => void;
  /**
   * Several at once (a list of sketches): the NAMES already chosen. A pick
   * then ticks or unticks a sketch and the dialog stays open until Done.
   */
  picked?: readonly string[];
  /** Which sketches are offered; every one that can be a layer when absent. */
  offers?: (choice: SketchChoice) => boolean;
  /** For a use that only shows thumbnails: a sketch that cannot run as a layer can be picked too. */
  thumbnailsOnly?: boolean;
};

type SketchPickerBodyProps = Omit<SketchPickerDialogProps, "open">;

/** Rows of thumbnails, grouped the way the catalogue is: one band per category. */
type CategoryGroup = {
  label: string;
  choices: SketchChoice[];
};

function groupByCategory(choices: SketchChoice[]): CategoryGroup[] {
  const groups = new Map<string, SketchChoice[]>();

  choices.forEach((choice) => {
    const label = choice.category ?? "uncategorised";
    const existing = groups.get(label);

    if (existing) {
      existing.push(choice);
    } else {
      groups.set(label, [choice]);
    }
  });

  return [...groups.entries()].map(([label, grouped]) => ({
    label,
    choices: grouped,
  }));
}

/**
 * The sketch chooser for an embedded-sketch layer: a searchable grid of the
 * catalogue's own thumbnails, grouped by category.
 *
 * It is a modal rather than a select for one reason — a sketch is a *look*, and
 * 298 names in a dropdown say nothing about which one. The thumbnails already
 * exist (the gallery renders the same files), so the picker costs no new asset
 * pipeline.
 *
 * The same dialog serves both entry points: the palette's "Sketch" tile opens
 * it before creating the layer, and the layer's own "Sketch" field opens it to
 * swap what an existing layer runs.
 */
export default function SketchPickerDialog({ open, ...rest }: SketchPickerDialogProps) {
  // The body mounts with the dialog rather than rendering hidden: its search
  // term then starts empty every time, with no effect resetting it, and the
  // portal is only reached in the browser (both entry points start closed).
  if (!open) {
    return null;
  }

  return <SketchPickerBody {...rest} />;
}

function SketchPickerBody({ value, onPick, onClose, picked, offers, thumbnailsOnly }: SketchPickerBodyProps) {
  const several = picked !== undefined;
  const [query, setQuery] = React.useState("");

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const groups = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    const offered = offers ? listEmbeddableSketches().filter(offers) : listEmbeddableSketches();
    const choices = needle ? offered.filter((choice) => choice.path.toLowerCase().includes(needle)) : offered;
    const byCategory = groupByCategory(choices);

    if (!picked?.length || needle) {
      return byCategory;
    }

    // What is already chosen comes first, in its order: it is what he came to
    // look at, and unticking one should not take a search.
    const byName = new Map(offered.map((choice) => [choice.name, choice]));
    const chosen = picked.flatMap((name) => byName.get(name) ?? []);

    return chosen.length
      ? [
          {
            label: "chosen",
            choices: chosen,
          },
          ...byCategory,
        ]
      : byCategory;
  }, [query, offers, picked]);

  const total = groups.reduce(
    (count, group) => count + (group.label === "chosen" && several ? 0 : group.choices.length),
    0,
  );
  const unavailableCount = thumbnailsOnly
    ? 0
    : groups.reduce((count, group) => count + group.choices.filter((choice) => choice.unavailable).length, 0);

  return createPortal(
    <div
      className="fixed inset-0 z-100 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={several ? "Choose sketches" : "Choose a sketch"}
    >
      <div className="absolute inset-0 bg-black/50 backdrop-blur-xs" onClick={onClose} />

      <div className="relative z-10 flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-theme bg-background shadow-2xl">
        <div className="flex items-center gap-2 border-b border-theme px-4 py-3">
          <h2 className="text-sm font-semibold text-foreground">{several ? "Choose sketches" : "Choose a sketch"}</h2>

          <span className="text-xs tabular-nums text-label/60">{several ? `${picked.length} chosen` : total}</span>

          <div className="relative ml-auto flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-label" />
            <input
              type="search"
              aria-label="Filter sketches"
              value={query}
              autoFocus
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filter by name or category"
              className={clsx(
                "w-full rounded-lg border border-theme bg-hover/30 py-1.5 pl-7 pr-2 text-xs text-foreground",
                "focus:outline-hidden focus:ring-1 focus:ring-focus",
              )}
            />
          </div>

          {several ? (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-foreground px-3 py-1.5 text-xs font-medium text-background transition-opacity hover:opacity-85"
            >
              Done
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-lg p-1.5 text-label transition-colors hover:bg-hover hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-col gap-4 overflow-y-auto p-4">
          {total === 0 && <p className="py-8 text-center text-xs text-label">No sketch matches “{query}”.</p>}

          {/* Named once, at the foot, rather than left to a tooltip: a grid
              with greyed-out tiles and no explanation reads as a bug. */}
          {unavailableCount > 0 && (
            <p className="order-last text-[11px] text-label/70">
              {unavailableCount} greyed-out {unavailableCount === 1 ? "sketch draws" : "sketches draw"} asynchronously
              and can&rsquo;t run as a layer yet.
            </p>
          )}

          {groups.map((group) => (
            <div key={group.label} className="flex flex-col gap-2">
              <span className="text-[0.6875rem] uppercase tracking-[0.08em] text-label/70">{group.label}</span>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                {group.choices.map((choice) => {
                  const unavailable = thumbnailsOnly ? null : choice.unavailable;
                  const rank = several ? picked.indexOf(choice.name) : -1;
                  const chosen = several ? rank >= 0 : choice.path === value;

                  return (
                    <button
                      key={`${group.label}/${choice.path}`}
                      type="button"
                      disabled={Boolean(unavailable)}
                      aria-pressed={several ? chosen : undefined}
                      onClick={() => onPick(choice)}
                      title={unavailable ? `${choice.path} — ${unavailable}` : choice.path}
                      className={clsx(
                        "group relative flex flex-col overflow-hidden rounded-lg border text-left transition",
                        "focus:outline-hidden focus:ring-1 focus:ring-focus",
                        unavailable ? "cursor-not-allowed border-theme opacity-40" : "hover:border-foreground/30",
                        chosen ? "border-focus ring-1 ring-focus" : "border-theme",
                      )}
                    >
                      {choice.favorite && <FavoriteStar />}
                      {several && chosen && (
                        <span className="absolute right-1.5 top-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-foreground text-background">
                          <Check className="h-3 w-3" strokeWidth={3} />
                        </span>
                      )}
                      <img
                        src={choice.thumbnail}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className={clsx("aspect-4/5 w-full bg-hover object-cover", unavailable && "grayscale")}
                      />
                      <span className="truncate px-2 py-1.5 text-[11px] text-foreground/80 group-hover:text-foreground">
                        {choice.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
