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
// A held sheet is drawn once and kept until something it shows changes. In the
// live preview it fills in over several frames, so opening a slide never
// freezes the page; a capture draws it whole.

import options from "../../options.js";
import sketch, { getP5 } from "../../sketch.js";
import time from "../../time.js";
import { getSketchOptions } from "../../../shared/syncSketchOptions.js";
import { withHudTransform } from "../../hud/widgets/common.js";
import { renderNestedSketchLayer } from "../../nestedSketch.js";
import { sceneGraphics } from "../../sequence/sceneCanvas.js";
import { blur, saturate, unpack } from "../../band/glass.js";
import { canvasOf } from "../../band/paint.js";
import { cellsOf, densityOf, windowOf, withLook } from "../../frames/cells.js";
import { resolveSketchPath } from "@/engines/metadata";
import { resolveEffectiveSketch } from "@/lib/effectiveSketch";
import { notePendingLayer, pendingNotes } from "@/lib/assets/pendingLayers";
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

/** key → what its sheet holds. */
const sheets = new Map();
let soft = null;

/** The slide's own parameters as stored: a live binding must not redraw a held sheet. */
function ownSettings() {
  return resolveEffectiveSketch(getSketchOptions(), window.getCurrentSlide?.()?.index);
}

function drawAround(ctx, sheet, width, height) {
  const small = AROUND.width;
  const rows = Math.max(1, Math.round((small * height) / width));

  soft = canvasOf(soft, small, rows, {
    willReadFrequently: true,
  });
  soft.imageSmoothingQuality = "high";
  soft.drawImage(sheet, 0, 0, small, rows);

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

export default function drawSlideFrames(item, key) {
  const p = getP5();
  const path = resolveSketchPath(options.name ?? sketch.name, "p5");

  if (!p || !path || !(p.width > 0) || !(p.height > 0)) {
    return;
  }

  const { width, height } = p;
  const play = item.play === true;
  const now = play ? time.phase() : 0;
  const cells = cellsOf(item, now);
  const settings = ownSettings();
  const signature = JSON.stringify([path, width, height, item, settings]);
  let held = sheets.get(key);

  // The canvas is the sheet's memory: a buffer made anew has to be filled again.
  const buffer = sceneGraphics(`${key}:frames`, width, height);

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
  const density = densityOf(cells, Math.max(width, height));
  const until = performance.now() + BUDGET;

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

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    // Whole pixels, or a hairline of the sketch below shows between two cells.
    const left = Math.round(cell.x * width);
    const top = Math.round(cell.y * height);

    ctx.drawImage(
      source,
      cell.sx * source.width,
      cell.sy * source.height,
      cell.sw * source.width,
      cell.sh * source.height,
      left,
      top,
      Math.round((cell.x + cell.w) * width) - left,
      Math.round((cell.y + cell.h) * height) - top,
    );
    held.next++;

    if (!play && !time.isRecording && performance.now() > until) {
      break;
    }
  }

  if (held.next < cells.length) {
    notePendingLayer();
  }

  let shown = buffer;
  const inset = item.layout === "inset";
  const kept = item.layout === "grid" ? cells[(item.keep ?? 0) - 1] : null;

  if ((kept || inset) && held.next >= cells.length) {
    shown = sceneGraphics(`${key}:frames:kept`, width, height);

    if (play || !held.done || held.shown !== shown) {
      const over = shown.drawingContext;
      const sheet = buffer.elt ?? buffer.canvas;

      drawAround(over, sheet, width, height);

      if (kept) {
        const box = [kept.x * width, kept.y * height, kept.w * width, kept.h * height];

        over.drawImage(sheet, ...box, ...box);
      } else {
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
    }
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
