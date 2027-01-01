// ── The glass: a small copy of the picture, blurred and coloured ────────────
//
// Works on a copy about 270 px wide, scaled back up under the band: a blur
// this wide holds no finer detail, and three box passes there cost what one
// row of the full frame would. Pure: arrays in, arrays out.

const clampByte = (value) => (value < 0 ? 0 : value > 255 ? 255 : value);

/** RGBA bytes → packed RGB floats, from row `from` down to row `height`. */
export function unpack(rgba, width, height, from = 0) {
  const rgb = new Float32Array(width * (height - from) * 3);

  for (let i = from * width * 4, j = 0; j < rgb.length; i += 4) {
    rgb[j++] = rgba[i];
    rgb[j++] = rgba[i + 1];
    rgb[j++] = rgba[i + 2];
  }

  return rgb;
}

// One running-sum pass along a line of `length` samples, `stride` apart; the
// picture's edges repeat outwards, so the glass never darkens at its border.
// The sums are taken in the order they always were, sample for sample: the
// glass is the same to the last bit, whatever the engine does with the loop.
function boxPass(source, target, lines, length, stride, lineStride, radius) {
  const span = 2 * radius + 1;
  const step = stride * 3;
  const last = (length - 1) * step;

  for (let line = 0; line < lines; line++) {
    for (let c = 0; c < 3; c++) {
      const base = line * lineStride * 3 + c;
      const first = source[base];
      const end = source[base + last];
      let sum = 0;

      for (let i = -radius; i <= radius; i++) {
        sum += i < 0 ? first : i >= length ? end : source[base + i * step];
      }

      let ahead = base + (radius + 1) * step;
      let behind = base - radius * step;
      const stop = base + last;

      for (let at = base; at <= stop; at += step) {
        target[at] = sum / span;
        sum += (ahead > stop ? end : source[ahead]) - (behind < base ? first : source[behind]);
        ahead += step;
        behind += step;
      }
    }
  }
}

/** Three box blurs, which is a Gaussian to the eye. */
export function blur(rgb, width, height, radius) {
  let front = rgb;
  let back = new Float32Array(rgb.length);

  for (let turn = 0; turn < 3; turn++) {
    boxPass(front, back, height, width, 1, width, radius);
    [front, back] = [back, front === rgb ? new Float32Array(rgb.length) : front];
    boxPass(front, back, width, height, width, 1, radius);
    [front, back] = [back, front];
  }

  return front;
}

/** The same picture in square cells, whole ones first from the side the band stands on. */
export function pixelate(rgb, width, height, cell, atTop = false) {
  const out = new Float32Array(rgb.length);

  for (let start = 0; start < height; start += cell) {
    const end = Math.min(height, start + cell);
    const top = atTop ? start : height - end;
    const bottom = atTop ? end : height - start;

    for (let left = 0; left < width; left += cell) {
      const right = Math.min(width, left + cell);
      const count = (bottom - top) * (right - left);

      for (let c = 0; c < 3; c++) {
        let sum = 0;

        for (let y = top; y < bottom; y++) {
          for (let x = left; x < right; x++) {
            sum += rgb[(y * width + x) * 3 + c];
          }
        }

        for (let y = top; y < bottom; y++) {
          for (let x = left; x < right; x++) {
            out[(y * width + x) * 3 + c] = sum / count;
          }
        }
      }
    }
  }

  return out;
}

/** Pull the colours apart (over 1) or towards grey (under 1), in place. */
export function saturate(rgb, amount) {
  if (amount === 1) {
    return rgb;
  }

  for (let i = 0; i < rgb.length; i += 3) {
    const light = 0.2126 * rgb[i] + 0.7152 * rgb[i + 1] + 0.0722 * rgb[i + 2];

    for (let c = 0; c < 3; c++) {
      rgb[i + c] = clampByte(light + (rgb[i + c] - light) * amount);
    }
  }

  return rgb;
}

/** Mixed with a middle grey, in place: what shows a small glass on a plain ground. */
export function frost(rgb, share) {
  for (let i = 0; i < rgb.length; i++) {
    rgb[i] += (128 - rgb[i]) * share;
  }

  return rgb;
}

/** Mean colour of a rectangle, in the small copy's pixels, clipped to it. */
export function meanColor(rgb, width, height, x, y, w, h) {
  const x0 = Math.min(width - 1, Math.max(0, Math.floor(x)));
  const y0 = Math.min(height - 1, Math.max(0, Math.floor(y)));
  const x1 = Math.max(x0 + 1, Math.min(width, Math.ceil(x + w)));
  const y1 = Math.max(y0 + 1, Math.min(height, Math.ceil(y + h)));
  const sum = [0, 0, 0];

  for (let j = y0; j < y1; j++) {
    for (let i = x0; i < x1; i++) {
      const at = (j * width + i) * 3;

      sum[0] += rgb[at];
      sum[1] += rgb[at + 1];
      sum[2] += rgb[at + 2];
    }
  }

  const count = (x1 - x0) * (y1 - y0);

  return sum.map((value) => value / count);
}
