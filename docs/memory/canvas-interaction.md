# On-canvas interaction — grabbing and moving content items, panning and zooming the viewport

Read before touching `src/sketches/p5/utils/slides/contentDrag.js`, the item-bounds registry, any `drawSlide*` renderer's grab surface, or the viewport's gesture recognisers (`src/components/ScalableViewport/hooks/useViewportGestures.ts`). The studio-side half of the same channel (the layers list, the inspector it opens) is in `studio-ui.md`.

## A mouse wheel zooms, a trackpad scroll pans, a pinch zooms (2026-09-01, revised 2026-10-16, rebuilt 2026-12-29)

Decided with the maintainer (2026-09-01, 2026-10-16): **a mouse wheel zooms about the cursor, a two-finger trackpad scroll pans**, a pinch (touch, a trackpad pinch or a mouse's ctrl + wheel, all `ctrlKey` wheel events) zooms. Both plain cases arrive as the same `wheel` event. Rebuilt 2026-12-29 after his report that the wheel "zooms once, then scrolls the sketch".

**What each device hands the page.** MEASURED on his Mac, 2026-12-29, Chromium at `devicePixelRatio` 2, through `window.__wheelTrace()`:
- A USB mouse and an MX Master (Logi Options+ running), same shape: every scroll OPENS on `deltaY` ±4.000244140625 (0.1 line in 16.16 fixed point × 40), then accelerates through arbitrary fractions (34.7467041015625, 124.6002197265625, 208.18115234375 — never whole lines, never tenths), 20 to 70 ms apart. The legacy `wheelDeltaY` is 120 × an INTEGER line count (120, 360, 600), so it never equals −3 × the pixels. `deltaX` 0.
- The trackpad: small integers every 8 ms, both axes most of the time, `wheelDeltaY` = −3 × `deltaY` exactly; purely vertical events (`deltaX` 0) do occur inside a diagonal scroll.
- The same MX Master, once: 105 events with the SAME acceleration on `deltaX`, `deltaY` 0, `wheelDeltaY` 0. Shift was not recorded in that trace; macOS turning a mouse's wheel sideways under shift is the likely cause, not an established one.

Read in the browsers' sources, not measured: WebKit on macOS derives the legacy delta from the pixels (0.1 line → 12), so the ratio never tells there and only the slow notch's residue does; Chromium on Windows / Linux gives 100 px and 120 a notch (headless and CDP wheels have that shape); Firefox reports lines (`deltaMode` 1) ONLY to a page that reads `deltaMode` before any delta, and use-gesture's `wheelValues` destructures `deltaX` first.

**How it is told** — `utils/wheelInput.ts`, pure: `readWheelEvidence` gives one event's verdict and whether it is strong. Strong mouse: `lines`, `notch` (legacy ≠ −3 × pixels, ± 1.5), `fixed-point` (0.00008–0.0003 px off a multiple of 4, i.e. the slow notch). Strong trackpad: `two-axes`. Weak: `pixels`, leans trackpad. `sideways` (deltaX alone, no shift: a tilt or thumb wheel, a horizontal swipe) pans whoever sent it and teaches nothing. **A sideways-only event that carries shift is read on its X axis** (`isShiftedWheel`, `wheelTravel`): with a mouse's signature it is the wheel itself and ZOOMS — so shift + wheel is not a sideways pan for a mouse; a trackpad swipe with shift down stays a swipe. `createWheelClassifier` adds the memory: strong evidence names the device at once, a weak reading keeps the device of the last 500 ms (`WHEEL_DEVICE_HOLD_MS`), and with nothing scrolling it is a trackpad's. Rejected: a "whole lines lean toward a wheel" rule, built on a reading of the sources (acceleration in tenths of a line) that the measurements contradicted — a wheel never lands on 40 px; "odd pixels = trackpad" as strong evidence; `two-axes` alone as the trackpad test.

**Where it runs** — `hooks/useWheelNavigation.ts`, ONE native non-passive listener, called from `useViewportGestures`. use-gesture's wheel recogniser is gone (2026-12-29): it also received the pinch's ctrl + wheel events, which forced a `wheelMode` ref and lazily opened interactions, and it read the deltas before the mode. The listener skips `isPinchWheelEvent` (use-gesture's pinch still claims those through `pinchOnWheel`, keyed on `PINCH_WHEEL_MODIFIER`, and returns before touching a plain event), classifies every event (`event.timeStamp`, so a delayed event keeps its real time), opens the interaction on the first one, calls `onInteractionStart` again if strong evidence changes the mode mid-scroll, and closes it 140 ms after the last (`WHEEL_SETTLE_MS`). It re-binds on every render on purpose (the container mounts with `disable`); locking closes a scroll in progress. Zoom is still `exp( -travel * 0.01 )` per pixel — ×e for a 100 px notch, ×1.04 for a slow macOS one; lines are 40 px, pages 800. Pan follows natural scrolling (`x - deltaX`, `y - deltaY`).

**When a device is misjudged**: `window.__wheelTrace()` gives the last 512 events with what each was taken for (deltas, legacy deltas, `shiftKey`, `device`, `reason`, `from`: evidence / held / lean). Read it — in the Browser pane an agent reads it directly — then adjust `readWheelEvidence`, never the listener. It does NOT see ctrl + wheel events (the pinch's), nor anything that never reaches the container.

**OPEN, the MX Master (2026-12-29).** His report: with that mouse the first zoom works, and after "a pan" every notch scrolls the sketch instead. One trace showed 105 sideways-only events after his pan (shift not recorded then — hence the shifted-wheel rule); the next, with shift recorded, showed 27 vertical events ALL read as a mouse and all zooming, while he still saw the sketch scroll. So the notches that scroll are not the ones in the trace: either they never reach the listener, or they come as something it skips (ctrl reported → the pinch). Not established: how he pans (drag, shift + wheel, trackpad), and whether the page was reloaded between. Next step: a raw log at window level, capture phase, of every wheel / key / pointer event with its modifiers and target, kept across a reload. Do not add a heuristic before that log.

Still unverified on hardware: a macOS wheel in Safari, a Windows precision touchpad (if its legacy delta is not −3 × pixels it zooms), a mouse whose driver emits smooth pixel scrolling (a trackpad to every browser — that would need a setting).

Guarded by `utils/__tests__/wheelInput.test.ts` (the measured shapes, the hold, the trace, the read order) and `hooks/__tests__/useViewportGestures.test.tsx` (jsdom: `wheelDeltaX` / `wheelDeltaY` and `timeStamp` are defined on the event; the pinch handler stores its memo on its first event, so a wheel-pinch test needs two). In a browser, synthetic `WheelEvent`s with the legacy deltas defined on them reach the listener and reproduce any trace.

## There is no pluggable "layout mode" — never re-add one without checking here first (2026-09-01)

`src/sketches/p5/utils/slides/layouts/` used to hold a `_layouts` registry (`auto`, `free`, `full`, `strip`, `split`, `grid2x2`, `polaroid`) meant to be selected per-slide via a `source?.layout` field — but that selector was always commented out in `slides/index.js`, no `layout` field ever existed in `SlideSchema`/`OptionsSchema`, and no UI ever offered a mode picker. Only `free` (i.e. `freeLayout`) ever ran; the other six implementations (`autoLayout` + five `image*Layout.js` files) were unreachable from day one. Removed as dead scaffolding: `freeLayout`'s per-item dispatch loop (the `switch` over content-item types, bracketed by `beginItemBounds`/`endItemBounds`) now lives directly in `slides.render()` in `slides/index.js` — there is no separate "layout" file or concept left, just the one content-render loop. If a future need for multiple slide layouts shows up, design it against real requirements rather than resurrecting this registry; it was cut, not paused.

## An item is draggable only when three things line up (2026-08-31)

`contentDrag.js` owns raw capture-phase pointer events on `window` and hit-tests every press before the viewport's pan recogniser sees it. For a content item to be grabbable, all three must hold:

1. its `type` is in `DRAGGABLE_TYPES`;
2. its anchor is resolved the way its renderer resolves it — `positionDefaults( type )` must mirror the schema's own `position` default, and a type whose renderer offsets the anchor by the item's margins must be in `MARGIN_ANCHORED_TYPES` (`text`, `title`: `string.write` draws them at `(margin + position) * size`);
3. its renderer reports the rectangle it actually drew, through `reportItemBounds` inside `slides.render()`'s (`slides/index.js`) `begin/endItemBounds` bracket.

Miss (1) and the item is inert — that is what kept `title` un-draggable for its whole life even though its renderer already reported bounds. Miss (3) and it falls back to a 44-screen-px disc at its anchor, which is fine for `visual` (nothing measurable to report) and is deliberately kept for every type, because it is also what lets you move an item the current frame does not draw — a `title` outside its `displayFrom..displayTo` window would otherwise be repositionable during only 20% of the loop.

**Adding a positioned content type means editing all three places, not just the schema.** A drag test in `slides/__tests__/contentDrag.test.ts` (mock the bounds, press, move, release, assert the persisted position) is the cheap guard.

## Rect-mode text must report its GLYPHS, never its layout box (2026-08-31)

`string.write` lays text out inside a rectangle that is the whole canvas minus the item's margins, and aligns the glyphs *inside* it. Reporting that box as the grab surface hands the item a near-full-canvas rectangle that swallows every press meant for another item or for the viewport pan — the second reason `title` was not usable even after being listed. Both text-shaped items (`text`, `title`) resolve their rectangle through `common/textItemBounds.js`; a multi-line string measures as one over-wide, one-line-tall run through `font.textBounds`, so that helper takes a per-line `measureLine` and stacks the lines (the default title is the sketch name broken on hyphens — always multi-line).

## The affordance says two different things (2026-08-31)

The outline is **what a press picks up** (the drawn rectangle, or the pick-up disc when nothing was reported). The anchor marker — crosshair in a ring, plus a leader line when it falls outside the rectangle — is **what the inspector's `position` numbers mean**. They are usually far apart: a fresh text item at `position.x = 0` draws mid-canvas with its anchor on the left edge. Both are drawn on hover, not only while dragging; that is the point (asked for by the maintainer, 2026-08-31). Marker geometry is sized in **screen** pixels via `getCanvasDisplayScale()`, like the pick-up radius — a fixed canvas-pixel size collapses to a few pixels on a phone.

## What is deliberately not draggable

- `background` — fills the canvas, has no position.
- `meta` — four corner labels, each pinned to its corner by design; the schema carries no per-corner position, and giving it one would turn a "corner metadata overlay" into four loose texts.
- HUD `crosshairs` (placed by its data source) and `boundingBox` (a region rect); the five offset-anchored widgets are each their own grab target.
- Any item hidden by its layer's eye (`enabled: false`), whatever its type (`studio-ui.md`, « Every layer has its eye »).
- A `breakdown` with `placement: "roaming"` — it ignores `item.position` entirely, so it is excluded *before* the hit-test, or the anchor-disc fallback would grab it at a position it never uses.

## A right-click on an item can open a canvas menu (2026-10-10)

`contentDrag.js` also listens to `contextmenu` (window, capture): when the hit item's type is in `ITEM_MENU_TYPES` (today only `hud-vector3d`), it prevents the browser menu, emits the usual select event and `studio:content-item-menu` (`CONTENT_ITEM_MENU_EVENT`, duplicated literal) with scope, index, type and client coordinates; `CanvasItemMenu` (mounted in `SketchOptions`, inside the form) answers it with `FieldContextMenu` and writes through `setValue`, so the edit reaches the sketch, the inspector and undo like a field edit. Anything else — another item type, empty canvas — keeps the browser's menu. Left press stays the drag; the menu is right-click only by the maintainer's choice. Adding a menu to another type: one entry in `ITEM_MENU_TYPES` plus a branch in `CanvasItemMenu`. Offset targets now carry `type` for this.
