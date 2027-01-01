# The band — the strip of glass with a post's words

Read before touching `src/sketches/p5/utils/band/`, `slides/common/drawSlideBand.js`, `BandControls.tsx`, the `band` entries of `field-config.ts`, or the look of a post's text.

## What was chosen (2026-12-26)

**The maintainer's look for his posts**: a full-width band over the foot of the picture, the picture blurred through it, one line of Archivo Expanded. He judged it on a mock-up that had every setting (https://claude.ai/artifact/RZLMDVYKepjDZNYPG28XAj) and took **Clear, with no strip** as the default: no tint, no gradient edge, nothing added over the image. Tinted, Flat and the strips stay one click away. A band added blind must BE that style (tested).

**A style is not stored**: `bandStyleOf( item )` reads it off the values, so a hand-made change simply lights no tile, and there is no second truth to keep in step. A new style is an entry of `BAND_STYLES` and nothing else.

**It is a content item**, not a slide mode: placed on the root it is shared by every slide, which is what makes a carousel hold together. It is not draggable: it is defined by its height and the side it stands on.

**Bottom or top** (2026-12-27, his ask: a piece whose subject sits low is covered by a band at the foot). `place` is the piece's, never a style's, and a document without it reads « bottom ». At the top everything on the edge is turned over — strip inside the glass, notch and knob towards the picture, curtain leaving by the top — but the words keep their order, and on a phone-shaped canvas they stay next to the edge, clear of what an app prints over the screen's end. Left and right are NOT built: he does not see yet what they would look like, so it needs a mock-up first (upright words, or a title turned on its side), not a third value of `place`.

**Full width or a pill** (`shape`, 2027-01-01): on a phone-shaped canvas the band takes 28 % of the picture, and he found it too much over his pieces in the year-end reel. Five looks were mocked up on three of his sketches (today's, a 9 % strip, a pill, bare words, a strip at the top) and he took the **pill**: `layoutPill`, glass only behind the words, at their line (so `height` moves it), caption sizes. Bare words lost because they vanish on a busy piece. What follows from it: no slider and no strip (`asPill`, their fields hide), a curtain on it is a slide, it comes in from the LEFT with its words where a full band uncovers them, it is weighed where it RESTS, a contact sheet does not make room for it (`bandStrip()` is null), and its glass carries 12 % of grey (`FROST`, before the ink is chosen) or it would be black on black.

## How it reads

- **Readability is a floor, not a look**: title 4.5 : 1 on the whole ground, 3 : 1 at its weakest part. `chooseInk` picks black or white, and adds the least veil (or raises the tint) that reaches both. The panel says what was added, so « clear » is never quietly untrue.
- **One decision per loop.** Deciding on each frame made the ink flip as the sketch moved. `loopMemory.js` keeps the darkest and lightest grounds of 12 moments of the loop and the decision holds for all of them; a recording of a loop already seen starts settled, and the ink never changes sides inside a file. Paused, the frame is judged alone: the readout must describe what is on screen.
- **A band that follows a reel decides once per SKETCH** (2026-12-31): the memory's key takes the scene's sketch (`noteStep`'s `sketch`) when `words` is « steps ». One decision for white sheets and black pieces together is only readable through a veil that greys them all, which is what the first year-end reel showed. A cover that plays one sketch's steps keeps one decision, since its scenes are the same sketch.
- **The words come from the document**: title = typed, else the slider's control label, else the slide's name (a filmstrip letter such as `B-1` is a place, not a name), else the sketch's name without its category and version. A slider that `source`s a parameter takes its label, range and value from the form, so slides that differ by one value make a « one slider » carousel with nothing typed.
- **`words: "steps"` follows the step on screen** (2026-12-29): the layer that plays them publishes its words through `slides/step.js`, forgotten at each post-draw pass, and the band's own title and label fill in what the step leaves empty. A sequence publishes the scene's `title`/`label`, a playing window its `steps`, a montage the slide's band title or name (its first source says nothing). A band only knows the steps of a layer drawn BEFORE it.
- **A slider's ends are declared or learned, never guessed** (2026-12-27). They were 0 to 1 whenever the form gave none, so a probe or a pad's axis that goes under zero made the knob jump from one end to the other. Now: the control's `min`/`max` (a pad's axis takes the pad's), else what the probe says in its meta, else the lowest and highest the value reaches over the loop (`band/sliderEnds.js`); a clock (`progression`, `seconds`, `frame`) stands where the loop is. One declared end and one learned is fine. Live, the first loop therefore still stretches the range while it is met; from the second one it is right.
- **An export learns the ends BEFORE its first frame**, not on its first loop: `src/lib/export/loopScout.ts`, described in `recording.md`. Ranges seen while playing are never used by an export (they may come from other settings), so the same piece always gives the same file.

## How it is drawn

- **The glass is worked out on a 270 px copy** of the frame, on the CPU, then stretched: a 54 px blur has no detail to lose. The copy is made in TWO canvases, GPU first, because `getImageData` moves a canvas to the CPU and shrinking straight onto a `willReadFrequently` one reads the full frame back.
- It is painted into a P2D buffer and put on the host as one image through `withHudTransform`, so 2D and WEBGL hosts get the same band. Seen over WEBGL geometry that comes close to the camera: it is not hidden.
- `paint.js` holds the painting and knows nothing of p5, so the style tiles draw with the renderer's own code on the live picture. A tile that disagrees with the canvas is a bug in the inputs, never a second renderer to fix.
- Letters are opentype outlines (`lettering.js`), not `ctx.font`: same shapes headless, no font-loading race.
- `motion: "curtain"` stretches the glass over the full frame, comes down to the band, leaves, and closes the loop. The words stand still and are uncovered: they are painted inside the clip.
- `motion: "slide"` (2026-12-31, his « blurry banner with the slide animation » for the year-end reel) crosses only its own strip, in `SLIDE_SECONDS` at each end of the loop. Counted in SECONDS where the curtain is counted in shares of the loop: over a 25 s reel the curtain hides the picture for more than 3 s and is gone by the middle. The loop therefore opens and closes on the bare picture: a feed's cover has no band unless another frame is chosen.

## Measured

2026-12-26 — headless Chrome on the maintainer's Mac, 1080 × 1350, with a GPU readback after each frame: about 7 ms a frame for a resting band. The full-height curtain costs about twice that. Not measured on a phone. 2026-12-27: profiled at 9 ms (5 reading the canvas back, 4 blurring); the blur is now about 1.2 ms, and under a picture that does not change the band reads and blurs nothing (`picture.md`).
