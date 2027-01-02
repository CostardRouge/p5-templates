/**
 * Draws the README's pictures (.github/readme/) from the published studio and the gallery's own previews.
 *
 *   node scripts/readme-pictures.mjs [wall] [demo] [shots]
 *
 * Run by hand when the interface has changed, look at the result, commit the files. Everything is drawn when no
 * name is given. GitHub plays no video file of a repository inside a README, hence the animated WebPs.
 * Needs ffmpeg, cwebp and img2webp, and a Chromium: Playwright's own, or the one PW_CHROMIUM points to.
 * STUDIO_URL photographs another deployment.
 */
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { chromium } from "playwright";

const run = promisify(execFile);
const root = fileURLToPath(new URL("..", import.meta.url));
const previews = join(root, "public/assets/images/templates/p5");
const out = join(root, ".github/readme");
const studio = process.env.STUDIO_URL ?? "https://p5.steeve.website";
const bloom = "/sketches/p5/iridescent/iridescent-v5-spiral-bloom";

// Two rows of six, chosen so that neighbours differ in hue and in kind.
const WALL = [
  "iridescent-v9-knot-ride",
  "churros-v5-serpent",
  "materials-v5-ice",
  "recap-v4-tree-rings",
  "noise-strips-v1",
  "flowers-shaders-v2-pipes",
  "torsade-shaders-v2-rabbit-hole",
  "iridescent-v5-spiral-bloom",
  "neon-v1-graffiti",
  "materials-v4-sand",
  "materials-v6-lava",
  "recap-v6-braid",
];
const WALL_SPEED = 1.5; // the previews last 9 s: whole loops, in 6 s
const FPS = 12;
const WALL_FPS = 10;

async function animate(frames, target, quality, fps) {
  await run(
    "img2webp",
    [
      "-loop",
      "0",
      "-lossy",
      "-q",
      String(quality),
      "-m",
      "4",
      "-d",
      String(Math.round(1000 / fps)),
      ...frames,
      "-o",
      target,
    ],
    { maxBuffer: 1 << 26 },
  );
}

async function listFrames(pattern, count) {
  return Array.from({ length: count }, (_, i) => pattern.replace("%04d", String(i + 1).padStart(4, "0")));
}

async function wall(work) {
  const [w, h, gap] = [184, 230, 8];
  const tiles = WALL.map(
    (_, i) =>
      `[${i}:v]setpts=PTS/${WALL_SPEED},fps=${WALL_FPS},trim=duration=6,scale=${w}:${h}:flags=lanczos,setsar=1[t${i}]`,
  );
  const places = WALL.map((_, i) => `${(i % 6) * (w + gap)}_${Math.floor(i / 6) * (h + gap)}`);
  const inputs = WALL.flatMap((name) => ["-i", join(previews, name, "preview-md.webm")]);
  const graph = `${tiles.join(";")};${WALL.map((_, i) => `[t${i}]`).join("")}xstack=inputs=12:layout=${places.join("|")}:fill=black`;
  const pattern = join(work, "wall-%04d.png");
  await run("ffmpeg", ["-v", "error", ...inputs, "-filter_complex", graph, "-frames:v", String(6 * WALL_FPS), pattern]);
  await animate(await listFrames(pattern, 6 * WALL_FPS), join(out, "wall.webp"), 48, WALL_FPS);
}

async function openStudio(browser, path, scale, viewport = { width: 1280, height: 800 }) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: scale,
    colorScheme: "dark",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  // The studio's own audience measurement must not count this visit.
  await page.route(/insight\.steevepommier\.com/, (route) => route.abort());
  // « Randomize » draws the same values at every retake.
  await page.addInitScript(() => {
    let seed = 7;
    Math.random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
  });
  await page.goto(studio + path);
  return page;
}

async function openBloom(browser, scale) {
  const page = await openStudio(browser, bloom, scale);
  await page.getByText("Controls", { exact: true }).waitFor();
  await page.waitForTimeout(3500);
  return page;
}

const slider = (page, name) => page.getByRole("slider", { name });
const shuffle = (page, group) => page.getByText(group, { exact: true }).locator("xpath=following::button[1]");

async function demo(browser, work) {
  const page = await openBloom(browser, 1);
  // A headless page has no pointer: draw one that follows the mouse.
  await page.evaluate(() => {
    const dot = document.createElement("div");
    dot.style.cssText =
      "position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px;border-radius:50%;background:#fffc;border:2px solid #000;z-index:2147483647;pointer-events:none;transform:translate(640px,500px)";
    document.documentElement.append(dot);
    addEventListener("pointermove", (e) => (dot.style.transform = `translate(${e.clientX}px,${e.clientY}px)`), true);
    addEventListener("pointerdown", () => (dot.style.background = "#d946ef"), true);
    addEventListener("pointerup", () => (dot.style.background = "#fffc"), true);
  });

  let at = [640, 500];
  const glide = async (x, y, ms) => {
    const [fromX, fromY] = at;
    const started = Date.now();
    for (let t = 0; t < 1; ) {
      t = Math.min(1, (Date.now() - started) / ms);
      const eased = t * t * (3 - 2 * t);
      await page.mouse.move(fromX + (x - fromX) * eased, fromY + (y - fromY) * eased);
      await page.waitForTimeout(16);
    }
    at = [x, y];
  };
  const middle = async (locator) => {
    const box = await locator.boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const click = async (locator) => {
    await glide(...(await middle(locator)), 500);
    await page.mouse.down();
    await page.waitForTimeout(120);
    await page.mouse.up();
  };
  const drag = async (name, stops) => {
    const box = await slider(page, name).boundingBox();
    const y = box.y + box.height / 2;
    const now = await slider(page, name).evaluate((e) => {
      const [low, high, value] = ["valuemin", "valuemax", "valuenow"].map((k) => Number(e.getAttribute(`aria-${k}`)));
      return (value - low) / (high - low);
    });
    await glide(box.x + box.width * now, y, 400);
    await page.mouse.down();
    for (const [share, ms] of stops) {
      await glide(box.x + box.width * share, y, ms);
    }
    await page.mouse.up();
  };

  const shots = [];
  const session = await page.context().newCDPSession(page);
  session.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    shots.push({ at: metadata.timestamp, data });
    session.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await session.send("Page.startScreencast", { format: "jpeg", quality: 92, everyNthFrame: 2 });

  await page.waitForTimeout(400);
  await click(page.getByText("Spiral (phyllotaxis)", { exact: true }));
  await page.waitForTimeout(300);
  await drag(/^Petals$/, [
    [0.12, 900],
    [0.85, 1100],
  ]);
  await drag(/^Swirl/, [
    [0.85, 1000],
    [0.3, 1000],
  ]);
  await click(page.getByText("Spiral (phyllotaxis)", { exact: true }));
  await page.waitForTimeout(200);
  for (let i = 0; i < 3; i++) {
    await click(shuffle(page, "Receptacle (what the petals grow from)"));
    await page.waitForTimeout(600);
  }
  await click(page.getByLabel("Open the capture dialog"));
  await page.waitForTimeout(1800);
  await session.send("Page.stopScreencast");
  await page.context().close();

  // The screencast sends a frame when it can: take, at each tick, the last one shown.
  const start = shots[0].at;
  const count = Math.floor((shots.at(-1).at - start) * FPS);
  const frames = [];
  let current = 0;
  for (let i = 0; i < count; i++) {
    while (current + 1 < shots.length && shots[current + 1].at <= start + i / FPS) {
      current++;
    }
    const file = join(work, `demo-${String(i + 1).padStart(4, "0")}`);
    await writeFile(`${file}.jpg`, Buffer.from(shots[current].data, "base64"));
    frames.push(`${file}.png`);
  }
  const pattern = join(work, "demo-%04d");
  await run("ffmpeg", ["-v", "error", "-i", `${pattern}.jpg`, "-vf", "scale=1120:-2:flags=lanczos", `${pattern}.png`]);
  await animate(frames, join(out, "demo.webp"), 50, FPS);
  console.log(`demo: ${shots.length} frames received, ${count} kept`);
}

async function shots(browser, work) {
  const save = async (page, name, clip, width) => {
    const png = join(work, `${name}.png`);
    await page.screenshot({ path: png, clip });
    await run("cwebp", ["-quiet", "-q", "82", "-resize", String(width), "0", png, "-o", join(out, `${name}.webp`)]);
  };
  const full = { x: 0, y: 0, width: 1280, height: 800 };

  const pick = async () => {
    const page = await openStudio(browser, "/sketches", 2, { width: 900, height: 675 });
    await page.waitForTimeout(3000);
    // Decoded before the picture is taken; a lazy image the browser has not asked for would never answer.
    await page.evaluate(() => {
      const shown = [...document.images].filter((i) => i.complete && i.getBoundingClientRect().top < innerHeight);
      const decoded = Promise.all(shown.map((i) => i.decode().catch(() => {})));
      return Promise.race([decoded, new Promise((done) => setTimeout(done, 8000))]).then(() => {});
    });
    await page.waitForTimeout(2000);
    await save(page, "step-pick", { x: 0, y: 0, width: 900, height: 675 }, 800);
  };
  const tune = async () => {
    const page = await openBloom(browser, 2);
    await page.getByText("Petals", { exact: true }).click();
    await page.waitForTimeout(500);
    await save(page, "step-tune", { x: 0, y: 72, width: 900, height: 675 }, 800);
  };
  const exporting = async () => {
    const page = await openBloom(browser, 2);
    await page.getByLabel("Open the capture dialog").click();
    for (const variant of ["Instagram Reel", "Square", "Still image"]) {
      await page.getByText("Add a variant").click();
      await page.getByText(variant, { exact: true }).last().click();
      await page.waitForTimeout(400);
    }
    await page.mouse.move(640, 790);
    await save(page, "step-export", { x: 190, y: 62, width: 900, height: 675 }, 800);
  };
  const react = async () => {
    const page = await openBloom(browser, 2);
    await page.getByText("Petals", { exact: true }).click();
    await page.waitForTimeout(500);
    await slider(page, "Length at the rim").locator("xpath=following::button[1]").click();
    await page.waitForTimeout(1000);
    await save(page, "react", full, 1600);
  };
  const carousel = async () => {
    const page = await openBloom(browser, 2);
    await page.getByText("Make a carousel").click();
    await page.getByText("Preview", { exact: true }).click();
    await page.waitForTimeout(9000);
    await save(page, "carousel", { x: 250, y: 40, width: 780, height: 720 }, 1200);
  };
  await Promise.all([pick(), tune(), exporting(), react(), carousel()]);
}

const asked = process.argv.slice(2);
const wanted = (name) => asked.length === 0 || asked.includes(name);
const work = await mkdtemp(join(tmpdir(), "readme-pictures-"));
await mkdir(out, { recursive: true });
const browser =
  wanted("demo") || wanted("shots")
    ? await chromium.launch({
        channel: process.env.PW_CHROMIUM ? undefined : "chromium",
        executablePath: process.env.PW_CHROMIUM,
        args: [
          "--enable-gpu",
          "--ignore-gpu-blocklist",
          ...(process.platform === "darwin" ? ["--use-angle=metal"] : []),
        ],
      })
    : null;
try {
  if (wanted("wall")) {
    await wall(work);
  }
  // Alone with the GPU, so that the recording keeps its frame rate.
  if (wanted("demo")) {
    await demo(browser, work);
  }
  if (wanted("shots")) {
    await shots(browser, work);
  }
} finally {
  await browser?.close();
  await rm(work, { recursive: true, force: true });
}
