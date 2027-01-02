import options from "@/p5/utils/options.js";
import sketch, { getP5 } from "@/p5/utils/sketch.js";
import animation from "@/p5/utils/animation.js";
import time from "@/p5/utils/time.js";
import probe from "@/p5/utils/probe.js";
import { renderNestedSketchLayer } from "@/p5/utils/nestedSketch.js";
import { paintBackground, resolveBackground } from "@/p5/utils/background.js";
import { showStage, stageIsWatched } from "@/lib/closeUp/stage";
import { buildCloseUp, cardIn, closeUpAt } from "../_closeUp.js";
import { groundOf } from "../_ground.js";

// One sketch, run live in a buffer, and a camera that reads that buffer. Where
// the camera is comes from `_closeUp.js`, a pure function of the loop phase.

/** The canvas the sketch lays itself out for: what it has on its own page. */
const LAYOUTS = {
  "4:5": [1080, 1350],
  "9:16": [1080, 1920],
  "1:1": [1080, 1080],
  "16:9": [1920, 1080],
};
/** A nested run refuses a longer side than this. */
const LONGEST = 4096;
/** Every change of density sets the sketch up again: not at each pixel of a drag. */
const STEP = 0.5;
const STAGE_EVERY = 80;

const wrap = (value) => value - Math.floor(value);

const sketchState = sketch.state(() => ({
  planKey: "",
  plan: null,
  ground: null,
  shownAt: 0,
}));

function planOf({ camera, timing, drift, frame, shots }, aspect, sketchAspect) {
  const key = JSON.stringify([camera, timing, drift, frame?.size, shots, aspect, sketchAspect]);

  if (sketchState.planKey !== key) {
    sketchState.planKey = key;
    sketchState.plan = buildCloseUp({ camera, timing, drift, frame, shots }, aspect, sketchAspect);
  }

  return sketchState.plan;
}

/** How many pixels the sketch is drawn in, for the nearest close-up to be sharp. */
function densityOf(plan, pictureWidth, [width, height], most) {
  const needed = (plan.card.w * pictureWidth) / plan.nearest / width;
  const stepped = Math.ceil(needed / STEP - 1e-6) * STEP;

  return Math.max(STEP, Math.min(stepped, most, LONGEST / Math.max(width, height)));
}

sketch.setup(() => {});

sketch.draw(() => {
  const p = getP5();
  const cfg = options.sketch ?? {};
  const { subject = {}, frame = {} } = cfg;
  const { width, height } = p;
  const ctx = p.drawingContext;
  const layout = LAYOUTS[subject.format] ?? LAYOUTS["4:5"];
  const plan = planOf(cfg, width / height, layout[0] / layout[1]);
  const phase = wrap(animation.progression);
  const { views, shot, kind } = closeUpAt(plan, phase);
  const density = densityOf(plan, width, layout, subject.sharpness ?? 2);
  const clock = wrap((subject.start ?? 0) + phase * (subject.turns ?? 1));
  const buffer = renderNestedSketchLayer(
    "close-up",
    {
      sketch: subject.sketch,
      settings: subject.settings,
      // An offset from the page's own clock, which is what a layer takes.
      progression: wrap(clock - wrap(time.phase())),
      drawBackground: true,
      sharp: true,
    },
    layout[0],
    layout[1],
    density,
  );
  const picture = buffer?.elt ?? null;

  paintBackground(resolveBackground(frame.background));

  if (picture) {
    const now = performance.now();

    if (stageIsWatched() && !time.isRecording && now - sketchState.shownAt > STAGE_EVERY) {
      sketchState.shownAt = now;
      showStage(picture, layout[0], layout[1]);
    }

    const border = Math.max(0, frame.border ?? 0);
    const cards = views.map((view) => cardIn(plan, view));
    const own = (frame.around ?? "tone") !== "background";
    const bare = cards.some(({ x, y, w, h }) => x > 0 || y > 0 || x + w < 1 || y + h < 1);

    if (bare && own) {
      sketchState.ground = groundOf(sketchState.ground, picture, frame.around);
    }

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    views.forEach(({ dx, dy, alpha }, index) => {
      const card = cards[index];

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.rect(dx * width, dy * height, width, height);
      ctx.clip();

      if (bare && own) {
        ctx.drawImage(sketchState.ground.canvas, dx * width, dy * height, width, height);
      }

      const box = [card.x * width, card.y * height, card.w * width, card.h * height];

      if (border > 0) {
        // Part of the sketch's own sheet: it grows with the camera.
        const edge = border * box[2];

        ctx.fillStyle = `rgb(${(frame.borderColor ?? [255, 255, 255]).slice(0, 3).join(" ")})`;
        ctx.fillRect(box[0] - edge, box[1] - edge, box[2] + 2 * edge, box[3] + 2 * edge);
      }

      ctx.drawImage(picture, ...box);
      ctx.restore();
    });

    ctx.restore();
  }

  const { pose } = views[views.length - 1];

  probe("zoom", 1 / pose.w, { label: "Zoom", min: 1, max: 8, decimals: 2 });
  probe("camera", { x: pose.x + pose.w / 2, y: pose.y + pose.w / 2 });
  probe("shot", shot === null ? 0 : shot + 1, { label: "Close-up", min: 0, max: plan.stops.length, decimals: 0 });
  probe("moving", kind !== "hold");
  probe("density", density, { label: "Pixels per point", decimals: 1 });
});
