import sketch from "@/p5/utils/sketch.js";
import { getMask } from "@/p5/sketches/sculpt/_raster.js";

// A word as a soft hill, 0..255: what a field of lines climbs over.

const held = sketch.state(() => ({
  key: "",
  hill: null,
}));

/** Box blur of one line of `n` bytes, `step` apart, `radius` each side. */
function blurLine(from, to, at, step, n, radius) {
  let sum = 0;

  for (let i = -radius; i <= radius; i++) {
    sum += from[at + Math.min(n - 1, Math.max(0, i)) * step];
  }

  for (let i = 0; i < n; i++) {
    to[at + i * step] = sum / (2 * radius + 1);
    sum += from[at + Math.min(n - 1, i + radius + 1) * step] - from[at + Math.max(0, i - radius) * step];
  }
}

/** Where the line boxes are this far apart, as a share of the letters' height. */
const LEADING = 0.78;

/** The word blurred by `softness` (a share of the sheet's height); null while there is none to draw. */
export function wordHill({ text, font, size, offset, softness }, aspect) {
  const lines = String(text ?? "")
    .split("/")
    .map((line) => line.trim())
    .filter(Boolean);
  const masks = lines.map((unit, index) =>
    getMask({
      unit,
      fontName: font,
      size,
      weight: 0,
      offset: {
        x: offset.x,
        y: offset.y + (index - (lines.length - 1) / 2) * size * LEADING,
      },
      aspect,
    }),
  );

  if (!masks.length || masks.includes(null)) {
    return null;
  }

  const [mask] = masks;
  const radius = Math.max(1, Math.round((softness * mask.h) / 3));
  const key = [radius, ...masks.map((line) => line.key)].join("|");

  if (held.key !== key) {
    const { w, h } = mask;
    const a = Float32Array.from(mask.data, (_, at) => Math.max(...masks.map((line) => line.data[at])));
    const b = new Float32Array(a.length);

    // Three boxes are as good as a bell.
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < h; y++) {
        blurLine(a, b, y * w, 1, w, radius);
      }
      for (let x = 0; x < w; x++) {
        blurLine(b, a, x, w, h, radius);
      }
    }

    held.key = key;
    held.hill = {
      data: Uint8Array.from(a, Math.round),
      width: w,
      height: h,
      format: "luminance",
    };
  }

  return held.hill;
}
