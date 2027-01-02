/**
 * The sketch under the camera, as it is now, for the control that frames it: a
 * thumbnail shows other settings than his. The sketch paints a small copy while
 * somebody looks, and nothing at all otherwise.
 */
export const STAGE_WIDTH = 320;

type Listener = (picture: CanvasImageSource, width: number, height: number) => void;

const listeners = new Set<Listener>();

export function watchStage(listener: Listener): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

export function stageIsWatched(): boolean {
  return listeners.size > 0;
}

/** Called from inside the draw: a WebGL canvas can only be read there. */
export function showStage(picture: CanvasImageSource, width: number, height: number): void {
  for (const listener of listeners) {
    listener(picture, width, height);
  }
}
