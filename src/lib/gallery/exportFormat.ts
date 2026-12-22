import type { SketchOption } from "@/types/sketch.types";
import { resolveAnimation } from "../animationConfig";
import { getEffectiveSlideSettings } from "../effectiveSlideSettings";
import {
  type ExportVariant,
  nativeFramerateFor,
  resolveRunSize,
  resolveSlideIndices,
  variantExtension,
} from "../export/variants";

/** What one line of the Export list came out as: described, never the files themselves. */
export interface ExportFormat {
  /** The variant's name, as the Export list shows it. */
  name: string;
  width: number;
  height: number;
  /** The loop's length, null for a still. */
  seconds: number | null;
  /** `MP4`, `PNG`… */
  file: string;
  /** How many: one per slide unless joined, and every picture of a sequence of frames. */
  files: number;
}

/** A format a piece was exported in, and when it last was. */
export interface PieceExport extends ExportFormat {
  at: number;
}

/** What `variant` comes out as for this document, sized as the run sizes it. */
export function exportFormat(variant: ExportVariant, options: SketchOption, activeSlide?: number): ExportFormat {
  const slides = resolveSlideIndices(variant, options.slides?.length ?? 0, activeSlide);
  const size = resolveRunSize(variant, options, slides) ?? { width: 1080, height: 1350 };
  const joined = variant.kind === "video" && variant.delivery === "combined";
  const lengths = slides.map((slide) => resolveAnimation(getEffectiveSlideSettings(options, slide).animation).duration);
  const native = nativeFramerateFor(options, slides[0]);
  const framerate = Math.min(variant.framerate ?? native, native);
  const pictures = (seconds: number) =>
    typeof variant.frameCount === "number" ? variant.frameCount : Math.round(seconds * framerate);

  return {
    name: variant.name,
    width: size.width,
    height: size.height,
    seconds: variant.kind !== "video" ? null : joined ? lengths.reduce((sum, n) => sum + n, 0) : lengths[0],
    // A sequence travels as a zip, but what it holds is pictures.
    file: variant.kind === "frames" ? "PNG" : variantExtension(variant).toUpperCase(),
    files: joined ? 1 : variant.kind === "frames" ? lengths.reduce((n, s) => n + pictures(s), 0) : slides.length,
  };
}

/** Two exports that would read the same are the same format. */
export function formatKey(format: ExportFormat): string {
  return [format.name, format.width, format.height, format.seconds, format.file, format.files].join("|");
}

/** The formats a piece was already exported in with a new run's: each once, at its latest date. */
export function mergeExports(before: readonly PieceExport[], now: readonly PieceExport[]): PieceExport[] {
  const out = new Map(before.map((e) => [formatKey(e), e]));

  for (const e of now) {
    out.set(formatKey(e), e);
  }

  return [...out.values()];
}

/** The type in one word where it has one: «Instagram Reel» is a Reel, a variant without a type says what it holds. */
export function formatWord(format: Pick<ExportFormat, "name" | "file" | "files">): string {
  const name = format.name.trim();

  if (!name || /^(sketch.s own size|still image)$/i.test(name)) {
    return format.file !== "PNG" ? "Video" : format.files > 1 ? "Images" : "Image";
  }

  const short = name.replace(/^instagram\s+/i, "").replace(/\s+\d+:\d+$/, "");

  return short ? short[0].toUpperCase() + short.slice(1) : name;
}

/** The rest of a pill: `1080×1920`, `12 s`, `MP4` (`3 PNG` for three files). */
export function formatDetails(format: ExportFormat): string[] {
  return [
    `${format.width}×${format.height}`,
    ...(format.seconds ? [`${Math.round(format.seconds * 10) / 10} s`] : []),
    format.files > 1 ? `${format.files} ${format.file}` : format.file,
  ];
}

/** A stored format read back, whatever it holds; undefined when it is not one. */
export function readExportFormat(raw: unknown): ExportFormat | undefined {
  if (typeof raw !== "object" || raw === null) {
    return undefined;
  }

  const r = raw as Record<string, unknown>;
  const positive = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
  const width = positive(r.width);
  const height = positive(r.height);

  if (typeof r.name !== "string" || typeof r.file !== "string" || !width || !height) {
    return undefined;
  }

  return {
    name: r.name.slice(0, 120),
    width,
    height,
    seconds: positive(r.seconds),
    file: r.file.slice(0, 8),
    files: positive(r.files) ?? 1,
  };
}

/** A piece's stored exports, the unreadable ones dropped. */
export function readExports(raw: unknown): PieceExport[] {
  return (Array.isArray(raw) ? raw : []).flatMap((item) => {
    const format = readExportFormat(item);
    const at = Number((item as { at?: unknown } | null)?.at);

    return format && Number.isFinite(at) ? [{ ...format, at }] : [];
  });
}
