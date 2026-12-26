// ── The band's words, as outlines ───────────────────────────────────────────
//
// p5 lays text out without letter-spacing, and the charter's titles are set
// tight. The parsed font is at hand (string.js), so the outline is built from
// its glyphs once, then drawn at any size: same shapes in the preview and in a
// capture, on every browser.

const CACHE_LIMIT = 64;
const cache = new Map();

/**
 * The outline of a line of text at size 1, with its width. Null while the
 * font is loading.
 */
export function lettering(font, text, spacing) {
  const parsed = font?.font;

  if (!parsed?.getPath || !text) {
    return null;
  }

  const key = `${parsed.names?.fullName?.en ?? parsed.names?.fontFamily?.en}|${spacing}|${text}`;
  const known = cache.get(key);

  if (known) {
    return known;
  }

  // Built large, then scaled down: opentype rounds path data to two decimals.
  const built = 1000;
  const { commands } = parsed.getPath(text, 0, 0, built, {
    kerning: true,
    letterSpacing: spacing,
  });
  const path = new Path2D();

  for (const c of commands) {
    switch (c.type) {
      case "M":
        path.moveTo(c.x, c.y);
        break;
      case "L":
        path.lineTo(c.x, c.y);
        break;
      case "Q":
        path.quadraticCurveTo(c.x1, c.y1, c.x, c.y);
        break;
      case "C":
        path.bezierCurveTo(c.x1, c.y1, c.x2, c.y2, c.x, c.y);
        break;
      case "Z":
        path.closePath();
        break;
    }
  }

  const outline = {
    path,
    scale: 1 / built,
    // The spacing after the last letter is not part of the word.
    width:
      parsed.getAdvanceWidth(text, built, {
        kerning: true,
        letterSpacing: spacing,
      }) /
        built -
      spacing,
    capHeight: (parsed.tables?.os2?.sCapHeight || parsed.unitsPerEm * 0.69) / parsed.unitsPerEm,
  };

  if (cache.size >= CACHE_LIMIT) {
    cache.clear();
  }

  cache.set(key, outline);

  return outline;
}

/** Fill an outline, its capitals centred on `middle`, from its left or right end. */
export function drawLettering(ctx, outline, { left, right, middle, size, color }) {
  if (!outline) {
    return;
  }

  const x = left ?? right - outline.width * size;

  ctx.save();
  ctx.translate(x, middle + (outline.capHeight * size) / 2);
  ctx.scale(size * outline.scale, size * outline.scale);
  ctx.fillStyle = color;
  ctx.fill(outline.path);
  ctx.restore();
}
