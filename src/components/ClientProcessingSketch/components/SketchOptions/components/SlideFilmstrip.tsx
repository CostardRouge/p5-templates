import { type KeyboardEvent, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { GalleryHorizontalEnd, Plus } from "lucide-react";
import { horizontalListSortingStrategy, SortableContext } from "@dnd-kit/sortable";
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { restrictToParentElement } from "@dnd-kit/modifiers";
import clsx from "clsx";
import { useFormContext, useWatch } from "react-hook-form";

import type { SlideOption } from "@/types/sketch.types";
import { mergeSlideOverride } from "@/lib/effectiveSlideSettings";
import { SortableRow } from "@/components/ClientProcessingSketch/components/SketchOptions/components/SortableRow";
import { indexToLetters } from "@/utils/slideNaming";
import CollapsibleItem from "@/components/CollapsibleItem";
import type { CarouselInput } from "@/lib/carousel/carousel";
import type { CarouselPreviewer } from "./CarouselDialog";
import { arrowStep, slideAfterStep } from "./filmstripKeys";
import SlideThumbnail from "./SlideThumbnail";

// Opened now and then: its builder stays out of the page until it is.
const CarouselDialog = dynamic(() => import("./CarouselDialog"));

export type SlideFilmstripProps = {
  slideFields: any[];
  slides?: SlideOption[];
  thumbnails: Record<string, string>;
  activeIndex: number | undefined;
  isAdding: boolean;
  onSelect: (index: number) => void;
  onReorder: (oldIndex: number, newIndex: number) => void;
  onAdd: () => void;
  onDuplicate: (index: number) => void;
  onDelete: (index: number) => void;
  onRename: (index: number, newName: string) => void;
  /** What a carousel is made from, read when the dialog opens; null where slides cannot carry layers. */
  readCarouselInput: (() => CarouselInput) | null;
  onBuildCarousel: (document: Record<string, unknown>) => void;
  /** Draws the slides a carousel would make, without making them. */
  onPreviewCarousel?: CarouselPreviewer;
  /** Thumbnail height in px — the strip's own height derives from it. */
  thumbnailHeight?: number;
  /** The empty invite's height, where its container has a fixed one to fill; its content's otherwise. */
  emptyHeight?: string;
  className?: string;
};

type SizeOverride = { width?: number; height?: number };

/**
 * The "add a slide" slot: a dashed tile the shape and size of the slide that
 * pressing it would create, so it reads as the next position in the deck
 * rather than as a button parked next to it. Used by both branches below —
 * an empty deck is the same row with nothing but this slot in it.
 */
function AddSlideTile({
  onAdd,
  disabled,
  height,
  aspectRatio,
  label,
}: {
  onAdd: () => void;
  disabled: boolean;
  height: number;
  aspectRatio: number;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onAdd}
      disabled={disabled}
      className="flex shrink-0 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-theme text-label hover:bg-hover hover:text-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      style={{
        height,
        width: Math.round(height * aspectRatio),
      }}
      aria-label={label}
      title={label}
    >
      <Plus className="h-4 w-4" />
    </button>
  );
}

/**
 * The empty-deck invite: one compact row (icon + a short line), the same
 * visual weight as the panel's other compact rows (a PanelSection header, the
 * Interactive mixer's collapsed header) rather than a full-height dashed tile
 * with a paragraph under it. Adding the first slide promotes the whole
 * current state (see useSlideManagement), so there is nothing to configure
 * and nothing to lose — the copy says exactly that in one line.
 */
function EmptyDeckRow({
  onAdd,
  onCarousel,
  disabled,
  height,
}: {
  onAdd: () => void;
  onCarousel: (() => void) | null;
  disabled: boolean;
  height?: string;
}) {
  return (
    <div className="flex items-stretch" style={{ height }}>
      <button
        type="button"
        onClick={onAdd}
        disabled={disabled}
        className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2.5 text-left transition-colors hover:bg-hover disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-dashed border-theme text-label">
          <Plus className="h-3.5 w-3.5" />
        </span>
        <span className="min-w-0 flex-1 truncate text-xs text-label">Add a slide to start a collection</span>
      </button>
      {onCarousel && (
        <button
          type="button"
          onClick={onCarousel}
          className="flex shrink-0 items-center gap-1.5 px-3 text-xs text-label transition-colors hover:bg-hover hover:text-foreground"
        >
          <GalleryHorizontalEnd className="h-3.5 w-3.5" />
          Make a carousel
        </button>
      )}
    </div>
  );
}

/**
 * Horizontal strip of slide thumbnails — the deck laid out in the page body,
 * Keynote-style, instead of folded into an options accordion. Slides are a
 * collection of variants (each one on its way to being a preset), not a
 * timeline: the strip deliberately stays separate from the animation
 * progression bar.
 *
 * The card grows and shrinks between the compact empty invite and the full
 * thumbnail row: two `CollapsibleItem`s with complementary `expanded` booleans
 * (no header of their own — the row IS the content), stacked in one column, so
 * exactly one is at its natural height and the other at zero at a time. That
 * reuses the same grid-template-rows animation every other expand/collapse in
 * this app already runs on, rather than a bespoke height transition.
 */
export default function SlideFilmstrip({
  slideFields,
  slides,
  thumbnails,
  activeIndex,
  isAdding,
  onSelect,
  onReorder,
  onAdd,
  onDuplicate,
  onDelete,
  onRename,
  readCarouselInput,
  onBuildCarousel,
  onPreviewCarousel,
  thumbnailHeight = 72,
  emptyHeight,
  className,
}: SlideFilmstripProps) {
  const { control } = useFormContext();
  const [carouselInput, setCarouselInput] = useState<CarouselInput | null>(null);
  const openCarousel = readCarouselInput ? () => setCarouselInput(readCarouselInput()) : null;

  // Per-slide aspect ratio: the slide's own size override wins, the global
  // canvas size fills in — same precedence as getEffectiveSlideSettings, so
  // thumbnails keep the shape of what they render.
  const globalSize = useWatch({
    control,
    name: "size",
  }) as SizeOverride | undefined;

  const slideIds = slideFields.map((field) => field.id);

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: {
        distance: 6,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 120,
        tolerance: 8,
      },
    }),
    useSensor(KeyboardSensor),
  );

  const stripRef = useRef<HTMLDivElement>(null);
  // A keyboard drag moves its tile with the same arrows: while one runs, they are its own.
  const draggingRef = useRef(false);

  // On a thumbnail, Left and Right go to the neighbouring slide. The strip
  // scrolls sideways, so the browser would otherwise spend the key on that
  // scroll. Focus follows the slide, which is what makes a second press go on.
  const handleStripKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = arrowStep(event);

    if (!step || draggingRef.current) {
      return;
    }

    const target = event.target as HTMLElement;

    // In the name being typed, an arrow moves the caret.
    if (target.closest("input, textarea, [contenteditable='true']")) {
      return;
    }

    const tile = target.closest<HTMLElement>("[data-slide-index]");

    if (!tile) {
      return;
    }

    // Also at either end: the key is the slides', it never scrolls the strip.
    event.preventDefault();

    const next = slideAfterStep(Number(tile.dataset.slideIndex), step, slideFields.length);

    if (next === null) {
      return;
    }

    onSelect(next);

    const nextTile = stripRef.current?.querySelector<HTMLElement>(`[data-slide-index="${next}"] [data-slide-tile]`);

    nextTile?.focus({
      preventScroll: true,
    });
    nextTile?.scrollIntoView?.({
      block: "nearest",
      inline: "nearest",
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    draggingRef.current = false;

    const { active, over } = event;

    if (!over || active.id === over.id) {
      return;
    }

    const oldIndex = slideIds.indexOf(String(active.id));
    const newIndex = slideIds.indexOf(String(over.id));

    if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) {
      return;
    }

    onReorder(oldIndex, newIndex);
  };

  const aspectRatioFor = (index: number): number => {
    const merged = mergeSlideOverride(globalSize, slides?.[index]?.size as SizeOverride | undefined);
    const ratio = merged?.width && merged?.height ? merged.width / merged.height : 0.8;

    // Clamp so one extreme banner format cannot eat the whole strip.
    return Math.min(2.4, Math.max(0.4, ratio));
  };

  // A new slide inherits the active slide's settings (see useSlideManagement),
  // so the add slot takes that slide's shape — and the canvas's when the deck
  // is empty (an out-of-range index resolves to the global size).
  const addAspectRatio = aspectRatioFor(activeIndex ?? -1);

  const hasSlides = slideFields.length > 0;

  // No header of their own (an empty fragment) — the row itself is the whole
  // content, and there's nothing to click-toggle: `expanded` is driven purely
  // by the slide count, never by the user.
  return (
    <div className={clsx("flex flex-col", className)}>
      <CollapsibleItem expanded={!hasSlides} header={() => <></>}>
        <EmptyDeckRow onAdd={onAdd} onCarousel={openCarousel} disabled={isAdding} height={emptyHeight} />
      </CollapsibleItem>

      <CollapsibleItem expanded={hasSlides} header={() => <></>}>
        <DndContext
          collisionDetection={closestCenter}
          onDragStart={() => {
            draggingRef.current = true;
          }}
          onDragCancel={() => {
            draggingRef.current = false;
          }}
          onDragEnd={handleDragEnd}
          sensors={sensors}
          modifiers={[restrictToParentElement]}
        >
          <div
            ref={stripRef}
            onKeyDown={handleStripKeyDown}
            // items-center now that a slide is a bare thumbnail: the name
            // moved inside the tile, so every item in the row — add slot
            // included — is one rectangle of the same height and they
            // centre cleanly.
            // The padding is deliberately UNIFORM (p-2 = 8px): the tile's
            // 8px radius is only concentric with the filmstrip card's 16px
            // one when the inset is the same on every side (8 = 16 - 8).
            // Splitting it back into px-3/py-1.5 breaks that on both axes
            // at once.
            // touch-pan-x: a vertical drag started on a thumbnail must fall
            // through to the drawer's own scroll instead of being eaten
            // here.
            // scroll-px-2: a slide an arrow key brings into view keeps the
            // strip's own padding beside it instead of sitting on the edge.
            className="flex w-full items-center gap-2 overflow-x-auto overflow-y-hidden touch-pan-x scroll-px-2 p-2"
          >
            <SortableContext items={slideIds} strategy={horizontalListSortingStrategy}>
              {slideFields.map((field, index) => {
                const slide = slides ? slides[index] : (field.value as SlideOption);
                const id = field.id;
                const thumbnail = thumbnails[id] || null;
                const name = slide?.name || indexToLetters(index);
                const aspectRatio = aspectRatioFor(index);

                return (
                  <SortableRow key={id} id={id}>
                    {(dragBinder) => (
                      <div
                        className="shrink-0"
                        data-slide-index={index}
                        style={{
                          width: Math.round(thumbnailHeight * aspectRatio),
                        }}
                      >
                        <SlideThumbnail
                          id={id}
                          name={name}
                          isActive={index === activeIndex}
                          thumbnailUrl={thumbnail}
                          aspectRatio={aspectRatio}
                          onSelect={() => onSelect(index)}
                          onRename={(newName) => onRename(index, newName)}
                          onDelete={() => onDelete(index)}
                          onDuplicate={() => onDuplicate(index)}
                          dragBinder={dragBinder}
                        />
                      </div>
                    )}
                  </SortableRow>
                );
              })}
            </SortableContext>

            <AddSlideTile
              onAdd={onAdd}
              disabled={isAdding}
              height={thumbnailHeight}
              aspectRatio={addAspectRatio}
              label="Add new slide"
            />

            {openCarousel && (
              <button
                type="button"
                onClick={openCarousel}
                aria-label="Make a carousel"
                title="Make a carousel"
                className="flex w-10 shrink-0 items-center justify-center rounded-lg text-label transition-colors hover:bg-hover hover:text-foreground"
                style={{
                  height: thumbnailHeight,
                }}
              >
                <GalleryHorizontalEnd className="h-4 w-4" />
              </button>
            )}
          </div>
        </DndContext>
      </CollapsibleItem>

      {carouselInput && (
        <CarouselDialog
          input={carouselInput}
          slideCount={slideFields.length}
          onPreview={onPreviewCarousel}
          onBuild={(document) => {
            setCarouselInput(null);
            onBuildCarousel(document);
          }}
          onClose={() => setCarouselInput(null)}
        />
      )}
    </div>
  );
}
