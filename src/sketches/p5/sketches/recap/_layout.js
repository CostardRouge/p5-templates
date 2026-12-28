// ── A year laid out as threads: who comes where, and how wide ───────────────
//
// Pure: no p5, no DOM, no clock. One thread per sketch, side by side over
// 0..1. What a shape does with that 0..1 — lines, rings, layers, strands — is
// its own business; the widths, the order, the lens and the growth are here,
// so the four sketches mean the same thing by them.

const DAY = 86400000;

const clamp01 = (value) => Math.min(1, Math.max(0, value));

/** Days since 1970 of a `YYYY-MM-DD`. */
export function dayOf(date) {
  const [year, month, day] = date.split("-").map(Number);

  return Math.round(Date.UTC(year, month - 1, day) / DAY);
}

/**
 * What each sketch's date says, by index in the order they came.
 * `quiet`: days since the one before (the first counts from 1 January).
 * `busy`: how full the fortnight around it was, 0..1 over the year.
 */
export function describeDates(entries) {
  const days = entries.map(({ createdAt }) => dayOf(createdAt));
  const near = days.map((day) => days.filter((other) => Math.abs(other - day) <= 7).length);
  const most = Math.max(1, ...near);

  return entries.map((entry, index) => ({
    quiet: Math.max(0, days[index] - (index ? days[index - 1] : dayOf(`${entry.createdAt.slice(0, 4)}-01-01`))),
    busy: near[index] / most,
    month: Number(entry.createdAt.slice(5, 7)),
  }));
}

/** Hue 0..360 of the strongest colour; greys sort after every hue, by lightness. */
export function lookOf(colors, shares) {
  let hue = 400;
  let best = 0;
  let vivid = 0;
  let light = 0;
  let total = 0;

  colors.forEach((color, index) => {
    const max = Math.max(...color);
    const range = max - Math.min(...color);
    const share = shares[index];
    const [r, g, b] = color;

    light += (0.2126 * r + 0.7152 * g + 0.0722 * b) * share;
    vivid += (range / 255) * share;
    total += share;

    if (range > 22 && range * Math.sqrt(share) > best) {
      best = range * Math.sqrt(share);
      hue =
        (((max === r ? (g - b) / range : max === g ? 2 + (b - r) / range : 4 + (r - g) / range) * 60 + 390) % 360) + 0;
    }
  });
  light /= Math.max(total, 1e-6) * 255;

  return {
    hue: hue === 400 ? 400 + light : hue,
    light,
    vivid: vivid / Math.max(total, 1e-6),
  };
}

/** The threads in the order asked for. Equal ones stay in the order they came. */
export function orderThreads(threads, by, reverse) {
  const families = new Map();

  for (const { family } of threads) {
    if (!families.has(family)) {
      families.set(family, families.size);
    }
  }

  const key = {
    hue: ({ hue }) => hue,
    light: ({ light }) => light,
    family: ({ family }) => families.get(family),
  }[by];
  const sorted = key ? [...threads].sort((a, b) => key(a) - key(b) || a.rank - b.rank) : [...threads];

  return reverse ? sorted.reverse() : sorted;
}

/** How wide a thread is before the lens, 1 on average once the year is normalised. */
export function weightOf(thread, by, amount) {
  const value = {
    // A long silence is a long time to grow.
    quiet: 0.35 + Math.sqrt(thread.quiet) * 0.75,
    // A crowded fortnight packs its sketches tight.
    busy: 0.25 + 2.2 * (1 - thread.busy) ** 1.5,
    vivid: 0.2 + 3 * thread.vivid,
    light: 0.2 + 2.4 * thread.light,
  }[by];

  return value === undefined ? 1 : 1 + (value - 1) * amount;
}

/** The lens: `amount` more width at its middle, over about `width` threads, closing on the loop. */
export function lensAt(index, count, { amount, width, position }) {
  if (!(amount > 0) || !count) {
    return 1;
  }

  const away = Math.abs(index + 0.5 - (((position % 1) + 1) % 1) * count);
  const distance = Math.min(away, count - away) / Math.max(width, 0.5);

  return 1 + amount * Math.exp(-distance * distance);
}

/** How grown the sketch that came `rank`-th is, `grown` of the year being there. */
export function growthOf(rank, count, grown, softness = 14) {
  const t = clamp01((grown * (count + softness) - rank) / softness);

  return t * t * (3 - 2 * t);
}

/**
 * Lay the ordered threads over 0..1.
 *
 * `groups` cuts 0..1 in as many equal parts and deals the threads out to them:
 * `"dealt"` one at a time, `"runs"` a stretch of the order each. `fill` makes
 * what is there take all the room; otherwise a thread not grown yet leaves its
 * room empty at the end of its part.
 *
 * Returns the threads that show, each with `start` and `end`.
 */
export function layoutThreads(ordered, { weigh, grown = 1, fill = false, groups = 1, deal = "dealt" }) {
  const count = ordered.length;
  const parts = Array.from(
    {
      length: groups,
    },
    () => [],
  );
  const laid = [];

  ordered.forEach((thread, index) => {
    const part = deal === "runs" ? Math.min(groups - 1, Math.floor((index / count) * groups)) : index % groups;
    const full = weigh(thread, index);

    parts[part].push({
      thread,
      full,
      weight: full * (grown >= 1 ? 1 : growthOf(thread.rank, count, grown)),
    });
  });

  parts.forEach((part, index) => {
    const total = part.reduce((sum, { full, weight }) => sum + (fill ? weight : full), 0);
    let at = index / groups;

    for (const { thread, weight } of part) {
      const width = total > 0 ? weight / total / groups : 0;

      if (width > 1e-6) {
        laid.push({
          thread,
          start: at,
          end: at + width,
        });
      }

      at += width;
    }
  });

  return laid;
}

export const INDEX_CELLS = 1024;

function write16(data, at, value) {
  const whole = Math.min(65535, Math.max(0, Math.round(value)));

  data[at] = whole >> 8;
  data[at + 1] = whole & 255;
}

/**
 * The layout as bytes for the shader. `rows` is `width` × 2 RGBA: first line
 * start and end on 16 bits each, second line the thread's row in the colour
 * texture on 16 bits, how lit it is, how busy its days were. `index` holds,
 * per cell of 0..1, the first thread that ends after the cell starts.
 */
export function packLayout(laid, width, litOf) {
  const rows = new Uint8Array(width * 2 * 4);
  const index = new Uint8Array(INDEX_CELLS * 4);

  laid.forEach(({ thread, start, end }, at) => {
    write16(rows, at * 4, start * 65535);
    write16(rows, at * 4 + 2, end * 65535);

    const second = (width + at) * 4;

    write16(rows, second, thread.rank);
    rows[second + 2] = Math.round(clamp01(litOf(thread)) * 255);
    rows[second + 3] = Math.round(clamp01(thread.busy) * 255);
  });

  let at = 0;

  for (let cell = 0; cell < INDEX_CELLS; cell++) {
    while (at < laid.length && laid[at].end * 65535 <= (cell / INDEX_CELLS) * 65535 + 1) {
      at++;
    }

    write16(index, cell * 4, at);
  }

  return {
    rows,
    index,
  };
}
