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
  // The legacy `wheelDeltaX` / `wheelDeltaY` (Chromium, WebKit, Firefox),
  // null when the engine has none or reports zero.
  legacyDeltaX: number | null;
  legacyDeltaY: number | null;
  shiftKey: boolean;
}

export type WheelReason =
  // Strong, a mouse: the delta counts lines or pages, not pixels.
  | "lines"
  // Strong, a mouse: the legacy delta counts notches where a trackpad's is
  // exactly −3 × its pixels.
  | "notch"
  // Strong, a mouse: macOS's slow notch, a tenth of a line in fixed point.
  | "fixed-point"
  // Strong, a trackpad: two fingers drift on both axes, a wheel has one.
  | "two-axes"
  // Weak, leans trackpad: pixels that fit either device.
  | "pixels"
  // Sideways only (a tilt or thumb wheel, a horizontal swipe): it pans
  // whoever sent it and says nothing about the device.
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
}

// What use-gesture's wheel recogniser used: one line is 40 px, one page 800.
const PIXELS_PER_LINE = 40;
const PIXELS_PER_PAGE = 800;
// Chromium and WebKit: a trackpad's legacy delta is −3 × its pixel delta,
// rounded to an integer (so off by up to 1 at a page zoom).
const LEGACY_PER_PIXEL = 3;
const LEGACY_TOLERANCE = 1.5;
// Every scroll of a macOS wheel opens on 0.1 line, which is 6554 / 65536 in
// 16.16 fixed point: the well-known 4.000244140625 px. A trackpad's pixels are
// integers, or plain fractions at a page zoom, never 0.000244 off a multiple
// of 4.
const SLOW_NOTCH_PIXELS = PIXELS_PER_LINE / 10;
const FIXED_POINT_RESIDUE_MIN = 0.00008;
const FIXED_POINT_RESIDUE_MAX = 0.0003;

// How long a device is held after its last event. Longer than the pause
// between two notches of one scroll and than a janky frame in the middle of a
// trackpad fling; shorter than moving a hand from the mouse to the trackpad.
export const WHEEL_DEVICE_HOLD_MS = 500;
// Long enough to hold a whole try-out: a few scrolls with each device.
export const WHEEL_TRACE_SIZE = 512;

function legacyDelta(value: unknown): number | null {
  return typeof value === "number" && value !== 0 ? value : null;
}

/**
 * Read a wheel event's fields, `deltaMode` FIRST: Firefox reports a mouse
 * wheel in lines only to a page that asks for the mode before the deltas, and
 * otherwise converts the event to pixels for good.
 */
export function sampleWheelEvent(event: WheelEvent): WheelSample {
  const deltaMode = event.deltaMode;
  const legacy = event as WheelEvent & { wheelDeltaX?: number; wheelDeltaY?: number };

  return {
    deltaMode,
    deltaX: event.deltaX,
    deltaY: event.deltaY,
    legacyDeltaX: legacyDelta(legacy.wheelDeltaX),
    legacyDeltaY: legacyDelta(legacy.wheelDeltaY),
    shiftKey: Boolean(event.shiftKey),
  };
}

/**
 * Shift turns a wheel's travel sideways: macOS does it for any mouse, Chromium
 * on the other systems. A trackpad's fingers are left as they are. So a
 * sideways-only event that carries shift is read on its X axis — it is the
 * wheel itself, and a driver that goes on reporting shift after the key is up
 * would otherwise turn every notch into a sideways pan.
 */
function isShiftedWheel({ shiftKey, deltaX, deltaY }: WheelSample): boolean {
  return shiftKey && deltaY === 0 && deltaX !== 0;
}

function pixelUnit(deltaMode: number): number {
  return deltaMode === 1 ? PIXELS_PER_LINE : deltaMode === 2 ? PIXELS_PER_PAGE : 1;
}

/** The sample's deltas in pixels, whatever unit the browser reported. */
export function wheelPixels({ deltaMode, deltaX, deltaY }: WheelSample): [number, number] {
  const unit = pixelUnit(deltaMode);

  return [deltaX * unit, deltaY * unit];
}

/** The wheel's own travel in pixels: what a zoom follows, shifted or not. */
export function wheelTravel(sample: WheelSample): number {
  return (isShiftedWheel(sample) ? sample.deltaX : sample.deltaY) * pixelUnit(sample.deltaMode);
}

function isMouseTravel(delta: number, legacy: number | null): "notch" | "fixed-point" | null {
  if (legacy !== null && Math.abs(legacy + LEGACY_PER_PIXEL * delta) > LEGACY_TOLERANCE) {
    return "notch";
  }

  const residue = Math.abs(delta - Math.round(delta / SLOW_NOTCH_PIXELS) * SLOW_NOTCH_PIXELS);

  return residue >= FIXED_POINT_RESIDUE_MIN && residue <= FIXED_POINT_RESIDUE_MAX ? "fixed-point" : null;
}

/** What ONE event says about the device that sent it. */
export function readWheelEvidence(sample: WheelSample): WheelEvidence {
  const { deltaMode, deltaX, deltaY, legacyDeltaX, legacyDeltaY } = sample;

  if (deltaMode !== 0) {
    return {
      device: "mouse",
      strong: true,
      reason: "lines",
    };
  }

  if (deltaX !== 0) {
    const shifted = isShiftedWheel(sample) ? isMouseTravel(deltaX, legacyDeltaX) : null;

    if (shifted) {
      return {
        device: "mouse",
        strong: true,
        reason: shifted,
      };
    }

    return {
      device: "trackpad",
      strong: deltaY !== 0,
      reason: deltaY !== 0 ? "two-axes" : "sideways",
    };
  }

  const mouse = isMouseTravel(deltaY, legacyDeltaY);

  if (mouse) {
    return {
      device: "mouse",
      strong: true,
      reason: mouse,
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
 * reading keeps the device of the events just before it (`holdMs`), and is a
 * trackpad's when nothing was scrolling. So a wheel whose event happens to
 * read as pixels keeps zooming, and a trackpad's fling never turns into a zoom
 * halfway.
 */
export function createWheelClassifier({ holdMs = WHEEL_DEVICE_HOLD_MS }: { holdMs?: number } = {}) {
  let last: { device: WheelDevice; time: number } | null = null;
  const trace: WheelTraceEntry[] = [];

  return {
    classify(sample: WheelSample, time: number): WheelVerdict {
      const evidence = readWheelEvidence(sample);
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
        ...sample,
        ...verdict,
      });

      if (trace.length > WHEEL_TRACE_SIZE) {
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
