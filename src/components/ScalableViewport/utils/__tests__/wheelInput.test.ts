import {
  createWheelClassifier,
  readWheelEvidence,
  sampleWheelEvent,
  wheelPixels,
  WHEEL_DEVICE_HOLD_MS,
  type WheelSample,
} from "../wheelInput";

// The shapes below are what each browser hands the page, read from their
// sources (Chromium's and WebKit's macOS event builders, Blink's and
// WebCore's WheelEvent) — see docs/memory/canvas-interaction.md.

function sample(deltaY: number, legacyDeltaY: number | null = null, rest: Partial<WheelSample> = {}): WheelSample {
  return {
    deltaMode: 0,
    deltaX: 0,
    deltaY,
    legacyDeltaY,
    ...rest,
  };
}

describe("readWheelEvidence", () => {
  it("takes lines and pages for a mouse wheel", () => {
    expect(
      readWheelEvidence(
        sample(3, null, {
          deltaMode: 1,
        }),
      ),
    ).toEqual({
      device: "mouse",
      strong: true,
      reason: "lines",
    });
  });

  it("takes a legacy delta that counts notches for a mouse wheel", () => {
    // Chromium on Windows and Linux: 100 px, one notch.
    expect(readWheelEvidence(sample(100, -120)).reason).toBe("notch");
    // Chromium on macOS: a tenth of a line, still one whole notch.
    expect(readWheelEvidence(sample(-4.000244140625, 120)).reason).toBe("notch");
    // Accelerated to 1.3 lines, still counted as one.
    expect(readWheelEvidence(sample(52.000793, -120))).toMatchObject({
      device: "mouse",
      strong: true,
    });
  });

  it("takes a tenth of a line in fixed point for a mouse wheel, as Safari reports it", () => {
    // WebKit's legacy delta follows the pixels, so only the residue tells.
    expect(readWheelEvidence(sample(4.000244140625, -12))).toEqual({
      device: "mouse",
      strong: true,
      reason: "fixed-point",
    });
    expect(readWheelEvidence(sample(-12.0001220703125, 36)).reason).toBe("fixed-point");
  });

  it("takes two axes for a trackpad, and one sideways axis for nobody in particular", () => {
    expect(
      readWheelEvidence(
        sample(30, -90, {
          deltaX: 2,
        }),
      ),
    ).toEqual({
      device: "trackpad",
      strong: true,
      reason: "two-axes",
    });
    expect(
      readWheelEvidence(
        sample(0, null, {
          deltaX: 40,
        }),
      ),
    ).toMatchObject({
      strong: false,
      reason: "sideways",
    });
  });

  it("leans toward a wheel on whole lines and toward a trackpad on anything else", () => {
    expect(readWheelEvidence(sample(40, -120))).toEqual({
      device: "mouse",
      strong: false,
      reason: "whole-lines",
    });
    expect(readWheelEvidence(sample(-80, 240)).reason).toBe("whole-lines");
    expect(readWheelEvidence(sample(7, -21))).toEqual({
      device: "trackpad",
      strong: false,
      reason: "pixels",
    });
    expect(readWheelEvidence(sample(4, -12)).reason).toBe("pixels");
    // No legacy delta at all.
    expect(readWheelEvidence(sample(30)).reason).toBe("pixels");
    // A page zoom leaves the pixels fractional and the legacy delta rounded.
    expect(readWheelEvidence(sample(1.3333, -4)).reason).toBe("pixels");
  });

  it("finds a whole line again under a page zoom, through the pixel ratio", () => {
    // 110 % on a 1× screen: one line is 40 / 1.1 px.
    expect(readWheelEvidence(sample(40 / 1.1, -109), 1.1).reason).toBe("whole-lines");
    expect(readWheelEvidence(sample(40 / 1.1, -109), 1).reason).toBe("pixels");
  });
});

describe("createWheelClassifier", () => {
  it("decides by the lean when nothing was scrolling", () => {
    expect(createWheelClassifier().classify(sample(40, -120), 0)).toEqual({
      device: "mouse",
      mode: "zoom",
      reason: "whole-lines",
      from: "lean",
    });
    expect(createWheelClassifier().classify(sample(5, -15), 0)).toMatchObject({
      device: "trackpad",
      mode: "pan",
      from: "lean",
    });
  });

  it("holds the device over weak readings, then lets it go", () => {
    const wheel = createWheelClassifier();

    expect(wheel.classify(sample(5, -15), 0).device).toBe("trackpad");
    // Whole lines mid-fling: still the trackpad.
    expect(wheel.classify(sample(40, -120), 16)).toMatchObject({
      device: "trackpad",
      mode: "pan",
      from: "held",
    });
    // Each event renews the hold.
    expect(wheel.classify(sample(40, -120), 16 + WHEEL_DEVICE_HOLD_MS).device).toBe("trackpad");
    // Past it, the same event is a wheel's.
    expect(wheel.classify(sample(40, -120), 16 + 2 * WHEEL_DEVICE_HOLD_MS + 1)).toMatchObject({
      device: "mouse",
      from: "lean",
    });
  });

  it("lets strong evidence name the other device at once", () => {
    const wheel = createWheelClassifier();

    wheel.classify(sample(100, -120), 0);
    expect(wheel.classify(sample(6, -18), 100).device).toBe("mouse");
    expect(
      wheel.classify(
        sample(6, -18, {
          deltaX: 1,
        }),
        116,
      ),
    ).toMatchObject({
      device: "trackpad",
      from: "evidence",
    });
    expect(wheel.classify(sample(6, -18), 132).device).toBe("trackpad");
    expect(wheel.classify(sample(-4.000244140625, 120), 148).device).toBe("mouse");
  });

  it("pans a sideways event without learning anything from it", () => {
    const wheel = createWheelClassifier();
    const sideways = sample(0, null, {
      deltaX: 30,
    });

    wheel.classify(sample(100, -120), 0);
    expect(wheel.classify(sideways, 100)).toMatchObject({
      device: "mouse",
      mode: "pan",
    });
    // The sideways event did not renew the wheel's hold.
    expect(wheel.classify(sample(6, -18), WHEEL_DEVICE_HOLD_MS + 50).device).toBe("trackpad");
  });

  it("keeps a trace of what each event was taken for", () => {
    const wheel = createWheelClassifier();

    wheel.classify(sample(100, -120), 12, 2);

    expect(wheel.trace()).toEqual([
      {
        time: 12,
        pixelRatio: 2,
        deltaMode: 0,
        deltaX: 0,
        deltaY: 100,
        legacyDeltaY: -120,
        device: "mouse",
        mode: "zoom",
        reason: "notch",
        from: "evidence",
      },
    ]);

    for (let i = 0; i < 200; i += 1) {
      wheel.classify(sample(1, -3), 20 + i);
    }

    expect(wheel.trace()).toHaveLength(64);
  });
});

describe("sampleWheelEvent, wheelPixels", () => {
  it("asks for the mode before the deltas, which is what keeps Firefox's lines", () => {
    const read: string[] = [];
    const event = new Proxy(
      {
        deltaMode: 1,
        deltaX: 0,
        deltaY: 3,
      },
      {
        get(target, key: string) {
          read.push(key);

          return target[key as keyof typeof target];
        },
      },
    ) as unknown as WheelEvent;

    expect(sampleWheelEvent(event)).toEqual({
      deltaMode: 1,
      deltaX: 0,
      deltaY: 3,
      legacyDeltaY: null,
    });
    expect(read[0]).toBe("deltaMode");
  });

  it("converts lines and pages to pixels", () => {
    expect(
      wheelPixels(
        sample(3, null, {
          deltaMode: 1,
        }),
      ),
    ).toEqual([0, 120]);
    expect(
      wheelPixels(
        sample(1, null, {
          deltaMode: 2,
          deltaX: 1,
        }),
      ),
    ).toEqual([800, 800]);
    expect(wheelPixels(sample(7))).toEqual([0, 7]);
  });
});
