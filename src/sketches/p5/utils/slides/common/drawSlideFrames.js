// ── The "frames" layer: the page's own sketch, several times ────────────────
//
// One nested run of the sketch (nestedSketch.js) draws every cell in turn into
// one buffer, and each is copied to its place on a sheet. One run and not one
// per cell: a contact sheet of 25 shader sketches would ask for 25 GL contexts
// and a page gets sixteen.
//
// "inset" is the frame once, softened over the whole canvas, with the frame
// itself small in a window: the piece on its own blur.
//
// A grid may stand beside the slide's band and not under it (`area`): its
// cells then take what the band leaves, and a soft copy of the sheet fills the
// rest of the canvas, so the layer still hides the whole page and a band that
// reads the picture has the sheet's colours to read.
//
// A held sheet is drawn once and kept until something it shows changes. In the
// live preview it fills in over several frames, so opening a slide never
// freezes the page; a capture draws it whole.

import options from "../../options.js";
import sketch, { getP5 } from "../../sketch.js";
import time from "../../time.js";
import { getSketchOptions } from "../../../shared/syncSketchOptions.js";
import { withHudTransform } from "../../hud/widgets/common.js";
import { renderNestedSketchLayer } from "../../nestedSketch.js";
import { peekSceneGraphics, sceneGraphics } from "../../sequence/sceneCanvas.js";
import { blur, saturate, unpack } from "../../band/glass.js";
import { canvasOf } from "../../band/paint.js";
import {
  FRAMES_AREA,
  cellsOf,
  cellsThisFrame,
  densityOf,
  regionOf,
  windowOf,
  withLook,
  zoneOf,
} from "../../frames/cells.js";
import { resolveSketchPath } from "@/engines/metadata";
import { resolveEffectiveSketch } from "@/lib/effectiveSketch";
import { notePendingLayer, pendingNotes } from "@/lib/assets/pendingLayers";
import { isOpaque, pageWasDrawn, pictureChanged } from "../picture.js";
import { noteStep } from "../step.js";
import { reportItemBounds } from "./itemBoundsRegistry.js";

/** What a live frame may spend filling a sheet, in milliseconds. */
const BUDGET = 12;
/** The sheet around a kept frame: how soft, how vivid, how bright. */
const AROUND = {
  width: 270,
  blur: 26 / 1080,
  vivid: 1.4,
  light: 0.92,
};

/**
 * How long a sheet outlives its slide, in frames: coming back to a slide finds
 * it as it was. The run that drew it is freed long before, GL context included.
 */
const KEEP = 1800;
const KNOWN = 64;

/** key → what its sheet holds. */
const sheets = new Map();
/** signature → whether that sheet, once whole, had no see-through pixel. */
const opaque = new Map();
/** sheet canvas → the size it was first drawn on at: it holds something to look at. */
const begun = new WeakMap();
let soft = null;

/** The slide's own parameters as stored: a live binding must not redraw a held sheet. */
function ownSettings() {
  return resolveEffectiveSketch(getSketchOptions(), window.getCurrentSlide?.()?.index);
}

/** The sheet gone soft, over the whole canvas; `part` is the piece of it to take (`x y w h`, pixels). */
function drawAround(ctx, sheet, width, height, part = null) {
  const small = AROUND.width;
  const rows = Math.max(1, Math.round((small * height) / width));

  soft = canvasOf(soft, small, rows, {
    willReadFrequently: true,
  });
  soft.imageSmoothingQuality = "high";

  if (part) {
    soft.clearRect(0, 0, small, rows);
    soft.drawImage(sheet, ...part, 0, 0, small, rows);
  } else {
    soft.drawImage(sheet, 0, 0, small, rows);
  }

  const image = soft.getImageData(0, 0, small, rows);
  const rgb = blur(unpack(image.data, small, rows, 0), small, rows, Math.max(1, Math.round(AROUND.blur * small)));

  saturate(rgb, AROUND.vivid);

  for (let i = 0; i < small * rows; i++) {
    image.data[i * 4] = rgb[i * 3] * AROUND.light;
    image.data[i * 4 + 1] = rgb[i * 3 + 1] * AROUND.light;
    image.data[i * 4 + 2] = rgb[i * 3 + 2] * AROUND.light;
    image.data[i * 4 + 3] = 255;
  }

  soft.putImageData(image, 0, 0);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(soft.canvas, 0, 0, width, height);
}

/**
 * What a sheet shows, and nothing else of its layer: two layers that show the
 * same thing have the same sheet, whichever cell one of them brings forward.
 */
const signatureOf = (path, width, height, item, settings, zone) =>
  JSON.stringify([
    path,
    width,
    height,
    item.layout,
    item.columns,
    item.rows,
    item.moment,
    item.zoom,
    item.center,
    item.looks,
    item.opensOn ?? 0,
    item.play === true,
    settings,
    // Only a grid stands beside a band or keeps its frames whole.
    item.layout === "grid" ? (item.area ?? FRAMES_AREA) : null,
    zone,
  ]);

/** Whether the cells leave some of the canvas to something else. */
const leavesRoom = (region) => region.x > 1e-9 || region.y > 1e-9 || region.w < 1 - 1e-9 || region.h < 1 - 1e-9;

const sheetKey = (key) => `${key}:frames`;

let taster = null;

/**
 * Wait until the cells just asked for are drawn, by reading one pixel of
 * them. Without it a frame "takes" no time however heavy its cells are, the
 * count above doubles on nothing, and the wait comes all at once later.
 */
function waitForCells(source) {
  taster = canvasOf(taster, 1, 1, {
    willReadFrequently: true,
  });
  taster.drawImage(source, 0, 0, 1, 1);
  taster.getImageData(0, 0, 1, 1);
}

/** A whole sheet showing the same thing under another layer, still in memory. */
function twinOf(signature, own) {
  for (const [key, other] of sheets) {
    if (
      other !== own &&
      other.done &&
      other.signature === signature &&
      peekSceneGraphics(sheetKey(key)) === other.buffer
    ) {
      return other.buffer;
    }
  }

  return null;
}

/**
 * Whether this layer hides the page's own sketch, which then need not be
 * drawn. A sheet covers the whole canvas; what is asked is whether it is
 * opaque, known once it is whole. While it fills in, the live preview takes it
 * for opaque as soon as a first cell is there, so that a heavy sketch is not
 * drawn under its own contact sheet; a capture (`sure`) waits to know.
 * `band` is the strip the slide's band rests on, null without one.
 */
export function framesCover(item, key, sure, band = null) {
  const p = getP5();
  const path = resolveSketchPath(options.name ?? sketch.name, "p5");

  if (!p || !path || !(p.width > 0) || !(p.height > 0)) {
    return false;
  }

  const signature = signatureOf(path, p.width, p.height, item, ownSettings(), zoneOf(item, band));
  const known = opaque.get(signature);
  const held = sheets.get(key);

  // A sheet whose canvas was let go has to be filled again, over a page drawn once more.
  if (known === false || held?.signature !== signature || peekSceneGraphics(sheetKey(key)) !== held.buffer) {
    return false;
  }

  return held.done ? known === true : !sure && held.next > 0;
}

export default function drawSlideFrames(item, key, band = null) {
  const p = getP5();
  const path = resolveSketchPath(options.name ?? sketch.name, "p5");

  if (!p || !path || !(p.width > 0) || !(p.height > 0)) {
    return;
  }

  const { width, height } = p;
  const play = item.play === true;
  const now = play ? time.phase() : 0;
  const zone = zoneOf(item, band);
  const cells = cellsOf(item, now, zone);
  const settings = ownSettings();
  const signature = signatureOf(path, width, height, item, settings, zone);

  // One look at a time is a step; several side by side are not.
  if (item.layout === "inset" && item.steps?.length) {
    noteStep(item.steps[cells[0].look]);
  }

  let held = sheets.get(key);

  // The canvas is the sheet's memory: a buffer made anew has to be filled again.
  const buffer = sceneGraphics(sheetKey(key), width, height, KEEP);

  if (!buffer) {
    return;
  }

  if (!held || play || held.signature !== signature || held.buffer !== buffer) {
    held = {
      signature,
      buffer,
      next: 0,
      done: false,
    };
    sheets.set(key, held);
  }

  const ctx = buffer.drawingContext;
  const size = `${width}x${height}`;
  const live = !play && !time.isRecording;
  const startedAt = performance.now();

  held.cells = cellsThisFrame(held, startedAt);

  // The contact sheet and the slide that brings one of its frames forward
  // show the same sheet: copied in one go, not drawn again cell by cell.
  if (held.next === 0 && !play) {
    const twin = twinOf(signature, held);

    if (twin) {
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(twin.elt ?? twin.canvas, 0, 0, width, height);
      held.next = cells.length;
      begun.set(buffer, size);
      pictureChanged();
    } else if (live && pageWasDrawn() && begun.get(buffer) !== size) {
      // What the sheet is about to hide, held still under the cells to come:
      // from here on the page is no longer drawn, and an empty canvas filling
      // up cell by cell reads as a fault. Every cell wipes its place first, so
      // nothing of this is left in the finished sheet. Only on a canvas that
      // holds nothing yet: a sheet being drawn again keeps its old cells until
      // the new ones come, which is steadier under a slider being dragged.
      const page = sketch.getCanvasElement?.() ?? p.canvas;

      if (page) {
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(page, 0, 0, width, height);
        begun.set(buffer, size);
      }
    }
  }
  const density = densityOf(cells, Math.max(width, height));
  const until = performance.now() + BUDGET;

  let drawn = 0;
  let last = null;

  while (held.next < cells.length) {
    const cell = cells[held.next];
    const phase = cell.phase + now;
    const notes = pendingNotes();
    const frame = renderNestedSketchLayer(
      `${key}:frames`,
      {
        sketch: path,
        settings: cell.look === null ? settings : withLook(settings, item.looks[cell.look]),
        play: false,
        progression: phase - Math.floor(phase),
        drawBackground: true,
      },
      width,
      height,
      density,
    );

    // Not ready, or drawn with a file missing: tried again on the next frame.
    if (!frame || pendingNotes() !== notes) {
      break;
    }

    const source = frame.elt ?? frame.canvas;

    last = source;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    // Whole pixels, or a hairline of the sketch below shows between two cells.
    const left = Math.round(cell.x * width);
    const top = Math.round(cell.y * height);

    const right = Math.round((cell.x + cell.w) * width);
    const bottom = Math.round((cell.y + cell.h) * height);

    ctx.clearRect(left, top, right - left, bottom - top);
    ctx.drawImage(
      source,
      cell.sx * source.width,
      cell.sy * source.height,
      cell.sw * source.width,
      cell.sh * source.height,
      left,
      top,
      right - left,
      bottom - top,
    );
    held.next++;
    drawn++;
    begun.set(buffer, size);

    if (live && (drawn >= held.cells || performance.now() > until)) {
      break;
    }
  }

  held.at = drawn > 0 ? startedAt : null;

  if (live && drawn > 0 && last) {
    waitForCells(last);
  }

  if (held.next < cells.length) {
    notePendingLayer();
  }

  let shown = buffer;
  const inset = item.layout === "inset";
  const kept = item.layout === "grid" ? cells[(item.keep ?? 0) - 1] : null;
  const region = regionOf(cells);
  // The sheet does not take the whole canvas: beside a band, or frames kept whole.
  const beside = item.layout === "grid" && leavesRoom(region);

  // What is laid over the sheet, and where: none of it asks for the sheet again.
  const laid = JSON.stringify([item.keep, item.window, item.center]);

  if ((kept || inset || beside) && held.next >= cells.length) {
    shown = sceneGraphics(`${key}:frames:kept`, width, height, KEEP);

    if (play || !held.done || held.shown !== shown || held.laid !== laid) {
      pictureChanged();

      const over = shown.drawingContext;
      const sheet = buffer.elt ?? buffer.canvas;

      // Whole pixels, the ones the cells were drawn on.
      const part = [Math.round(region.x * width), Math.round(region.y * height)];

      part.push(
        Math.round((region.x + region.w) * width) - part[0],
        Math.round((region.y + region.h) * height) - part[1],
      );
      drawAround(over, sheet, width, height, beside ? part : null);

      if (beside && kept) {
        // The other cells soft where they stand, not stretched with the ground.
        over.drawImage(soft.canvas, ...part);
      } else if (beside) {
        over.drawImage(sheet, ...part, ...part);
      }

      if (kept) {
        const box = [kept.x * width, kept.y * height, kept.w * width, kept.h * height];

        over.drawImage(sheet, ...box, ...box);
      } else if (inset) {
        const box = windowOf(item);

        // The frame whole, in its window: whole pixels, as for a cell.
        if (box) {
          const left = Math.round(box.x * width);
          const top = Math.round(box.y * height);

          over.imageSmoothingQuality = "high";
          over.drawImage(
            sheet,
            0,
            0,
            sheet.width,
            sheet.height,
            left,
            top,
            Math.round((box.x + box.w) * width) - left,
            Math.round((box.y + box.h) * height) - top,
          );
        }
      }

      held.shown = shown;
      held.laid = laid;
    }
  }

  if (held.next >= cells.length && !held.done && !opaque.has(signature)) {
    if (opaque.size >= KNOWN) {
      opaque.delete(opaque.keys().next().value);
    }

    // Beside a band the soft ground fills the canvas, whatever the cells hold.
    opaque.set(signature, beside || isOpaque(buffer.elt ?? buffer.canvas));
  }

  held.done = held.next >= cells.length;

  withHudTransform((host) => {
    host.blendMode(host.BLEND);
    host.noTint();
    host.imageMode(host.CORNER);
    host.image(shown, 0, 0, width, height);
  });
  reportItemBounds(0, 0, width, height);
}
