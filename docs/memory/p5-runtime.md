# p5 runtime — p5 2.x drawing as p5 1.x did

Read before touching `src/sketches/p5/utils/p5*.js`, `sketch.js` (`loadP5Class`, setup, the draw wrapper), `assetLoaders.js`, or before adding a font or raising `p5`. The measurements behind it are in `docs/p5-2-migration.md`.

## The rule: a sketch is not rewritten for p5 2

2026-12-22 — p5 is 2.4 (was 1.11). The sketches are the maintainer's art and `/embed` is a published contract, so the port's target was **the same pixels**, and it is reached under the sketches, not in them: `installP5Compat( P5 )` patches the class once at load, module by module, and `git diff` against the 1.x tree touches nine sketch files. **How to apply**: write sketches with the 1.x API as before (`createVector` in 3D, `font.textToPoints( str, x, y, size, options )`, `color.levels`); when 2.x differs, fix the module below, not the sketch. A 2.x-only API (`splineVertex`, `buildGeometry`…) works too.

| Module | What 2.x does otherwise | What it costs without it |
| --- | --- | --- |
| `p5Compat.js` | `redraw()` async; every call argument-validated; white loading veil; buffers forgotten by `remove()`; a buffer carries only part of `p5.prototype`; `p5.Image` size rounded; `Graphics.width` / `height` read-only | half the frame rate, leaked WebGL contexts, broken sketch layers |
| `p5Loop.js` | the next frame asked for as soon as one ends (1.x too) | links dead while a slow sketch plays |
| `p5Vector.js` | a vector has as many dimensions as arguments; `z` on a 2D one is ignored | silently flat 3D |
| `p5Color.js` | colours through colorjs.io, channels truncated, not rounded | ±1 levels everywhere, several times slower |
| `p5Canvas2d.js` | each circle or line builds a Shape and a Path2D | 2D sketches slower than on 1.x |
| `p5Points.js` | a WebGL point is a line of no length, tessellated on the CPU | other picture, very slow (`peaks`) |
| `p5Webgl.js` | throws when a line gets its stroke after its vertices; weaker light on translucent surfaces; line buffers filled through spread arrays; a 1 × 1 text canvas placed before the sketch's own | frozen or dim sketches, `trace-vectors` 30 % slower, `querySelector( "canvas" )` finding the wrong canvas |
| `p5Font.js` | the browser lays text out; Typr reads the file | letters shifted, other point clouds |

It is also why 2.x is *faster* here: the direct 2D path, the plain-field vectors and the light colours are cheaper than 1.x's own.

## Traps the port met

- 2026-12-22 — **Override the class that is instantiated.** `RendererGL` redefines `_getLightShader`, and `p5.Graphics` holds its own copy of `color` / `lerpColor`: a patch on `Renderer3D` or on `p5.prototype` alone does nothing there, without a word. Check that the patch runs, not that it is installed.
- 2026-12-22 — **1.x accidents are part of the picture.** A WebGL `point()` inside `beginShape()` restarts the shape from that point: four `trace-vectors` sketches show their points and no lines because of it (their thumbnails say so). `addScreenPositionFunction` reads the matrix of the last *drawn* shape. `peaks-cone` uses an identity matrix. All three are reproduced and commented where they are.
- 2026-12-22 — **p5 1.x never waited for an async setup**; 2.x does, so a sketch loading a vision model or waiting for the camera prompt was black for five seconds, or for ever. `sketch.js` races the sketch's setup against a zero timeout: one that only awaits what is ready still ends first.
- 2026-09-23 — 2.x awaits the async draw and schedules the next frame after it, so **one throw froze a sketch for good**. `p.draw` catches, re-reports as a rejection and skips `post-draw`. Keep the catch.
- 2026-12-22 — **`import( "p5" )` fetches translations from a public CDN** for error messages that are off. `importWithoutTranslations` answers that request here; removing it tells a third party about each visit.
- 2026-12-22 — 2.x sets `touch-action: none` on every canvas of the document: a finger on an embed would no longer scroll the page around it. `snapshotTouchActions` puts the values back.

- 2026-12-22 — **A resize keeps the 2D state in 2.x and lost it in 1.x** (caps, stroke, fill after a slide of another size, an export at another size, a `s=fill` embed). Kept on purpose: it is what the sketch looks like when opened at that size.
- 2026-12-22 — **2.x has no touch callbacks**: a finger arrives as `mousePressed` / `mouseDragged` / `mouseReleased`, so the engine's `engine-touch-*` events are gone (nothing listened to them).

## A slow sketch makes room for the page

2026-12-22 — **A sketch whose draw outlasts its frame starved navigation**: back-to-back frames leave React one 5 ms slice each, and a transition starts over at every more urgent update — `AnimationProgressionBar` sends one per slow frame — so a link or `router.push` never landed (`noise-grid-v9`, `peaks-plane`, `trace-vectors-sf-height`: nothing in 12 s). `p5Loop.js` replaces p5's `_draw`: a draw over half its frame asks for the next one through a `background` task (at most 100 ms; a 16 ms timer where `scheduler.postTask` is missing), every 250 ms. Measured: links, `push` and back land in 0.02–0.6 s (0.8 s with the timer); 28 fps → 27, 60 stays 60. **Rejected, measured**: `setTimeout( 0 )` and `scheduler.yield()` do not help (one slice again); making room after EVERY frame costs a fifth of the rate at 28 fps, because a late `requestAnimationFrame` misses a refresh. **How to apply**: a pending frame may have no animation-frame handle yet, so cancel with `cancelNextFrame`, never by `_requestAnimId`. Capture never goes through `_draw`. Three.js and GSAP loops were not touched. **Trap**: `noise-grid-v9` adds a drift step per live frame drawn, so its captured pixels depend on how many frames ran before the capture; `bench-catalogue` reports a difference there that is not one.

## Loaders are promises; the wrappers hand out placeholders

2026-09-23 — `loadImage`/`loadFont` return promises in 2.x, and **passing success/failure callbacks changes the promise**: it resolves with the callback's return value, and a failure resolves instead of rejecting — a missing asset reads as loaded. `assetLoaders.js` awaits the bare promise and keeps the 1.x contract (`{ img|font, ready }`, object usable immediately): a placeholder of the right class, onto which the loaded object is grafted. There is no `preload()`: the engine awaits the `engine-window-preload` handlers inside setup. **How to apply**: new asset kinds follow the same shape; never call `getP5().loadX( url, cb, errCb )` expecting a p5.X back.

## Fonts: opentype.js 0.9.0, exactly

2026-12-22 — `p5Font.js` reads the file with `opentype.js` **0.9.0, the version 1.x bundled; do not raise it**: later ones apply other ligatures and kerning, and the letters move. `font.font` is the parsed file, as in 1.x, and is what says a font is ready; `font.font.names.fontFamily.en` is part of the signature of saved sculptures (`rings` v6, v7), so another string there drops a visitor's saved work. A file Typr rejects still works, since only its bytes are needed: the four variable fonts and `multicoloure` are the original files again, not the instanced copies the first port made. **How to apply**: after adding a font, open a text sketch with it.

## Curves: 1.x names are gone

2026-09-23 — `curveVertex`/`curveTightness`/`quadraticVertex` do not exist in 2.x (a call is a TypeError). `splineVertex` + `splineProperty( "tightness", t )` replace the first two; **`splineProperty( "ends", p.EXCLUDE )` is required for 1.x semantics** (first and last vertices are control points only). `quadraticVertex( cx, cy, x, y )` → `bezierOrder( 2 )` then `bezierVertex( cx, cy ); bezierVertex( x, y )`. Both are renderer state: save and restore them. `TESS` is gone too: the default `beginShape()` tessellates. A mesh from `buildGeometry` keeps a colour only if `fill()` was called inside it, where 1.x always baked the one in force.

## Raising p5

2026-12-22 — The modules lean on private members (`Renderer3D`, `states`, `_renderText`, `Shape.contours`…), so a p5 minor can move the picture without a type error or a failed test. **How to apply**: never merge a p5 bump on green CI alone; run `scripts/bench-catalogue.mjs --mode pixels` between the two builds (`scripts/README.md`), which takes about ten minutes. Dependabot therefore still leaves p5 alone.

- Seeded `random()` and seeded `noise()` are identical in 1.x and 2.x; *unseeded* `noise()` differs on every page load in both — see the open item in `MEMORY.md`.
