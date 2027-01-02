import easing from "@/p5/utils/easing.js";
import { framingOf, shotOf } from "@/lib/closeUp/framing";

// ── A camera that goes round one sketch ─────────────────────────────────────
//
// Pure: the settings and a loop phase in, what to show out. Lengths are shares
// of the picture; a pose is a window on it, `w` wide AND high, whose top left
// corner stands at `x`, `y`. At `w` 1 the sketch is seen whole.
//
// Import-free of the p5 runtime on purpose: the form draws its preset tiles
// from these same functions. Nothing here knows what the sketch is, which is
// what a camera shared by every sketch will need.

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const lerp = (a, b, t) => a + (b - a) * t;

export const MOVES = {
  camera: {
    between: "cut",
    reveal: "cut",
    whole: "last",
    end: "cut",
    arc: 0,
    inside: true,
    easeMove: "easeInOutCubic",
    easeReveal: "easeInOutExpo",
  },
  timing: {
    closeUp: 0.85,
    move: 0.8,
    whole: 2.1,
  },
  drift: {
    closeUp: 0.5,
    whole: 2,
  },
  // Half a turn of a sketch's loop: made for ten seconds or so, it would race in
  // five. The cut at the end of the loop hides that it does not come round.
  subject: {
    turns: 0.5,
  },
};

/** The ready-made moves: what each changes in `MOVES`, and its loop in seconds. */
export const PRESETS = [
  // Measured on his two references, 2027-01-01: hard cuts, then the piece
  // whole, slowly growing in one and slowly shrinking in the other.
  { name: "Cuts", label: "Cut from close-up to close-up, then whole", duration: 4.7 },
  {
    name: "Long cuts",
    label: "Longer close-ups, then whole and drawing away",
    duration: 7.5,
    timing: { closeUp: 1.35, whole: 2.2 },
    drift: { closeUp: 0, whole: -3 },
  },
  {
    name: "Pull back",
    label: "Cuts, then one move back to the whole sketch",
    duration: 6,
    camera: { reveal: "glide" },
    timing: { closeUp: 0.9, move: 1.2 },
  },
  {
    name: "Travel",
    label: "One camera, from detail to detail and back",
    duration: 9,
    camera: { between: "glide", reveal: "glide", arc: 0.25 },
    timing: { closeUp: 0.9, move: 1.1 },
  },
  {
    name: "Slide",
    label: "Each picture pushes the one before",
    duration: 6.5,
    camera: { between: "slide", reveal: "slide" },
    timing: { closeUp: 0.9, move: 0.5 },
  },
  {
    name: "Dissolve",
    label: "Each picture fades into the next",
    duration: 8,
    camera: { between: "fade", reveal: "fade" },
    timing: { closeUp: 1.1, move: 0.6 },
    drift: { closeUp: 4, whole: 3 },
  },
  {
    name: "Dive",
    label: "Whole first, then into the details",
    duration: 8,
    camera: { whole: "first", reveal: "glide", between: "glide", arc: 0.15 },
    timing: { closeUp: 1, move: 1, whole: 1.6 },
  },
  {
    name: "Round trip",
    label: "Travels back to the first close-up: no cut at all",
    duration: 10,
    camera: { between: "glide", reveal: "glide", end: "back", arc: 0.2 },
    timing: { closeUp: 0.8, move: 1.1, whole: 1.8 },
    drift: { closeUp: 0, whole: 0 },
    subject: { turns: 1 },
  },
];

/** A preset in full: every setting a move is made of. */
export function movesOf(preset) {
  return {
    camera: { ...MOVES.camera, ...preset.camera },
    timing: { ...MOVES.timing, ...preset.timing },
    drift: { ...MOVES.drift, ...preset.drift },
    subject: { ...MOVES.subject, ...preset.subject },
  };
}

/** The sketch in the picture once whole: all of it, `size` of the room it has. */
export function cardOf(aspect, sketchAspect, size) {
  const w = Math.min(1, sketchAspect / aspect) * size;
  const h = (w * aspect) / sketchAspect;

  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
}

const WHOLE = { x: 0, y: 0, w: 1 };

/** A pose nearer by `amount` percent, about its middle. */
function nearer({ x, y, w }, amount) {
  const size = w * Math.exp(-amount / 100);

  return { x: x + (w - size) / 2, y: y + (w - size) / 2, w: size };
}

/** Which way a slide goes: the way the camera would, along its longer side. */
function directionOf(a, b) {
  const x = b.x + b.w / 2 - a.x - a.w / 2;
  const y = b.y + b.w / 2 - a.y - a.w / 2;

  if (Math.abs(x) < 1e-6 && Math.abs(y) < 1e-6) {
    return { x: 0, y: 1 };
  }

  return Math.abs(x) > Math.abs(y) ? { x: Math.sign(x), y: 0 } : { x: 0, y: Math.sign(y) };
}

/**
 * The loop as stops and moves, each from a share of it to another. `aspect` is
 * the picture's width over its height, `sketchAspect` the sketch's.
 */
export function buildCloseUp(cfg, aspect, sketchAspect) {
  const { camera, timing, drift } = movesOf(cfg ?? {});
  const card = cardOf(aspect, sketchAspect, clamp(Number(cfg?.frame?.size) || 1, 0.1, 1));
  const shots = (Array.isArray(cfg?.shots) ? cfg.shots : []).map(shotOf);

  const stop = (shot, pose, hold, amount) => ({
    shot,
    from: pose,
    // What drifts grows or shrinks for as long as it is held.
    to: hold > 0 ? nearer(pose, amount) : pose,
    hold,
  });
  const closeUps = shots.map((shot, index) => {
    const part = framingOf(shot, aspect, sketchAspect, camera.inside !== false);
    const pose = { x: card.x + part.x * card.w, y: card.y + part.y * card.h, w: part.w * card.w };

    return stop(index, pose, Math.max(0, timing.closeUp) * shot.hold, drift.closeUp);
  });
  const whole = stop(null, WHOLE, Math.max(0, timing.whole), drift.whole);
  let stops = closeUps;

  if (camera.whole !== "never" || !closeUps.length) {
    stops = camera.whole === "first" ? [whole, ...closeUps] : [...closeUps, whole];
  }

  const parts = [];
  const move = (a, b) => {
    const kind = a.shot === null || b.shot === null ? camera.reveal : camera.between;

    if (kind !== "cut" && timing.move > 0) {
      parts.push({ a, b, kind, length: timing.move, direction: directionOf(a.to, b.from) });
    }
  };

  stops.forEach((at, index) => {
    if (index) {
      move(stops[index - 1], at);
    }
    if (at.hold > 0) {
      parts.push({ a: at, b: at, kind: "hold", length: at.hold });
    }
  });

  if (camera.end === "back" && stops.length > 1) {
    move(stops[stops.length - 1], stops[0]);
  }
  if (!parts.length) {
    parts.push({ a: whole, b: whole, kind: "hold", length: 1 });
  }

  const sum = parts.reduce((total, part) => total + part.length, 0);
  let at = 0;

  for (const part of parts) {
    part.start = at / sum;
    at += part.length;
    part.stop = at / sum;
  }

  const poses = stops.flatMap(({ from, to }) => [from.w, to.w]);

  return { camera, card, stops, parts, nearest: Math.min(1, ...poses) };
}

const eased = (name, t) => (easing[name] ?? easing.easeInOutCubic)(t);

/** From one pose to another as a camera goes there. */
function glide(a, b, t, arc) {
  // A zoom is even when its LOGARITHM is, and the place follows the size: what
  // the camera leaves then stays put in the picture instead of sliding.
  const w = Math.exp(lerp(Math.log(a.w), Math.log(b.w), t));
  const share = Math.abs(a.w - b.w) > 1e-3 ? (w - a.w) / (b.w - a.w) : t;
  const pose = { x: lerp(a.x, b.x, share), y: lerp(a.y, b.y, share), w };

  if (!(arc > 0)) {
    return pose;
  }

  const back = clamp(arc, 0, 1) * Math.sin(Math.PI * clamp(t, 0, 1)) ** 2;
  const far = Math.exp(lerp(Math.log(Math.min(w, 1)), 0, back));

  return { x: pose.x + (w - far) / 2, y: pose.y + (w - far) / 2, w: far };
}

/**
 * What the picture is made of at a loop phase, back to front: one view, or two
 * while one gives way to the next. `dx`, `dy` shift a view by shares of the
 * picture; `shot` is the close-up that counts as being shown, null for the whole.
 */
export function closeUpAt(plan, phase) {
  const { parts, camera } = plan;
  const part = parts.find(({ stop }) => phase < stop) ?? parts[parts.length - 1];
  const t = clamp((phase - part.start) / (part.stop - part.start || 1), 0, 1);
  const view = (pose, more) => ({ pose, dx: 0, dy: 0, alpha: 1, ...more });
  const shot = (t < 0.5 ? part.a : part.b).shot;

  if (part.kind === "hold") {
    const { from, to } = part.a;

    return { shot, kind: "hold", views: [view(from === to ? from : glide(from, to, t, 0))] };
  }

  const { a, b, direction } = part;
  const across = a.shot !== null && b.shot !== null;
  const s = eased(across ? camera.easeMove : camera.easeReveal, t);

  if (part.kind === "slide") {
    return {
      shot,
      kind: part.kind,
      views: [
        view(a.to, { dx: -direction.x * s, dy: -direction.y * s }),
        view(b.from, { dx: direction.x * (1 - s), dy: direction.y * (1 - s) }),
      ],
    };
  }

  if (part.kind === "fade") {
    return { shot, kind: part.kind, views: [view(a.to), view(b.from, { alpha: clamp(s, 0, 1) })] };
  }

  return { shot, kind: part.kind, views: [view(glide(a.to, b.from, s, across ? camera.arc : 0))] };
}

/** Where the sketch stands in the picture for a view, in shares of it. */
export function cardIn({ card }, { pose, dx, dy }) {
  return {
    x: (card.x - pose.x) / pose.w + dx,
    y: (card.y - pose.y) / pose.w + dy,
    w: card.w / pose.w,
    h: card.h / pose.w,
  };
}
