import easing from "@/p5/utils/easing.js";
import { fillOrder } from "./_wall.js";

// ── A grid of videos and the camera that reads it ───────────────────────────
//
// Pure: the settings and a loop phase in, rectangles and seconds out. Lengths
// are shares of the frame, so nothing here knows a pixel; a camera is a window
// on that frame, `w` wide AND high, whose top left corner stands at `x`, `y`.
//
// Import-free of the p5 runtime on purpose: the sketch's form draws its preset
// tiles from these same functions.

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const lerp = (a, b, t) => a + (b - a) * t;

/** Where the camera goes when nothing says otherwise: out of a corner tile. */
export const MOVES = {
  grid: {
    columns: 3,
    rows: 3,
    gap: 0,
    cells: "fill",
  },
  camera: {
    animation: "reveal",
    direction: "out",
    stops: "picked",
    count: 3,
    order: "rows",
    tiles: ["0,0"],
    between: "glide",
    arc: 0,
    zoom: 0.37,
    closest: "whole",
    easeZoom: "easeInOutExpo",
    easeMove: "easeInOutCubic",
    end: "cut",
  },
  timing: {
    tile: 2.5,
    move: 2,
    grid: 5.5,
  },
};

/** The ready-made moves: what each one changes in `MOVES`, and its loop in seconds. */
export const PRESETS = [
  { name: "Corner", label: "Reveal from a corner", duration: 5 },
  {
    name: "Center",
    label: "Reveal from the center tile",
    duration: 5,
    camera: { tiles: ["1,1"], zoom: 1 },
  },
  {
    name: "Close-up",
    label: "A tile and its neighbors, then the grid",
    duration: 6,
    grid: { columns: 5, rows: 5 },
    camera: { tiles: ["2,2"], zoom: 0.8, easeZoom: "easeInOutQuint" },
  },
  {
    name: "Land",
    label: "From the grid to one tile",
    duration: 6,
    grid: { columns: 6, rows: 6 },
    camera: { tiles: ["3,2"], direction: "in", zoom: 1 },
    timing: { tile: 3, move: 2.5, grid: 3 },
  },
  {
    name: "Pick three",
    label: "Three tiles, then the grid",
    duration: 8,
    grid: { columns: 4, rows: 4 },
    camera: { animation: "tour", tiles: ["0,0", "2,1", "1,3"], zoom: 1, arc: 0.35 },
    timing: { tile: 2, move: 1.6, grid: 3.5 },
  },
  {
    name: "Snake",
    label: "Every tile, row by row",
    duration: 12,
    grid: { gap: 0.01 },
    camera: { animation: "tour", stops: "all", order: "snake", zoom: 1 },
    timing: { tile: 1, move: 1, grid: 2.5 },
  },
  {
    name: "Spiral",
    label: "Every tile, from the center out",
    duration: 12,
    camera: { animation: "tour", stops: "all", order: "spiral", tiles: ["1,1"], zoom: 1 },
    timing: { tile: 1, move: 1, grid: 2.5 },
  },
  {
    name: "Via grid",
    label: "Back to the grid between tiles",
    duration: 10,
    grid: { columns: 4, rows: 4 },
    camera: { animation: "tour", stops: "few", order: "shuffle", between: "grid", tiles: ["1,1"], zoom: 1 },
    timing: { tile: 2, move: 1.5, grid: 2.5 },
  },
];

/** A preset in full: every setting a move is made of. */
export function movesOf(preset) {
  return {
    grid: { ...MOVES.grid, ...preset.grid },
    camera: { ...MOVES.camera, ...preset.camera },
    timing: { ...MOVES.timing, ...preset.timing },
  };
}

// ── The grid ────────────────────────────────────────────────────────────────

/** The sketches are 4:5, whatever the frame is. */
const PICTURE = 0.8;

function layout({ columns, rows, cells: fit }, aspect) {
  let w = 1 / columns;
  let h = 1 / rows;

  if (fit === "keep") {
    // The height every cell can have, in frame widths.
    const tall = Math.min(w / PICTURE, h / aspect);

    w = tall * PICTURE;
    h = tall * aspect;
  }

  const box = {
    x: (1 - w * columns) / 2,
    y: (1 - h * rows) / 2,
    w: w * columns,
    h: h * rows,
  };
  const cells = Array.from({ length: columns * rows }, (_, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);

    return { column, row, x: box.x + column * w, y: box.y + row * h, w, h };
  });

  return { box, cells };
}

/** A window never looks past the grid; one larger than the grid is centred on it. */
function hold({ w, x, y }, box) {
  const along = (at, start, size) => (w >= size ? start + size / 2 - w / 2 : clamp(at, start, start + size - w));

  return {
    w,
    x: along(x, box.x, box.w),
    y: along(y, box.y, box.h),
  };
}

const WHOLE = { w: 1, x: 0, y: 0 };

/** The camera on a tile: `zoom` 0 is the whole frame, 1 is that tile alone. */
function poseOn(cell, { camera, grid }, aspect, box) {
  const w = cell.w - grid.gap;
  const h = cell.h - grid.gap * aspect;
  const near = clamp(camera.closest === "fill" ? Math.min(w, h) : Math.max(w, h), 1e-3, 1);
  const size = near ** camera.zoom;

  return hold(
    {
      w: size,
      x: cell.x + cell.w / 2 - size / 2,
      y: cell.y + cell.h / 2 - size / 2,
    },
    box,
  );
}

/** The tiles the camera stops on, in order, as cell indices. */
function stopsOf({ camera, grid }, cells) {
  const { columns, rows } = grid;
  const picked = (Array.isArray(camera.tiles) ? camera.tiles : []).flatMap((tile) => {
    const [column, row] = String(tile).split(",").map(Number);

    // A tile picked on a larger grid is not on this one.
    return column >= 0 && row >= 0 && column < columns && row < rows ? [row * columns + column] : [];
  });

  if (!picked.length) {
    picked.push(0);
  }

  const first = picked[0];

  if (camera.animation !== "tour") {
    return [first];
  }

  if (camera.stops === "picked") {
    return picked;
  }

  let order = cells.map((_, index) => index);

  if (camera.order === "spiral" || camera.order === "shuffle") {
    const from = cells[first];
    const turn = (index) => {
      const x = cells[index].column - from.column;
      const y = cells[index].row - from.row;

      return Math.max(Math.abs(x), Math.abs(y)) * 10 + Math.atan2(y, x) + Math.PI;
    };

    order = camera.order === "spiral" ? order.sort((a, b) => turn(a) - turn(b)) : fillOrder(cells.length);
    order = [first, ...order.filter((index) => index !== first)];
  } else {
    if (camera.order === "snake") {
      order = order.map((index) => {
        const { column, row } = cells[index];

        return row * columns + (row % 2 ? columns - 1 - column : column);
      });
    }

    const at = order.indexOf(first);

    order = [...order.slice(at), ...order.slice(0, at)];
  }

  return camera.stops === "all" ? order : order.slice(0, Math.max(1, camera.count));
}

// ── The loop ────────────────────────────────────────────────────────────────

const whole = (value, low, high) => clamp(Math.round(Number(value) || low), low, high);

function settingsOf(cfg) {
  const grid = { ...MOVES.grid, ...cfg?.grid };
  const camera = { ...MOVES.camera, ...cfg?.camera };

  return {
    grid: {
      ...grid,
      columns: whole(grid.columns, 1, 10),
      rows: whole(grid.rows, 1, 10),
      gap: clamp(grid.gap, 0, 0.05),
    },
    camera: {
      ...camera,
      count: whole(camera.count, 1, 100),
      zoom: clamp(camera.zoom, 0, 1),
      arc: clamp(camera.arc, 0, 1),
    },
    timing: { ...MOVES.timing, ...cfg?.timing },
  };
}

/**
 * The loop as stops and moves, each from a share of it to another. A stop is
 * on a tile or on the whole grid (`tile: null`). `aspect` is width / height.
 */
export function buildGrid(cfg, aspect) {
  const settings = settingsOf(cfg);
  const { camera, timing } = settings;
  const { box, cells } = layout(settings.grid, aspect);
  const path = stopsOf(settings, cells);
  const grid = (hold) => ({ tile: null, pose: WHOLE, hold });
  const tiles = path.flatMap((tile, index) => [
    ...(index && camera.between === "grid" ? [grid(0)] : []),
    { tile, pose: poseOn(cells[tile], settings, aspect, box), hold: Math.max(0, timing.tile) },
  ]);
  const last = grid(Math.max(0, timing.grid));
  const stops = camera.direction === "in" ? [last, ...tiles] : [...tiles, last];
  const parts = [];

  const move = (a, b) => {
    const across = a.tile !== null && b.tile !== null;

    if (timing.move > 0 && !(across && camera.between === "cut")) {
      parts.push({ a, b, across, moving: true, length: timing.move });
    }
  };

  stops.forEach((stop, index) => {
    stop.index = index;

    if (index) {
      move(stops[index - 1], stop);
    }
    if (stop.hold > 0) {
      parts.push({ a: stop, b: stop, moving: false, length: stop.hold });
    }
  });

  if (camera.end === "back") {
    move(stops[stops.length - 1], stops[0]);
  }
  if (!parts.length) {
    parts.push({ a: last, b: last, moving: false, length: 1 });
  }

  const sum = parts.reduce((total, part) => total + part.length, 0);
  let at = 0;

  for (const part of parts) {
    part.from = at / sum;
    at += part.length;
    part.to = at / sum;
  }

  return { ...settings, aspect, box, cells, path, stops, parts };
}

const partAt = (plan, phase) => plan.parts.find((part) => phase < part.to) ?? plan.parts[plan.parts.length - 1];

const along = (part, phase) => clamp((phase - part.from) / (part.to - part.from || 1), 0, 1);

const eased = (name, t) => (easing[name] ?? easing.easeInOutCubic)(t);

/** The camera's window at a loop phase. */
export function cameraAt(plan, phase) {
  const part = partAt(plan, phase);
  const { pose: a } = part.a;

  if (!part.moving) {
    return a;
  }

  const { camera, box } = plan;
  const { pose: b } = part.b;
  const t = eased(part.across ? camera.easeMove : camera.easeZoom, along(part, phase));
  // A zoom is even when its LOGARITHM is, and the place follows the size: the
  // tile the camera leaves then stays put in the picture instead of sliding.
  let w = Math.exp(lerp(Math.log(a.w), Math.log(b.w), t));
  const share = Math.abs(a.w - b.w) > 1e-4 ? (w - a.w) / (b.w - a.w) : t;
  let x = lerp(a.x, b.x, share);
  let y = lerp(a.y, b.y, share);

  if (part.across && camera.arc > 0) {
    const back = camera.arc * Math.sin(Math.PI * clamp(t, 0, 1)) ** 2;
    const far = Math.exp(lerp(Math.log(w), 0, back));

    x += (w - far) / 2;
    y += (w - far) / 2;
    w = far;
  }

  return w >= 1 ? WHOLE : hold({ w, x, y }, box);
}

/** Where a tile stands in the picture, in shares of it, the gap taken off. */
export function tileIn(plan, index, { w, x, y }) {
  const cell = plan.cells[index];
  const edge = plan.grid.gap / 2;

  return {
    x: (cell.x + edge - x) / w,
    y: (cell.y + edge * plan.aspect - y) / w,
    w: (cell.w - 2 * edge) / w,
    h: (cell.h - 2 * edge * plan.aspect) / w,
  };
}

/** Whether any of a tile is in the picture. */
export function inView({ x, y, w, h }) {
  return w > 0 && h > 0 && x < 1 && y < 1 && x + w > 0 && y + h > 0;
}

// ── Which videos play ───────────────────────────────────────────────────────

/** What plays while the camera is on a tile, and on the whole grid. */
const PLAYS = {
  always: ["all", "all"],
  tile: ["own", "none"],
  grid: ["none", "all"],
  seen: ["seen", "seen"],
  never: ["none", "none"],
};

/** How far into a move the camera counts as being where it goes. */
const SWITCH = { leave: 0, half: 0.5, arrive: 1 };

const STEPS = 480;
/** A cover takes this long to come and go, in seconds. */
const FADE = 0.25;

const positive = (value, fallback) => (Number(value) > 0 ? Number(value) : fallback);

/**
 * When each tile's video plays over the loop. `at( tile, phase, length )`
 * answers whether it does, the second of its clip it is on, and how much of
 * its cover hides it.
 */
export function playback(plan, videos = {}, duration = 12) {
  const [onTile, onGrid] = PLAYS[videos.play] ?? PLAYS.always;
  const speed = positive(videos.speed, 1);
  const turns = Math.max(1, Math.round(positive(videos.turns, 1)));
  const switchAt = SWITCH[videos.switches] ?? 0;
  const fromStart = videos.starts !== "resume";
  const covered = videos.still === "cover";
  const films = new Map();

  // The stop each step of the loop counts for.
  const stopAt = Array.from({ length: STEPS }, (_, step) => {
    const phase = (step + 0.5) / STEPS;
    const part = partAt(plan, phase);

    return part.moving && along(part, phase) >= switchAt ? part.b : part.a;
  });
  const firstStop = new Map();

  for (const stop of plan.stops) {
    if (stop.tile !== null && !firstStop.has(stop.tile)) {
      firstStop.set(stop.tile, stop.index);
    }
  }

  const plays = (tile, stop) => {
    const mode = stop.tile === null ? onGrid : onTile;

    return (
      mode === "all" ||
      (mode === "own" && stop.tile === tile) ||
      (mode === "seen" && (firstStop.get(tile) ?? Infinity) <= stop.index)
    );
  };

  const filmOf = (tile) => {
    const on = stopAt.map((stop) => plays(tile, stop));
    const count = on.filter(Boolean).length;

    if (count === STEPS) {
      return { always: true };
    }

    const seconds = new Float64Array(STEPS);
    const cover = new Float64Array(STEPS);

    if (!count) {
      cover.fill(1);

      return { on, seconds, cover };
    }

    // A loop that ends on a cut starts afresh. One whose camera travels back is
    // read in a ring, from the moment the video starts: its last frame, held,
    // is still there when the loop comes round.
    const ring = fromStart && plan.camera.end === "back";
    const first = ring ? on.findIndex((playing, step) => playing && !on[(step + STEPS - 1) % STEPS]) : 0;
    const step = duration / STEPS;
    let second = 0;
    let hidden = !ring && on[0] ? 0 : 1;

    for (let n = 0; n < STEPS; n++) {
      const at = (first + n) % STEPS;

      if (fromStart && on[at] && !on[(at + STEPS - 1) % STEPS]) {
        second = 0;
      }

      seconds[at] = second;
      cover[at] = hidden;
      second += on[at] ? step * speed : 0;
      hidden = clamp(hidden + (on[at] ? -step : step) / FADE, 0, 1);
    }

    return { on, seconds, cover };
  };

  return {
    at(tile, phase, length) {
      if (!films.has(tile)) {
        films.set(tile, filmOf(tile));
      }

      const film = films.get(tile);

      if (film.always) {
        // Whole turns of the clip in one loop: its last frame meets its first.
        return { on: true, second: ((phase * turns) % 1) * length, cover: 0 };
      }

      const step = Math.min(STEPS - 1, Math.floor(phase * STEPS));
      const into = film.on[step] ? (phase - step / STEPS) * duration * speed : 0;

      return {
        on: film.on[step],
        second: (film.seconds[step] + into) % length,
        cover: covered ? film.cover[step] : 0,
      };
    },
  };
}
