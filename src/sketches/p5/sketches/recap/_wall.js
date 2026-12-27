// ── The wall of the latest sketches, in motion ──────────────────────────────
//
// Which tile stands where and when, for the two ways a wall moves: it travels
// right to left, or it fills tile by tile. Pure, in tiles and in shares of the
// loop: nothing here knows a pixel or a thumbnail. Both close their loop, and
// both are whole at phase 0, which is the frame a still takes.

/** The part of the loop a wall takes to fill: whole before it, whole after. */
export const FILL = {
  from: 0.12,
  to: 0.72,
};

/**
 * The order tiles come in: 0..count-1 shuffled, the same on every run. A fixed
 * generator and not `random()`: a capture must draw what the preview drew.
 */
export function fillOrder(count, seed = 7) {
  const order = Array.from({ length: Math.max(0, Math.floor(count)) }, (_, i) => i);
  let state = seed >>> 0 || 1;

  for (let i = order.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;

    const j = state % (i + 1);

    [order[i], order[j]] = [order[j], order[i]];
  }

  return order;
}

/** How many tiles of `count` are there at `phase`. They come one at a time: no fade. */
export function filled(phase, count) {
  if (phase < FILL.from || phase >= FILL.to) {
    return count;
  }

  return Math.floor(((phase - FILL.from) / (FILL.to - FILL.from)) * count);
}

/**
 * A travelling row: its slots, left to right, each with where it stands (`at`,
 * in tiles from the left edge) and which of the row's own tiles it shows.
 *
 * A row goes round a ring of `columns + 1` tiles, once a loop: the fewest that
 * never shows a tile twice at once, and the slowest speed at which the last
 * frame is the first.
 */
export function travelling(columns, phase, moved = 0) {
  const ring = columns + 1;
  const travel = (phase - Math.floor(phase)) * ring;
  const whole = Math.floor(travel);
  const part = travel - whole;

  return Array.from({ length: columns + 2 }, (_, slot) => ({
    at: slot - moved / 2 - part,
    tile: (slot + whole) % ring,
  }));
}
