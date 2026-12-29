import { ITEM_META } from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/AddItemControls/components/ItemPalette/constants/item-kinds";
import { BAND_STYLES, bandStyleOf } from "@/p5/utils/band/styles";
import { vector3dViewLabel } from "@/p5/utils/hud/vector3dViews";
import type { ItemKind } from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/AddItemControls/components/ItemPalette/types/item-kinds";

/** Longest preview shown on a layer row before it is cut with an ellipsis. */
const PREVIEW_MAX_LENGTH = 32;

export type ContentItemDescription = {
  /** What the layer is — the item type's own label ("Text", "Image"…). */
  label: string;
  /** What this particular layer carries, when it carries anything readable. */
  preview?: string;
};

function truncate(value: string): string {
  const collapsed = value.replace(/\s+/g, " ").trim();

  if (collapsed.length <= PREVIEW_MAX_LENGTH) {
    return collapsed;
  }

  const cut = collapsed.slice(0, PREVIEW_MAX_LENGTH - 1);
  // Back off to the last word boundary when one is near, so a row reads
  // "a line and another that…" rather than "…that runs we…".
  const lastSpace = cut.lastIndexOf(" ");
  const kept = lastSpace > PREVIEW_MAX_LENGTH / 2 ? cut.slice(0, lastSpace) : cut;

  return `${kept.trimEnd()}…`;
}

/** Last path segment of an asset reference, without its query string. */
function basename(source: string): string {
  const withoutQuery = source.split("?")[0] ?? source;
  const segments = withoutQuery.split("/");

  return segments[segments.length - 1] || withoutQuery;
}

function firstNonEmpty(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      return value;
    }
  }

  return undefined;
}

/**
 * Name a content item for the layers list.
 *
 * Content items have **no name field** — `ContentItemSchema` is a discriminated
 * union on `type` and nothing else identifies an item — so a layer's name is
 * derived, never stored: the type's own label, plus whatever the item carries
 * that a person would recognise it by (the text it prints, the file it shows).
 * This is the only place that decides how a layer reads; the rows, the detail
 * header and any future search all go through it.
 */
export default function describeContentItem(item: unknown): ContentItemDescription {
  const record = (item ?? {}) as Record<string, unknown>;
  const type = record.type as ItemKind | undefined;
  const meta = type ? ITEM_META[type] : undefined;
  const label = meta?.label ?? (type ? String(type) : "Layer");

  const preview = (() => {
    switch (type) {
      case "text":
      case "title":
        return firstNonEmpty(record.content);

      case "image": {
        const source = firstNonEmpty(record.source);

        return source ? basename(source) : undefined;
      }

      case "images-stack": {
        const sources = record.sources;

        if (!Array.isArray(sources) || sources.length === 0) {
          return undefined;
        }

        return sources.length === 1 ? basename(String(sources[0])) : `${sources.length} images`;
      }

      case "sketch": {
        // The embedded sketch is stored as its catalogue path
        // ("category/name"); the row shows the name, which is what the picker,
        // the gallery and the URL all call it.
        const path = firstNonEmpty(record.sketch);

        return path ? basename(path) : undefined;
      }

      // A reel is recognised by the sketches it cuts between, else by its
      // scene count.
      case "sequence": {
        const scenes = Array.isArray(record.scenes) ? (record.scenes as Record<string, unknown>[]) : [];
        const names = scenes
          .map((scene) =>
            scene?.kind === "sketch" && typeof scene.sketch === "string" && scene.sketch
              ? // The steps of one sketch are told apart by their words.
                (firstNonEmpty(scene.title) ?? basename(scene.sketch))
              : undefined,
          )
          .filter((name): name is string => Boolean(name));

        if (names.length > 0) {
          return names.join(" → ");
        }

        return scenes.length > 0 ? `${scenes.length} scene${scenes.length === 1 ? "" : "s"}` : undefined;
      }

      case "specs":
        return firstNonEmpty(record.style);

      case "meta":
        // The four corners are independent strings; the first one filled in is
        // the one a person recognises the block by.
        return firstNonEmpty(record.topLeft, record.topRight, record.bottomLeft, record.bottomRight);

      case "background": {
        const pattern = record.pattern as Record<string, unknown> | undefined;

        return firstNonEmpty(pattern?.type);
      }

      // The words typed, else the style: an untitled band says the slide's.
      case "band": {
        const style = BAND_STYLES.find(({ id }) => id === bandStyleOf(record));

        return firstNonEmpty(record.title, style?.label);
      }

      case "frames":
        return record.layout === "grid"
          ? `${record.columns} × ${record.rows}`
          : record.layout === "strips"
            ? "Side by side"
            : "One frame";

      case "qrcode":
        return firstNonEmpty(record.domainOverride);

      case "hud-badge": {
        const segments = record.segments;

        return firstNonEmpty(record.override, Array.isArray(segments) ? segments.join(" · ") : undefined);
      }

      // The rest of the HUD family is recognised by what it watches: its
      // label when one is set, else the bound source key-path.
      case "hud-gauge":
      case "hud-sparkline":
      case "hud-counter":
      case "hud-crosshairs":
      case "hud-swatch":
      case "hud-readout":
      case "hud-vector":
      case "hud-bounding-box":
        return firstNonEmpty(record.label, record.source);

      // Five views of one type: the row says which one is showing, so two
      // Vector 3D layers over the same parameter stay distinguishable.
      case "hud-vector3d": {
        const watched = firstNonEmpty(record.label, record.source);
        const view = vector3dViewLabel(record.view);

        return watched ? `${watched} · ${view}` : view;
      }

      default:
        return undefined;
    }
  })();

  return {
    label,
    preview: preview ? truncate(preview) : undefined,
  };
}
