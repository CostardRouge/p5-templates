# Carousels — a post of several slides, made from a sketch

Read before touching `src/lib/carousel/`, `CarouselDialog.tsx`, the `frames` content item (`src/sketches/p5/utils/frames/`, `drawSlideFrames.js`), `src/lib/assets/pendingLayers.ts` or the `carousel.*` commands.

## What was chosen (2026-12-26)

**His ask**: the templates of his Instagram week built into the studio, so that a week is made there and not by scripts. He agreed five (step by step, one slider, contact sheet, palette switch, panorama) and three recaps (a family, a month, a year), all under the band (`band.md`).

**A carousel is an ordinary document.** The builder writes slides, `band`, `frames` and `sketch` layers a person could have added by hand, then forgets: nothing at run time knows that a carousel exists, and every slide stays editable. No « template » field, no link back to regenerate.

**One pure builder, two doors**: `buildCarousel( kind, picks, input )` serves the filmstrip's dialog and the agent's `carousel.build`; both refuse for the same reasons. The dialog names the slides it will make before anything changes, and one undo brings the old slides back.

**The recaps belong to the recap sketch.** `kindsOf( name )` gives `recap-v2-slices` its three kinds and every other sketch the five: a month has nothing to do with the sketch that happens to be open.

## Rules that are not obvious

- **Step by step starts a control from the nearest it has to nothing** (0 inside its range, else its minimum; off for a checkbox), and prefers by default those that reach 0.
- **« One slider » takes no typed word**: the shared band has the control as its `source`, so title, value and knob come from each slide.
- **A slide with a `band` of its own does without the shared one, even switched off.** That is how the panels of a panorama stay bare.
- Each slide carries `size` and `animation`: without them the inspector shows « -- » and a 1 s clock.
- « Custom » is left out of the palettes unless it is the one on: it holds stops set by hand, not a look.
- A recap plays a sketch live on its slide only when its tags say it is drawn whole on each frame (`raymarched`, `mesh`, `shader`) and needs nobody. The others show their thumbnail (720 × 900, so softer): a sketch that builds itself up is black on frame 0, the frame a still takes. Seen on three slides of the year's recap.
- 18 sketches at most after a recap's cover (Instagram takes 20 slides): the starred, then the newest. The cover still counts them all.

## The `frames` layer

The page's own sketch, several times: a grid of moments, looks side by side, or one held frame seen closer. **One nested run draws every cell in turn** onto a 2D sheet: one run per cell would ask for 25 GL contexts and a page gets sixteen. Live, a sheet fills in at 12 ms a frame so a slide never freezes; a capture draws it whole. A sketch that draws asynchronously cannot be a layer, so it has no sheet, no panorama and no cover.

A panorama is `single` with `zoom` = the number of panels: 4 at most, since the render is capped at 4096 px on its long side.

## A capture waits for what is missing (`pendingLayers.ts`)

**Found while building this**: a sketch layer is imported and set up some frames after its slide shows. Live, that is a blink; an export read the first frame and kept the hole. Now whatever is not ready says `notePendingLayer()`, and `settleLayers( draw )` draws the frame again until nobody does (20 s at most). It costs nothing when all is there.

- The layers are drawn one **microtask** after `redraw()` returns, so the question is asked after `await Promise.resolve()`.
- It waits on a **timer**, never `scheduler.yield()`: that one resumes before other tasks, so the image being waited for never got its turn and every slide took the full 20 s.
- **A frozen layer is drawn once and kept**: it is kept only if `pendingNotes()` did not move during its draw. Without that, a wall of thumbnails stayed black for good.
- A sketch that loads images from `draw()` must call `notePendingLayer()` while one is missing if it is to be used as a layer. `recap-v2-slices` does, `recap-v1-year` does not.

## Verified, and not

2026-12-26, headless Chrome with the GPU, dev server, 1080 × 1350: the five kinds built through the dialog on `iridescent-v6-peaks-knot`, the three recaps on `recap-v2-slices`, every slide looked at; 60–520 ms a slide. **Not done**: a phone, a run through the Export dialog, a Reel out of a carousel, the dialog on a small screen, the agent command in a real tab.
