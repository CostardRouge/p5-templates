"use client";

import {
  useEffect, useState
} from "react";
import {
  getAnimationBridge
} from "@/lib/animationBridge";
import {
  buildBreakdownSchedule, resolveBreakdownProgress
} from "@/p5/utils/slides/breakdown/schedule";
import type {
  BreakdownBuild
} from "./stepsModel";

const POLL_MS = 120;

/**
 * The number of the step on screen, or null. Polled, not subscribed: it moves a
 * few times a loop, and only a new number re-renders the list.
 */
export default function useCurrentStep(
  playing: boolean, stepCount: number, build: BreakdownBuild
): number | null {
  const [
    current,
    setCurrent
  ] = useState<number | null>( null );
  const {
    introRatio, outroRatio, holdRatio
  } = build;

  useEffect(
    () => {
      if ( !playing || stepCount === 0 ) {
        return;
      }

      const schedule = buildBreakdownSchedule(
        stepCount,
        {
          introRatio,
          outroRatio,
          holdRatio
        }
      );
      const timer = window.setInterval(
        () => {
          const bridge = getAnimationBridge();

          setCurrent( bridge
            ? resolveBreakdownProgress(
              schedule,
              bridge.getProgression(),
              undefined
            ).currentStep + 1
            : null );
        },
        POLL_MS
      );

      return () => window.clearInterval( timer );
    },
    [
      playing,
      stepCount,
      introRatio,
      outroRatio,
      holdRatio
    ]
  );

  return playing && stepCount > 0 ? current : null;
}
