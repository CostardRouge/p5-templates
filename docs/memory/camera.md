# Camera — a camera system any 3D sketch can take

Read before touching `src/sketches/p5/utils/cameraRig.js`, a sketch's own view matrix (`iridescent-v8-peaks-fold`, `iridescent-v9-knot-ride`), or before proposing a camera path, a recorded camera move or several cameras.

## The ask and where it stands (2026-12-29)

His ask, after `iridescent-v9-knot-ride`: a camera he can reuse on other sketches — a travelling path he draws and previews, a move recorded from his phone, his hand or another capture source, several cameras and a switch between them. **Nothing is built.** He chose to see a lab first. It is one page where three ways of writing a shot's move edit the same value, read by a camera view and a director's view: https://claude.ai/artifact/NL9ZZhBVLxhTMCicD28oev. Waiting on his answers (the page's « Tes choix » block copies them as text).

**A first piece exists since 2027-01-02, for flat pictures**: `camera/close-up-v1` films any sketch from close, with cuts and moves (`close-up.md`). Its camera is a pure function that knows nothing of the sketch, on purpose.

## What exists today

- `cameraRig.js` is an orbit and nothing else: tilt, spin, roll, fov, distance, eye offset and target as bindable sliders, `fit` per aspect, whole-cycle motion. 14 raymarched sketches take it (rings v6–v10, sculpt v1–v9).
- Two sketches build their own view matrix for `spikeMeshGpu` (`view` + `lens`): v8's fold and v9's ride. v9's rules — the knot's own frame as the camera's up, a look-ahead point, a speed surge whose INTEGRAL places the camera so the trip closes — are in `iridescent.md`.
- No notion of a path, a recorded move or more than one camera anywhere. About 35 sketches are really 3D; most of the catalogue is 2D.

## The model proposed (in the lab, not in the code)

- **The camera is data in the document**, not code in each sketch: the sketch receives a pose (eye, direction, up, fov) and does not know where it came from. A pose is a pure function of the document and the loop phase, so a capture matches the preview.
- **A shot** = where the camera is + where it looks + an optional take over both. Position sources: the sketch's own rail (v9's knot), an orbit (today's rig, unchanged), a free closed path through keys. Look: ahead, the subject, or the keys' own directions.
- **A take is baked.** A recorded move is sampled over one loop (96 values in the lab), eased back onto its first value so it closes, smoothed at read time, and stored IN the shot. An export therefore never depends on hardware being plugged in — the same rule as a device-backed binding channel (`interaction-bindings.md`). A take sits OVER a source (the look, or an offset of the position) rather than replacing it, which is what lets a phone's orientation — it gives no position — drive a camera that still rides a rail.
- **Several cameras** = a list of shots and a list of cuts (`{ at: phase, shot }`), with an optional blend around each cut. Same spirit as the slide `cut` and the `sequence` item (`transitions.md`).
- Order proposed: pose contract + rail (v8, v9 and the rig plugged into it) → free path with a director's view → recorded take → cuts. A take before a path is not possible cleanly: it is stored as one.

## His to decide

Which of the three ways of writing a path he keeps (keys dragged in a director's view, fly and drop a key, record); what a take may drive (the look alone, look or offset, the whole position); hard cuts, blends or both; whether the camera lives in each sketch's form or in the document, per slide (proposed: the document — a camera per slide gives cuts for free); whether flat sketches are in scope (pan, zoom, rotation — proposed: out, it is another and simpler system).

## Traps met building the lab

- An artifact's frame refuses motion sensors and the camera, so the lab's take is driven by the pointer: nothing about the gyroscope or the hand as a camera source has been tried. The real sources are the collectors of `interaction-sources.md`.
- Converting a rail into a free path loses its shape unless the keys are dense: 8 keys turned the (2, 3) knot into a star, 12 is the least that reads. A rail should stay a rail; conversion is a one-way convenience.
- On a rail the camera's up must be the rail's own normal, not the world's: with the world's up the view flips where the curve turns over.
