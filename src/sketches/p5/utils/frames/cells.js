// ── The cells of a "frames" layer ───────────────────────────────────────────
//
// A frames layer shows the page's own sketch several times: moments of its
// loop on a contact sheet, looks side by side, one held frame seen closer, or
// the frame small on its own blur. This module says which part of which frame
// goes where. Pure, in fractions of
// the canvas and of the frame: nothing here knows a pixel.

export const FRAMES_LAYOUTS = /** @type {const} */ (["grid", "strips", "single", "inset"]);

/** Every cell of a sheet is one more run of the sketch: this many at most. */
export const MAX_CELLS = 100;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const wrap = (value) => value - Math.floor(value);

/** The largest centred part of a frame that fills a `w` × `h` cell. */
function cover(w, h) {
  const side = Math.max(w, h);

  return {
    sw: w / side,
    sh: h / side,
    sx: (1 - w / side) / 2,
    sy: (1 - h / side) / 2,
  };
}

/**
 * The window of an "inset" layer: the frame whole and small, over the soft
 * copy of itself that fills the canvas. `window` is its width as a share of
 * the canvas, and it keeps the canvas' shape; 0 leaves the soft copy alone.
 * It never leaves the canvas, wherever `center` asks for it.
 */
export function windowOf(item) {
  const size = clamp(item.window ?? 0.6, 0, 1);

  if (item.layout !== "inset" || size <= 0) {
    return null;
  }

  return {
    x: clamp((item.center?.x ?? 0.5) - size / 2, 0, 1 - size),
    y: clamp((item.center?.y ?? 0.5) - size / 2, 0, 1 - size),
    w: size,
    h: size,
  };
}

/**
 * The cells of a layer, in reading order. Each has where it lands
 * (`x y w h`), what it shows of the frame (`sx sy sw sh`), the moment of the
 * loop (`phase`) and which look it wears (`look`, null for the slide's own).
 * `now` is where the page's loop is, for the one layout that changes with it.
 */
export function cellsOf(item, now = 0) {
  const looks = item.looks?.length ?? 0;
  const start = item.moment ?? 0;

  // The whole frame, once: the renderer softens it and sets it in its window.
  // Playing, its looks take the loop in turn, each for an equal share of it.
  if (item.layout === "inset") {
    return [
      {
        x: 0,
        y: 0,
        w: 1,
        h: 1,
        sx: 0,
        sy: 0,
        sw: 1,
        sh: 1,
        phase: wrap(start),
        look: looks ? (item.play ? Math.min(looks - 1, Math.floor(wrap(now) * looks)) : 0) : null,
      },
    ];
  }

  if (item.layout === "single") {
    const zoom = Math.max(1, item.zoom ?? 1);
    const size = 1 / zoom;

    return [
      {
        x: 0,
        y: 0,
        w: 1,
        h: 1,
        sx: clamp((item.center?.x ?? 0.5) - size / 2, 0, 1 - size),
        sy: clamp((item.center?.y ?? 0.5) - size / 2, 0, 1 - size),
        sw: size,
        sh: size,
        phase: wrap(start),
        look: looks ? 0 : null,
      },
    ];
  }

  if (item.layout === "strips") {
    const count = clamp(looks || (item.columns ?? 5), 1, MAX_CELLS);

    return Array.from({ length: count }, (_, i) => ({
      x: i / count,
      y: 0,
      w: 1 / count,
      h: 1,
      sx: i / count,
      sy: 0,
      sw: 1 / count,
      sh: 1,
      // Side by side, looks are compared at the same moment.
      phase: wrap(start + (looks ? 0 : i / count)),
      look: looks ? i : null,
    }));
  }

  const columns = clamp(item.columns ?? 5, 1, 10);
  const rows = clamp(item.rows ?? 5, 1, 10);
  const count = columns * rows;

  return Array.from({ length: count }, (_, i) => {
    const column = i % columns;
    const row = Math.floor(i / columns);

    return {
      x: column / columns,
      y: row / rows,
      w: 1 / columns,
      h: 1 / rows,
      ...cover(1 / columns, 1 / rows),
      phase: wrap(start + (looks ? 0 : i / count)),
      // Two apart from one row to the next, so a look never sits under itself.
      look: looks ? (column + row * (looks > 2 ? 2 : 1)) % looks : null,
    };
  });
}

/**
 * How many pixels of the frame to render for one of the canvas: twice what the
 * cells show, for clean edges when small, and enough to stay sharp when close.
 */
export function densityOf(cells, longSide, limit = 4096) {
  const shown = Math.max(...cells.map((cell) => cell.w / cell.sw));

  return Math.min(shown < 0.5 ? shown * 2 : Math.max(1, shown), limit / longSide);
}

/** A look laid over the slide's own parameters, group by group. */
export function withLook(settings, look) {
  if (!look || typeof look !== "object" || Array.isArray(look)) {
    return look === undefined || look === null ? settings : look;
  }

  const out = {
    ...(settings && typeof settings === "object" && !Array.isArray(settings) ? settings : {}),
  };

  for (const [key, value] of Object.entries(look)) {
    out[key] = withLook(out[key], value);
  }

  return out;
}

/**
 * The budget only sees the processor. A shader sketch costs it nothing and the
 * GPU everything: twenty-five cells went out in one frame and the page froze
 * until they were drawn. So the cells of a frame are also counted, from how
 * long the last frame took to come: more while frames come fast, fewer when
 * they come late.
 */
const FAST_FRAME = 34;
const SLOW_FRAME = 60;

/**
 * How many cells a live frame may draw: one to begin with, twice as many
 * after each frame that came fast, half as many after one that came late.
 */
export function cellsThisFrame(held, now) {
  const before = held.cells ?? 0;

  if (!(before > 0) || held.at == null) {
    return Math.max(1, before);
  }

  const took = now - held.at;

  return took > SLOW_FRAME ? Math.max(1, Math.floor(before / 2)) : took < FAST_FRAME ? before * 2 : before;
}
