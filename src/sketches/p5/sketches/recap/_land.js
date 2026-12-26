// The land of recap-v5-strata: a height per sketch and per column, worked out
// once per frame instead of once per layer each pixel looks through.
//
// Pure: no p5, no DOM, no clock.

export const COLUMNS = 320;
/** The highest a height may be; the bytes and the shader's search count on it. */
export const TALLEST = 1.35;

const SIZE = 1024;
const SLOPES = new Float32Array(SIZE * 2);

for (let i = 0; i < SIZE; i++) {
  const turn = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  const angle = (turn - Math.floor(turn)) * Math.PI * 2;

  SLOPES[i * 2] = Math.cos(angle);
  SLOPES[i * 2 + 1] = Math.sin(angle);
}

const corner = (ix, iy, x, y) => {
  const at = ((Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) >>> 13) & (SIZE - 1);

  return SLOPES[at * 2] * x + SLOPES[at * 2 + 1] * y;
};

/** Smooth noise, about -1..1. */
export function wander(px, py) {
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const x = px - ix;
  const y = py - iy;
  const u = x * x * x * (x * (x * 6 - 15) + 10);
  const v = y * y * y * (y * (y * 6 - 15) + 10);
  const top = corner(ix, iy, x, y) * (1 - u) + corner(ix + 1, iy, x - 1, y) * u;
  const bottom = corner(ix, iy + 1, x, y - 1) * (1 - u) + corner(ix + 1, iy + 1, x - 1, y - 1) * u;

  return 1.45 * (top * (1 - v) + bottom * v);
}

/** The height at `x` (0..1 across) of the layer at `k` (0..1 through the year), 0..TALLEST. */
export function heightAt(x, k, { detail, change, ridge, seed, swell }) {
  const across = x * detail + k * 1.7;
  const along = k * change;
  const a = wander(across + swell[0] + seed, along + swell[1] + seed);
  const b = wander(across * 2.6 - k * 2 - swell[0] + seed, along * 1.7 + 7 - swell[1] + seed);
  const soft = 0.72 * a + 0.24 * b + 0.42;
  // Rounded at the very crest, or the light breaks on it.
  const sharp = 1.2 * (1 - Math.sqrt(a * a + 0.02)) * (1 - 0.4 * Math.abs(b)) - 0.3;
  const h = soft + (sharp - soft) * ridge;

  // Never below the plain, and it settles there softly.
  return Math.min(TALLEST, 0.5 * (h + Math.sqrt(h * h + 0.02)));
}

/** Every height, one row per thread at its `rank`, `COLUMNS` wide. */
export function landHeights(ordered, input) {
  const heights = new Float32Array(COLUMNS * Math.max(1, ordered.length));

  ordered.forEach(({ rank }, index) => {
    for (let column = 0; column < COLUMNS; column++) {
      heights[rank * COLUMNS + column] = heightAt(column / (COLUMNS - 1), index / ordered.length, input);
    }
  });

  return heights;
}

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** Where the plain of a layer is, in canvas heights from the top. `here`: 0 at the horizon, 1 at our feet. */
export function plainAt(here, { height, horizon, depth }) {
  return horizon + (1 + height * TALLEST - horizon) * here ** (1 + depth * 1.6);
}

/** What the distance and the full days leave of a hill. */
export function reachAt(here, busy, { height, depth, busy: share }) {
  const t = clamp(here / 0.08, 0, 1);

  return height * (1 + (0.25 + 0.75 * busy - 1) * share) * (1 + (0.18 + 0.82 * here - 1) * depth) * t * t * (3 - 2 * t);
}

/**
 * The layers from the nearest to the farthest, and for each stretch between two
 * columns how high the land has got by then. That only ever rises going back,
 * so the shader finds the layer a pixel is on by halving instead of walking.
 */
export function skyline(laid, heights, scroll, view) {
  const layers = laid
    .map(({ thread, start, end }, at) => {
      const middle = (start + end) / 2 + scroll;

      return {
        thread,
        at,
        here: middle >= 1 ? middle - 1 : middle,
      };
    })
    .sort((a, b) => b.here - a.here);
  const width = COLUMNS - 1;
  const lowest = new Float32Array(width).fill(3);
  const tops = new Float32Array(width * Math.max(1, layers.length));

  layers.forEach(({ thread, here }, row) => {
    const plain = plainAt(here, view);
    // A hair over the busy byte's rounding: too high costs a step, too low a hole.
    const reach = reachAt(here, thread.busy, view) * 1.01 + 1e-4;
    const from = thread.rank * COLUMNS;

    for (let column = 0; column < width; column++) {
      const top = plain - Math.max(heights[from + column], heights[from + column + 1]) * reach;

      if (top < lowest[column]) {
        lowest[column] = top;
      }
      tops[row * width + column] = lowest[column];
    }
  });

  return {
    tops,
    first: layers[0]?.at ?? 0,
  };
}

/** Numbers as RGBA bytes, 16 bits in the two first: `low`..`high`. */
export function bytesOf(values, low, high) {
  const data = new Uint8Array(values.length * 4);

  for (let i = 0; i < values.length; i++) {
    const whole = Math.round(clamp((values[i] - low) / (high - low), 0, 1) * 65535);

    data[i * 4] = whole >> 8;
    data[i * 4 + 1] = whole & 255;
  }

  return data;
}
