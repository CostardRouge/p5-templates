// ── A carousel seen before it is made ───────────────────────────────────────
//
// The dialog names the slides it will write; this shows them. On demand only:
// drawing eight slides of a heavy sketch each time a tick changes would freeze
// the very window in which one is still choosing.
//
// The slides are handed to the ENGINE alone, the way an export hands it a size
// (`overrideScope.ts`): the form is told nothing, so nothing is written, kept
// or undone, and whatever the form pushes meanwhile waits for the end. Each
// slide is shown, drawn until its layers are there, read small, and the
// document on screen is put back.

import type { SketchEngine } from "@/engines/types";
import { settleLayers } from "@/lib/assets/pendingLayers";
import {
  getSketchOptions,
  resumeReactSketchOptionsSync,
  setSketchOptions,
  suspendReactSketchOptionsSync,
} from "@/lib/syncSketchOptions";
import deepClone from "@/utils/deepClone";
import { captureThumbnailFromCanvas } from "@/components/ClientProcessingSketch/components/SketchOptions/utils/thumbnailUtils";

/** The same origin an export writes under: the engine listens, the form does not. */
const ORIGIN = "export";

/** What a carousel changes in the store, and so what is put back. */
const KEYS = ["sketch", "content", "slides"] as const;

type Document = Record<string, unknown>;

let running = false;

const breathe = () => new Promise<void>((resolve) => setTimeout(resolve));

/**
 * Draw every slide of `document` and hand each one over as a small picture.
 * Stops between two slides when `signal` aborts. Resolves once the engine
 * shows the real document again; never rejects.
 */
export async function previewCarousel(
  engine: SketchEngine | null | undefined,
  document: Document,
  onSlide: (index: number, dataUrl: string | null) => void,
  signal?: AbortSignal,
): Promise<void> {
  const slides = Array.isArray(document.slides) ? document.slides : [];

  // One at a time: a second run would take the first one's slides for the real ones.
  if (!engine || running || typeof window.setSlide !== "function" || !slides.length) {
    return;
  }

  running = true;

  const store = getSketchOptions();
  const baseline = deepClone({
    sketch: store.sketch,
    content: store.content ?? [],
    slides: store.slides ?? [],
  });
  const shown = window.getCurrentSlide?.()?.index ?? 0;

  suspendReactSketchOptionsSync();

  try {
    setSketchOptions(deepClone(Object.fromEntries(KEYS.map((key) => [key, document[key]]))), ORIGIN);

    for (let index = 0; index < slides.length && !signal?.aborted; index++) {
      // Showing a slide empties the canvas; `settleLayers` only draws AGAIN,
      // for as long as a layer says it is not there yet.
      window.setSlide(index);
      engine.redraw();
      await settleLayers(() => engine.redraw());

      const capture = await captureThumbnailFromCanvas(engine).catch(() => null);

      if (!signal?.aborted) {
        onSlide(index, capture?.dataUrl ?? null);
      }

      // Room for the picture to be painted, and for a click on Stop.
      await breathe();
    }
  } catch {
    // A slide that cannot be drawn is a hole in the preview, not a failure of the page.
  } finally {
    try {
      setSketchOptions(baseline, ORIGIN);
      window.setSlide(shown);
    } finally {
      resumeReactSketchOptionsSync();
      running = false;
    }

    try {
      // The slide switch back emptied the canvas: paused, nothing else would fill it.
      engine.redraw();
    } catch {
      // Nothing to show is not worth an error here.
    }
  }
}
