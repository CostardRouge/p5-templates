import sketch from "@/p5/utils/sketch.js";
import { loadImageAsset } from "@/p5/utils/assetLoaders.js";
import { histogramOf, luminance, quantize } from "@/p5/utils/band/palette.js";
import { notePendingLayer } from "@/lib/assets/pendingLayers";
import getSketchThumbnailURL from "@/utils/getSketchThumbnailURL";

// What the recap sketches read of a sketch: its thumbnail, and its own colours.

const WIDTH = 64;
const HEIGHT = 80;

const held = sketch.state(() => ({
  images: new Map(),
  colors: new Map(),
}));

/** The thumbnail once decoded; null while it loads, undefined if it never will. */
export function thumbnail(entry, large) {
  const url = getSketchThumbnailURL(entry.engine, entry.name);
  const key = large ? url.replace("thumbnail.webp", "thumbnail-2x.webp") : url;

  if (!held.images.has(key)) {
    held.images.set(
      key,
      loadImageAsset(key, {
        label: entry.name,
        onError: () => held.images.set(key, undefined),
      }),
    );
  }

  const asset = held.images.get(key);

  if (asset && !(asset.img.width > 1)) {
    // A still waits for it instead of keeping the hole.
    notePendingLayer();

    return null;
  }

  return asset?.img;
}

/**
 * `colors`: the sketch's own, dark to light, near-black left out unless there
 * is nothing else; `shares`: how much of the picture each one covers; `slit`:
 * the column of pixels down its middle, top to bottom. Null until decoded.
 */
export function coloursOf(entry) {
  const known = held.colors.get(entry.name);

  if (known) {
    return known;
  }

  const img = thumbnail(entry, false);

  if (!img) {
    return null;
  }

  const small = document.createElement("canvas");

  small.width = WIDTH;
  small.height = HEIGHT;

  const ctx = small.getContext("2d", {
    willReadFrequently: true,
  });

  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img.canvas, 0, 0, WIDTH, HEIGHT);

  const { data } = ctx.getImageData(0, 0, WIDTH, HEIGHT);
  const all = quantize(histogramOf(data), 6)
    .map(({ color, share }) => ({
      color: color.map(Math.round),
      share,
    }))
    .sort((a, b) => luminance(a.color) - luminance(b.color));
  const lit = all.filter(({ color }) => Math.max(...color) > 46);
  const kept = lit.length > 1 ? lit : all.slice(-2);
  const both = kept.length > 1 ? kept : [kept[0], kept[0]];
  const result = {
    colors: both.map(({ color }) => color),
    shares: both.map(({ share }) => share),
    slit: Array.from(
      {
        length: HEIGHT,
      },
      (_, y) => [0, 1, 2].map((channel) => data[(y * WIDTH + WIDTH / 2) * 4 + channel]),
    ),
  };

  held.colors.set(entry.name, result);

  return result;
}
