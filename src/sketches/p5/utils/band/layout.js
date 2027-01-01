// ── Where everything on the band goes, and when ─────────────────────────────
//
// Measured on the charter's 1080-wide canvas, then scaled. Pure.

const WIDTH = 1080;
/** The canvas is a phone screen, not a post: a taller band, text up top. */
const TALL_RATIO = 1.5;

export const MARGIN = 56;
export const TITLE_SIZE = 88;
export const TITLE_MIN = 48;
export const LABEL_SIZE = 32;
export const TITLE_SPACING = -0.035;
export const LABEL_SPACING = -0.01;
export const KNOB_SIZE = 66;
export const NOTCH_HEIGHT = 78;
const NOTCH_HALF = 0.042;
const LINE_LIFT = 28;

/** A pill is a caption, not a title: smaller words, and no more glass than they need. */
export const PILL_TITLE = 44;
const PILL_TITLE_MIN = 24;
export const PILL_LABEL = 28;
const PILL_GAP = 30;
const PILL_SIDE = 45;
const PILL_HEIGHT = 98;
/** Room past the band's edge, over the picture, for the knob and the notch. */
export const OVERHANG = 84;

const clamp01 = (value) => Math.min(1, Math.max(0, value));

/** Charter units → canvas pixels, by the short side, so a landscape canvas reads the same. */
export function unitOf(width, height) {
  return Math.min(width, height) / WIDTH;
}

export function isTall(width, height) {
  return height / width > TALL_RATIO;
}

/**
 * The strip a resting band takes, as shares of the canvas' height: where it
 * starts and how tall it is. What a layer that stands beside the band needs
 * to know of it, without laying its words out.
 */
export function bandStrip({ width, height, bandHeight = 270, place = "bottom" }) {
  const h = height / unitOf(width, height);
  const band = Math.min(h, isTall(width, height) ? bandHeight * 2 : bandHeight) / h;

  return {
    y: place === "top" ? 0 : 1 - band,
    h: band,
  };
}

/**
 * How far the band's edge is from the far side of the picture, 0 (the glass
 * covers all) to 1 (gone), for a curtain `seconds` into a loop: a full plate, drawn back
 * to the band, held, out, the picture alone, and back over it as the loop closes. Constant
 * speed, no easing: a curtain, not a bounce. Scaled to any duration.
 */
export function curtainTop(phase, bandTop) {
  const t = clamp01(phase) * 6;
  const ramp = (from, to, a, b) => a + ((t - from) / (to - from)) * (b - a);

  if (t < 0.8) {
    return 0;
  }

  if (t < 1.3) {
    return ramp(0.8, 1.3, 0, bandTop);
  }

  if (t < 3) {
    return bandTop;
  }

  if (t < 3.25) {
    return ramp(3, 3.25, bandTop, 1);
  }

  if (t < 5.5) {
    return 1;
  }

  return ramp(5.5, 6, 1, 0);
}

/** How long a sliding band takes to come in, and as long to leave, in seconds. */
export const SLIDE_SECONDS = 0.4;

/** How far in a sliding band is, 0 (gone) to 1 (at rest), at that moment of the loop. */
function slidIn(phase, loopSeconds) {
  const move = Math.min(0.25, SLIDE_SECONDS / Math.max(loopSeconds, 0.001));
  const at = phase - Math.floor(phase);

  return Math.min(1, at / move, (1 - at) / move);
}

/**
 * The same measure for a band that slides in as the loop opens and out as it
 * closes. Counted in seconds, not in shares of the loop: over a long reel a
 * curtain covers the picture for seconds, this only crosses its own strip.
 */
export function slideTop(phase, bandTop, loopSeconds) {
  return 1 - slidIn(phase, loopSeconds) * (1 - bandTop);
}

/** A slider value's place between its ends, 0 … 1. */
export function sliderPosition(value, min, max) {
  if (!(max !== min) || !Number.isFinite(value)) {
    return 0;
  }

  return clamp01((value - min) / (max - min));
}

/**
 * The band laid out in canvas pixels, along the foot of the picture or along
 * its head (`place`), where everything on the edge is mirrored: the strip stays
 * inside the glass, the notch and the knob look at the picture. `titleWidth` and `labelWidth` are the
 * widths of the texts at their full sizes, in charter units.
 */
export function layoutBand({
  width,
  height,
  bandHeight,
  place = "bottom",
  titleWidth,
  labelWidth,
  slider = "none",
  position = 0,
  edge = "none",
  edgeSize = 0,
  phase = null,
  motion = "curtain",
  loopSeconds = 0,
}) {
  const u = unitOf(width, height);
  const w = width / u;
  const h = height / u;
  const tall = isTall(width, height);
  const band = Math.min(h, tall ? bandHeight * 2 : bandHeight);
  const rest = h - band;
  const edgeAt = () => (motion === "slide" ? slideTop(phase, rest / h, loopSeconds) : curtainTop(phase, rest / h));
  const drawn = phase === null ? rest : edgeAt() * h;
  const atTop = place === "top";
  // The glass runs from its edge to the side of the picture it stands on.
  const line = atTop ? h - drawn : drawn;
  const inner = w - 2 * MARGIN;

  // Text stands where the band rests: a curtain uncovers it, never carries it.
  // On a phone screen it keeps to the edge: an app covers both ends of the screen.
  const inTall = atTop ? band - 66 - TITLE_SIZE : rest + 66;
  const middle = (atTop ? 0 : rest) + band / 2 - TITLE_SIZE / 2;
  const textTop = (tall ? inTall : middle) - (slider === "line" ? LINE_LIFT : 0);
  const labelSize = slider === "number" ? TITLE_SIZE : LABEL_SIZE;
  const room = inner - (labelWidth > 0 ? labelWidth + 36 : 0);
  const titleSize = titleWidth > room ? Math.max(TITLE_MIN, (TITLE_SIZE * room) / titleWidth) : TITLE_SIZE;
  const written = (titleWidth * titleSize) / TITLE_SIZE;
  const x = MARGIN + inner * position;
  const px = (rect) => ({
    x: rect.x * u,
    y: rect.y * u,
    w: rect.w * u,
    h: rect.h * u,
  });
  // The title may be a blank: something is still weighed where it would be.
  const read = Math.max(120, Math.min(written, room));
  const parts = [0, 1, 2, 3, 4, 5].map((i) =>
    px({
      x: MARGIN + (i * read) / 6,
      y: textTop,
      w: read / 6,
      h: TITLE_SIZE,
    }),
  );

  if (labelWidth > 0) {
    parts.push(
      px({
        x: w - MARGIN - labelWidth,
        y: textTop + 20,
        w: labelWidth,
        h: 50,
      }),
    );
  }

  return {
    u,
    atTop,
    top: atTop ? 0 : line * u,
    bottom: (atTop ? line : h) * u,
    // Where its edge rests, wherever a curtain has it now.
    rest: (atTop ? band : rest) * u,
    hidden: drawn >= h,
    title: {
      x: MARGIN * u,
      // The capitals' middle on the line's, whatever size the title shrank to.
      middle: (textTop + TITLE_SIZE / 2) * u,
      size: titleSize * u,
    },
    label: {
      right: (w - MARGIN) * u,
      middle: (textTop + TITLE_SIZE / 2) * u,
      size: labelSize * u,
    },
    whole: px({
      x: MARGIN,
      y: textTop,
      w: read,
      h: TITLE_SIZE,
    }),
    parts,
    edge:
      edge === "none"
        ? null
        : px({
            x: 0,
            y: atTop ? line - edgeSize : line,
            w,
            h: edgeSize,
          }),
    slider: {
      x: x * u,
      knob: {
        y: (line + (edge === "none" ? 0 : (atTop ? -1 : 1) * (edgeSize / 2))) * u,
        radius: (KNOB_SIZE / 2) * u,
      },
      notch: px({
        x: x - NOTCH_HALF * w,
        y: atTop ? line : line - NOTCH_HEIGHT,
        w: 2 * NOTCH_HALF * w,
        h: NOTCH_HEIGHT,
      }),
      fill: position * w * u,
      track: px({
        x: MARGIN,
        y: textTop + 94 + LINE_LIFT,
        w: inner,
        h: 5,
      }),
      bar: px({
        x: MARGIN,
        y: textTop + 90 + LINE_LIFT,
        w: inner * position,
        h: 13,
      }),
    },
  };
}

/**
 * The same words in a pill of glass no wider than they are, standing where the
 * band's line of text would: on a phone screen, clear of what an app prints
 * over the end of it. The widths are the texts' at size 1. Moving, it comes in
 * from the left and leaves the same way, its words with it.
 */
export function layoutPill({
  width,
  height,
  bandHeight = 270,
  place = "bottom",
  titleWidth,
  labelWidth,
  phase = null,
  loopSeconds = 0,
}) {
  const u = unitOf(width, height);
  const strip = layoutBand({ width, height, bandHeight, place, titleWidth: 0, labelWidth: 0 });
  const middle = strip.title.middle;
  const label = labelWidth * PILL_LABEL;
  const gap = titleWidth > 0 && label > 0 ? PILL_GAP : 0;
  const room = width / u - 2 * MARGIN - 2 * PILL_SIDE - label - gap;
  const size = titleWidth * PILL_TITLE > room ? Math.max(PILL_TITLE_MIN, room / titleWidth) : PILL_TITLE;
  const title = titleWidth * size;
  const w = (2 * PILL_SIDE + title + gap + label) * u;
  const h = PILL_HEIGHT * u;
  const rest = MARGIN * u;
  const there = phase === null ? 1 : slidIn(phase, loopSeconds);
  // Out of the frame it is as fast as it gets, and it settles on its place.
  const x = rest - (1 - there) ** 3 * (rest + w);
  const top = middle - h / 2;
  const inside = w - 2 * PILL_SIDE * u;
  // Weighed where it rests: what the ink is chosen on does not slide.
  const part = (i) => ({ x: rest + PILL_SIDE * u + (i * inside) / 6, y: top, w: inside / 6, h });

  return {
    u,
    atTop: place === "top",
    top,
    bottom: top + h,
    rest: place === "top" ? top + h : top,
    hidden: there <= 0 || !(titleWidth + labelWidth > 0),
    pill: { x, y: top, w, h },
    title: { x: x + PILL_SIDE * u, middle, size: size * u },
    label: { right: x + w - PILL_SIDE * u, middle, size: PILL_LABEL * u },
    whole: { x: rest, y: top, w, h },
    parts: [0, 1, 2, 3, 4, 5].map(part),
    edge: null,
    slider: null,
  };
}
