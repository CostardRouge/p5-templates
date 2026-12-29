import options from "@/p5/utils/options.js";
import sketch, { getP5 } from "@/p5/utils/sketch.js";
import animation from "@/p5/utils/animation.js";
import easing from "@/p5/utils/easing.js";
import probe from "@/p5/utils/probe.js";
import { getMetadata } from "@/engines/metadata";
import { RECAP_FEW, recapSlices } from "@/lib/recap/recap";
import { coloursOf, thumbnail } from "../_thumbnails.js";
import { filled, fillOrder, travelling } from "../_wall.js";

// The recap as one picture made of slices of the thumbnails, with no word of
// its own: the words are the band's (docs/memory/band.md). A pure function of
// the loop phase and of `recapSlices`.

// The part of the loop slices take to come in, and as much to leave.
const MOVE = 0.35;
// How long one slice takes, as a share of that.
const LANDING = 0.4;
// Where a band looks on the sketch: a little under the middle, where most sit.
const EYE = 0.52;
// "A few": the space between and around them and their top edge, as shares of
// the width.
const FEW = {
  gap: 0.052,
  top: 0.08,
};

const sketchState = sketch.state(() => ({
  key: "",
  slices: null,
}));

const clamp01 = (value) => Math.min(1, Math.max(0, value));

/** The names picked by hand: the list, or the comma-separated text older documents hold. */
function picksOf(cfg) {
  const picks = Array.isArray(cfg.picks) ? cfg.picks : [];

  return picks.length ? picks : String(cfg.sketch ?? "").split(",");
}

function slicesOf(cfg) {
  const input = {
    view: cfg.view,
    year: Math.round(cfg.year ?? 2026),
    month: Math.round(cfg.month ?? 1),
    series: String(cfg.series ?? "")
      .trim()
      .toLowerCase(),
    picks: picksOf(cfg),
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
    const colors = coloursOf(entry)?.colors;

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

/**
 * The latest sketches edge to edge, every other row moved by half a tile
 * unless `wall.shift` is off. It can travel right to left, or fill tile by
 * tile in a fixed disorder (`_wall.js`).
 */
function drawWall(ctx, size, cfg, list) {
  const columns = Math.round(cfg.wall?.columns ?? 5);
  // His own list is shown from its first sketch: "skip" is the rule's.
  const recent = sketchState.slices.own ? list : list.slice(Math.round(cfg.wall?.skip ?? 0));
  const shifted = cfg.wall?.shift !== false;
  const w = size.width / columns;
  const h = w / 0.8;
  const rows = Math.ceil(size.height / h);

  if (!recent.length) {
    return;
  }

  const tile = (entry, at, row) => {
    const img = thumbnail(entry, w > 200);

    if (img) {
      const x = Math.round(at * w);
      const y = Math.round(row * h);

      ctx.drawImage(img.canvas, x, y, Math.round((at + 1) * w) - x, Math.round((row + 1) * h) - y);
    }
  };

  if (cfg.motion === "scroll") {
    for (let row = 0; row < rows; row++) {
      travelling(columns, animation.progression, shifted ? row % 2 : 0).forEach((slot) => {
        tile(recent[(row * (columns + 1) + slot.tile) % recent.length], slot.at, row);
      });
    }

    return;
  }

  const total = rows * columns + (shifted ? Math.floor(rows / 2) : 0);
  const order = cfg.motion === "fill" ? fillOrder(total) : null;
  const there = order ? filled(animation.progression, total) : total;
  let index = 0;

  for (let row = 0; row < rows; row++) {
    const moved = shifted ? row % 2 : 0;

    for (let column = 0; column < columns + moved; column++, index++) {
      if (order && order[index] >= there) {
        continue;
      }

      ctx.globalAlpha = presence(cfg, row, rows);
      tile(recent[index % recent.length], column - moved / 2, row);
    }
  }

  ctx.globalAlpha = 1;
}

/** A few sketches side by side over the upper part of the sheet, the rest left bare. */
function drawFew(ctx, size, cfg, list) {
  const few = list.slice(0, RECAP_FEW);
  const gap = size.width * FEW.gap;
  const w = (size.width - gap * (few.length + 1)) / Math.max(1, few.length);
  const h = w / 0.8;

  few.forEach((entry, index) => {
    const img = thumbnail(entry, true);

    if (img) {
      ctx.drawImage(
        img.canvas,
        Math.round(gap + index * (w + gap)),
        Math.round(size.width * FEW.top),
        Math.round(w),
        Math.round(h),
      );
    }
  });
}

/** One sketch over the whole sheet. */
function drawOne(ctx, size, cfg, list) {
  const img = list.length ? thumbnail(list[0], true) : null;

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
    few: drawFew,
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
