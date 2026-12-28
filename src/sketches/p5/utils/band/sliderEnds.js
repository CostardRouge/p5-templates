// ── A slider's two ends ─────────────────────────────────────────────────────
//
// A control says its own ends. A value the sketch works out while it draws (a
// probe) says nothing, or not always: its lowest and highest are then taken
// from the loop itself. Pure: fed by the renderer, reads no clock.

/** As many moments as the band's own memory of the loop. */
const MOMENTS = 12;

/** Sources that only say where the loop is: the loop is their range. */
const CLOCKS = new Set(["progression", "progress%", "seconds", "frame"]);

export const isClock = (source) => CLOCKS.has(source);

/**
 * The lowest and highest value over a loop. Kept moment by moment, so that a
 * value which stops reaching so far is followed within a loop: a moment's last
 * visit counts until the next one is over.
 */
export function createRange() {
  let moments = [];
  let current = -1;

  return {
    note(phase, value) {
      if (!Number.isFinite(value)) {
        return;
      }

      const at = Math.min(MOMENTS - 1, Math.max(0, Math.floor(phase * MOMENTS)));

      if (at !== current) {
        if (moments[current]) {
          moments[current].before = null;
        }

        moments[at] = {
          before: moments[at]?.now ?? null,
          now: null,
        };
        current = at;
      }

      const { now } = moments[at];

      moments[at].now = now ? [Math.min(now[0], value), Math.max(now[1], value)] : [value, value];
    },

    /** `[lowest, highest]`, or null while nothing was seen. */
    get ends() {
      const seen = moments.flatMap((moment) => (moment ? [moment.before, moment.now].filter(Boolean) : []));

      return seen.length > 0
        ? [Math.min(...seen.map(([low]) => low)), Math.max(...seen.map(([, high]) => high))]
        : null;
    },

    reset() {
      moments = [];
      current = -1;
    },
  };
}

/** A value's place between its ends, 0 … 1; the middle when they are one and the same. */
export function placeBetween(value, min, max) {
  const span = max - min;

  // Under this it is rounding, not movement.
  if (!Number.isFinite(value) || !(Math.abs(span) > 1e-9 * Math.max(1, Math.abs(min), Math.abs(max)))) {
    return 0.5;
  }

  return Math.min(1, Math.max(0, (value - min) / span));
}

/** How finely to print a value nobody gave a step for: about a hundred steps from end to end. */
export function stepFor(min, max) {
  const span = Math.abs(max - min);

  return span >= 100 ? 1 : span >= 10 ? 0.1 : 0.01;
}
