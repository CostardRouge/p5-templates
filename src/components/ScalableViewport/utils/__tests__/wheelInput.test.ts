import {
  createWheelClassifier,
  readWheelEvidence,
  sampleWheelEvent,
  wheelPixels,
  wheelTravel,
  WHEEL_DEVICE_HOLD_MS,
  WHEEL_TRACE_SIZE,
  type WheelSample,
} from "../wheelInput";

// The shapes below are what each device handed Chromium on macOS, read from
// `window.__wheelTrace()` on 2026-12-29 (a USB mouse, an MX Master, the
// trackpad), and what the browsers' sources say of the others — see
// docs/memory/canvas-interaction.md.

function sample(deltaY: number, legacyDeltaY: number | null = null, rest: Partial<WheelSample> = {}): WheelSample {
  return {
    deltaMode: 0,
    deltaX: 0,
    deltaY,
    legacyDeltaX: null,
    legacyDeltaY,
    shiftKey: false,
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
    // Accelerated: any fraction of a line, a whole count of notches.
    expect(readWheelEvidence(sample(34.7467041015625, -120)).reason).toBe("notch");
    expect(readWheelEvidence(sample(-208.18115234375, 600))).toMatchObject({
      device: "mouse",
      strong: true,
    });
  });

  it("takes macOS's slow notch for a mouse wheel, as Safari reports it", () => {
    // WebKit's legacy delta follows the pixels, so only the residue tells.
    expect(readWheelEvidence(sample(4.000244140625, -12))).toEqual({
      device: "mouse",
      strong: true,
      reason: "fixed-point",
    });
    expect(readWheelEvidence(sample(-4.000244140625)).reason).toBe("fixed-point");
  });

  it("reads a wheel that shift turned sideways on its X axis", () => {
    // The MX Master's notches while its driver reports shift.
    expect(
      readWheelEvidence(
        sample(0, null, {
          deltaX: 4.000244140625,
          legacyDeltaX: -120,
          shiftKey: true,
        }),
      ),
    ).toEqual({
      device: "mouse",
      strong: true,
      reason: "notch",
    });
    expect(
      readWheelEvidence(
        sample(0, null, {
          deltaX: -145.076904296875,
          legacyDeltaX: 360,
          shiftKey: true,
        }),
      ).device,
    ).toBe("mouse");
    // Chromium on Windows: shift + wheel, 100 px sideways.
    expect(
      readWheelEvidence(
        sample(0, null, {
          deltaX: 100,
          legacyDeltaX: -120,
          shiftKey: true,
        }),
      ).reason,
    ).toBe("notch");
    // A trackpad's sideways swipe with shift down stays a swipe…
    expect(
      readWheelEvidence(
        sample(0, null, {
          deltaX: 12,
          legacyDeltaX: -36,
          shiftKey: true,
        }),
      ).reason,
    ).toBe("sideways");
    // …and without shift a sideways wheel is a tilt or thumb wheel.
    expect(
      readWheelEvidence(
        sample(0, null, {
          deltaX: 4.000244140625,
          legacyDeltaX: -120,
        }),
      ).reason,
    ).toBe("sideways");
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

  it("leans toward a trackpad on pixels that fit either device", () => {
    expect(readWheelEvidence(sample(7, -21))).toEqual({
      device: "trackpad",
      strong: false,
      reason: "pixels",
    });
    expect(readWheelEvidence(sample(4, -12)).reason).toBe("pixels");
    expect(readWheelEvidence(sample(40, -120)).reason).toBe("pixels");
    // No legacy delta at all.
    expect(readWheelEvidence(sample(30)).reason).toBe("pixels");
    // A page zoom leaves the pixels fractional and the legacy delta rounded.
    expect(readWheelEvidence(sample(1.3333, -4)).reason).toBe("pixels");
    expect(readWheelEvidence(sample(1.25, -4)).reason).toBe("pixels");
  });
});

describe("createWheelClassifier", () => {
  it("takes weak pixels for a trackpad when nothing was scrolling", () => {
    expect(createWheelClassifier().classify(sample(40, -120), 0)).toEqual({
      device: "trackpad",
      mode: "pan",
      reason: "pixels",
      from: "lean",
    });
  });

  it("holds the device over weak readings, then lets it go", () => {
    const wheel = createWheelClassifier();

    expect(wheel.classify(sample(-4.000244140625, 120), 0).device).toBe("mouse");
    // Pixels that fit either device: still the wheel.
    expect(wheel.classify(sample(-40, 120), 100)).toEqual({
      device: "mouse",
      mode: "zoom",
      reason: "pixels",
      from: "held",
    });
    // Each event renews the hold.
    expect(wheel.classify(sample(-40, 120), 100 + WHEEL_DEVICE_HOLD_MS).device).toBe("mouse");
    // Past it, the same event is a trackpad's.
    expect(wheel.classify(sample(-40, 120), 101 + 2 * WHEEL_DEVICE_HOLD_MS)).toMatchObject({
      device: "trackpad",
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

    wheel.classify(sample(100, -120), 12);

    expect(wheel.trace()).toEqual([
      {
        time: 12,
        deltaMode: 0,
        deltaX: 0,
        deltaY: 100,
        legacyDeltaX: null,
        legacyDeltaY: -120,
        shiftKey: false,
        device: "mouse",
        mode: "zoom",
        reason: "notch",
        from: "evidence",
      },
    ]);

    for (let i = 0; i < WHEEL_TRACE_SIZE + 10; i += 1) {
      wheel.classify(sample(1, -3), 20 + i);
    }

    expect(wheel.trace()).toHaveLength(WHEEL_TRACE_SIZE);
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
      legacyDeltaX: null,
      legacyDeltaY: null,
      shiftKey: false,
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

  it("follows the wheel's own travel for a zoom, shifted or not", () => {
    expect(wheelTravel(sample(-34.5, 120))).toBe(-34.5);
    expect(
      wheelTravel(
        sample(0, null, {
          deltaX: -34.5,
          legacyDeltaX: 120,
          shiftKey: true,
        }),
      ),
    ).toBe(-34.5);
    expect(
      wheelTravel(
        sample(3, null, {
          deltaMode: 1,
        }),
      ),
    ).toBe(120);
  });
});
