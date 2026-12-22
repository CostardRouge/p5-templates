/**
 * The snapshot gallery: a browser-only archive of the pieces the studio has
 * exported or kept — the whole options document plus a small JPEG, dated.
 * Never the video (`docs/memory/gallery.md`), never the uploaded assets.
 */

import type { PieceExport } from "./exportFormat";

/** What wrote the entry: a finished front-end export, the Keep button, an agent command. */
export type GalleryOrigin = "export" | "keep" | "agent";

export const GALLERY_ORIGINS: readonly GalleryOrigin[] = ["export", "keep", "agent"];

export interface GalleryEntry {
  id: string;
  /** When it was kept, epoch milliseconds. */
  at: number;
  /** `<engine>/<category>/<name>` — the sketch's route tail, as `studio.open` names it. */
  sketch: string;
  engine: string;
  /** The sketch's name alone (what an imported document is matched on). */
  name: string;
  /** A person's label; empty means "untitled", shown as the sketch's name. */
  title: string;
  origin: GalleryOrigin;
  /** The whole document, as the form held it (`SketchOption`), cloned. */
  options: Record<string, unknown>;
  /** Hash of the canonical document, what dedupes two keeps of one piece. */
  fingerprint: string;
  /** The document referenced uploaded media, which the gallery does not keep. */
  hadAssets: boolean;
  /** The canvas size the document declares, for the card's aspect ratio. */
  width: number;
  height: number;
  /** ~240 px wide JPEG of the frame on screen when kept, or null. */
  thumbnail: Blob | null;
  /**
   * The filmstrip's miniatures, one per slide in the document's order, so a
   * piece reopens with its strip filled in. Null for a slide not seen yet;
   * absent when none is known (a piece without slides, or kept before
   * 2026-12-21). They follow the slides as they play, the card's `thumbnail`
   * does not: it is the frame that was kept.
   */
  slideThumbnails?: (Blob | null)[];
  /** Set when the piece is a VARIATION of its sketch, for a campaign (`src/lib/variations/kept.ts`). */
  variation?: VariationMark;
  /** The formats it was exported in (since 2026-12-22); absent when never, or before that. Never the files. */
  exports?: PieceExport[];
}

/**
 * A kept piece that is another LOOK of its sketch (lab 9): a `candidate` is
 * proposed — by an agent, or by the person — and waits; only the person makes
 * it `accepted`, and only accepted pieces enter a Variations post.
 */
export interface VariationMark {
  state: "candidate" | "accepted";
  by: "agent" | "person";
  /** What changed against the sketch as it was: `Palette: Sunset`. */
  label?: string;
}

/** A stored mark read back, whatever it holds; undefined when it is not one. */
export function readVariationMark(raw: unknown): VariationMark | undefined {
  if (typeof raw !== "object" || raw === null) {
    return undefined;
  }

  const mark = raw as Record<string, unknown>;

  if (mark.state !== "candidate" && mark.state !== "accepted") {
    return undefined;
  }

  return {
    state: mark.state,
    by: mark.by === "agent" ? "agent" : "person",
    ...(typeof mark.label === "string" && mark.label.trim()
      ? {
          label: mark.label.trim().slice(0, 160),
        }
      : {}),
  };
}

/** An entry without its heavy fields, what a list answers. */
export type GalleryEntrySummary = Omit<GalleryEntry, "options" | "thumbnail" | "slideThumbnails"> & {
  hasThumbnail: boolean;
};

export function summarize(entry: GalleryEntry): GalleryEntrySummary {
  const { options: _options, slideThumbnails: _slideThumbnails, thumbnail, ...rest } = entry;

  return {
    ...rest,
    hasThumbnail: thumbnail !== null,
  };
}

export interface GalleryFilter {
  /** Exact `sketch` path. */
  sketch?: string;
  /** Inclusive epoch-ms bounds on `at`. */
  since?: number;
  until?: number;
  /** Newest first; at most this many. */
  limit?: number;
}
