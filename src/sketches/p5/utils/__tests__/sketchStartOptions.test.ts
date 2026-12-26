/**
 * @jest-environment jsdom
 *
 * The size and loop a p5 sketch starts with come from the option store, read
 * at each start.
 *
 * A sketch may register a draw and no setup (27 of them do). Its options used
 * to be created inside `sketch.setup()` alone, so for these sketches
 * `sketch.sketchOptions` stayed undefined: the canvas opened at 1080 x 1350 and
 * the loop lasted 12 s, whatever the option store asked for.
 */

export {};

if (typeof globalThis.structuredClone !== "function") {
  globalThis.structuredClone = (value: unknown) => JSON.parse(JSON.stringify(value));
}

const sketchModule = require("@/p5/utils/sketch.js");
const sketch = sketchModule.default;
const time = require("@/p5/utils/time.js").default;
const animation = require("@/p5/utils/animation.js").default;
const { getSketchOptions, setSketchOptions } = require("@/p5/shared/syncSketchOptions.js");

let instance: any;

// The part of p5 that start() and the setup wrapper touch.
class FakeP5 {
  size: number[] = [];
  resized: number[] = [];
  rate = 0;
  setup?: () => Promise<void>;

  constructor(install: (p: FakeP5) => void) {
    instance = this;
    install(this);
  }

  color() {
    return {};
  }

  createCanvas(width: number, height: number) {
    this.size = [width, height];

    const listen = () => {};

    return {
      doubleClicked: listen,
      mousePressed: listen,
      drop: listen,
      resize: (nextWidth: number, nextHeight: number) => {
        this.resized = [nextWidth, nextHeight];
      },
    };
  }

  createVector(x: number, y: number) {
    return { x, y };
  }

  frameRate(value?: number) {
    if (typeof value === "number") {
      this.rate = value;
    }

    return this.rate;
  }

  millis() {
    return 0;
  }

  smooth() {}
  noStroke() {}
  pixelDensity() {}
  remove() {}
}

function seedStore(options: Record<string, unknown>) {
  const store = getSketchOptions();

  for (const key of Object.keys(store)) {
    delete store[key];
  }

  Object.assign(store, structuredClone(options));
}

async function run() {
  await sketch.start(document.createElement("div"));
  await instance.setup();
}

const PORTRAIT = {
  size: { width: 1080, height: 1920 },
  animation: { framerate: 30, duration: 4 },
};

describe("a sketch that registers a draw without a setup", () => {
  beforeEach(() => {
    (globalThis as any).p5 = FakeP5;
    sketch.reset();
    sketch.draw(() => {});
  });

  afterEach(() => {
    window.disableRecordingMode!();
    sketch.reset();
    delete (globalThis as any).p5;
  });

  test("opens at the size, framerate and duration the store asks for", async () => {
    seedStore(PORTRAIT);
    await run();

    expect(instance.size).toEqual([1080, 1920]);
    expect(instance.rate).toBe(30);
    expect(animation.maximumFramesCount).toBe(4 * 30);
  });

  test("keeps 1080 x 1350, 60 fps and 12 s when the store asks for nothing", async () => {
    seedStore({});
    await run();

    expect(instance.size).toEqual([1080, 1350]);
    expect(instance.rate).toBe(60);
    expect(animation.maximumFramesCount).toBe(12 * 60);
  });

  test("closes its loop on the asked duration in deterministic capture", async () => {
    seedStore(PORTRAIT);
    await run();

    window.enableRecordingMode!();
    window.setRecordingFrame!(60); // half of 4 s at 30 fps
    time.incrementElapsedTime();

    expect(time.phase()).toBeCloseTo(0.5, 6);
  });

  test("follows a duration changed while it runs", async () => {
    seedStore(PORTRAIT);
    await run();

    setSketchOptions({ animation: { framerate: 30, duration: 8 } }, "react");

    expect(animation.maximumFramesCount).toBe(8 * 30);
  });

  test("reads the store again on the next visit", async () => {
    seedStore(PORTRAIT);
    await run();
    sketch.reset();

    seedStore({ ...PORTRAIT, size: { width: 1080, height: 1080 } });
    sketch.draw(() => {});
    await run();

    expect(instance.size).toEqual([1080, 1080]);
  });

  test("captured as a layer, installs nothing on the page's runtime", () => {
    const pageDraw = sketch._drawFn;
    const layerDraw = () => {};

    sketchModule.beginSketchCapture();
    sketch.draw(layerDraw);

    const captured = sketchModule.endSketchCapture();

    expect(captured).toEqual({ setupFn: null, drawFn: layerDraw, sketchOptions: undefined });
    expect(sketch._drawFn).toBe(pageDraw);
    expect(sketch.sketchOptions).toBeUndefined();
  });
});

/**
 * A module registers once, so the engine keeps its registration and puts it
 * back on the next visit. The options in it used to be the previous run's own
 * record: a sketch left at another size reopened at that size.
 */
describe("a sketch that registers a setup, visited twice", () => {
  beforeEach(() => {
    (globalThis as any).p5 = FakeP5;
    sketch.reset();
  });

  afterEach(() => {
    sketch.reset();
    delete (globalThis as any).p5;
  });

  // What P5Engine does: remember the registration before start(), restore it.
  async function visit(registration?: any) {
    if (registration) {
      Object.assign(sketch, registration);
    }

    const { _setupFn, _drawFn, _declaredOptions } = sketch;

    await run();

    return { _setupFn, _drawFn, _declaredOptions };
  }

  const LANDSCAPE = {
    size: { width: 1920, height: 1080 },
    animation: { framerate: 60, duration: 8 },
  };

  test("reopens at the size and duration the store asks for now", async () => {
    seedStore(PORTRAIT);
    sketch.setup(() => {});
    sketch.draw(() => {});

    const registration = await visit();

    setSketchOptions({ size: { width: 720, height: 1280 }, animation: { framerate: 30, duration: 6 } }, "react");
    expect(instance.resized).toEqual([720, 1280]);

    sketch.reset();
    seedStore(LANDSCAPE);
    await visit(registration);

    expect(instance.size).toEqual([1920, 1080]);
    expect(instance.rate).toBe(60);
    expect(animation.maximumFramesCount).toBe(8 * 60);
  });

  test("a resize that lands before start() does not stick to the registration", async () => {
    // The previous sketch's store listener outlives it.
    seedStore(PORTRAIT);
    sketch.setup(() => {});
    sketch.draw(() => {});
    await visit();
    sketch.reset();

    sketch.setup(() => {}, { type: "p2d" });
    sketch.draw(() => {});
    setSketchOptions({ size: { width: 720, height: 1280 } }, "react");

    const registration = await visit();

    expect(instance.size).toEqual([720, 1280]);

    sketch.reset();
    seedStore(LANDSCAPE);
    await visit(registration);

    expect(instance.size).toEqual([1920, 1080]);
  });

  test("keeps what the sketch declared on every visit", async () => {
    seedStore(PORTRAIT);
    sketch.setup(() => {}, { type: "p2d", size: { width: 500, height: 500 } });
    sketch.draw(() => {});

    const registration = await visit();

    expect(instance.size).toEqual([500, 500]);

    sketch.reset();
    seedStore(LANDSCAPE);
    await visit(registration);

    expect(instance.size).toEqual([500, 500]);
    expect(sketch.sketchOptions.type).toBe("p2d");
  });

  test("first captured as a layer, opens as a page at the page's own size", async () => {
    seedStore(PORTRAIT);
    sketchModule.beginSketchCapture();
    sketch.setup(() => {}, { type: "p2d" });
    sketch.draw(() => {});

    const { setupFn, drawFn, sketchOptions } = sketchModule.endSketchCapture();

    seedStore(LANDSCAPE);
    await visit({ _setupFn: setupFn, _drawFn: drawFn, _declaredOptions: sketchOptions });

    expect(instance.size).toEqual([1920, 1080]);
  });
});
