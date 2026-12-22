# From p5 1.11 to p5 2.4 — what was measured

2026-12-22. How the layer works and what to know before touching it is in `docs/memory/p5-runtime.md`; this page keeps the evidence. One line per sketch is in `p5-2-migration.csv`.

**Result: p5 2 is faster, as stable, and draws the same pictures.** No sketch is more than 10 % slower.

## Conditions

- Apple M1 Max, its real GPU (`channel: "chromium"`), one machine, two production builds: `main` at `ad96bcd0` (p5 1.11.13) and this port (p5 2.4.0).
- All 327 p5 sketches of the catalogue. GSAP and Three.js sketches do not use p5.
- Speed: 1080 × 1350, one page at a time, the two builds in alternation, through the recorder's own frame-by-frame path; then the live preview's frame rate. Every sketch above ×1.1 was measured again, three or four rounds.
- Pixels: 540 × 675, first, middle and last frame of the loop, `Math.random` seeded. *Noise* is p5 1 against itself.
- Tools: `scripts/bench-catalogue.mjs`, `scripts/soak-sketches.mjs` (`scripts/README.md`).

## Why 2.4.0

The newest stable release, five weeks old. 2.x has not settled (a minor every few months, each touching the renderer), and the layer leans on private members, so the version is pinned exactly and raised by hand.

## Speed

Time per frame, p5 2 over p5 1:

| | Sketches |
| --- | --- |
| at least twice as fast (under ×0.5) | 57 |
| faster (×0.5 to ×0.9) | 126 |
| the same (×0.9 to ×1.1) | 144 |
| slower (above ×1.1) | 0 |

Median ×0.87; ×0.70 among the 213 sketches that take 5 ms or more. Sketches whose live preview stays under 55 frames per second: 78 before, 45 now.

| Sketch | p5 1 | p5 2 | Live, frames per second |
| --- | --- | --- | --- |
| peaks-plane | 225 ms | 43 ms | 5 → 24 |
| peaks-sphere | 85 ms | 18 ms | 13 → 60 |
| peaks-tunnel | 80 ms | 19 ms | 13 → 60 |
| noise-lines-circle | 33 ms | 9 ms | 31 → 60 |
| text-morphing-capitalize | 59 ms | 17 ms | 17 → 60 |
| censored-v9-wave | 62 ms | 19 ms | 16 → 59 |
| noise-strips-v3-lava | 113 ms | 44 ms | 10 → 28 |
| *trace-vectors-sf-height* (slowest left) | 270 ms | 289 ms | 3.7 → 3.5 |

Plain p5 2.4 does not give this. Without the layer, 2D sketches and WebGL points are slower than on p5 1: each circle builds a shape and a path, each point is tessellated on the CPU. The gain is the layer's direct 2D path, its point sprites and its plain-field vectors.

## Pictures

296 of 327 sketches are identical to the bit on the three frames. The others:

- **Different, invisible** (mean under 0.03 of 255): peaks-sphere, photo-3d-sphere, letter-grid v2, v3 and v4, trace-vectors-sf-height-2, trace-vectors-v8-123-grid, text-morphing-rotating-scene, metaballs-v3, flip-v2.
- **Not repeatable, on p5 1 either**, because they carry state from the frames drawn live before the capture: trace-vectors v12 to v16 (the trace grows over its first second; v12, v13 and v15 then agree within 0.0001 and v14 exactly), ribbons-v14, torsade-v0, photo-3d-vertical-stack, photo-ballons-collision, noise-grid v3 and v4, flowers v0 and v2, the video sketches, and those of the camera and the microphone. materials-v4-sand and rings-v10 differed in one run of five workers and were identical alone.
- Content layers (text, titles, HUD, breakdown, sketch layers in 2D and WebGL, sequence) over a 2D and a WebGL sketch: identical, or the same invisible difference as the host sketch.

### Two behaviours that do change

- **After a change of size**, a sketch keeps its 2D state. p5 1 lost it (round caps turned square, outlines vanished) on a slide of another format, an export at another size, or an embed framed with `s=fill` whose frame is resized. About 120 sketches look different from p5 1 there, and look as they do when opened at that size.
- **On a touch screen**, dragging a finger reaches the sketches that listen to the mouse being dragged: photo-ballons-collision drops balloons under it. p5 1 sent touches elsewhere, where nothing listened.

## Stability

| | p5 1 | p5 2 |
| --- | --- | --- |
| Heap over 48 sketches opened in one tab | 62.4 → 66.7 MB | 56.1 → 58.6 MB |
| WebGL contexts and canvases alive meanwhile | 1 and 1 | 1 and 1 |
| Heap over 40 slide switches, three sizes | flat | flat |
| Heap over 90 s on each of four sketches | flat | flat |

No exception, no new console message, no blank or frozen canvas in the catalogue.

## Not covered

- Real camera, microphone and hand input. The 28 sketches that use them ran on Chromium's fake devices only: braid-v6, photo-trail-effect v1 and v2, photo-segmentation v1 and v2, video-atlas, sculpt-v3, face-mesh-v1, voice-portrait, hand-theremin, ping-pong, audio-features, splines v1 and v2, kinetic-plane, rings v6 to v10, hand-tracking v9 to v15, flowers-shaders-v3.
- Phones, Safari and Firefox.
- The server's recording path (Playwright and FFmpeg in Docker): only the frame-by-frame API it calls.
