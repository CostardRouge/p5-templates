# The recap sketch

Read when you touch `src/sketches/p5/sketches/recap/`, `src/lib/recap/`, or build an end-of-month / end-of-year post from the catalogue. The Plan's own recap REEL (a `sequence` of live sketches on `empty-sketch`) is another thing: `publishing.md`, «Series and Recap are REELS».

## A recap is a sketch that draws the catalogue (2026-12-08)

**His ask**: the template sketch for the 31 December recap, after lab 11 drew eight formats (hub https://claude.ai/artifact/Dfh8jfTrHdJ9TGcRsPundY, formats https://claude.ai/artifact/TNNqt29FYRmhKTsvGdsoQo). It is also the «grille mois par mois» asked at lab 7 and never built. **Decision**: one p5 sketch, `recap-v1-year`, with a `view` select — `wall` (every sketch in the order it came), `months` (one a month), `numbers` (four counts) — rather than three sketches: a slide carries its own `view`, so three slides of ONE document export as a carousel, and a still or a video comes out of the ordinary Export. A select and not a `conditional-group`: the views share every other field. Tiles are the catalogue's THUMBNAILS (`thumbnail.webp`, the `-2x` file when a tile is wider than 200 px), never live sketch layers — 158 layers would not run, and the reel already covers «the sketches moving». Built of lab 11's eight: 1 (wall), 2 (one a month), 3 (numbers), 8 (a series), plus the series views below. Not built: strata of git activity per week (the catalogue does not hold it; `recap-v5-strata` is another thing), the month sheet, the week journal, «what I left behind».

**The model is pure** (`src/lib/recap/recap.ts`, spec beside it): `buildRecap( catalogue, { year, scope, favoritesOnly, exclude } )` → the sketches oldest first (a day's by series, version, name), twelve month picks (a favourite of the month, else its last sketch, else null — an empty month stays empty), counts. It imports the timeline's `ARRIVAL_MIN`, `seriesOf` and `parseName`: **one rule for what an arrival day is**, in both places. Hidden-from-gallery sketches, a sketch without a thumbnail and the recap itself are never shown.

## v2: the catalogue cut in slices (2026-12-26)

He did not take v1's recap for his feed and chose three directions from new drawings (https://claude.ai/artifact/Y82Z9zfn4D7Ecw1Wbxd7w8): **a family side by side** (each sketch keeps its place in the frame and shows one slice), **a month in bands**, **a year where a sketch is one line of its own colours**, dark to light. `recap-v2-slices` draws them, plus `wall` (the latest sketches, every other row moved by half a tile: the end slide of his carousels) and `one`. A new sketch and not views of v1: it draws **no word**, the band does. `recapSlices` in the pure model picks the sketches and gives the title and the count. `still` is its default, since it is made for images; `build` slides the parts in and out.

Sketches of the `recap` category are left out of every recap now, v1 included. How a recap becomes slides: `carousel.md`.

## v3 to v6: the year in color as four shapes (2026-12-26)

**His ask**: six directions for «l'année en couleur» were drawn live (https://claude.ai/artifact/FsvMByuZygWeqchfgdB8EG); he chose four — lines, tree rings, strata, braid — as **distinct sketches** with interesting, original parameters. Not asked for: the dial and the weave. v2's `year` view stays as it was (pixel-identical after its colour reading moved to `_thumbnails.js`).

**One year, four shapes**: a sketch is a THREAD, a stretch of 0..1 with its colours. `_layout.js` (pure) orders, weighs, grows and deals the threads and packs them as bytes; `_threads.js` holds the GLSL that finds the thread at a place and lights it; `_form.ts` holds the shared form. A shape is only `vec4 scene( vec2 p )`. A fifth shape writes that function and its own two or three form groups, nothing else.

- **`findThread` starts from a 1024-cell index**, then walks: a wide weight next to very thin ones is the case that breaks it (`threads.test.ts` holds the walk under 48).
- **The normal is taken once per pixel** (`wayAt`, read as `gWay`), not per sample: a finite difference per sample cost several times more for the same picture.
- **Gradient noise, not value noise** (`wander`): value noise flattens every hill on the same grid lines, and stacked lines show it as vertical seams.
- **Strata's heights are baked on the CPU** (`_land.js`) with a skyline that only rises going back, so a pixel finds its layer by halving. Walking the layers cost 156 ms at the defaults and 1.2 s with sharp ridges; it is 17 ms now in both. Going back is monotone only because the skyline keeps the running minimum: do not hand it the raw tops.
- **Glass ribs and `scatter` break a line on purpose**; closed shapes (rings, wreath) force whole repeats of the colours or show a seam.
- **The word cuts and turns the lines by default** and does not lift them: lifted, a word is only read when the lines are straight and one colour each. `/` starts a new line, which is how «20/26» fills a 4:5.
- The colours are read from the thumbnails: a grey thumbnail gives a grey thread, which `colors.vivid` lifts.

Measured 2026-12-26 on his M1 Max, 1080 × 1350, headless Chrome on Metal: 8 to 20 ms a frame, loops closing (frame 0 against the end under 0.0002 mean difference), `grow` mode and 9:16, 16:9 and a light background looked at. **Not done**: a phone, Safari, an export through the Export dialog; the defaults are an agent's, not yet tuned by him.

## Series are four more views, steered by three text fields (2026-12-10)

**His ask**: «commence par les vues par série», after the composer (https://claude.ai/artifact/6q33eEUhmSA53fKe6DHgo5) let him pick series, their order, a cover each and the images of each carousel. **Built**: `series-grid` (a cover per series), `series-cover` (ONE series, its cover over the whole sheet, its name, count and months, `n / N`), `series-strip` (one series, every sketch with `v3 · letter orbit` under it), `lineage` (its ancestors, itself, up to three children). **A carousel is slides, not a view**: each slide of one document carries `view: series-cover` and its own `series.index`, so «a carousel of the series» is N slides and «a series' carousel» is `series-strip` or one `series-cover` per sketch — nothing in the sketch knows it is a carousel.

**His choices travel as text** (`series.list`: names in order, comma-separated; `series.covers`: `series=sketch, …`; `series.focus` or `series.index`, 0 = the newest): a text field is what a form, a slide and an agent's `sketch.set` can all write, and the composer's copied summary maps onto it line for line. `recapSeries` SKIPS a name the recap does not hold rather than drawing an empty tile — so under the default `made` scope a series that only arrived by migration (`animated-text-points`) silently drops out of a list: switch the scope to `dated` to show it. An unknown cover falls back to the rule (the series' last favourite, else its last sketch). `series.min` (2) keeps one-sketch series out of the DEFAULT list only. Not built: choosing which sketches of a series show in `series-strip` (it shows them all) — the composer's per-series picks have nowhere to go yet.

**Lineage is the timeline's rule, re-stated, not imported**: `seriesLineage` takes `LINEAGE` as an argument and repeats `parentOf`'s prefix rule, because `buildTimeline` keeps `parentOf` private; it drops that function's «older than» test, so a child series dated before its parent would still be read as its child. If the rule changes in `timeline.ts`, change it here. Ancestors are looked up in the WHOLE catalogue (`scope: all`), since the parent of a series made this year was usually made before it.

## «Made» is the default, because the picture is published (2026-12-08)

`scope: "made"` leaves arrival days out (2025-04-25, 2026-05-26, 2026-05-27 today): 2026 reads **158 sketches, 38 series, 31 started, 70 in June**, where `dated` would say 296 — a migration posted as a year of work. `dated` and `all` («everything up to that year», 340) exist because they are true under their own caption («so far»); the choice is his, the default is the claim that holds. The numbers are the catalogue's only: no commit count, no «days I showed up», no post figure — those need git or Postiz and are not in a browser.

## Traps

- **A still must be asked for**: the default `motion: "build"` is a loop (arrive over 0.6, hold, clear over the last 0.08), so a frame taken at a random moment is a half-built wall — which is exactly what `/api/dev/thumbnails/generate` captured. `motion: "still"` draws everything on every frame. The committed thumbnail was written from a still frame of the wall, not by the route: regenerating it through the route brings the half-built one back.
- **The loop closes on the title**: the title stays at full ink through the whole loop; the counting caption («N sketches», the month ticker) fades in over the first 3 % and out with the sheet, because its text differs at the two ends. Measured on the generated preview: first and last frame differ by 0.001 / 255 on average. A first build faded the title with the sheet and the loop jumped.
- **Thumbnails load lazily, from `draw`**, through `loadImageAsset` — which opens a loading step, so a deterministic capture waits for them (twelve frames through `bench-sketch.mjs` came out complete with no explicit wait). A tile whose image is not decoded yet is a faint rectangle.
- **`year` defaults to 2026 and is a slider**: an `options.ts` cannot ask the clock or the catalogue for «this year» without reaching runtime code (`sketches.md`). Next year is a slider move or a `-v2`.
- The sketch is `hiddenFromHome` but listed in the gallery, so the Plan's «new» pillar will propose it like any sketch made in the last 120 days. Pass it over («Another») or pin it on the 31st.

## Verified, and not (2026-12-08)

(2026-12-10) the four series views as stills at 1080 × 1350 and 1080 × 1920: 29 series in a grid, Materials' cover with «29 / 29», Rings' ten sketches labelled v1 to v10, Materials ← Iridescent ← Peaks shaders ← Peaks; a hand list of six with one cover override drew five (the sixth is the migrated series above). A cover is the 720 × 900 thumbnail stretched over 1080 px: soft, his to judge against a live render. Headless, SwiftShader, dev server, `scripts/bench-sketch.mjs` at 1080 × 1350 and 1080 × 1920: the three views as stills read as intended (158 tiles in 14 columns; nine months filled, February, March and December outlined; 158 / 38 / 31 / 70), the build's first twelve frames show tiles landing and the numbers counting, 8–18 ms a frame. `npm run check` and `npm run build` green. **Not done**: an export through the Export dialog, a three-slide carousel, a look on his GPU or his phone, the build watched in motion at full length (only the 180-frame preview was sampled). The wall's last row is left-aligned and the sheet keeps the space a fitted column count leaves at the bottom (about a tile's height at 4:5) — his to judge.
