// ── The colours of a picture, and whether words can be read on them ─────────
//
// Pure arithmetic on pixels already read back: no p5, no DOM, no clock.

const BITS = 4;
const SIDE = 1 << BITS;

/** Bins of a colour histogram: count, then the sums that give a true mean. */
export const HISTOGRAM_LENGTH = SIDE * SIDE * SIDE * 4;

export function luminance([r, g, b]) {
  const linear = (value) => {
    const v = value / 255;

    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };

  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** WCAG contrast ratio, 1 … 21. */
export function contrast(a, b) {
  const x = luminance(a);
  const y = luminance(b);

  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export function mix(a, b, t) {
  return a.map((value, i) => value * (1 - t) + b[i] * t);
}

/** Count RGBA pixels into a histogram, one in `step`. */
export function histogramOf(rgba, step = 1) {
  const bins = new Float64Array(HISTOGRAM_LENGTH);
  const shift = 8 - BITS;

  for (let i = 0; i < rgba.length; i += 4 * step) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const at = (((r >> shift) << (2 * BITS)) | ((g >> shift) << BITS) | (b >> shift)) * 4;

    bins[at] += 1;
    bins[at + 1] += r;
    bins[at + 2] += g;
    bins[at + 3] += b;
  }

  return bins;
}

export function addHistogram(target, source) {
  for (let i = 0; i < target.length; i++) {
    target[i] += source[i];
  }

  return target;
}

function meanOf(points) {
  let n = 0;
  const sum = [0, 0, 0];

  for (const point of points) {
    n += point.n;

    for (let c = 0; c < 3; c++) {
      sum[c] += point.color[c] * point.n;
    }
  }

  return {
    n,
    color: sum.map((value) => value / Math.max(n, 1)),
  };
}

// Where a box spreads most, weighted by how many pixels sit there.
function spreadOf(points) {
  const { color: mean } = meanOf(points);
  const variance = [0, 0, 0];

  for (const point of points) {
    for (let c = 0; c < 3; c++) {
      variance[c] += (point.color[c] - mean[c]) ** 2 * point.n;
    }
  }

  const axis = variance.indexOf(Math.max(...variance));

  return {
    axis,
    amount: variance[axis],
    mean,
  };
}

/** Reduce a histogram to `count` colours: variance cut, then a few k-means turns. */
export function quantize(bins, count = 6) {
  const points = [];

  for (let i = 0; i < bins.length; i += 4) {
    if (bins[i] > 0) {
      points.push({
        n: bins[i],
        color: [bins[i + 1] / bins[i], bins[i + 2] / bins[i], bins[i + 3] / bins[i]],
      });
    }
  }

  if (points.length === 0) {
    return [];
  }

  const boxes = [points];

  while (boxes.length < count) {
    const spreads = boxes.map((box) => (box.length > 1 ? spreadOf(box) : { amount: -1 }));
    const widest = spreads.reduce((best, spread, i) => (spread.amount > spreads[best].amount ? i : best), 0);

    if (!(spreads[widest].amount > 0)) {
      break;
    }

    const { axis, mean } = spreads[widest];
    const [box] = boxes.splice(widest, 1);

    boxes.push(
      box.filter((point) => point.color[axis] <= mean[axis]),
      box.filter((point) => point.color[axis] > mean[axis]),
    );
  }

  let centers = boxes.filter((box) => box.length > 0).map(meanOf);

  for (let turn = 0; turn < 4; turn++) {
    const groups = centers.map(() => []);

    for (const point of points) {
      let best = 0;
      let nearest = Number.POSITIVE_INFINITY;

      centers.forEach(({ color }, i) => {
        const d =
          (color[0] - point.color[0]) ** 2 + (color[1] - point.color[1]) ** 2 + (color[2] - point.color[2]) ** 2;

        if (d < nearest) {
          nearest = d;
          best = i;
        }
      });

      groups[best].push(point);
    }

    centers = groups.filter((group) => group.length > 0).map(meanOf);
  }

  const total = centers.reduce((sum, center) => sum + center.n, 0);

  return centers.map(({ n, color }) => {
    const high = Math.max(...color);
    const low = Math.min(...color);

    return {
      color,
      share: n / total,
      chroma: high - low,
      light: (high + low) / 510,
    };
  });
}

const appeal = (entry) => entry.chroma * entry.share ** 0.25;

/** How much better a new main colour must be before it replaces the last one. */
const LOYALTY = 1.2;
const NEAR = 48;

/**
 * @typedef {{ five: number[][], main: number }} Palette
 */

/**
 * Five colours of the picture, dark to light, and which one is its main: the
 * most vivid of those that hold at least 3 % of it, neither near-black nor
 * near-white. `previous` keeps a loop from hopping between two equals.
 *
 * @param { ArrayLike<number> } bins
 * @param { Palette | null } [previous]
 * @returns { Palette }
 */
export function readPalette(bins, previous = null) {
  const rows = quantize(bins);

  if (rows.length === 0) {
    return {
      five: [
        [10, 10, 10],
        [70, 70, 70],
        [128, 128, 128],
        [190, 190, 190],
        [245, 245, 245],
      ],
      main: 2,
    };
  }

  const fit = rows.filter((row) => row.share >= 0.03 && row.light > 0.2 && row.light < 0.88);
  const pool = fit.length > 0 ? fit : rows;
  const vivid = [...pool].sort((a, b) => appeal(b) - appeal(a))[0];
  let main = vivid.chroma >= 24 ? vivid : [...pool].sort((a, b) => b.share - a.share)[0];

  if (previous) {
    const last = previous.five[previous.main];
    const heir = pool.find((row) => Math.hypot(...row.color.map((value, i) => value - last[i])) < NEAR);

    if (heir && appeal(heir) * LOYALTY >= appeal(main)) {
      main = heir;
    }
  }

  const kept = [...rows].sort((a, b) => b.share - a.share).slice(0, 5);

  if (!kept.includes(main)) {
    kept[kept.length - 1] = main;
  }

  // A picture of two colours still answers five.
  while (kept.length < 5) {
    kept.push(kept[kept.length - 1]);
  }

  kept.sort((a, b) => luminance(a.color) - luminance(b.color));

  return {
    five: kept.map((row) => row.color.map(Math.round)),
    main: kept.indexOf(main),
  };
}
