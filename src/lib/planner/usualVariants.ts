/**
 * The variants a queued line needs but its sketch does not have yet.
 *
 * Each account is remembered to take a FORMAT (`video 9:16`, `picture 4:5` —
 * `PostizConnection.usual`), and Export › Publish routes it to the variant of
 * that format. A sketch nobody opened Export on has one variant, its own
 * size as a video: sent as it is, X, Threads and Bluesky would get the mp4
 * his rule keeps from them («sur Threads et Twitter, des images»). The queue
 * runs without him, so it adds what the usual formats ask for — the complexity
 * the plan absorbs (lab 7, Tesler) — and nothing else. Pure.
 */

import type { ExportSize, ExportVariant, ExportVariantPreset } from "../export/variants";
import { LOOP_CAROUSEL_FRAMES, type CarouselFrom } from "../postiz/accountRhythm";
import type { SlotSteer } from "../postiz/slotSteer";

const PRESET_OF_ASPECT: Record<string, string> = {
  "9:16": "reel",
  "4:5": "post",
  "1:1": "square",
  "16:9": "landscape",
};

export interface WantedVariant {
  /** `picture 4:5`. */
  format: string;
  /** The preset it starts from (`VARIANT_PRESETS`). */
  preset: string;
  /** What is set on it after: a still's size and name. */
  patch: Partial<Pick<ExportVariant, "size" | "name" | "kind" | "frameCount" | "slides">>;
}

/**
 * The variant that gives `format` (`video 9:16`, `picture 4:5`, `pictures 4:5`
 * — a carousel of six frames across the loop, or of the sketch's slides when
 * `from` says so), or null for a ratio Sketchbook has no preset for.
 */
export function variantForFormat(
  format: string,
  from: CarouselFrom | undefined,
  presets: ReadonlyArray<ExportVariantPreset>,
): WantedVariant | null {
  const match = /^(video|picture|pictures) (\d+:\d+)$/.exec(format);
  const sized = match ? presets.find((p) => p.key === PRESET_OF_ASPECT[match[2]]) : undefined;

  if (!match || !sized?.size) {
    return null;
  }
  if (match[1] === "pictures") {
    return {
      format,
      preset: sized.key,
      patch:
        from === "slides"
          ? {
              kind: "image",
              slides: "all",
              name: `Slides ${match[2]}`,
            }
          : {
              kind: "frames",
              frameCount: LOOP_CAROUSEL_FRAMES,
              name: `Carousel ${match[2]}`,
            },
    };
  }

  return match[1] === "video"
    ? {
        format,
        preset: sized.key,
        patch: {},
      }
    : {
        format,
        preset: "still",
        patch: {
          size: sized.size as ExportSize,
          name: `Still ${match[2]}`,
        },
      };
}

/**
 * For these accounts' formats — what the rhythm's slot asks (`steer`, lab
 * 10), else the usual one — the variants missing among `formats` (the
 * formats the sketch's variants already give). A carousel he asked to
 * choose himself («ask me»), or an odd ratio, is left to him.
 */
export function wantedVariants(
  usual: Readonly<Record<string, string>>,
  accountIds: readonly string[],
  formats: readonly string[],
  presets: ReadonlyArray<ExportVariantPreset>,
  steer: SlotSteer | null = null,
): WantedVariant[] {
  const have = new Set(formats);
  const out: WantedVariant[] = [];

  for (const id of accountIds) {
    const format = steer?.want[id] ?? usual[id];
    const from = steer?.from[id];
    const wanted = format && from !== "ask" && !have.has(format) ? variantForFormat(format, from, presets) : null;

    if (wanted) {
      have.add(format);
      out.push(wanted);
    }
  }

  return out;
}
