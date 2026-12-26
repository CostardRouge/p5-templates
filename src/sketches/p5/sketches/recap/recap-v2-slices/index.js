import options from "@/p5/utils/options.js";
import sketch, { getP5 } from "@/p5/utils/sketch.js";
import animation from "@/p5/utils/animation.js";
import easing from "@/p5/utils/easing.js";
import probe from "@/p5/utils/probe.js";
import { loadImageAsset } from "@/p5/utils/assetLoaders.js";
import { histogramOf, luminance, quantize } from "@/p5/utils/band/palette.js";
import { getMetadata } from "@/engines/metadata";
import { notePendingLayer } from "@/lib/assets/pendingLayers";
import { recapSlices } from "@/lib/recap/recap";
import getSketchThumbnailURL from "@/utils/getSketchThumbnailURL";

// The recap as one picture made of slices of the thumbnails, with no word of
// its own: the words are the band's (docs/memory/band.md). A pure function of
// the loop phase and of `recapSlices`.

// The part of the loop slices take to come in, and as much to leave.
const MOVE = 0.35;
// How long one slice takes, as a share of that.
const LANDING = 0.4;
// Where a band looks on the sketch: a little under the middle, where most sit.
const EYE = 0.52;

const sketchState = sketch.state(() => ({
  images: new Map(),
  colors: new Map(),
  key: "",
  slices: null,
}));

const clamp01 = (value) => Math.min(1, Math.max(0, value));

/** The thumbnail once decoded; null while it loads, undefined if it never will. */
function thumbnail(entry, large) {
  const url = getSketchThumbnailURL(entry.engine, entry.name);
  const key = large ? url.replace("thumbnail.webp", "thumbnail-2x.webp") : url;

  if (!sketchState.images.has(key)) {
    sketchState.images.set(
      key,
      loadImageAsset(key, {
        label: entry.name,
        onError: () => sketchState.images.set(key, undefined),
      }),
    );
  }

  const held = sketchState.images.get(key);

  if (held && !(held.img.width > 1)) {
    // A still waits for it instead of keeping the hole.
    notePendingLayer();

    return null;
  }

  return held?.img;
}

/** The sketch's own colours, dark to light; near-black is left out unless there is nothing else. */
function colorsOf(entry) {
  const held = sketchState.colors.get(entry.name);

  if (held) {
    return held;
  }

  const img = thumbnail(entry, false);

  if (!img) {
    return null;
  }

  const small = document.createElement("canvas");

  small.width = 64;
  small.height = 80;

  const ctx = small.getContext("2d", {
    willReadFrequently: true,
  });

  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img.canvas, 0, 0, small.width, small.height);

  const all = quantize(histogramOf(ctx.getImageData(0, 0, small.width, small.height).data), 6)
    .map(({ color }) => color.map(Math.round))
    .sort((a, b) => luminance(a) - luminance(b));
  const lit = all.filter((color) => Math.max(...color) > 46);
  const kept = lit.length > 1 ? lit : all.slice(-2);
  const colors = kept.length > 1 ? kept : [kept[0], kept[0]];

  sketchState.colors.set(entry.name, colors);

  return colors;
}

function slicesOf(cfg) {
  const input = {
    view: cfg.view,
    year: Math.round(cfg.year ?? 2026),
    month: Math.round(cfg.month ?? 1),
    series: String(cfg.series ?? "")
      .trim()
      .toLowerCase(),
  };
  const key = JSON.stringify(input);

  if (sketchState.key !== key) {
    sketchState.key = key;
    sketchState.slices = recapSlices(getMetadata(), input);
  }

  return sketchState.slices.sketches;
}

/** How much of slice `index` is there: 1 in a still; one after the other in, then out, in a video. */
function presence(cfg, index, count) {
  if (cfg.motion !== "build") {
    return 1;
  }

  const phase = animation.progression;
  const start = (index / Math.max(1, count - 1)) * (1 - LANDING);
  const at = (t) => easing.easeInOutCubic(clamp01((t - start) / LANDING));

  return at(phase / MOVE) * (1 - at((phase - (1 - MOVE)) / MOVE));
}

/** Draw a part of `img` as if it covered the whole `width` × `height` canvas, `shift` px down. */
function drawPart(ctx, img, { width, height }, box, shift = 0) {
  const scale = Math.max(width / img.width, height / img.height);
  const left = (width - img.width * scale) / 2;
  const top = (height - img.height * scale) / 2 + shift;

  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();
  ctx.drawImage(img.canvas, left, top, img.width * scale, img.height * scale);
  ctx.restore();
}

/** Side by side: each sketch keeps its place in the frame and shows one slice of it. */
function drawFamily(ctx, size, cfg, list) {
  list.forEach((entry, index) => {
    const x = Math.round((index / list.length) * size.width);
    const w = Math.round(((index + 1) / list.length) * size.width) - x;
    const h = size.height * presence(cfg, index, list.length);
    const img = thumbnail(entry, true);

    if (img && h > 0) {
      // They come from above and below in turn.
      drawPart(ctx, img, size, {
        x,
        y: index % 2 ? size.height - h : 0,
        w,
        h,
      });
    }
  });
}

/** One band each: the same height of every sketch, brought to its band. */
function drawMonth(ctx, size, cfg, list) {
  list.forEach((entry, index) => {
    const y = Math.round((index / list.length) * size.height);
    const h = Math.round(((index + 1) / list.length) * size.height) - y;
    const w = size.width * presence(cfg, index, list.length);
    const img = thumbnail(entry, true);

    if (img && w > 0) {
      drawPart(
        ctx,
        img,
        size,
        {
          x: index % 2 ? size.width - w : 0,
          y,
          w,
          h,
        },
        y + h / 2 - size.height * EYE,
      );
    }
  });
}

/** One line of colour each, in the order they came. */
function drawYear(ctx, size, cfg, list) {
  list.forEach((entry, index) => {
    const colors = colorsOf(entry);

    if (!colors) {
      return;
    }

    const y = Math.round((index / list.length) * size.height);
    const h = Math.round(((index + 1) / list.length) * size.height) - y;
    const gradient = ctx.createLinearGradient(0, 0, size.width, 0);

    colors.forEach((color, stop) => {
      gradient.addColorStop(stop / (colors.length - 1), `rgb(${color.join(" ")})`);
    });
    ctx.fillStyle = gradient;
    ctx.fillRect(0, y, size.width * presence(cfg, index, list.length), h);
  });
}

/** The latest sketches edge to edge, every other row moved by half a tile. */
function drawWall(ctx, size, cfg, list) {
  const columns = Math.round(cfg.wall?.columns ?? 5);
  const recent = list.slice(Math.round(cfg.wall?.skip ?? 0));
  const w = size.width / columns;
  const h = w / 0.8;
  const rows = Math.ceil(size.height / h);

  if (!recent.length) {
    return;
  }

  let index = 0;

  for (let row = 0; row < rows; row++) {
    const moved = row % 2;

    for (let column = 0; column < columns + moved; column++, index++) {
      const img = thumbnail(recent[index % recent.length], w > 200);

      if (img) {
        const x = Math.round((column - moved / 2) * w);
        const y = Math.round(row * h);

        ctx.globalAlpha = presence(cfg, row, rows);
        ctx.drawImage(img.canvas, x, y, Math.round((column + 1 - moved / 2) * w) - x, Math.round((row + 1) * h) - y);
      }
    }
  }

  ctx.globalAlpha = 1;
}

/** One sketch over the whole sheet, by name. */
function drawOne(ctx, size, cfg) {
  const entry = getMetadata().find(({ name }) => name === cfg.sketch);
  const img = entry ? thumbnail(entry, true) : null;

  if (img) {
    drawPart(ctx, img, size, {
      x: 0,
      y: 0,
      w: size.width,
      h: size.height,
    });
  }
}

sketch.setup(() => {});

sketch.draw(() => {
  const p = getP5();
  const cfg = options.sketch ?? {};
  const list = slicesOf(cfg);
  const ctx = p.drawingContext;
  const draw = {
    family: drawFamily,
    month: drawMonth,
    year: drawYear,
    wall: drawWall,
    one: drawOne,
  }[cfg.view];

  probe("sketches", list.length);

  p.background(0);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  draw?.(
    ctx,
    {
      width: p.width,
      height: p.height,
    },
    cfg,
    list,
  );
  ctx.restore();
});
