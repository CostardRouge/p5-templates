# Close-up: a camera on one sketch

Read before touching `src/sketches/p5/sketches/camera/`, `src/lib/closeUp/`, the `close-ups` form control, or the `sharp` option of a nested run. The larger camera project (3D poses, recorded takes): `camera.md`.

## The ask (2027-01-02)

Two screen recordings of posts: a sketch seen from close on a few chosen places, then whole. He wants a sketch of its own first, « to see what it looks like », that lets him pick the sketch, the places and how one gives way to the next (cut, slide…), drawn **live and not from the preview video**; what it teaches is then meant to feed a camera that any sketch can take. Built as `camera/close-up-v1`.

**His references, measured** (sound not heard):

| | loop | close-ups | change | whole sketch |
| --- | --- | --- | --- | --- |
| flowers | 4.7 s | 3, of 1.0 / 0.8 / 0.8 s, growing about 0.5 % | hard cuts | 2.1 s, growing 2 % |
| chains | about 7.6 s | 4, of 0.9 to 1.7 s, still | hard cuts | 2.2 s, shrinking 3 % |

Neither pulls back in one move: the « zoom out » he describes is a cut to the whole piece, then a slow drift. They are the presets « Cuts » (default) and « Long cuts »; « Pull back » is the continuous move.

## How it is made

- **The sketch runs once**, in a nested run (`nestedSketch.js`), and the camera reads that buffer: a slide or a fade draws the same buffer twice. So the two sides of a fade are the same moment of the sketch.
- **`_closeUp.js` is pure and does not know which sketch it films** (settings and phase in, windows out). That is the part to lift out for the camera project. `framing.ts` is shared with the form, so the outline dragged is the picture that comes out (tested).
- **Zoom 1 is the largest picture with no edge in it**, whatever the two formats are.
- **A nested run's shaders were soft from close**: `resolution` only makes the layer's own buffer denser, and the GPU helpers draw into WebGL buffers of theirs at one pixel per point. `item.sharp` gives those the layer's density too. Opt-in: every other layer draws as before.
- **The density follows the nearest close-up**, in steps of 0.5 because each change sets the sketch up again, at most `sharpness` (2) and 4096 px a side. A raymarched sketch pays for it by the square: 1 for a heavy one.
- **The sketch plays half a loop by default** (`turns`): made for about 12 s, it raced in 4.7. The cut at the loop's end hides that it does not come round; « Round trip » has no cut and sets 1.
- **The ground** is the mean color of the sketch's upper half down to its lower half. Tried and kept as choices: its edge rows (the sketch goes on past its frame, a moving shape is then cut by nothing visible) and its blur, which reads as dirt on a white sketch. **Trap**: cropping and shrinking in one `drawImage` mixes in what is outside the crop (mipmaps); copy the crop first, then go down by halves.
- The form shows the sketch LIVE (`stage.ts`, painted only while the control is mounted), since a thumbnail has other settings than his.

## Limits

- It cannot run inside another sketch (a layer, a reel, the cells of a carousel): a run inside a run is refused. The layer picker greys out the `camera` category. This is the best argument for moving the camera out of a sketch and into the document.
- Flat camera only: it enlarges a picture, it does not turn round a 3D scene.

## Not verified, his to decide

Seen headless with software GL only, on 2D sketches, one shader grid and one raymarched one. Not seen: his GPU (frame rate with a raymarched sketch), a phone, Safari, an export through the dialog. His to say: the default sketch and preset, whether presets may change `turns`, and what goes next into the camera project (per-sketch close-ups on a slide, rather than a separate sketch).
