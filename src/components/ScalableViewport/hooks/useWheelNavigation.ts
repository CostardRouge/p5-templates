import { useCallback, useEffect, useRef } from "react";
import type { TransformState } from "./useTransformState";
import { calculateZoomTarget } from "../utils/zoomCalculations";
import {
  createWheelClassifier,
  sampleWheelEvent,
  wheelPixels,
  wheelTravel,
  type WheelClassifier,
} from "../utils/wheelInput";

// A trackpad pinch reaches the page as a wheel event with `ctrlKey` set (every
// browser synthesises it that way, and a mouse's ctrl + wheel is the same
// event); use-gesture's pinch recogniser claims those (`pinchOnWheel`, keyed
// on this modifier), so the wheel listener below leaves them alone.
export const PINCH_WHEEL_MODIFIER = "ctrlKey" as const;

export function isPinchWheelEvent(event: WheelEvent): boolean {
  return Boolean(event[PINCH_WHEEL_MODIFIER]);
}

// How much one pixel of mouse-wheel travel zooms: `exp( -deltaY * k )`.
export const WHEEL_ZOOM_PER_PIXEL = 0.01;

// A scroll is over when no wheel event came for this long (use-gesture's own
// settle time, which the pinch recogniser still uses).
export const WHEEL_SETTLE_MS = 140;

declare global {
  interface Window {
    // The last wheel events and what each was taken for (`wheelInput.ts`).
    __wheelTrace?: WheelClassifier["trace"];
  }
}

interface UseWheelNavigationProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  contentRef: React.RefObject<HTMLDivElement | null>;
  transform: React.MutableRefObject<TransformState>;
  setTransform: (values: Partial<TransformState>, contentElement: HTMLDivElement | null) => void;
  cancelAnimation: () => void;
  enabled: boolean;
  onInteractionStart?: (mode: "panning" | "zooming") => void;
  onInteractionEnd?: () => void;
}

/**
 * The viewport's plain wheel events: a mouse wheel zooms about the cursor, a
 * two-finger trackpad scroll pans (`wheelInput.ts` tells them apart).
 *
 * One native listener, not use-gesture's wheel recogniser: that one also
 * received the pinch's ctrl + wheel events, and read the deltas before the
 * mode, which is what turns Firefox's lines into pixels.
 */
export function useWheelNavigation(props: UseWheelNavigationProps) {
  const latest = useRef(props);

  latest.current = props;

  const classifier = useRef<WheelClassifier | null>(null);
  // The scroll in progress: what it does, and the timer that ends it.
  const scroll = useRef<{ mode: "zoom" | "pan"; timer: number } | null>(null);

  const endScroll = useCallback(() => {
    if (!scroll.current) {
      return;
    }

    window.clearTimeout(scroll.current.timer);
    scroll.current = null;
    latest.current.onInteractionEnd?.();
  }, []);

  const handleWheel = useCallback(
    (event: WheelEvent) => {
      if (isPinchWheelEvent(event)) {
        return;
      }

      event.preventDefault();

      const { containerRef, contentRef, transform, setTransform, cancelAnimation, onInteractionStart } = latest.current;
      const container = containerRef.current;

      if (!container) {
        return;
      }

      classifier.current ??= createWheelClassifier();

      const sample = sampleWheelEvent(event);
      const { mode } = classifier.current.classify(sample, event.timeStamp);

      // The first event opens the interaction; a later one changes its mode
      // only on strong evidence (the classifier holds the device otherwise).
      if (scroll.current?.mode !== mode) {
        if (!scroll.current) {
          cancelAnimation();
        }

        onInteractionStart?.(mode === "zoom" ? "zooming" : "panning");
      }

      window.clearTimeout(scroll.current?.timer);
      scroll.current = {
        mode,
        timer: window.setTimeout(endScroll, WHEEL_SETTLE_MS),
      };

      if (mode === "zoom") {
        setTransform(
          calculateZoomTarget(
            transform.current.scale * Math.exp(-wheelTravel(sample) * WHEEL_ZOOM_PER_PIXEL),
            event.clientX,
            event.clientY,
            container.getBoundingClientRect(),
            transform.current,
          ),
          contentRef.current,
        );

        return;
      }

      const [deltaX, deltaY] = wheelPixels(sample);

      // Natural scrolling: the content follows the fingers, so a positive
      // delta (scroll down / right) moves it up / left.
      setTransform(
        {
          x: transform.current.x - deltaX,
          y: transform.current.y - deltaY,
        },
        contentRef.current,
      );
    },
    [endScroll],
  );

  // No dependency list on purpose: the container mounts and unmounts with the
  // viewport's `disable`, which no dependency would see. Everything that must
  // outlive a re-bind lives in the refs above.
  useEffect(() => {
    const container = latest.current.containerRef.current;

    if (!container || !latest.current.enabled) {
      endScroll();

      return;
    }

    container.addEventListener("wheel", handleWheel, {
      passive: false,
    });

    return () => container.removeEventListener("wheel", handleWheel);
  });

  useEffect(() => {
    const trace = () => classifier.current?.trace() ?? [];

    window.__wheelTrace = trace;

    return () => {
      if (window.__wheelTrace === trace) {
        delete window.__wheelTrace;
      }

      // Unmounting: drop the timer without calling back into a parent that
      // may be going away too.
      window.clearTimeout(scroll.current?.timer);
      scroll.current = null;
    };
  }, []);
}
