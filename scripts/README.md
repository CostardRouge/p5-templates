# Scripts Directory

This directory contains utility scripts for the project.

## Available Scripts

### `test-frame-capture.mjs`

Tests the server-side frame capture implementation and provides performance metrics.

**Usage:**
```bash
# Make sure the dev server is running first
npm run dev

# In another terminal, run the test
node scripts/test-frame-capture.mjs
```

**What it does:**
- Launches a headless browser with Playwright
- Loads a test sketch
- Captures frames using the server-side method
- Reports performance metrics (time, memory, disk usage)
- Estimates performance for longer videos
- Verifies frame count and naming

**Output:**
```
╔════════════════════════════════════════════════════════╗
║     Server-Side Frame Capture Test                    ║
╚════════════════════════════════════════════════════════╝

📸 Capturing 60 frames...
   Progress: 100%

╔════════════════════════════════════════════════════════╗
║     Test Results                                       ║
╚════════════════════════════════════════════════════════╝

📊 Performance Metrics:
   • Frames captured: 60/60
   • Total time: 2.45s
   • Time per frame: 40.83ms
   • Memory used: 12.5 MB
   • Total disk size: 3.2 MB
   • Avg frame size: 54.61 KB

🔍 Verification:
   ✅ All frames captured successfully
   • First frame: frame_00000.png
   • Last frame: frame_00059.png
   ✅ Frame naming correct

📈 Estimated Performance for Longer Videos:
   • 5s video (300 frames):
     - Time: ~12.25s
     - Memory: ~62.5 MB
     - Disk: ~16 MB
   • 10s video (600 frames):
     - Time: ~24.5s
     - Memory: ~125 MB
     - Disk: ~32 MB
   • 30s video (1800 frames):
     - Time: ~73.5s
     - Memory: ~375 MB
     - Disk: ~96 MB

╔════════════════════════════════════════════════════════╗
║     ✅ TEST PASSED                                     ║
╚════════════════════════════════════════════════════════╝
```

### `bench-sketch.mjs`

Times a sketch's frames headlessly, dumps them, and diffs two dumps — the tool for "is this shader change faster, and does it still draw the same picture".

**Usage:**
```bash
# Production server first: the numbers of `next dev` include HMR and React overhead
npm run build && npm start

# Time 24 deterministic frames (after 4 warm-up frames) and keep their pixels
node scripts/bench-sketch.mjs --sketch p5/sculpt/sculpt-v2-letter-relief \
  --size 540x675 --frames 24 \
  --options '{"interaction":{"mouse":{"enabled":false}}}' \
  --dump tmp/bench/v2-before

# ...change the shader, rebuild, restart, dump again, then compare pixel for pixel
node scripts/bench-sketch.mjs --diff tmp/bench/v2-before tmp/bench/v2-after
```

**What it does:**
- Opens the `/embed` route with the option delta in `#o=` and the canvas size in `#s=`
- Renders frames through the engine's headless-capture controller (`window.__sketchCapture`), so frame *k* is the same pixels in every build
- Reports min / median / mean ms per frame (the canvas read after each frame waits for the GPU) and the lit-pixel fraction
- `--dump` writes `frame_NNNN.png` + raw `.rgba` per frame; `--diff` reports differing pixels, the largest channel delta and the lit fraction per frame
- Fails (non-zero exit) on any console or page error — a GLSL compile failure only logs one, after which the canvas stays black — and on a run with no lit pixel

**Software GL vs a real GPU:** by default the browser runs SwiftShader, which prices texture fetches higher than a GPU does relative to arithmetic; its numbers are before/after ratios, not desktop frame times. `--gpu` times the machine's own GPU, in Playwright's full Chromium (`npx playwright install chromium`): the headless shell stays on SwiftShader on macOS whatever its flags. Headless Chromium parks the mouse at (0, 0), which the interaction layer reports as a real pointer: pass `interaction.mouse.enabled false` in `--options` for a sketch that reacts to the cursor.

### `bench-catalogue.mjs`

Compares two running builds over the whole catalogue, for a change that sits under every sketch (an engine, a shared helper, a dependency). `docs/p5-2-migration.md` is what it was written for.

```bash
# two production builds, each on its own port; the baseline usually lives in a second worktree
node scripts/bench-catalogue.mjs --mode pixels --a http://localhost:4101 --b http://localhost:4102 --out tmp/bench/pixels
node scripts/bench-catalogue.mjs --mode speed  --a http://localhost:4101 --b http://localhost:4102 --out tmp/bench/speed --only sculpt,rings --rounds 2
```

- `pixels` renders the first, middle and last frame of each loop on both builds and prints the mean difference per channel, next to the *noise* (A against itself): a sketch that differs from itself cannot convict B. PNGs of what differs are kept in `--out`. Several pages at once (`--workers`).
- `pixels --resize 700x500` starts B at another size and resizes it to the one A opened at, as an embed whose frame changes: both should end on the same picture, unless the sketch lays itself out once at setup.
- `speed` gives ms per deterministic frame (median, p95) and the live preview's frames per second and main-thread time, one page at a time, A and B in alternation. Run nothing else meanwhile, and measure an outlier again before believing it.
- Each result is a line of `<out>/results.jsonl`; a stopped run resumes where it was.

### `soak-sketches.mjs`

Does a running build hold over time? Heap after a forced collection, live WebGL contexts, canvases and listeners.

```bash
node scripts/soak-sketches.mjs --base http://localhost:4102 --mode mount --rounds 48    # from sketch to sketch in one tab
node scripts/soak-sketches.mjs --base http://localhost:4102 --mode run --seconds 90     # staying on each sketch
node scripts/soak-sketches.mjs --base http://localhost:4102 --mode slides --rounds 40   # switching slides of three sizes
```

A plateau after the first pass over the sketches is right; a line that climbs at every pass, or more than one context per open sketch, is a leak.

### `gen-icons.mjs`

Draws the raster favicons (`public/favicon-16.png`, `favicon-32.png`) and the opaque 180 × 180 `public/apple-touch-icon.png` from `public/assets/images/icon-512x512.png`, the one source of the mark (no SVG of it exists yet). Run it after changing the mark and commit the PNGs; `src/app/__tests__/icons.test.ts` checks the sizes and the alpha of what is committed, and `/debug/icons` (dev only) shows the same checks in a page.

```bash
node scripts/gen-icons.mjs
```

### `generate-vapid-keys.mjs`

Auto-generates VAPID keys for web push notifications if not already configured.

**Usage:**
```bash
# Generate keys and update .env file
npm run setup:notifications

# Or run directly
node scripts/generate-vapid-keys.mjs

# Or use the bash wrapper
./scripts/setup-notifications.sh
```

**What it does:**
- Checks if VAPID keys already exist in .env
- Generates new public/private key pair if needed
- Updates .env file with the new keys
- Provides keys for docker-compose.yml configuration

**For NAS/Docker deployment:**
The keys are auto-generated on first container startup if not provided. To persist keys across restarts, add them to your docker-compose.yml:

```yaml
environment:
  - NEXT_PUBLIC_VAPID_PUBLIC_KEY=your_public_key_here
  - VAPID_PRIVATE_KEY=your_private_key_here
```

Or mount a persistent .env file as a volume.

### `inject-sw-version.mjs`

Injects version information into the service worker.

### `dev-watch.mjs`

Improved development watch script that replaces `concurrently` for better terminal state management.

**Features:**
- Proper signal handling for graceful shutdown
- Terminal state restoration on exit (fixes "^[OA" issue)
- Prefixed output for each process
- Better error handling and cleanup

**Usage:**
```bash
# Use instead of the old concurrently-based watch command
npm run watch

# The old command is still available as:
npm run watch:legacy
```

**Why it fixes the terminal issue:**
The previous `concurrently` setup didn't properly restore terminal state when interrupted with Ctrl+C, leaving the terminal in raw mode. This script handles all signals properly and restores cooked mode before exit.

### `watch-sketches.mjs`

Watches sketch files for changes and regenerates, in one pass:

- `src/sketches/metadata.json` — the sketch catalogue used for routing/listing.
- `src/generated/sketchModuleRegistry.ts` — client+server map of `"<engine>:<sketchPath>" → () => import(".../index.js")` thunks.
- `src/generated/sketchOptionsRegistry.ts` — `server-only` map of `options.ts` / `options.json` loaders.

The registries exist so engines load a sketch through a **literal** dynamic
import (one code-split point per sketch) instead of a variable-path
`import("@/p5/sketches/${path}/index.js")`. A variable path forces the bundler
to build a context module over *every* sketch, which made the dev server
compile the whole catalogue (and balloon RAM) on each page. With the registry,
Turbopack compiles only the sketch you actually open.

All three outputs are committed (like `metadata.json`) and regenerated whenever
a sketch directory, an `index.*`, an `options.*`, or a visibility marker is
added/removed. Run a one-shot generation (no watcher, no `chokidar` needed)
with `NODE_ENV=production node scripts/watch-sketches.mjs`.

### `watch-gsap-templates.mjs`

Watches GSAP template files for changes and regenerates the template registry.

## Testing the Migration

To verify the server-side frame capture migration:

1. **Start the development server:**
   ```bash
   npm run dev
   ```

2. **Run the frame capture test:**
   ```bash
   node scripts/test-frame-capture.mjs
   ```

3. **Check the results:**
   - Verify all frames were captured
   - Check memory usage is low (~50MB for 300 frames)
   - Verify frame naming is correct
   - Inspect frames in `tmp/test-frames/`

4. **Test with a real recording:**
   ```bash
   # Create a test recording via API
   curl -X POST http://localhost:3000/api/recordings \
     -H "Content-Type: application/json" \
     -d '{
       "template": "basic-template",
       "options": {
         "animation": {
           "framerate": 60,
           "duration": 5
         }
       }
     }'
   ```

## Troubleshooting

### Test fails with "Canvas not found"

**Solution:** Make sure the dev server is running and the sketch loads correctly:
```bash
# Check if server is running
curl http://localhost:3000

# Check if sketch loads
open http://localhost:3000/sketches/basic-template?capturing
```

### Test fails with "ECONNREFUSED"

**Solution:** Start the dev server first:
```bash
npm run dev
```

### Frames are all identical

**Solution:** Verify the sketch uses time-based animation:
```javascript
// In p5.js sketch
function draw() {
  const t = time.elapsed; // Use time, not frameCount
  // ... animation based on t
}
```

### Out of disk space

**Solution:** Clean up test frames:
```bash
rm -rf tmp/test-frames
```

## Performance Benchmarks

Expected performance on modern hardware:

| Metric | Value |
|--------|-------|
| Time per frame | 30-50ms |
| Memory per frame | ~200KB |
| Disk per frame | ~50KB (PNG) |
| Max frames tested | 10,000+ |

### Comparison: Old vs New

| Metric | Old (Tar) | New (Server-Side) | Improvement |
|--------|-----------|-------------------|-------------|
| Memory (300 frames) | ~500MB | ~50MB | 90% less |
| Time (300 frames) | ~45s | ~30s | 33% faster |
| Max frames | ~1000 | Unlimited | No limit |

## Contributing

When adding new scripts:

1. Use `.mjs` extension for ES modules
2. Add shebang: `#!/usr/bin/env node`
3. Make executable: `chmod +x scripts/your-script.mjs`
4. Document in this README
5. Add error handling and helpful output
