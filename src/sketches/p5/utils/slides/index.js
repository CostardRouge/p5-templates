import options, { syncEffectivePrevious } from "../options.js";
import events from "../events.js";
import sketch, { getContainer, getP5 } from "../sketch.js";

import drawSlideMeta from "./common/drawSlideMeta.js";
import drawSlideSpecs from "./common/drawSlideSpecs.js";
import drawHudElement from "./common/drawHudElement.js";
import drawSlideText from "./common/drawSlideText.js";
import drawSlideTitle from "./common/drawSlideTitle.js";
import drawSlideImage from "./common/drawSlideImage.js";
import drawSlideImages from "./common/drawSlideImages.js";
import drawSlideBackground from "./common/drawSlideBackground.js";
import drawSlideImagesStack from "./common/drawSlideImagesStack.js";
import drawSlideSketch, { sketchLayerCover } from "./common/drawSlideSketch.js";
import drawSlideSequence from "./common/drawSlideSequence.js";
import drawSceneCut from "./common/drawSceneCut.js";
import drawSlideBand from "./common/drawSlideBand.js";
import drawSlideFrames, { framesCover } from "./common/drawSlideFrames.js";
import drawSlideQrCode from "./common/drawSlideQrCode.js";
import drawSlideBreakdown from "./common/drawSlideBreakdown.js";

import getMontageSketch from "./morph/index.js";
import getBreakdownSketch, { findActiveBreakdownItem } from "./breakdown/index.js";
import animation from "../animation.js";
import time from "../time.js";
import { beginLayers, hasSounded, noteLayer, noteMovingLayer, resetPicture, setCoverTest } from "./picture.js";
import { forgetStep, noteStep } from "./step.js";
import drawMontageDip from "./morph/drawMontageDip.js";
import drawMontageSound from "./morph/drawMontageSound.js";
import montageStep from "./morph/montageStep.js";
import drawMontageTitle from "./montageTitle/index.js";

import {
  registerContentDrag,
  resolveDraggedItem,
  slideContentScope,
  GLOBAL_CONTENT_SCOPE,
  MONTAGE_TITLE_INDEX,
} from "./contentDrag.js";

import { beginItemBounds, endItemBounds, itemBoundsKey } from "./common/itemBoundsRegistry.js";

import { coerceFramerate } from "../framerate.js";
import { bandStrip as stripOf } from "../band/layout.js";

import { mergeSlideOverride } from "@/lib/effectiveSlideSettings";

import { resolveEffectiveSketch } from "@/lib/effectiveSketch";

// Safe modulo that wraps negatives too
const wrap = (i, n) => ((i % n) + n) % n;

const hasOwnBand = (slide) => Boolean(slide?.content?.some((item) => item?.type === "band"));

/** Layers that say themselves when what they draw has changed (picture.js). */
const SAYS_ITS_CHANGES = new Set(["frames", "sketch", "band"]);

const readsProbe = (item) => typeof item?.source === "string" && item.source.startsWith("probe:");

const slides = {
  index: 0,

  registerEvents() {
    // Claimed when a p5 sketch starts, never when this module is evaluated:
    // the studio imports it on every engine's page, after the engine is ready,
    // and it used to take `setSlide` from the Three.js / GSAP engine running
    // there — whose slides then all played the first one's settings.
    window.setSlide = (index) => {
      slides.setSlide(index);
    };

    events.register("pre-draw", () => {
      if (options?.slides && options?.slides.length) {
        getP5()?.clear();
      }
    });

    events.register("pre-setup", resetPicture);
    setCoverTest(() => slides.pageIsHidden());

    events.register("post-draw", () => {
      beginLayers();
      slides.beginSteps();
      slides.renderCurrentSlide();
      slides.render(options);
      slides.renderMontageOverlay();
      slides.renderMontageTitle();
      slides.updateMontageSound();
      // Last: the cut reads the finished frame off the canvas.
      slides.renderSceneCut();
    });

    // After the render handler above so the drag layer hit-tests / draws on
    // top of the content items it makes draggable (mouse + touch, engine-wide).
    registerContentDrag();

    events.register("post-draw", () => {
      const container = getContainer();
      const canvas = container?.querySelector("canvas") ?? document.querySelector("canvas.p5Canvas");

      if (!canvas) {
        return;
      }

      if (!slides.hasSlides) {
        slides.index = null;
      } else if (slides.index == null) {
        // Recover from the add-first-slide race: React calls setSlide(0)
        // before the new slide reaches the option store, so the very next
        // post-draw (store still slide-less) nulled the index. Rendering
        // coerces null→0 so it looks fine, but the effective-settings
        // resolution (per-slide animation/size overrides) stays stuck on
        // the globals until the index is restored.
        slides.setSlide(0);
      }

      // dataset values are strings — compare like-for-like or the guard
      // never matches and the attribute is rewritten every frame.
      const datasetIndex = String(slides.index);

      if (canvas.dataset.slide !== datasetIndex) {
        canvas.dataset.slide = datasetIndex;
      }
    });
  },

  get count() {
    return Array.isArray(options?.slides) ? options.slides.length : 0;
  },

  get hasSlides() {
    return this.count > 0;
  },

  get previous() {
    if (!this.hasSlides) {
      return undefined;
    }

    return this.getSlide(this.index - 1);
  },

  get current() {
    if (!this.hasSlides) {
      return undefined;
    }

    return this.getSlide(this.index);
  },

  get next() {
    if (!this.hasSlides) {
      return undefined;
    }

    return this.getSlide(this.index + 1);
  },

  getSlide(index = this.index) {
    const n = this.count;

    if (!n) {
      return undefined;
    }

    const idx = wrap(Number(index) || 0, n); // ensure number + wrap

    return options.slides[idx];
  },

  setSlide(index) {
    this.index = index;
    this.applyEffectiveSettings();
  },

  /**
   * Apply the effective size/animation for the current slide.
   * Called after switching slides so the engine updates immediately.
   */
  applyEffectiveSettings() {
    const slide = this.current;
    const effectiveSize = mergeSlideOverride(options?.size, slide?.size);
    const effectiveAnimation = mergeSlideOverride(options?.animation, slide?.animation);

    if (effectiveSize?.width && effectiveSize?.height) {
      events.handle("engine-resize-canvas", effectiveSize.width, effectiveSize.height);
    }

    // Coerced: a string framerate would pass a bare `> 0` check and then be
    // silently ignored by p5's frameRate(), leaving the loop on the old rate.
    const framerate = coerceFramerate(effectiveAnimation?.framerate);

    if (framerate !== null) {
      events.handle("engine-framerate-change", framerate);
    }

    // The engine clock (animation.progression, the animation bridge,
    // window.get/setAnimationProgression) reads duration from
    // sketch.sketchOptions.animation — not from the option store. Without
    // this write a per-slide duration override would never reach the
    // running sketch: syncEffectivePrevious below updates the comparison
    // baseline, so the next handleOptionsChange wouldn't apply it either.
    if (effectiveAnimation && sketch.sketchOptions) {
      sketch.sketchOptions.animation = {
        ...sketch.sketchOptions.animation,
        ...effectiveAnimation,
      };
    }

    // Keep previousOptions in options.js in sync so the next
    // handleOptionsChange comparison doesn't re-fire stale events.
    syncEffectivePrevious(effectiveSize, effectiveAnimation);
  },

  // `scope` says which content list is being rendered ("global" or
  // "slide:<n>") so an in-flight on-canvas drag (see contentDrag.js) can
  // substitute the live position of the grabbed item without touching the
  // option store every frame. Each item's render is bracketed with
  // begin/endItemBounds so the renderer's reportItemBounds() call lands on
  // the right (scope, index) — that visible rectangle is what the drag layer
  // hit-tests.
  render(source, scope = GLOBAL_CONTENT_SCOPE) {
    // Pass the source straight through. For global content `source` is the
    // live options proxy; destructuring/spreading it would drop every key
    // (its target is empty and it has only a get trap), silently discarding
    // global `content`. `.content` is read below via the get trap instead.
    source?.content?.forEach((rawItem, index) => {
      // The layer's eye, for every type at once: an item switched off draws
      // nothing, plays nothing and reports no bounds.
      if (rawItem?.enabled === false) {
        return;
      }

      // A slide with a band of its own, even one switched off, does without the
      // shared one: two bands would lie on the same strip.
      if (rawItem?.type === "band" && scope === GLOBAL_CONTENT_SCOPE && hasOwnBand(this.current)) {
        return;
      }

      const item = resolveDraggedItem(scope, index, rawItem);

      beginItemBounds(scope, index);

      switch (item?.type) {
        case "background":
          drawSlideBackground(item);
          break;
        case "meta":
          drawSlideMeta(item);
          break;
        case "specs":
          drawSlideSpecs(item);
          break;
        case "breakdown":
          drawSlideBreakdown(item);
          break;
        // HUD elements stack in array order like every other item —
        // reordering layers reorders their z-order (the old single "hud"
        // container forced its own internal order; the migration preserves
        // it via insertion order).
        case "hud-badge":
        case "hud-gauge":
        case "hud-sparkline":
        case "hud-counter":
        case "hud-crosshairs":
        case "hud-swatch":
        case "hud-readout":
        case "hud-vector":
        case "hud-vector3d":
        case "hud-bounding-box":
          drawHudElement(item);
          break;
        case "text":
          drawSlideText(item);
          break;
        case "title":
          drawSlideTitle(item);
          break;
        case "images":
          drawSlideImages(item, source);
          break;
        case "image":
          drawSlideImage(item, source);
          break;
        case "images-stack":
          drawSlideImagesStack(item, source);
          break;
        // An embedded sketch keeps one graphics buffer per layer, so its
        // renderer needs the layer's address — the same (scope, index) key the
        // bounds registry brackets it with.
        case "sketch":
          drawSlideSketch(item, source, itemBoundsKey(scope, index));
          break;
        // A reel of whole sketches: its scene buffers and its composite are
        // keyed by the layer's address like an embedded sketch's buffer.
        case "sequence":
          drawSlideSequence(item, source, itemBoundsKey(scope, index));
          break;
        // Reads the frame under it off the canvas, so its place in the list is
        // what it blurs; what it saw of the loop is kept by its address.
        case "band":
          drawSlideBand(item, itemBoundsKey(scope, index));
          break;
        // The page's own sketch, several times: its sheet is kept by its address.
        case "frames":
          drawSlideFrames(item, itemBoundsKey(scope, index), this.bandStrip());
          break;
        case "qrcode":
          drawSlideQrCode(item, source);
          break;
      }

      endItemBounds();

      if (SAYS_ITS_CHANGES.has(item?.type)) {
        noteLayer(`${scope}:${index}:${item.type}`);
      } else if (item?.type === "qrcode" && item.showUrl === false) {
        // A code without its caption is its settings and the page's address,
        // drawn at once: the same settings, the same pixels.
        noteLayer(`${scope}:${index}:qrcode:${JSON.stringify(item)}:${window.location?.href ?? ""}`);
      } else {
        noteMovingLayer(`${scope}:${index}:${item?.type}`);
      }
    });
  },

  /**
   * The strip the band of this slide rests on, in shares of the canvas'
   * height, or null without one: the slide's own band, else the shared one,
   * by the rule `render` draws them with. A layer that stands beside the band
   * (a contact sheet) reads it here; nothing is typed twice.
   */
  bandStrip() {
    const p = getP5();
    const own = this.current?.content?.find((item) => item?.type === "band");
    const band = own ?? options?.content?.find?.((item) => item?.type === "band");

    if (!p || !(p.width > 0) || !(p.height > 0) || !band || band.enabled === false) {
      return null;
    }

    // A pill takes no strip: a sheet keeps the whole canvas under it.
    if (band.shape === "pill") {
      return null;
    }

    return stripOf({
      width: p.width,
      height: p.height,
      bandHeight: band.height,
      place: band.place,
    });
  },

  /**
   * Whether a layer hides the page's own sketch, which is then not drawn
   * (sketch.js). Never when its draw is more than its pixels: a sketch that
   * has made a sound, or a value of it (a probe) that a layer shows.
   */
  pageIsHidden() {
    if (hasSounded()) {
      return false;
    }

    const lists = [
      [this.current, slideContentScope(wrap(Number(this.index) || 0, this.count || 1))],
      [options, GLOBAL_CONTENT_SCOPE],
    ];
    let hidden = false;

    for (const [source, scope] of lists) {
      const content = source?.content;

      if (!Array.isArray(content)) {
        continue;
      }

      for (let index = 0; index < content.length; index++) {
        const rawItem = content[index];

        if (rawItem?.enabled === false) {
          continue;
        }

        const item = resolveDraggedItem(scope, index, rawItem);

        if (readsProbe(item)) {
          return false;
        }

        if (item?.type === "frames") {
          hidden ||= framesCover(item, itemBoundsKey(scope, index), time.isRecording, this.bandStrip());
        } else if (item?.type === "sketch") {
          hidden ||= sketchLayerCover(item, itemBoundsKey(scope, index), time.isRecording);
        }
      }
    }

    return hidden;
  },

  renderCurrentSlide() {
    const slide = this.current;

    if (!slide) {
      return;
    }

    // Wrapped like getSlide() so the scope matches what contentDrag targets.
    this.render(slide, slideContentScope(wrap(Number(this.index) || 0, this.count)));
  },

  // Which step is on screen, for a band that follows them. A montage is the
  // slide itself, so it speaks first; a layer drawn over it may speak after.
  beginSteps() {
    forgetStep();

    const step = montageStep(this.current, options?.slides || [], animation.progression);

    if (step) {
      noteStep(step);
    }
  },

  // Draw the montage "dip" fade on top of everything when the current slide is
  // a dip-style montage. Morph-style montages need no overlay.
  renderMontageOverlay() {
    const slide = this.current;

    if (slide?.transition?.enabled && slide.transition.style === "dip") {
      drawMontageDip(slide, options?.slides || []);
    }
  },

  // Play the montage transition sound: schedules a hit through the sketch
  // audio engine each time the current montage slide advances to a new variant.
  // Paints nothing — polled once per frame so it stays deterministic in
  // captures, like the specs sound-on-change.
  updateMontageSound() {
    const slide = this.current;

    if (slide?.transition?.enabled && slide.transition.sound?.enabled) {
      drawMontageSound(slide, options?.slides || []);
    }
  },

  // Open and close the loop through the scene cut (slides/common/drawSceneCut
  // .js): the slide's own block when it has one, else the document's. Draws
  // only inside the cut's in / out windows.
  renderSceneCut() {
    const cut = this.current?.cut ?? options?.cut;

    if (cut?.enabled) {
      drawSceneCut(cut);
    }
  },

  // Draw the variant-title overlay on top of everything (including the dip
  // fade) when the current montage slide opts into it.
  renderMontageTitle() {
    const slide = this.current;

    if (slide?.transition?.enabled && slide.transition.title?.enabled) {
      const slideIndex = wrap(Number(this.index) || 0, this.count);

      // Bracket the overlay so its reported rectangle keys to this slide's
      // montage-title target — the surface the on-canvas drag hit-tests.
      beginItemBounds(slideContentScope(slideIndex), MONTAGE_TITLE_INDEX);
      drawMontageTitle(slide, options?.slides || [], slideIndex);
      endItemBounds();
    }
  },

  /**
   * Get merged sketch settings for the current slide
   * Merges global sketch settings with slide-specific settings
   * Slide settings override global settings
   * @param {object} optionsTarget - The raw options object (to avoid proxy recursion)
   */
  getSketchSettings(optionsTarget) {
    const globalSketch = optionsTarget?.sketch || {};
    const currentSlide = this.current;

    // Montage slide: morph the OTHER slides' params instead of using this
    // slide's own. Single injection point — the running sketch and any
    // specs/HUD overlay that reads options.sketch both see interpolated values.
    if (currentSlide?.transition?.enabled) {
      const montage = getMontageSketch(globalSketch, currentSlide, optionsTarget?.slides || []);

      if (montage) {
        return montage;
      }
    }

    // Breakdown diff narration: when a "breakdown" content item governs this
    // frame (current slide's content wins over global), return the
    // interpolated in-progress parameters instead of the settled merge —
    // same injection seam as the montage above (which wins on its own
    // slides). Reads raw store arrays only; the orchestrator memoizes.
    const breakdownItem = findActiveBreakdownItem(
      optionsTarget,
      this.index,
      Array.isArray(optionsTarget?.slides) ? optionsTarget.slides.length : 0,
    );

    if (breakdownItem) {
      const built = getBreakdownSketch(globalSketch, currentSlide?.sketch, breakdownItem, animation.progression);

      if (built) {
        return built;
      }
    }

    // Non-montage slides use the shared, engine-agnostic per-slide merge (the
    // same resolver GSAP + Three.js go through) so there is a single source of
    // truth for how a slide's overrides layer over the global sketch block.
    return resolveEffectiveSketch(optionsTarget, this.index);
  },
};

// Public helpers used by React
window.getSlide = (index) => slides.getSlide(index);
window.getCurrentSlide = () => ({
  slide: slides.current,
  index: slides.index,
});
window.getSketchSettings = (optionsTarget) => slides.getSketchSettings(optionsTarget);

window.slides = slides;

export default slides;
