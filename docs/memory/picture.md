# The picture — what is drawn for nobody, and what is read twice

Read before touching `src/sketches/p5/utils/slides/picture.js`, the draw wrapper of `sketch.js`, the cover tests (`framesCover`, `sketchLayerCover`, `slides.pageIsHidden`), the band's reuse of its glass, or how a `frames` sheet fills in.

## What was wrong (2026-12-27)

His words: a carousel « bugs enormously », above all its last slide, because the base sketch always plays under grids that cost a lot. Measured in headless Chrome on Metal, dev server, 1080 × 1350, a contact-sheet carousel:

- on `iridescent-v6-peaks-knot` every slide kept the main thread 80 % busy at 60 fps, against 30 % for the sketch alone. Not the sheet: **the band**, which read the canvas back (`getImageData`, 5 ms waiting for the GPU) and blurred it (4 ms) on every frame, under a picture that no longer changed;
- on `sculpt-v2-letter-relief` (a raymarcher) every slide ran at 2 fps, 100 % busy, with one long task of 7 to 10 s when a sheet appeared. The page's sketch was drawn in full under a sheet that hid it, and the band's readback waited for it.

After: 13–15 % busy on every slide of both, the sheet's long task gone, and a captured frame of a covered slide in 0–1 ms instead of 10–15.

## The two questions `picture.js` answers

- **Is the page's sketch hidden?** Then `sketch.js` does not call its draw. Clock, events and layers go on. A layer hides it when it covers the whole canvas with an opaque picture: a `frames` sheet, or a `sketch` layer upright, at full size, opacity 1, no blend. « Opaque » is LOOKED AT, once per picture kept (`isOpaque`, on a half-size copy), never assumed: a layer does not paint its background unless asked, so most are see-through on purpose.
- **Has the picture under this layer changed since it last looked?** A version number that the page and the nested runs bump when they draw, plus the list of layers drawn so far in the pass. `frames`, `sketch` and `band` say themselves when they change; any other layer counts as changed on every pass (`noteMovingLayer`), but only for what lies OVER it.

**Never skipped**: when the sketch has made a sound (`noteSound`, from `audio.trigger`), or when an enabled layer shows a `probe:` of it. Its draw is then more than its pixels.

**A layer that plays is sampled, and only the preview goes by it.** The default last slide is a wall that travels (`play: true`): its opacity is looked at every 30 redraws once found opaque, every 250 ms until then (by the clock, because over a heavy page a redraw comes every third of a second), and only while a cover test asks (`playingLayerIsOpaque` sets `watched`). A capture never trusts a sample: under a playing layer it draws the page, as before.

**A capture is exact, the preview is eager.** While a sheet fills in, the live preview stops the page at the first cell; a capture (`time.isRecording`) waits to know the sheet whole and opaque. Checked: 87 frames of five carousels, byte for byte the same as before the change.

## Rules that cost something to find

- **The band reuses, it does not skip.** Under a still picture it keeps the small copy and the glass, but still asks the loop memory and `chooseInk` every frame, and repaints only when the painting would differ (`paintKey`). Freezing the whole band at the first still frame would have kept an ink decided while the sheet was filling.
- **A band's own repaint is not a change under itself.** It goes into the layers list as `band#<n>`, for a band above; bumping the shared version made a band invalidate itself for ever.
- **One buffer serves a shared band on every slide** (`<address>:band`), so « already painted » is checked against the buffer (`painted`), not only against the slide's memory.
- **The 12 ms budget of a sheet only sees the processor.** A shader cell costs it nothing: 25 went out in one frame and the page froze until the GPU had drawn them. Cells are now also counted per frame (`cellsThisFrame`: 1, then doubling while frames come under 34 ms, halving over 60 ms), and `waitForCells` reads one pixel of the last cell so that a frame's time includes the GPU's.
- **A sheet that begins holds the page's last frame under its cells** (live only, on a canvas that holds nothing yet). An empty canvas filling up read as a fault. Every cell wipes its place first, so nothing of it is left in the finished sheet.
- **Two layers that show the same sheet draw it once** (`twinOf`): the signature is what the sheet shows, not the whole item, so `keep` no longer redraws 25 cells and « This one » copies « One loop ».
- **A sheet outlives its slide by 1800 frames** (`sceneGraphics( …, KEEP )`), the nested run that drew it by 180 as before: coming back to a slide does not draw it again, and the GL context is still freed early.
- The blur's box pass was rewritten without its closure, 3.3 × faster, **the sums in the same order**: a test holds it to the old numbers bit for bit.

- **A QR code without its caption is still**: its settings and the page's address, drawn at once, so it goes into the layers list by its JSON and a band over it keeps its glass. With the caption it waits for a font and counts as moving.

## The seven endings (pull request 509), measured with it

Last slide over `sculpt-v2-letter-relief`, live: the travelling wall 2.7 fps → 120; signature, thumbnail, next and code 120 fps with no readback at all; the grid 120. Replay stays at about 8 fps: it PLAYS the sketch in its window, which is the page's cost moved, not saved. Captured frames of all seven are byte for byte those of 509 alone (24 frames), in 0–1 ms where a soft copy covers, against 12–15.

## Found and left alone

- `slides.setSlide` resizes the canvas even at the same size (72 ms on a WEBGL sketch). Skipping it would also skip the reset p5 gives the 2D state and the buffers of `createAutoResizableGraphics` on every slide: a change of what sketches draw, his to decide.
- Each `frames` layer has its own nested run, so each runs the sketch's `setup()` (0.8 s on `recap-v3-lines`). One run for the page's sheets would need a buffer resized without a new setup.
- Paused, a slide whose layer is not loaded yet is drawn once without it, as before.
- Not measured: a phone, Safari, his own GPU in a visible window.
