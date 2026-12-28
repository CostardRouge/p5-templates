// ── What the band has seen of the loop ──────────────────────────────────────
//
// A band judged frame by frame flickers: the ink flips, the veil pulses, the
// main colour hops. So the loop is cut into a few moments, each keeps the
// darkest and the lightest ground it showed behind every piece of text, and
// the decision is taken on all of them at once. After one loop it stops
// moving, and a recording of a loop already seen starts settled.
//
// Pure: fed by the renderer, reads no clock.

import { HISTOGRAM_LENGTH, addHistogram, readPalette } from "./palette.js";
import { widen } from "./readable.js";

/** Few enough that a two-second loop at 10 fps still visits each one. */
export const MOMENTS = 12;

export function createLoopMemory() {
  let moments = [];
  let current = -1;
  let wraps = 0;
  let last = null;
  let palette = null;
  let stale = false;

  return {
    /** Forget the loop: the picture or the text is no longer the one seen. */
    reset() {
      moments = [];
      current = -1;
      wraps = 0;
      last = null;
      palette = null;
      stale = false;
      this.index = 0;
      this.side = null;
    },

    // Kept by the renderer: the level of help and the ink last chosen.
    index: 0,
    side: null,

    /** Every moment of the loop has been seen, or it has been round twice. */
    get learned() {
      return wraps >= 2 || (wraps >= 1 && moments.filter(Boolean).length === MOMENTS);
    },

    /**
     * Note one frame: `areas` the mean colours behind the text, `histogram` a
     * function counting the picture's colours, asked once per moment.
     *
     * @param { number } phase
     * @param { number[][] } areas
     * @param { (() => Float64Array) | null } [histogram]
     */
    note(phase, areas, histogram = null) {
      const at = Math.min(MOMENTS - 1, Math.max(0, Math.floor(phase * MOMENTS)));

      if (last !== null && phase < last) {
        wraps += 1;
      }

      last = phase;

      if (at !== current) {
        // Back on a moment already seen: what it showed last time still counts
        // until this visit is over, or the decision would dip as it re-enters.
        moments[at] = {
          before: moments[at]?.now ?? null,
          now: null,
          bins: moments[at]?.bins ?? null,
          fresh: true,
        };
        current = at;
      }

      const moment = moments[at];

      moment.now = widen(moment.now, areas);

      if (histogram && (moment.fresh || !moment.bins)) {
        moment.bins = histogram();
        moment.fresh = false;
        stale = true;
      }
    },

    /** The grounds seen, as lists of the same places: one list per extreme. */
    get seen() {
      return moments.flatMap((moment) =>
        [moment?.before, moment?.now].filter(Boolean).flatMap(({ dark, light }) => [dark, light]),
      );
    },

    /** The loop's own five colours and its main one. */
    get palette() {
      if (stale) {
        const sum = new Float64Array(HISTOGRAM_LENGTH);

        moments.forEach((moment) => {
          if (moment?.bins) {
            addHistogram(sum, moment.bins);
          }
        });
        palette = readPalette(sum, palette);
        stale = false;
      }

      return palette;
    },
  };
}
