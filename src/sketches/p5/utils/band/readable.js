// ── Keep text readable: which ink, and how much help the glass gives it ─────
//
// The help comes in levels: the tint rises first (it is the band's own
// colour), then a neutral veil. A level is a number, so a loop can ask each of
// its moments for one and keep the highest — a steady band, where answering
// frame by frame would flicker.

import { contrast, luminance, mix } from "./palette.js";

/** The whole title at 4.5:1, and no part of it under 3:1 (large bold text). */
export const FLOOR_WHOLE = 4.5;
export const FLOOR_PART = 3;

const TINT_STEP = 0.05;
const TINT_MAX = 0.7;
const VEIL_STEP = 0.04;
const VEIL_MAX = 0.6;

const INK = {
  dark: [10, 10, 10],
  light: [255, 255, 255],
};
const VEIL = {
  dark: [255, 255, 255],
  light: [0, 0, 0],
};

export const SIDES = ["dark", "light"];

/** Every level of help for a fill, from none to the most. */
export function helpLevels(fill, amount) {
  const levels = [
    {
      tint: amount,
      veil: 0,
    },
  ];

  if (fill === "tint") {
    for (let tint = amount + TINT_STEP; tint < TINT_MAX + TINT_STEP - 1e-6; tint += TINT_STEP) {
      levels.push({
        tint: Math.min(tint, TINT_MAX),
        veil: 0,
      });
    }
  }

  const { tint } = levels[levels.length - 1];

  for (let veil = VEIL_STEP; veil <= VEIL_MAX + 1e-6; veil += VEIL_STEP) {
    levels.push({
      tint,
      veil,
    });
  }

  return levels;
}

/** The ground a colour of the glass becomes under a fill and a level of help. */
export function groundOf(glass, { fill, color, level, side }) {
  const base = fill === "flat" ? color : fill === "tint" ? mix(glass, color, level.tint) : glass;

  return level.veil > 0 ? mix(base, VEIL[side], level.veil) : base;
}

function measure(ink, areas, look) {
  const ratio = (glass) => contrast(ink, groundOf(glass, look));

  return {
    whole: Math.min(...areas.whole.map(ratio)),
    part: Math.min(...areas.parts.map(ratio)),
  };
}

const passes = ({ whole, part }) => whole >= FLOOR_WHOLE && part >= FLOOR_PART;

/**
 * Choose the ink and the help for a set of areas: `whole` the glass behind
 * the entire title at each moment kept, `parts` behind each piece of it.
 * `side` holds the ink to dark or light; `floor` starts from a level already
 * known to be needed.
 */
export function chooseInk({ areas, fill, color, amount, ink, five, auto, side: held = null, floor = 0 }) {
  const levels = helpLevels(fill, amount);
  let best = null;

  for (const side of held ? [held] : SIDES) {
    let index = auto ? Math.min(floor, levels.length - 1) : 0;
    let look = null;
    let read = null;

    for (; ; index++) {
      look = {
        fill,
        color,
        side,
        level: levels[index],
      };
      read = measure(INK[side], areas, look);

      if (!auto || passes(read) || index === levels.length - 1) {
        break;
      }
    }

    const { tint, veil } = levels[index];
    const score = Math.min(read.whole / FLOOR_WHOLE, read.part / FLOOR_PART) - veil * 8 - (tint - amount) * 4;

    if (!best || score > best.score) {
      best = {
        score,
        side,
        index,
        look,
        read,
        ink: INK[side],
      };
    }
  }

  if (ink === "image") {
    // The picture's darkest or lightest colour, pushed only as far as reading
    // asks: a comfortable 7:1 where the glass allows it.
    const from = best.side === "dark" ? five[0] : five[five.length - 1];
    const end = best.side === "dark" ? [0, 0, 0] : [255, 255, 255];
    const wanted = {
      whole: Math.min(7, best.read.whole - 0.01),
      part: Math.min(FLOOR_PART, best.read.part),
    };

    for (let push = 0; push <= 1.001; push += 0.05) {
      const candidate = mix(from, end, Math.min(push, 1));
      const read = measure(candidate, areas, best.look);

      if (read.whole >= wanted.whole && read.part >= wanted.part) {
        best = {
          ...best,
          read,
          ink: candidate,
        };
        break;
      }
    }
  }

  return {
    side: best.side,
    index: best.index,
    tint: best.look.level.tint,
    veil: best.look.level.veil,
    ink: best.ink.map(Math.round),
    whole: best.read.whole,
    part: best.read.part,
    good: passes(best.read),
  };
}

/** The darkest and the lightest of two sets of colours, place by place. */
export function widen(range, colors) {
  if (!range) {
    return {
      dark: colors,
      light: colors,
    };
  }

  return {
    dark: range.dark.map((color, i) => (luminance(colors[i]) < luminance(color) ? colors[i] : color)),
    light: range.light.map((color, i) => (luminance(colors[i]) > luminance(color) ? colors[i] : color)),
  };
}
