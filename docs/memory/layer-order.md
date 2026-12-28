# Layer order — a layer under the sketch's form

Read before touching where content layers are drawn relative to the page's sketch (`slides.render`, the `post-draw` pass, `paintBackground`), or before proposing a layer system, a timeline or a compositor.

## The ask and where it stands (2026-12-28)

His ask: print the sketch's background first, then a layer (Specs is his example), then the sketch's form — and be able to choose per layer; his idea is two fictive rows in the layers list, Background and Sketch, with layers dragged between them. **Nothing is built.** A lab compares three rails, four ways to store the order and three ways to render it, all bound to one state: https://claude.ai/artifact/Ujk97dwsv1YfaZC5BfiM1D. Proposed, waiting on his word: R1 + D1 + rail A below.

## What the code allows today

- A frame is `pre-draw` (clock, `clear()` when there are slides) → the sketch's `draw()` (background AND form in one call) → `post-draw` (`slides/index.js`: the slide's content, the shared content, montage overlays, the cut). Layers are therefore always over the form.
- **The seam exists**: since the background work of 2026-10-13 (`backgrounds.md`) almost every sketch paints its background through one call, `paintBackground( resolved, target = getP5() )`. `target === getHostP5()` tells the page's own pass from a nested run (a `sketch` layer, a `frames` cell, a `sequence` scene), whose `getP5()` is the surface override.
- Census by grep, 337 sketch folders, not by running them: ≈ 319 paint through `paintBackground` and draw the form after (the transparent-buffer shaders included; iridescent, hand-tracking and recap v3–v6 reach it through `_iridescence.js`, `_shared.js`, `_threads.js`); 3 call `p.background()` by hand (lcd, pad-rack, recap-v2); 5 clear a GPU buffer opaque unless `alphaOver` (noise-grid v1 / v2 / v8, torsade-shaders v2 / v3); 10 paint background and form in ONE fragment pass and cannot be split (dragon-corridor v1–v3, shader-loops, materials v2–v7). Also: 53 sketches on a WEBGL canvas, 40 files call `paintBackground` more than once a frame, 5 leave a trail.
- A layer made of a whole sketch already exists the other way round: an empty page, a `background` item, Specs, then a `sketch` item (`drawBackground: false`) gives background → layer → form by hand, at the cost of editing the sketch in the item's panel.

## The options compared in the lab

- **Rendering.** R1 (proposed): when `paintBackground` paints the page's canvas it then draws the layers marked under, once per frame; `post-draw` keeps the others. No sketch is edited, and with no layer under nothing moves. R2: a two-phase contract (`sketch.background( fn )` + `sketch.draw( fn )`), 337 sketches for the same picture — kept only as an explicit `drawUnderLayers()` a sketch may call itself. R3: the page's sketch rendered into its own transparent buffer and composited (opacity, blend, mask on the form): a full-frame copy per frame, a second context for WEBGL hosts, trails, and 337 renders to re-prove against the published `/embed` — only if he asks for those effects.
- **Storage.** D1 (proposed): an optional `slot: "under"` on the item, absent = over — no old document moves, no reader of `content` learns anything, no impossible state; a word rather than a boolean so a sketch could later open named slots. D2: a marker item `{ type: "page-sketch" }` in `content` — the simplest drag, but every reader of `content` meets a new type. D3: a split index per list — every writer of `content` must keep it. D4: a separate `stack` — needs a stable id per item, which does not exist.
- **Rail.** A (proposed, his idea): Background and Sketch as fictive rows, computed, never stored. B: two headed zones. C: a toggle per row.

## Traps to carry into the build

- WEBGL host: a layer drawn at z = 0 writes depth and would hide the form behind it — draw the under pass with the depth mask off, as the gradient painter does.
- `slides.pageIsHidden()` must count only layers OVER the form, or an opaque sheet slid under would stop the sketch's draw.
- The drag layer's hit test is topmost-first by list order: it must read the planes, over before under.
- Two lists (slide, shared): the proposal is a mirror — shared, slide, FORM, slide, shared — his to confirm.
- A trail sketch repaints an under layer over its trail every frame; a hole that repaints the background (photo-stamp-collage) erases the under layer there.
- **Read in the code, not reproduced**: a `sketch` layer's `suppressBackground` only replaces `background()` on the surface proxy (`nestedSketch.js`), and a gradient goes through `fillGradient` on the 2D context (WEBGL: an `image()` of the gradient buffer), so a nested sketch with a gradient background most likely paints it even with `drawBackground: false`. The same seam — `paintBackground` deciding whether to paint — would close it, and is also where « hide the background » belongs.
