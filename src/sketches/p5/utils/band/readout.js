// ── What the running band found, for its settings panel ─────────────────────
//
// The colours read in the picture and how the text stands on them only exist
// while the sketch draws. The renderer leaves them here; the panel listens.
// Same shape as the channel bridge: nobody re-renders unless a value changed.

const latest = new Map();
const listeners = new Set();
const signatures = new Map();

/** `scope:index` (the bounds registry's address) from a form path. */
export function bandAddress(path) {
  const match = /^(?:slides\.(\d+)\.)?content\.(\d+)/.exec(String(path));

  return match ? `${match[1] === undefined ? "global" : `slide:${match[1]}`}:${match[2]}` : null;
}

export function publishBandReadout(address, readout) {
  const signature = JSON.stringify(readout);

  if (signatures.get(address) === signature) {
    return;
  }

  signatures.set(address, signature);
  latest.set(address, readout);
  listeners.forEach((listener) => listener());
}

export function getBandReadout(address) {
  return latest.get(address) ?? null;
}

export function subscribeBandReadout(listener) {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

// The frame as the band reads it, for the style tiles: refreshed a few times a
// second at most, and only while a panel is open.
const PICTURE_INTERVAL = 700;
let picture = null;
let offeredAt = 0;

export function offerBandPicture(next, font) {
  const now = performance.now();

  if (listeners.size === 0 || (picture && now - offeredAt < PICTURE_INTERVAL)) {
    return;
  }

  offeredAt = now;
  picture = {
    ...next,
    font,
  };
  listeners.forEach((listener) => listener());
}

export function getBandPicture() {
  return picture;
}
