/**
 * @jest-environment jsdom
 */
import { act, renderHook } from "@testing-library/react";
import { useRef } from "react";
import type { TransformState } from "../useTransformState";
import { useViewportGestures } from "../useViewportGestures";

// Wheel events on the viewport container: a mouse wheel zooms about the
// cursor, a two-finger trackpad scroll pans, and a ctrl-modified one is what
// browsers synthesise for a trackpad pinch and belongs to the pinch
// recogniser, so the wheel handler must not touch the transform for it.

// `time` is the event's `timeStamp`, which is what the device memory reads.
type WheelInit = WheelEventInit & { wheelDeltaY?: number; time?: number };

// jsdom's WheelEvent has no legacy `wheelDeltaY`; Chromium and WebKit do.
function wheelEvent({ wheelDeltaY, time, ...init }: WheelInit): WheelEvent {
  const event = new WheelEvent("wheel", {
    bubbles: true,
    cancelable: true,
    ...init,
  });

  if (wheelDeltaY !== undefined) {
    Object.defineProperty(event, "wheelDeltaY", {
      value: wheelDeltaY,
    });
  }

  if (time !== undefined) {
    Object.defineProperty(event, "timeStamp", {
      value: time,
    });
  }

  return event;
}

function mountGestures() {
  const container = document.createElement("div");

  document.body.appendChild(container);

  const transform: TransformState = {
    x: 100,
    y: 50,
    scale: 1,
  };
  const setTransform = jest.fn((values: Partial<TransformState>) => Object.assign(transform, values));
  const onInteractionStart = jest.fn();
  const onInteractionEnd = jest.fn();
  const cancelAnimation = jest.fn();

  const hook = renderHook(() => {
    const containerRef = useRef<HTMLDivElement | null>(container);
    const contentRef = useRef<HTMLDivElement | null>(null);
    const transformRef = useRef(transform);

    useViewportGestures({
      containerRef,
      contentRef,
      transform: transformRef,
      setTransform,
      cancelAnimation,
      onInteractionStart,
      onInteractionEnd,
    });
  });

  const wheel = (init: WheelInit) =>
    act(() => {
      container.dispatchEvent(wheelEvent(init));
    });

  return {
    container,
    transform,
    setTransform,
    onInteractionStart,
    onInteractionEnd,
    cancelAnimation,
    wheel,
    unmount: () => {
      hook.unmount();
      container.remove();
    },
  };
}

describe("useViewportGestures — wheel", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("pans on a plain wheel event, following the scroll direction", () => {
    const g = mountGestures();

    g.wheel({
      deltaX: 10,
      deltaY: -20,
    });

    expect(g.setTransform).toHaveBeenCalledTimes(1);
    expect(g.setTransform.mock.calls[0][0]).toEqual({
      x: 90,
      y: 70,
    });
    expect(g.transform.scale).toBe(1);

    g.unmount();
  });

  it("opens a single panning interaction per scroll and closes it when the wheel settles", () => {
    const g = mountGestures();

    g.wheel({
      deltaY: 5,
    });
    g.wheel({
      deltaY: 5,
    });

    expect(g.cancelAnimation).toHaveBeenCalledTimes(1);
    expect(g.onInteractionStart).toHaveBeenCalledTimes(1);
    expect(g.onInteractionStart).toHaveBeenCalledWith("panning");
    expect(g.onInteractionEnd).not.toHaveBeenCalled();

    act(() => {
      jest.runOnlyPendingTimers();
    });

    expect(g.onInteractionEnd).toHaveBeenCalledTimes(1);

    g.unmount();
  });

  it("leaves a ctrl+wheel (trackpad pinch) to the pinch recogniser, which zooms", () => {
    const g = mountGestures();

    // Two events: the pinch handler only records its memo on the first one.
    g.wheel({
      deltaY: -50,
      ctrlKey: true,
    });
    g.wheel({
      deltaY: -50,
      ctrlKey: true,
    });

    // Every transform write came from the pinch handler: the scale moved and
    // nothing wrote a scale-less pan.
    expect(g.setTransform).toHaveBeenCalled();
    expect(g.setTransform.mock.calls.every(([values]) => "scale" in values)).toBe(true);
    expect(g.transform.scale).toBeGreaterThan(1);

    expect(g.onInteractionStart).toHaveBeenCalledWith("zooming");
    expect(g.onInteractionStart).not.toHaveBeenCalledWith("panning");

    act(() => {
      jest.runOnlyPendingTimers();
    });

    // One end for the pinch; the wheel recogniser's own end is silent since
    // it never opened a pan.
    expect(g.onInteractionEnd).toHaveBeenCalledTimes(1);

    g.unmount();
  });

  it("zooms on a mouse wheel, keeping the point under the cursor in place", () => {
    const g = mountGestures();
    // The content point under the cursor before the zoom.
    const clientX = 300;
    const clientY = 200;
    const under = (t: TransformState) => [(clientX - t.x) / t.scale, (clientY - t.y) / t.scale];
    const before = under({
      ...g.transform,
    });

    // A Chromium mouse notch: 100 px, legacy delta −120.
    g.wheel({
      deltaY: -100,
      wheelDeltaY: 120,
      clientX,
      clientY,
    });

    expect(g.transform.scale).toBeCloseTo(Math.exp(1));
    expect(under(g.transform)[0]).toBeCloseTo(before[0]);
    expect(under(g.transform)[1]).toBeCloseTo(before[1]);
    expect(g.onInteractionStart).toHaveBeenCalledWith("zooming");
    expect(g.onInteractionStart).not.toHaveBeenCalledWith("panning");

    g.unmount();
  });

  it("zooms out on a wheel turned toward the user, in lines as Firefox reports it", () => {
    const g = mountGestures();

    g.wheel({
      deltaY: 3,
      deltaMode: 1,
    });

    expect(g.transform.scale).toBeLessThan(1);

    g.unmount();
  });

  it("pans on a trackpad scroll, whose legacy delta is −3 × its pixel delta", () => {
    const g = mountGestures();

    g.wheel({
      deltaY: 7,
      wheelDeltaY: -21,
    });

    expect(g.transform.scale).toBe(1);
    expect(g.transform.y).toBe(43);
    expect(g.onInteractionStart).toHaveBeenCalledWith("panning");

    g.unmount();
  });

  it("keeps zooming on the notches a macOS wheel reports as whole lines", () => {
    const g = mountGestures();

    // A slow notch: a tenth of a line, one legacy notch.
    g.wheel({
      deltaY: -4.000244140625,
      wheelDeltaY: 120,
      time: 1000,
    });

    act(() => {
      jest.runOnlyPendingTimers();
    });

    // The next one, accelerated to exactly one line: 40 px and −3 × that,
    // which is also what 40 px of trackpad looks like.
    g.wheel({
      deltaY: -40,
      wheelDeltaY: 120,
      time: 1300,
    });

    act(() => {
      jest.runOnlyPendingTimers();
    });

    // And once more after a long pause, with nothing to remember.
    g.wheel({
      deltaY: -40,
      wheelDeltaY: 120,
      time: 9000,
    });

    expect(g.transform.y).not.toBe(90);
    expect(g.transform.scale).toBeCloseTo(Math.exp(0.84000244140625));
    expect(g.onInteractionStart.mock.calls).toEqual([["zooming"], ["zooming"], ["zooming"]]);
    expect(g.onInteractionEnd).toHaveBeenCalledTimes(2);

    g.unmount();
  });

  it("never turns a trackpad fling into a zoom, even across a stalled frame", () => {
    const g = mountGestures();

    g.wheel({
      deltaY: 3,
      wheelDeltaY: -9,
      time: 1000,
    });
    // Mid-fling, 40 px in one event: alone it would lean toward a wheel.
    g.wheel({
      deltaY: 40,
      wheelDeltaY: -120,
      time: 1016,
    });

    // The page stalls long enough for the scroll to settle, then the fling
    // goes on.
    act(() => {
      jest.runOnlyPendingTimers();
    });

    g.wheel({
      deltaY: 80,
      wheelDeltaY: -240,
      time: 1300,
    });

    expect(g.transform.scale).toBe(1);
    expect(g.transform.y).toBe(50 - 123);
    expect(g.onInteractionStart.mock.calls).toEqual([["panning"], ["panning"]]);

    g.unmount();
  });

  it("changes mode inside one scroll only on strong evidence", () => {
    const g = mountGestures();

    // Nothing scrolling, a whole line: taken for a wheel.
    g.wheel({
      deltaY: 40,
      wheelDeltaY: -120,
      time: 1000,
    });
    expect(g.onInteractionStart).toHaveBeenLastCalledWith("zooming");

    // Pixels that fit either device keep the zoom…
    g.wheel({
      deltaY: 12,
      wheelDeltaY: -36,
      time: 1016,
    });
    expect(g.onInteractionStart).toHaveBeenCalledTimes(1);

    // …two axes are a trackpad, and pan from there on.
    const { scale, x } = g.transform;

    g.wheel({
      deltaX: 2,
      deltaY: 12,
      wheelDeltaY: -36,
      time: 1032,
    });

    expect(g.onInteractionStart.mock.calls).toEqual([["zooming"], ["panning"]]);
    expect(g.cancelAnimation).toHaveBeenCalledTimes(1);
    expect(g.transform.scale).toBe(scale);
    expect(g.transform.x).toBe(x - 2);

    act(() => {
      jest.runOnlyPendingTimers();
    });
    expect(g.onInteractionEnd).toHaveBeenCalledTimes(1);

    g.unmount();
  });

  it("pans sideways on shift + wheel, whoever is scrolling", () => {
    const g = mountGestures();

    g.wheel({
      deltaY: -100,
      wheelDeltaY: 120,
      time: 1000,
    });

    const { scale, x, y } = g.transform;

    g.wheel({
      deltaX: 100,
      time: 1100,
    });

    expect(g.transform).toEqual({
      scale,
      x: x - 100,
      y,
    });

    g.unmount();
  });

  it("stops listening while interactions are locked, and closes the scroll in progress", () => {
    const container = document.createElement("div");

    document.body.appendChild(container);

    const transform: TransformState = {
      x: 0,
      y: 0,
      scale: 1,
    };
    const setTransform = jest.fn();
    const onInteractionEnd = jest.fn();

    const hook = renderHook(
      ({ locked }: { locked: boolean }) => {
        const containerRef = useRef<HTMLDivElement | null>(container);
        const contentRef = useRef<HTMLDivElement | null>(null);
        const transformRef = useRef(transform);

        useViewportGestures({
          containerRef,
          contentRef,
          transform: transformRef,
          setTransform,
          cancelAnimation: () => {},
          lockInteractions: locked,
          onInteractionEnd,
        });
      },
      {
        initialProps: {
          locked: false,
        },
      },
    );

    act(() => {
      container.dispatchEvent(
        wheelEvent({
          deltaY: 5,
        }),
      );
    });
    expect(setTransform).toHaveBeenCalledTimes(1);

    hook.rerender({
      locked: true,
    });
    expect(onInteractionEnd).toHaveBeenCalledTimes(1);

    const locked = wheelEvent({
      deltaY: 5,
    });

    act(() => {
      container.dispatchEvent(locked);
    });
    expect(setTransform).toHaveBeenCalledTimes(1);
    expect(locked.defaultPrevented).toBe(false);

    hook.unmount();
    container.remove();
  });
});
