# The recap sketch

Read when you touch `src/sketches/p5/sketches/recap/`, `src/lib/recap/`, or build an end-of-month / end-of-year post from the catalogue. The Plan's own recap REEL (a `sequence` of live sketches on `empty-sketch`) is another thing: `publishing.md`, «Series and Recap are REELS».

## A recap is a sketch that draws the catalogue (2026-12-08)

**His ask**: the template sketch for the 31 December recap, after lab 11 drew eight formats (hub https://claude.ai/artifact/Dfh8jfTrHdJ9TGcRsPundY, formats https://claude.ai/artifact/TNNqt29FYRmhKTsvGdsoQo). It is also the «grille mois par mois» asked at lab 7 and never built. **Decision**: one p5 sketch, `recap-v1-year`, with a `view` select — `wall` (every sketch in the order it came), `months` (one a month), `numbers` (four counts) — rather than three sketches: a slide carries its own `view`, so three slides of ONE document export as a carousel, and a still or a video comes out of the ordinary Export. A select and not a `conditional-group`: the views share every other field. Tiles are the catalogue's THUMBNAILS (`thumbnail.webp`, the `-2x` file when a tile is wider than 200 px), never live sketch layers — 158 layers would not run, and the reel already covers «the sketches moving». Built of lab 11's eight: 1 (wall), 2 (one a month), 3 (numbers). Not built: strata (needs git activity per week, which the catalogue does not hold), the month sheet, the week journal, «what I left behind», a series strip.

**The model is pure** (`src/lib/recap/recap.ts`, spec beside it): `buildRecap( catalogue, { year, scope, favoritesOnly, exclude } )` → the sketches oldest first (a day's by series, version, name), twelve month picks (a favourite of the month, else its last sketch, else null — an empty month stays empty), counts. It imports the timeline's `ARRIVAL_MIN`, `seriesOf` and `parseName`: **one rule for what an arrival day is**, in both places. Hidden-from-gallery sketches, a sketch without a thumbnail and the recap itself are never shown.

## «Made» is the default, because the picture is published (2026-12-08)

`scope: "made"` leaves arrival days out (2025-04-25, 2026-05-26, 2026-05-27 today): 2026 reads **158 sketches, 38 series, 31 started, 70 in June**, where `dated` would say 296 — a migration posted as a year of work. `dated` and `all` («everything up to that year», 340) exist because they are true under their own caption («so far»); the choice is his, the default is the claim that holds. The numbers are the catalogue's only: no commit count, no «days I showed up», no post figure — those need git or Postiz and are not in a browser.

## Traps

- **A still must be asked for**: the default `motion: "build"` is a loop (arrive over 0.6, hold, clear over the last 0.08), so a frame taken at a random moment is a half-built wall — which is exactly what `/api/dev/thumbnails/generate` captured. `motion: "still"` draws everything on every frame. The committed thumbnail was written from a still frame of the wall, not by the route: regenerating it through the route brings the half-built one back.
- **The loop closes on the title**: the title stays at full ink through the whole loop; the counting caption («N sketches», the month ticker) fades in over the first 3 % and out with the sheet, because its text differs at the two ends. Measured on the generated preview: first and last frame differ by 0.001 / 255 on average. A first build faded the title with the sheet and the loop jumped.
- **Thumbnails load lazily, from `draw`**, through `loadImageAsset` — which opens a loading step, so a deterministic capture waits for them (twelve frames through `bench-sketch.mjs` came out complete with no explicit wait). A tile whose image is not decoded yet is a faint rectangle.
- **`year` defaults to 2026 and is a slider**: an `options.ts` cannot ask the clock or the catalogue for «this year» without reaching runtime code (`sketches.md`). Next year is a slider move or a `-v2`.
- The sketch is `hiddenFromHome` but listed in the gallery, so the Plan's «new» pillar will propose it like any sketch made in the last 120 days. Pass it over («Another») or pin it on the 31st.

## Verified, and not (2026-12-08)

Headless, SwiftShader, dev server, `scripts/bench-sketch.mjs` at 1080 × 1350 and 1080 × 1920: the three views as stills read as intended (158 tiles in 14 columns; nine months filled, February, March and December outlined; 158 / 38 / 31 / 70), the build's first twelve frames show tiles landing and the numbers counting, 8–18 ms a frame. `npm run check` and `npm run build` green. **Not done**: an export through the Export dialog, a three-slide carousel, a look on his GPU or his phone, the build watched in motion at full length (only the 180-frame preview was sampled). The wall's last row is left-aligned and the sheet keeps the space a fitted column count leaves at the bottom (about a tile's height at 4:5) — his to judge.
