// ── The band's vocabulary: values, ranges, one-click styles ─────────────────
//
// Import-free on purpose: the schema, the form and the renderer all read it,
// and form data must never reach the p5 runtime.

export const BAND_PLACES = /** @type {const} */ (["bottom", "top"]);
/** Glass from side to side, or only behind the words. */
export const BAND_SHAPES = /** @type {const} */ (["full", "pill"]);
export const BAND_FILLS = /** @type {const} */ (["clear", "tint", "flat"]);
export const BAND_TEXTURES = /** @type {const} */ (["smooth", "pixels"]);
export const BAND_EDGES = /** @type {const} */ (["none", "line", "gradient", "blocks"]);
export const BAND_INKS = /** @type {const} */ (["plain", "image"]);
export const BAND_SLIDERS = /** @type {const} */ (["none", "knob", "notch", "fill", "line", "number"]);
export const BAND_MOTIONS = /** @type {const} */ (["none", "slide", "curtain"]);

/** Whose words: typed once, or those of the step on screen. */
export const BAND_WORDS = /** @type {const} */ (["fixed", "steps"]);

/** `color` left to the picture: its own main colour, read live. */
export const BAND_COLOR_AUTO = -1;

/** What a style decides. Everything else (place, texts, height, slider) is the piece's. */
const LOOK = {
  fill: "clear",
  amount: 55,
  color: BAND_COLOR_AUTO,
  blur: 54,
  vivid: 100,
  texture: "smooth",
  edge: "none",
  edgeSize: 22,
  ink: "plain",
};

export const BAND_STYLES = [
  {
    id: "clear",
    label: "Clear",
    values: LOOK,
  },
  {
    id: "clear-line",
    label: "Clear + line",
    values: {
      ...LOOK,
      edge: "line",
      edgeSize: 4,
    },
  },
  {
    id: "tinted",
    label: "Tinted",
    values: {
      ...LOOK,
      fill: "tint",
      vivid: 170,
      edge: "gradient",
      ink: "image",
    },
  },
  {
    id: "flat",
    label: "Flat",
    values: {
      ...LOOK,
      fill: "flat",
    },
  },
];

// A value the current look does not show cannot make it another look: the
// thickness of a strip there is none of, the blur behind a flat colour.
function shows(key, values) {
  switch (key) {
    case "edgeSize":
      return values.edge !== "none";
    case "amount":
      return values.fill === "tint";
    case "color":
      return values.fill !== "clear";
    case "blur":
    case "vivid":
    case "texture":
      return values.fill !== "flat";
    default:
      return true;
  }
}

/** The style an item's values amount to, or null once one was changed by hand. */
export function bandStyleOf(item) {
  const match = BAND_STYLES.find(({ values }) =>
    Object.entries(values).every(([key, value]) => !shows(key, values) || (item?.[key] ?? LOOK[key]) === value),
  );

  return match?.id ?? null;
}
