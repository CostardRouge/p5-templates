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
- **The palettes' cover plays** (2026-12-28, his ask), so it goes out as a video by itself; the covers of steps and slider and the grid that closes the palettes are held. Five looks a frame: 46 fps on the M1 Max on the knot, not measured on a phone.
- « Custom » is left out of the palettes unless it is the one on: it holds stops set by hand, not a look.
- A recap plays a sketch live on its slide only when its tags say it is drawn whole on each frame (`raymarched`, `mesh`, `shader`) and needs nobody. The others show their thumbnail (720 × 900, so softer): a sketch that builds itself up is black on frame 0, the frame a still takes. Seen on three slides of the year's recap.
- 18 sketches at most after a recap's cover (Instagram takes 20 slides): the starred, then the newest. The cover still counts them all.

## The first slide of a step by step (2026-12-29)

**His ask**: a first slide that shows the result and makes one want to swipe. He voted on a page where every opening played (https://claude.ai/artifact/CLaykKQhDcsURdKNofUtLR, private): curtain and boxes got no vote and are not built. **His defaults are only defaults** — the result first, a band that follows the steps, 6 s — « everything must stay changeable after the fact », with existing settings wherever there is one.

- **`src/lib/carousel/openings.ts`** writes the cover's layers: a `sequence` (rush and nine transitions), a `frames` layer (window, strips, grid), sketch layers (thumbs, split), the slide's own montage (grow), or nothing (result). Only the steps kind, and only when the cover has a title. `rush` is the default; `grow` when the sketch cannot be a layer of itself.
- **« Words that follow » was voted as an opening and is a band setting** (`band.md`), so it goes with every opening that plays the steps.
- **The reel is `[ result, start, step 1 … ]`, cyclic, with `opensOn`**: the last step IS the result, so there is no scene twice. `opensOn` turns the whole loop (`transitions.md`). The scene that opens the loop has no words, which is how the band says the cover's title there; changing « First image » later does not move those empty words.
- **Changed afterwards where the thing lives**: the duration is the slide's own, the first image and the transition are on the sequence, the words on the band. Nothing remembers which opening was picked; another opening means making the carousel again.
- **A cover's scenes carry a COPY of the settings**: a later edit of a step's slide does not reach the cover, except with `grow`, which reads the slides. Layers carry no interaction binding either.
- The page's sketch still draws under a sequence, so such a cover costs one more run a frame.

**Verified** 2026-12-29, headless Chrome on Metal, dev server, `iridescent-v6-peaks-knot`: the seventeen openings built through the dialog and looked at over six moments, four of them opening on the start; then on a built cover, transition, first image, band words and duration changed in the inspector. **Not done**: a phone, an export through the Export dialog, whether Instagram takes the first frame as the grid's picture.

## The last slide (2026-12-27)

**His ask**: a first build closed every carousel on one still wall of thumbnails, where he had chosen, on a page of seven endings (https://claude.ai/artifact/WR4pDLcvkncrv6wwaMAXCC, then the charter https://claude.ai/artifact/Xm6yEUAKwPf2zFaCEPQoag), all seven as settings, the travelling wall by default and a QR code he can put over any of them. « It is not at all what I wanted »: build the maximum, and let him compose.

**Two picks, not seven booleans**: `ending` (`ENDINGS`: wall, grid, signature, thumbnail, replay, next, code) and `qr` (`QR_PLACES`: none, top, center, four corners). `end: false` still means no last slide. An unknown value is refused, never read as the default. The dialog greys out an ending by ASKING the builder, so its list and its button cannot disagree.

**Still an ordinary document**: each ending is layers he could add by hand — the recap sketch as a `sketch` layer (wall, grid, two others), a `frames` layer in the new `inset` layout (signature, thumbnail, replay, and the soft ground under grid, next and code), a `qrcode`, then the band. Nothing new at run time knows it is an ending.

- **Wall and grid are the recap sketch moving** (`recap.md`), so a still export takes their first frame, which is whole.
- **Replay goes through the looks the slides wore**, each once, cut from one to the next (the charter allows cut and wipe, no push). A carousel whose slides wear no look (contact sheet, panorama) has nothing to replay and is refused.
- **« Two other sketches » can be changed after the fact**: the layer's Sketches list holds them (`picks`, `recap.md`). A code placed at the top or in the middle lies over them: not solved.
- **« Two other sketches » are of two other families** than the piece's, the starred first, then the newest. The band NAMES them and drops the author and the address: a title and a long label overlap, the band shrinks its title only.
- **The code says nothing under itself** (`showUrl: false`): the band carries the host, and the code's path is the live page's, so it opens the sketch being shown. Alone it is half the short side and stands lower so it clears the edge; over something it is 36 %, 28 % in a corner.
- **A code in a corner sends the window to the opposite one**: that is the diagonal he asked for (piece and code stacked).
- **A band at the head turns every place over** (`y → 1 − y`): « top » always means the side away from the band.
- A sketch that cannot be a layer of itself (`canRepeat` false) keeps the endings that do not need it: no soft ground, and « small on its blur » and « replay » refused.

**His default (2026-12-28, his words: « Vignette + QR en diagonale »)**: `thumbnail` with the code at `bottom-right`, the window going to the opposite corner. `defaultPicks` falls back to the wall with no code for a recap (the sheet small on itself says nothing) and for a sketch that cannot be drawn twice, which the thumbnail refuses. Before that he had answered « the middle of the wall », then « at the top »: both superseded. « code » alone still stands at the top. Which corner was not said; low right keeps the piece first in reading order.

**Verified** 2026-12-27, headless Chrome on Metal, dev server, 1080 × 1350, each built through the dialog on `iridescent-v6-peaks-knot` and its last slide looked at: the seven endings, the code at the top and in the middle of the wall, in a corner beside the window, alone; the wall seen at two moments (it travels), the grid at three (full, full, filling), replay on steps and on palettes (it changes look, the blur follows); « replay » greyed out for a contact sheet. **Not done**: a phone, an export of a moving last slide as a video, whether Instagram through Postiz takes a video as a carousel's last slide, a recap carousel's ending, a band at the head looked at (tested only).

## The dialog (2026-12-27)

**His words**: in Step by step « everything is mixed up », a pill's outline is cut at the top, Palette switch should show the colours as the controls do, and a look at the slides before making them would help, on a click and never by itself.

- **Ticks stand under the group the inspector shows them in** (`CarouselStep.group`, the top-level field's own label), group name on the left, in the form's order. The numbers still count across groups: they are the order of the slides.
- **A palette is ticked by its swatch**: `CarouselPalette.options[].look` carries stops, hardness and paper, the hand-made one read from where the picker's `custom` paths point. Drawn by `LookSwatch`, moved out of the picker for that. A `select` of palette names has no look and stays a name.
- **The last slide and the QR code's place are picked by their drawing** (2026-12-28, `CarouselEndingPicker.tsx`): eight small slides and seven places, the full name of the chosen one beside the label, an ending the builder refuses greyed out as before. A list of seven names said nothing of what each looks like.
- **A list that scrolls needs room for a focus ring** (`-m-1 p-1`): the ring is drawn outside its button and the scrolling box cut it on the first row and the first column.
- **`picks` is memoised.** `defaultPicks()` made a new object at every render, so the carousel was built again each time; anything keyed on the built document (the preview) saw a new one at every render.
- **Preview draws the slides through the ENGINE alone** (`src/lib/carousel/preview.ts`), as an export pushes a size: React's sync is suspended, the parsed document goes to the store under an origin of its own (`PREVIEW_ORIGIN`), each slide is shown, drawn, settled (`settleLayers`) and read at 240 px, then the store is put back. Nothing reaches the form, the undo stack, the draft or the gallery. Checked: store identical after a run, after Stop, after closing mid-run, and after a real build undone.
- **The studio takes over every store write that is not its own `react`** (`SketchContextProvider`, `SketchOptions`): under `export`, the preview's slides did enter the form for as long as they were drawn, and the filmstrip answered by switching to slide 0 in the middle of it. The canvas it had just emptied was the first picture: black from the second preview on, the first one being saved by its layers still loading (2026-12-28). An override that must stay the engine's needs an origin those two skip.
- **`settleLayers( draw )` only draws AGAIN**: the first draw is the caller's. Without it every other slide was read black, the canvas a slide switch had just emptied.
- **The document is parsed first** (`parseImportedOptions`): the builder leaves a layer's defaults to the schema, and a band without its height draws nothing. Every band was missing from the first preview.
- **Pictures are kept per carousel for as long as the dialog is open** (2026-12-28, his ask: another kind lost them), in the component's state and nowhere else, keyed by the built document itself: another kind or pick hides them, coming back shows them, and a pick that changes no slide loses nothing. A run cut short keeps the slides it has.
- **`place`: every band at the bottom or the top** (2026-12-28, his ask: he was moving them one by one). It starts from the document's own band, so `defaultPicks` reads the document; in the dialog it is ONE choice for all kinds, a taste and not a kind's setting.
- About 2 s for seven slides of `iridescent-v6-peaks-knot`. Stop works between two slides, not inside one. **Not measured**: a heavy sketch, a phone, the dialog on a small screen.

## A contact sheet and its band (2026-12-27)

**His words**: the band hides part of the sheet. He drove three ways on a page (https://claude.ai/artifact/HWMF1z5P8PTg3TBn9HRpyJ) and chose: ONE setting of three values, **full cells beside the band by default, and there a flat band** — glass over a sheet that stops at it has only a blur of a blur to show, which he found wrong; he tried tinted and flat, flat fits.

- **`area` on the `frames` layer, a grid only** (`FRAMES_AREAS`: `under`, `fill`, `whole`; default `fill`). Strips, one frame and inset stay under: a band over them hides the foot of a picture, not a row of cells. A sheet saved before the setting existed now stands beside its band.
- **Nothing is typed twice**: the zone is read from the band the slide really shows (`slides.bandStrip()`: the slide's own, else the shared one, by `render`'s rule; `bandStrip()` in `band/layout.js` gives the resting strip, phone-tall doubling included). Move the band, change its height, and the sheet follows. A band leaving under 20 % of the canvas: the sheet stays under.
- **`fill`** cuts each cell to what is left and shows the middle of its frame. **`whole`** keeps the canvas' shape, cells as large as they fit, the grid centred — also without a band, for a grid of unequal columns and rows.
- **What the cells leave is the sheet's own soft copy**, stretched over the canvas, then the cells over it. So the layer is still one opaque picture over the whole page (the page is not drawn under it — `picture.md`; `opaque` is true by construction, not looked at), and a band that reads the picture reads the sheet's colours. With `keep`, the other cells are soft where they stand, not stretched with the ground.
- **A sheet over the whole canvas lands on the same pixels as before** (`column / columns`, to the last bit — tested): `x` is not written as `left + column * w`, whose rounding moves a cell edge by a pixel on some sizes.
- **The band goes flat in the BUILDER, not at run time**: a style is what the band's values amount to (`band.md`), so a band that painted itself flat beside a sheet would make its panel lie. `buildCarousel` writes `fill: "flat"` on the bands of the slides whose grid stands beside (the sheet's two, and the grid that closes the palettes, which gets a band of its own for that). A grid added by hand keeps the band it has.
- **Flat is the picture's main colour** (`color: -1`), read per slide: on `iridescent-v6-peaks-knot` the sheet's band is blue and the kept-frame slide's is grey-lavender, the picture being mostly blur there. The page he judged on showed near-white / near-black instead. Whether two slides of one carousel should share a colour is his to say.
- The dialog's pick is « Sheet and band »; the layer's is « With the band ». `carousel.build` takes `area`, an unknown value is refused.

**Verified** 2026-12-27, headless Chrome on Metal, dev server, 1080 × 1350, built through the dialog on `iridescent-v6-peaks-knot` and looked at: full cells 5 × 5, whole frames 5 × 5 and 3 × 5, under (the band stays clear), a band moved to the top with 4 × 6, the kept-frame slide in each. **Not done**: a phone-tall canvas looked at (tested only), a phone, an export, the layer's own setting clicked in the inspector.

## The `frames` layer

The page's own sketch, several times: a grid of moments, looks side by side, or one held frame seen closer. **One nested run draws every cell in turn** onto a 2D sheet: one run per cell would ask for 25 GL contexts and a page gets sixteen. Live, a sheet fills in at 12 ms a frame so a slide never freezes; a capture draws it whole. A sketch that draws asynchronously cannot be a layer, so it has no sheet, no panorama and no cover.

A panorama is `single` with `zoom` = the number of panels: 4 at most, since the render is capped at 4096 px on its long side.

`inset` (2026-12-27) is the frame ONCE: softened over the whole canvas by the same blur a kept cell gets (`drawAround`), then set whole in a window that keeps the canvas' shape (`windowOf`; `window` 0 = the blur alone). Playing with `looks`, the look is a function of the page's phase (`cellsOf( item, now )`), each for an equal share of the loop: it is the only layout whose cells depend on time.

## A capture waits for what is missing (`pendingLayers.ts`)

**Found while building this**: a sketch layer is imported and set up some frames after its slide shows. Live, that is a blink; an export read the first frame and kept the hole. Now whatever is not ready says `notePendingLayer()`, and `settleLayers( draw )` draws the frame again until nobody does (20 s at most). It costs nothing when all is there.

- The layers are drawn one **microtask** after `redraw()` returns, so the question is asked after `await Promise.resolve()`.
- It waits on a **timer**, never `scheduler.yield()`: that one resumes before other tasks, so the image being waited for never got its turn and every slide took the full 20 s.
- **A frozen layer is drawn once and kept**: it is kept only if `pendingNotes()` did not move during its draw. Without that, a wall of thumbnails stayed black for good.
- A sketch that loads images from `draw()` must call `notePendingLayer()` while one is missing if it is to be used as a layer. `recap-v2-slices` does, `recap-v1-year` does not.

## Verified, and not

2026-12-26, headless Chrome with the GPU, dev server, 1080 × 1350: the five kinds built through the dialog on `iridescent-v6-peaks-knot`, the three recaps on `recap-v2-slices`, every slide looked at; 60–520 ms a slide. **Not done**: a phone, a run through the Export dialog, a Reel out of a carousel, the dialog on a small screen, the agent command in a real tab.
