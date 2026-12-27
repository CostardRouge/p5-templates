// ── What the picture is made of, pass after pass ────────────────────────────
//
// Two things nobody could say before, and both were paid for on every frame:
//
//   • whether the page's own sketch can be seen at all. A layer that covers
//     the whole canvas with an opaque picture (a contact sheet, a wall held
//     still) hides it, and a sketch nobody sees need not be drawn;
//
//   • whether the picture under a layer has changed since that layer last
//     looked. A band reads the canvas back and blurs it: under a held sheet
//     that is the same answer sixty times a second.
//
// Import-free on purpose: the draw wrapper (sketch.js) asks the first question
// and must not import the layers, which import it.

let version = 0;
let pass = 0;
let below = "";
let coverTest = null;

/** Something drew pixels that were not there on the last pass. */
export function pictureChanged() {
  version += 1;
}

/** Changes with every `pictureChanged()`: same number, same pixels. */
export function pictureVersion() {
  return version;
}

/** A new pass over the layers starts. */
export function beginLayers() {
  pass += 1;
  below = "";
}

/** A layer was drawn in this pass, and says itself when its pixels change. */
export function noteLayer(name) {
  below += `${name}|`;
}

/**
 * A layer was drawn that does not say: a text that animates, a widget that
 * follows a value. It counts as changed on every pass, for what lies over it
 * only: a band under a clock goes on reusing its glass.
 */
export function noteMovingLayer(name) {
  below += `${name}~${pass}|`;
}

/** The layers drawn so far in this pass, in order: what lies under the next one. */
export function layersBelow() {
  return below;
}

let pageDrawn = false;

/** The draw wrapper says whether the page's own sketch was drawn in this pass. */
export function notePage(drawn) {
  pageDrawn = drawn;

  if (drawn) {
    version += 1;
  }
}

/** Whether the canvas holds a frame of the page's sketch drawn in this pass. */
export function pageWasDrawn() {
  return pageDrawn;
}

/** The layers say how to tell whether they hide the page's sketch. */
export function setCoverTest(test) {
  coverTest = test;
}

/** Whether the page's sketch is hidden by a layer and need not be drawn. */
export function pageIsCovered() {
  try {
    return coverTest?.() === true;
  } catch {
    // A doubt is a sketch drawn.
    return false;
  }
}

let sounded = false;

/** The sketch made a sound: its draw is more than its pixels. */
export function noteSound() {
  sounded = true;
}

export function hasSounded() {
  return sounded;
}

/** A new sketch starts: nothing is known of it. */
export function resetPicture() {
  sounded = false;
  below = "";
  version += 1;
}

let probe = null;

/**
 * Whether a canvas has no see-through pixel. Looked at on a copy half its
 * size, where one clear pixel still shows; asked once per picture kept, never
 * per frame.
 */
export function isOpaque(source) {
  if (typeof document === "undefined" || !(source?.width > 0) || !(source?.height > 0)) {
    return false;
  }

  const width = Math.ceil(source.width / 2);
  const height = Math.ceil(source.height / 2);

  probe ??= document.createElement("canvas").getContext("2d", {
    willReadFrequently: true,
  });

  if (!probe) {
    return false;
  }

  if (probe.canvas.width !== width || probe.canvas.height !== height) {
    probe.canvas.width = width;
    probe.canvas.height = height;
  }

  probe.clearRect(0, 0, width, height);
  probe.imageSmoothingEnabled = true;
  probe.drawImage(source, 0, 0, width, height);

  const { data } = probe.getImageData(0, 0, width, height);

  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 255) {
      return false;
    }
  }

  return true;
}

/**
 * Whether a "sketch" layer's box hides the whole canvas, by its settings
 * alone: left where it starts, as large as the page or larger, upright, and
 * laid flat over what is under it. Pure.
 */
export function boxCoversCanvas(item, canvasWidth, canvasHeight, boxWidth, boxHeight) {
  const x = canvasWidth * (item?.position?.x ?? 0.5);
  const y = canvasHeight * (item?.position?.y ?? 0.5);

  return (
    (item?.rotation ?? 0) === 0 &&
    (item?.opacity ?? 1) >= 1 &&
    (!item?.blend || item.blend === "source-over" || item.blend === "blend") &&
    x - boxWidth / 2 <= 0 &&
    y - boxHeight / 2 <= 0 &&
    x + boxWidth / 2 >= canvasWidth &&
    y + boxHeight / 2 >= canvasHeight
  );
}
