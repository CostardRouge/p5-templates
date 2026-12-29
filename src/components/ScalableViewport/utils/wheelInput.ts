// Which device sent a plain wheel event: a mouse wheel ZOOMS the viewport, a
// two-finger trackpad scroll PANS it. Both arrive as the same `wheel` event,
// so this module reads what each event gives away, and remembers the device
// for a moment — one event alone is not always enough.
//
// Pure, no DOM beyond the event's own fields: `useWheelNavigation` owns the
// listener, the transform and the interaction callbacks.

export type WheelDevice = "mouse" | "trackpad";

export interface WheelSample {
  deltaMode: number;
  deltaX: number;
  deltaY: number;
  // The legacy `wheelDeltaY` (Chromium, WebKit, Firefox), null when the
  // engine has none or reports zero.
  legacyDeltaY: number | null;
}

export type WheelReason =
  // Strong, a mouse: the delta counts lines or pages, not pixels.
  | "lines"
  // Strong, a mouse: the legacy delta counts notches where a trackpad's is
  // exactly −3 × its pixels.
  | "notch"
  // Strong, a mouse: a tenth of a line in macOS's 16.16 fixed point.
  | "fixed-point"
  // Strong, a trackpad: two fingers drift on both axes, a wheel has one.
  | "two-axes"
  // Weak, leans mouse: a whole number of lines, which a trackpad's first
  // event never is and an accelerated wheel often is.
  | "whole-lines"
  // Weak, leans trackpad: pixels that fit either device.
  | "pixels"
  // Sideways only (a tilt or thumb wheel, shift + wheel, a horizontal swipe):
  // it pans whoever sent it and says nothing about the device.
  | "sideways";

export interface WheelEvidence {
  device: WheelDevice;
  strong: boolean;
  reason: WheelReason;
}

export interface WheelVerdict {
  device: WheelDevice;
  // What the event does to the viewport.
  mode: "zoom" | "pan";
  reason: WheelReason;
  // Where the device came from: this event's own evidence, the device held
  // from the events just before, or the lean of a weak reading.
  from: "evidence" | "held" | "lean";
}

export interface WheelTraceEntry extends WheelSample, WheelVerdict {
  time: number;
  pixelRatio: number;
}

// What use-gesture's wheel recogniser used: one line is 40 px, one page 800.
const PIXELS_PER_LINE = 40;
const PIXELS_PER_PAGE = 800;
// macOS accelerates a wheel in tenths of a line.
const PIXELS_PER_TENTH = PIXELS_PER_LINE / 10;
// Chromium and WebKit: a trackpad's legacy delta is −3 × its pixel delta,
// rounded to an integer (so off by up to 1 at a page zoom).
const LEGACY_PER_PIXEL = 3;
const LEGACY_TOLERANCE = 1.5;
// 0.1 line is 6554 / 65536 in 16.16 fixed point, so a slow macOS notch is the
// well-known 4.000244140625 px: every tenth lands 0.000122 or 0.000244 px off
// a multiple of 4 (or exactly on it, at each half line).
const FIXED_POINT_RESIDUE_MIN = 0.00008;
const FIXED_POINT_RESIDUE_MAX = 0.0003;
const MULTIPLE_TOLERANCE = 0.001;

// How long a device is held after its last event. Longer than the pause
// between two notches of one scroll and than a janky frame in the middle of a
// trackpad fling; shorter than moving a hand from the mouse to the trackpad.
export const WHEEL_DEVICE_HOLD_MS = 500;
const TRACE_SIZE = 64;

/**
 * Read a wheel event's fields, `deltaMode` FIRST: Firefox reports a mouse
 * wheel in lines only to a page that asks for the mode before the deltas, and
 * otherwise converts the event to pixels for good.
 */
export function sampleWheelEvent(event: WheelEvent): WheelSample {
  const deltaMode = event.deltaMode;
  const legacyDeltaY = (event as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY;

  return {
    deltaMode,
    deltaX: event.deltaX,
    deltaY: event.deltaY,
    legacyDeltaY: typeof legacyDeltaY === "number" && legacyDeltaY !== 0 ? legacyDeltaY : null,
  };
}

/** The sample's deltas in pixels, whatever unit the browser reported. */
export function wheelPixels({ deltaMode, deltaX, deltaY }: WheelSample): [number, number] {
  const unit = deltaMode === 1 ? PIXELS_PER_LINE : deltaMode === 2 ? PIXELS_PER_PAGE : 1;

  return [deltaX * unit, deltaY * unit];
}

function residue(value: number, step: number): number {
  return Math.abs(value - Math.round(value / step) * step);
}

function isMultipleOf(value: number, step: number): boolean {
  return Math.abs(value) >= step - MULTIPLE_TOLERANCE && residue(value, step) <= MULTIPLE_TOLERANCE;
}

/**
 * What ONE event says about the device that sent it.
 *
 * `pixelRatio` is `window.devicePixelRatio`: at a page zoom the browser
 * divides the pixel delta by the zoom, and multiplying by the ratio brings a
 * whole line back to a multiple of 40.
 */
export function readWheelEvidence(sample: WheelSample, pixelRatio = 1): WheelEvidence {
  const { deltaMode, deltaX, deltaY, legacyDeltaY } = sample;

  if (deltaMode !== 0) {
    return {
      device: "mouse",
      strong: true,
      reason: "lines",
    };
  }

  if (deltaX !== 0) {
    return {
      device: "trackpad",
      strong: deltaY !== 0,
      reason: deltaY !== 0 ? "two-axes" : "sideways",
    };
  }

  if (legacyDeltaY !== null && Math.abs(legacyDeltaY + LEGACY_PER_PIXEL * deltaY) > LEGACY_TOLERANCE) {
    return {
      device: "mouse",
      strong: true,
      reason: "notch",
    };
  }

  const tenthResidue = residue(deltaY, PIXELS_PER_TENTH);

  if (tenthResidue >= FIXED_POINT_RESIDUE_MIN && tenthResidue <= FIXED_POINT_RESIDUE_MAX) {
    return {
      device: "mouse",
      strong: true,
      reason: "fixed-point",
    };
  }

  if (isMultipleOf(deltaY, PIXELS_PER_LINE) || isMultipleOf(deltaY * pixelRatio, PIXELS_PER_LINE)) {
    return {
      device: "mouse",
      strong: false,
      reason: "whole-lines",
    };
  }

  return {
    device: "trackpad",
    strong: false,
    reason: "pixels",
  };
}

/**
 * Evidence plus memory. Strong evidence names the device at once; a weak
 * reading keeps the device of the events just before it (`holdMs`), and only
 * decides by its own lean when nothing was scrolling. So a trackpad's fling
 * never turns into a zoom halfway, and a wheel's ambiguous notch — a whole
 * line, which reads exactly as 40 px of trackpad — keeps zooming.
 */
export function createWheelClassifier({ holdMs = WHEEL_DEVICE_HOLD_MS }: { holdMs?: number } = {}) {
  let last: { device: WheelDevice; time: number } | null = null;
  const trace: WheelTraceEntry[] = [];

  return {
    classify(sample: WheelSample, time: number, pixelRatio = 1): WheelVerdict {
      const evidence = readWheelEvidence(sample, pixelRatio);
      const held = last && time - last.time <= holdMs ? last.device : null;
      const sideways = evidence.reason === "sideways";
      const device = evidence.strong ? evidence.device : (held ?? evidence.device);
      const verdict: WheelVerdict = {
        device,
        mode: device === "mouse" && !sideways ? "zoom" : "pan",
        reason: evidence.reason,
        from: evidence.strong ? "evidence" : held ? "held" : "lean",
      };

      // A sideways event is no news about the device: it neither names one
      // nor keeps the last one alive.
      if (!sideways) {
        last = {
          device,
          time,
        };
      }

      trace.push({
        time,
        pixelRatio,
        ...sample,
        ...verdict,
      });

      if (trace.length > TRACE_SIZE) {
        trace.shift();
      }

      return verdict;
    },
    // The last events and what each was taken for — what to read when a
    // device is misjudged (`window.__wheelTrace()` in the console).
    trace: (): WheelTraceEntry[] => trace.slice(),
  };
}

export type WheelClassifier = ReturnType<typeof createWheelClassifier>;
