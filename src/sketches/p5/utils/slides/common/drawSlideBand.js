// ── The band: a strip of glass over the foot or the head of the picture ──────
//
// Its words are on it. It blurs whatever the frame holds below it in the layer
// order — the sketch and the layers under it — read off the canvas the way the
// scene cut does. Everything is laid out, coloured and painted by the pure
// modules in ../../band; this file reads the frame, keeps what the loop has
// shown, and puts the result back. The band is painted into a P2D buffer of its
// own, so a WEBGL host gets one flat picture and both hosts the same one.

import options from "../../options.js";
import sketch, { getP5 } from "../../sketch.js";
import string from "../../string.js";
import time from "../../time.js";
import { isPaused } from "../../loopControl.js";
import { getSketchOptions } from "../../../shared/syncSketchOptions.js";
import { withHudTransform } from "../../hud/widgets/common.js";
import { notePendingLayer } from "@/lib/assets/pendingLayers";
import { resolveValue } from "../../hud/sources.js";
import { sceneGraphics } from "../../sequence/sceneCanvas.js";
import {
  LABEL_SIZE,
  LABEL_SPACING,
  OVERHANG,
  TITLE_SIZE,
  TITLE_SPACING,
  layoutBand,
  sliderPosition,
} from "../../band/layout.js";
import { lettering } from "../../band/lettering.js";
import { createLoopMemory } from "../../band/loopMemory.js";
import { canvasOf, makeGlass, paintBand, readsPalette } from "../../band/paint.js";
import { histogramOf, readPalette } from "../../band/palette.js";
import { chooseInk } from "../../band/readable.js";
import { offerBandPicture, publishBandReadout } from "../../band/readout.js";
import { bandWords, sliderControl } from "../../band/words.js";
import getFormMeta from "../breakdown/formMeta.js";
import { reportItemBounds } from "./itemBoundsRegistry.js";

/** Width of the small copy the glass is worked out on. */
const SMALL = 270;
const MEMORIES = 48;
const NO_PALETTE = readPalette(new Float64Array(0));

const memories = new Map();

function memoryOf(key) {
  let memory = memories.get(key);

  if (!memory) {
    if (memories.size >= MEMORIES) {
      memories.delete(memories.keys().next().value);
    }

    memory = createLoopMemory();
    memories.set(key, memory);
  }

  return memory;
}

let shrunk = null;
let readable = null;

// The frame, `SMALL` px wide. In two steps because reading pixels back moves a
// canvas to the CPU, and drawing the full frame onto a CPU canvas would read
// all of it back first: the shrinking stays on the GPU.
function readSmall(source, width, height) {
  shrunk = canvasOf(shrunk, width, height);
  readable = canvasOf(readable, width, height, {
    willReadFrequently: true,
  });

  // A transparent picture is read over black: glass has no see-through hole.
  shrunk.fillStyle = "#000";
  shrunk.fillRect(0, 0, width, height);
  shrunk.imageSmoothingEnabled = true;
  shrunk.imageSmoothingQuality = "high";
  shrunk.drawImage(source, 0, 0, width, height);
  readable.drawImage(shrunk.canvas, 0, 0);

  return {
    pixels: readable.getImageData(0, 0, width, height).data,
    width,
    height,
  };
}

function sliderOf(item) {
  if (item.slider === "none") {
    return {
      control: null,
      value: null,
      position: 0,
    };
  }

  const control = item.source ? sliderControl(item.source, getFormMeta().formConfiguration, options.sketch) : null;
  const read = Number(item.source ? resolveValue(item.source) : item.value);
  const value = Number.isFinite(read) ? read : 0;

  return {
    control,
    value,
    position: sliderPosition(value, control?.min ?? item.min, control?.max ?? item.max),
  };
}

/** What the loop was seen with: change any of it and it has to be seen again. */
function signatureOf(item, title, slide) {
  return JSON.stringify([
    title,
    item.place,
    item.height,
    item.blur,
    item.vivid,
    item.texture,
    item.slider,
    getSketchOptions()?.sketch,
    slide?.sketch,
  ]);
}

/**
 * The grounds the text must be read on, and the colours of the picture: the
 * whole loop's while it plays or records, this frame's alone while it is held.
 */
function lookBack({ memory, item, title, slide, areas, picture, paused }) {
  const histogram = readsPalette(item) ? () => histogramOf(picture.pixels, 4) : null;

  if (paused) {
    return {
      seen: [areas],
      palette: histogram && readPalette(histogram(), memory.palette),
    };
  }

  if (!time.isRecording) {
    const signature = signatureOf(item, title, slide);

    if (memory.signature !== signature) {
      memory.reset();
      memory.signature = signature;
    }
  }

  // A recording of a loop already seen starts settled, and stays so.
  if (!time.isRecording || !memory.learned) {
    memory.note(time.phase(), areas, histogram);
  }

  return {
    seen: memory.seen,
    palette: memory.palette,
  };
}

export default function drawSlideBand(item, address) {
  const p = getP5();
  const canvas = sketch.getCanvasElement?.() ?? p?.canvas;

  if (!p || !canvas || !(p.width > 0) || !(p.height > 0)) {
    return;
  }

  const { width, height } = p;
  const { slide, index: slideIndex } = window.getCurrentSlide?.() ?? {};
  const { control, value, position } = sliderOf(item);
  const words = bandWords({
    item,
    slideName: slide?.name,
    sketchName: options.name,
    control,
    value,
  });
  const big = string.fonts.archivoExtraBold;
  const isNumber = item.slider === "number";
  const title = lettering(big, words.title, TITLE_SPACING);
  const label = isNumber
    ? lettering(big, words.label, TITLE_SPACING)
    : lettering(string.fonts.archivoBold, words.label, LABEL_SPACING);
  const moves = item.motion === "curtain";

  if ((words.title && !title) || (words.label && !label)) {
    // Its font is still coming.
    notePendingLayer();
  }

  const layout = layoutBand({
    width,
    height,
    bandHeight: item.height,
    place: item.place,
    titleWidth: (title?.width ?? 0) * TITLE_SIZE,
    labelWidth: (label?.width ?? 0) * (isNumber ? TITLE_SIZE : LABEL_SIZE),
    slider: item.slider,
    position,
    edge: item.edge,
    edgeSize: item.edgeSize,
    phase: moves ? time.phase() : null,
  });

  if (layout.hidden) {
    return;
  }

  const picture = readSmall(canvas, SMALL, Math.max(1, Math.round((SMALL * height) / width)));
  const glass = makeGlass(picture, {
    width,
    item,
    layout,
  });
  const paused = !time.isRecording && isPaused(p);
  const memory = memoryOf(`${address}|${slideIndex ?? "-"}|${(width / height).toFixed(2)}`);
  const { seen, palette: read } = lookBack({
    memory,
    item,
    title: words.title,
    slide,
    areas: glass.areas,
    picture,
    paused,
  });
  // No colour shows without one: any five will do.
  const palette = read ?? NO_PALETTE;
  const color = palette.five[item.color >= 0 ? item.color : palette.main];
  const choice = chooseInk({
    areas: {
      whole: seen.map((places) => places[0]),
      parts: seen.flatMap((places) => places.slice(1)),
    },
    fill: item.fill,
    color,
    amount: item.amount / 100,
    ink: item.ink,
    five: palette.five,
    auto: item.readable,
    // The ink never changes sides inside a file.
    side: time.isRecording ? memory.side : null,
  });

  if (!paused) {
    memory.side = choice.side;
  }

  // A resting band needs only its own end of the frame, plus its knob's room.
  const over = OVERHANG * layout.u;
  const top = moves || layout.atTop ? 0 : Math.max(0, Math.floor(layout.rest - over));
  const bottom = moves || !layout.atTop ? height : Math.min(height, Math.ceil(layout.rest + over));
  const buffer = sceneGraphics(`${address}:band`, width, bottom - top);

  if (!buffer) {
    return;
  }

  const ctx = buffer.drawingContext;

  ctx.save();
  ctx.clearRect(0, 0, width, bottom - top);
  ctx.translate(0, -top);
  paintBand(ctx, {
    width,
    height,
    item,
    layout,
    glass,
    five: palette.five,
    color,
    choice,
    title,
    label,
  });
  ctx.restore();

  withHudTransform((host) => {
    host.blendMode(host.BLEND);
    host.noTint();
    host.imageMode(host.CORNER);
    host.image(buffer, 0, top, width, bottom - top);
  });

  reportItemBounds(0, layout.top, width, layout.bottom - layout.top);
  offerBandPicture(picture, big);
  publishBandReadout(address, {
    five: palette.five,
    main: palette.main,
    tint: Math.round(choice.tint * 100),
    veil: Math.round(choice.veil * 100),
    weakest: Math.round(choice.part * 10) / 10,
    good: choice.good,
  });
}
