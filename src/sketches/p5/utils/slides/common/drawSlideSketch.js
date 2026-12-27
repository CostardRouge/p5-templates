import sketch, { getP5 } from "../../sketch.js";
import { heldLayerIsOpaque, playingLayerIsOpaque, renderNestedSketchLayer } from "../../nestedSketch.js";
import { boxCoversCanvas, pictureChanged } from "../picture.js";
import { reportItemBounds } from "./itemBoundsRegistry.js";

// Layer shapes offered beside "follow the host canvas" (SketchLayerAspectRatio
// in sketch.types.ts). Width / height, so the height falls out of the width.
const ASPECT_RATIOS = {
  "1:1": 1,
  "4:5": 4 / 5,
  "3:4": 3 / 4,
  "2:3": 2 / 3,
  "9:16": 9 / 16,
  "3:2": 3 / 2,
  "4:3": 4 / 3,
  "16:9": 16 / 9,
};

/**
 * The rectangle a "sketch" layer occupies on the host canvas, in canvas pixels.
 *
 * `scale` is the layer's width as a fraction of the host's, and the aspect
 * ratio decides the height — "canvas" scales both axes together, so a layer
 * left at its defaults covers the page exactly and the sketch inside it is
 * framed the way it is on its own page.
 *
 * `scaleOverride` asks for the box the layer WOULD occupy at another scale;
 * `sizing: "scale"` uses it to get the box at 1, which is the canvas the
 * embedded sketch lays itself out for before being scaled into the real box.
 */
export function layerBox(p, item, scaleOverride) {
  const scale = scaleOverride ?? item.scale ?? 1;
  const width = p.width * scale;
  const ratio = ASPECT_RATIOS[item.aspectRatio];
  const height = ratio ? width / ratio : p.height * scale;

  return {
    width,
    height,
  };
}

/**
 * Whether this layer hides the page's own sketch: laid flat over the whole
 * canvas, and without a see-through pixel. Most layers are see-through on
 * purpose (a layer does not paint its
 * background unless asked), so nothing is assumed of one before it is seen.
 */
export function sketchLayerCover(item, key, sure) {
  const p = getP5();

  if (!p || !item?.sketch) {
    return false;
  }

  const { width, height } = layerBox(p, item);

  if (!boxCoversCanvas(item, p.width, p.height, width, height)) {
    return false;
  }

  // A layer that plays (a wall of thumbnails travelling across the last
  // slide) is looked at now and then. That is enough for the live preview,
  // where a page left undrawn for half a second too long is a blink; a capture
  // draws the page under it, as it always did.
  if (item.play !== false) {
    return !sure && playingLayerIsOpaque(key, item) === true;
  }

  const held = heldLayerIsOpaque(key, item);

  if (held !== null) {
    if (held) {
      remember(item, p);
    }

    return held;
  }

  // Not there yet: being imported, set up, or drawn again after a change. The
  // live preview does not draw the page under a layer it has every reason to
  // think opaque, one that paints its own background or was seen opaque with
  // these very settings; a capture (`sure`) waits to know.
  return !sure && (item.drawBackground === true || seenOpaque.has(memoOf(item, p)));
}

const SEEN = 32;
const seenOpaque = new Set();
const memoOf = (item, p) => JSON.stringify([item.sketch, item.settings, item.progression, p.width, p.height]);

function remember(item, p) {
  const memo = memoOf(item, p);

  if (seenOpaque.has(memo)) {
    return;
  }

  if (seenOpaque.size >= SEEN) {
    seenOpaque.delete(seenOpaque.values().next().value);
  }

  seenOpaque.add(memo);
}

/**
 * Composite one embedded sketch.
 *
 * The layer's own sketch runs into a private graphics buffer
 * (see @/p5/utils/nestedSketch.js) sized by `resolution`: the buffer is where
 * "render at half resolution for performance" lives, and the box below is where
 * it lands on the page. Keeping the two apart is what lets a heavy sketch be
 * cheap without also being small.
 */
export default function drawSlideSketch(item, _slideOptions, key) {
  const p = getP5();

  if (!p || !item?.sketch || item.enabled === false) {
    return;
  }

  const { width, height } = layerBox(p, item);

  if (!(width > 0) || !(height > 0)) {
    return;
  }

  // The canvas the embedded sketch is handed. "reflow" (the default) makes it
  // the layer's own box, so a sketch that lays itself out from p.width/p.height
  // re-frames itself for the layer. "scale" makes it the box the layer would
  // occupy at scale 1 — the sketch keeps the framing it has on its own page and
  // `scale` shrinks the whole render instead of cropping it, which is the only
  // thing that works for a sketch drawing at absolute pixel sizes (peaks-sphere
  // draws a 250px-radius sphere whatever canvas it is given).
  const layout =
    item.sizing === "scale"
      ? layerBox(p, item, 1)
      : {
          width,
          height,
        };

  const buffer = renderNestedSketchLayer(
    key,
    item,
    Math.max(1, Math.round(layout.width)),
    Math.max(1, Math.round(layout.height)),
    item.resolution ?? 1,
  );

  if (!buffer) {
    // Shown a moment ago, maybe: nobody may take the picture for unchanged.
    pictureChanged();

    return;
  }

  const x = p.width * (item.position?.x ?? 0.5);
  const y = p.height * (item.position?.y ?? 0.5);

  p.push();

  if (sketch.sketchOptions?.type === "webgl") {
    // A layer is a flat overlay, and on a WEBGL host it is one textured quad —
    // so it inherits whatever transform the host's draw left standing. A 3D
    // sketch that rotates the world and does not pop (common: the rotation IS
    // the composition) would sweep the layer into its scene, foreshortened and
    // half off-frame. Resetting restores the default camera view, where z = 0
    // maps 1:1 to canvas pixels, and the translate below is then the same
    // origin correction the other content renderers apply — a WEBGL canvas puts
    // (0, 0) at its centre, while content items position from the top-left.
    // (A host that moves the camera itself still carries the layer with it;
    // resetMatrix restores the view matrix, not the camera.)
    p.resetMatrix();
    p.translate(-p.width / 2, -p.height / 2);
  }

  if (item.blend) {
    p.blendMode(item.blend);
  }

  const opacity = item.opacity ?? 1;

  if (opacity < 1) {
    p.tint(255, Math.round(opacity * 255));
  }

  p.translate(x, y);
  p.rotate(item.rotation ?? 0);
  p.imageMode(p.CENTER);
  p.image(buffer, 0, 0, width, height);

  p.pop();
  // push/pop does not restore the blend mode in p5, and a layer left on
  // "multiply" would tint every item drawn after it.
  p.blendMode(p.BLEND);

  // The drawn rectangle, for the on-canvas drag's hit-test. Rotation is not
  // folded in: the registry stores axis-aligned rects, and a rotated layer is
  // still grabbed by the box it spans.
  reportItemBounds(x - width / 2, y - height / 2, width, height);
}
