import {
  useCallback
} from "react";

import useSketch from "@/components/ClientProcessingSketch/components/SketchProvider/hooks/useSketch";

/**
 * Play or pause, the one way every control does it: the engine, then the
 * context's `looping` flag the rest of the studio reads. Locked while a
 * browser recording drives the engine.
 */
export default function usePlaybackToggle(): {
  looping: boolean;
  locked: boolean;
  toggle: () => void;
} {
  const [
    {
      engine, looping, browserRecording
    },
    dispatch
  ] = useSketch();

  const toggle = useCallback(
    () => {
      if ( looping ) {
        engine?.pause();
      } else {
        engine?.play();
      }

      dispatch( {
        type: "SET_LOOPING",
        payload: !looping
      } );
    },
    [
      engine,
      looping,
      dispatch
    ]
  );

  return {
    looping,
    locked: browserRecording,
    toggle
  };
}
