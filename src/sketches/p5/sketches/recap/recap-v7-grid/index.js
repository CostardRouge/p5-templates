import options from "@/p5/utils/options.js";
import sketch, { getP5 } from "@/p5/utils/sketch.js";
import animation from "@/p5/utils/animation.js";
import time from "@/p5/utils/time.js";
import probe from "@/p5/utils/probe.js";
import { paintBackground, resolveBackground } from "@/p5/utils/background.js";
import { getMetadata } from "@/engines/metadata";
import { resolveAnimation } from "@/lib/animationConfig";
import { notePendingLayer } from "@/lib/assets/pendingLayers";
import { recapInput, recapSlices } from "@/lib/recap/recap";
import getSketchPreviewURL from "@/utils/getSketchPreviewURL";
import { createClips, openClip } from "../_clips.js";
import { buildGrid, cameraAt, inView, playback, tileIn } from "../_grid.js";
import { thumbnail } from "../_thumbnails.js";

// A grid of his sketches, playing, and a camera that leaves one tile for the
// whole grid. What moves and what plays is `_grid.js`, a pure function of the
// loop phase; the frame each tile shows is `_clips.js`, by the second.

/** Past this many pixels across, a tile takes the larger clip. */
const LARGE = 400;
/** A grid of this many keeps every clip at hand; a larger one only what is about to show. */
const ALL_AT_HAND = 16;
/** How far ahead of the camera clips are made ready, in seconds. */
const AHEAD = [0.4, 0.8, 1.2];

const sketchState = sketch.state(() => ({
  clips: null,
  listKey: "",
  list: [],
  planKey: "",
  plan: null,
  film: null,
}));

/** A paused sketch draws once per change: again when the frame it lacked has come. */
function drawAgain() {
  const p = getP5();

  if (p && !time.isRecording && !p.isLooping()) {
    p.redraw();
  }
}

function listOf(settings) {
  const input = recapInput(settings);
  const key = JSON.stringify(input);

  if (sketchState.listKey !== key) {
    sketchState.listKey = key;
    sketchState.list = recapSlices(getMetadata(), input).sketches;
  }

  return sketchState.list;
}

function planOf({ grid, camera, timing, videos }, aspect, duration) {
  const key = JSON.stringify([grid, camera, timing, videos, aspect, duration]);

  if (sketchState.planKey !== key) {
    sketchState.planKey = key;
    sketchState.plan = buildGrid({ grid, camera, timing }, aspect);
    sketchState.film = playback(sketchState.plan, videos, duration);
  }

  return sketchState;
}

/** Draw a picture over a box, covering it, its middle kept. */
function cover(ctx, picture, { x, y, w, h }) {
  const scale = Math.max(w / picture.width, h / picture.height);
  const sw = w / scale;
  const sh = h / scale;

  ctx.drawImage(picture, (picture.width - sw) / 2, (picture.height - sh) / 2, sw, sh, x, y, w, h);
}

sketch.setup(() => {});

sketch.draw(() => {
  const p = getP5();
  const cfg = options.sketch ?? {};
  const { width, height } = p;
  const ctx = p.drawingContext;
  const phase = animation.progression;
  const { duration } = resolveAnimation(sketch.sketchOptions?.animation);
  const list = listOf(cfg.sketches);
  const { plan, film } = planOf(cfg, width / height, duration);
  const camera = cameraAt(plan, phase);
  const next = AHEAD.map((seconds) => cameraAt(plan, (phase + seconds / duration) % 1));

  sketchState.clips ??= createClips({ open: openClip, onFrame: drawAgain });

  const { clips } = sketchState;
  let playing = 0;
  let shown = 0;

  clips.begin();
  paintBackground(resolveBackground(cfg.grid?.background));
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  plan.cells.forEach((cell, index) => {
    const entry =
      index < list.length || cfg.sketches?.missing !== "empty" ? list[index % Math.max(1, list.length)] : undefined;

    if (!entry) {
      return;
    }

    const at = tileIn(plan, index, camera);
    const visible = inView(at);
    const atHand =
      visible || plan.cells.length <= ALL_AT_HAND || next.some((window) => inView(tileIn(plan, index, window)));

    if (!atHand) {
      return;
    }

    // Chosen once for the whole loop: a clip that changed size halfway would
    // be another file, opened in the middle of a move.
    const stop = plan.stops.find(({ tile }) => tile === index);
    const widest = (cell.w / (stop?.pose.w ?? 1)) * width;
    const large = widest > LARGE;
    const url = entry.hasPreview
      ? getSketchPreviewURL(entry.engine, entry.name, large && entry.hasPreviewMd ? "md" : undefined)
      : null;
    const length = url ? clips.length(url) : 0;
    const now = film.at(index, phase, length || 1);
    const frame = length ? clips.frame(url, now.second, index) : { canvas: null, exact: length === 0 };

    if (!visible) {
      return;
    }

    shown += 1;
    playing += now.on && length ? 1 : 0;

    if (!frame.exact) {
      // An export waits for the very frame; the live preview goes on with the last.
      notePendingLayer();
    }

    // Half a pixel more on every side where tiles touch: the edge of each one
    // falls between two pixels while the camera moves, and would show as a line.
    const bleed = plan.grid.gap > 0 ? 0 : 0.5;
    const box = {
      x: at.x * width - bleed,
      y: at.y * height - bleed,
      w: at.w * width + 2 * bleed,
      h: at.h * height + 2 * bleed,
    };
    const hidden = frame.canvas ? now.cover : 1;

    if (frame.canvas && hidden < 1) {
      cover(ctx, frame.canvas, box);
    }
    if (hidden > 0) {
      const still = thumbnail(entry, large || cell.w * width > 200);

      if (still) {
        ctx.globalAlpha = hidden;
        cover(ctx, still.canvas, box);
        ctx.globalAlpha = 1;
      }
    }
  });

  ctx.restore();

  probe("zoom", 1 / camera.w);
  probe("camera", { x: camera.x + camera.w / 2, y: camera.y + camera.w / 2 });
  probe("tiles", shown);
  probe("playing", playing);
  probe("sketches", list.length);
});
