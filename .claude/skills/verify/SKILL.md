---
name: verify
description: Verify a sketch or app change end-to-end by driving the running Next.js app headlessly and capturing canvas pixels.
---

# Verifying changes in this repo

## Build & launch

```bash
npm install                 # fresh containers ship without node_modules
npm run build               # compiles every sketch route — catches broken imports
npm start &                 # production server on :3000 (no DB needed for sketch pages)
curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/sketches   # 200 = up
```

Sketch routes: `/sketches/{engine}/{category}/{name}` (e.g.
`/sketches/p5/braid/braid-v1-progressive`). The options form renders on the
same page; `nested-object` groups are collapsed — click the group label to
expand. New sketches need `npm run sketch:meta:write` first.

## Driving headlessly (Playwright)

The project dep is `playwright` (not `@playwright/test`). From a script
outside the repo, import by absolute path:

```js
import { chromium } from "file:///home/user/p5-templates/node_modules/playwright/index.mjs";

const browser = await chromium.launch( {
  executablePath: "/opt/pw-browsers/chromium",
  args: [ "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader" ]
} );
```

## Timing a change, and proving it draws the same picture

`node scripts/bench-sketch.mjs --sketch p5/<category>/<name> --size 540x675
--frames 24 --dump <dir>` renders deterministic frames through the engine's
headless-capture controller (`window.__sketchCapture`: the recording clock is
pinned to the frame index, so frame *k* is the same pixels in every build),
reports ms per frame and the lit fraction, and keeps the pixels; `--diff <a>
<b>` compares two dumps pixel for pixel. Bench a production build, pass
`interaction.mouse.enabled false` in `--options` for anything that reacts to
the pointer, and read SwiftShader's numbers as ratios (it over-prices texture
fetches); `--gpu` is for a machine with a real one (it runs Playwright's full
Chromium, the headless shell being software-only on macOS). Two builds over the
whole catalogue: `scripts/bench-catalogue.mjs`. `scripts/README.md` has
the full usage.

## Gotchas

- **Driving `window.__sketchCapture` yourself: call `prepare()` first.** Until
  it runs, `renderFrame( k )` draws on the live clock, so the same *k* renders
  different pixels twice and a determinism check fails for no reason in the
  sketch. `bench-sketch.mjs` already does it.
- **`page.screenshot()` times out** — and it is the SwiftShader launch flags,
  not the page: a browser started with `--use-angle=swiftshader` never
  completes a screenshot, even of `setContent( "<h1>hi</h1>" )`, and CDP
  `Page.captureScreenshot` hangs the same way. Removing the canvases first does
  not help. For sketch pixels, capture the canvas directly: `page.evaluate` →
  draw the `<canvas>` into an offscreen 2D canvas → `toDataURL("image/png")` →
  save the base64 payload.
- **To screenshot the UI** (a panel, a control) rather than the sketch: a
  second `chromium.launch()` **without** the GL flags screenshots normally, but
  cannot open a sketch page (no WebGL, the form never mounts). So drive the
  page in the SwiftShader browser, then lift the DOM into the plain one —
  `outerHTML` of the element plus every `document.styleSheets` rule serialized
  through `cssRules` (Turbopack injects the CSS by script, so collecting
  `<link>`/`<style>` tags yields nothing), `setContent` that into a blank page
  and screenshot there. Set each input's `value` **attribute** from its
  property before serializing, or React-controlled fields come out empty.
  Measuring is often enough on its own: `scrollWidth` vs `clientWidth` on an
  input proves text clipping without any picture.
- Software GL is slow (~2 fps on heavy raymarchers). Wait 10–20 s after load
  before the first capture; frames advance, just slowly.
- **A CSS transition takes as long as the renderer needs to deliver frames**,
  which is not what its `duration` says. Measured on the export dialog's
  200 ms `transition-transform`: 1.5 s after opening it had not moved at all,
  and 13.5 s in it was still two thirds of the way there — so a panel reads as
  "not open" in any geometry probe long after `aria-hidden` and its classes say
  it is. Playwright hides this, because its actionability checks retry for 30 s
  and the element does arrive. **Launch the context with
  `reducedMotion: "reduce"`** when measuring anything positioned by a
  transition: `motion-reduce:transition-none` then puts it at its final place
  immediately, and the reading is about the layout rather than about the frame
  rate. The same starvation eats **events the browser schedules against a
  frame**: setting `scrollLeft` does not deliver a `scroll` event for seconds,
  so a listener that looks broken usually is not — `dispatchEvent( new Event(
  "scroll" ) )` after the assignment tests its arithmetic rather than its
  timing.
- Form edits are debounced — wait a few seconds after changing an option
  before capturing, or the frame predates the change.
- Simple option probes: visible `input[type='number']` fields (e.g. the
  vector2d x/y) accept `fill()` + `Enter`; selects accept `selectOption()`
  after expanding their group.
- `page.mouse.move/down/up` gestures do **not** scroll the options rail the
  way `locator.click()` does: a drag aimed at a control below the fold lands
  on whatever is painted at those coordinates and silently does nothing.
  `locator.scrollIntoViewIfNeeded()` before the gesture, and when in doubt
  log `document.elementFromPoint( x, y )` for the start point.
- Watch `console` events for `[error]` — GLSL compile failures surface there,
  not in the build.
