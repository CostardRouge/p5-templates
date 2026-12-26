/**
 * Whether the last draw left a layer out because it was not ready: a sketch
 * inside the sketch is imported, then set up, some frames after it first
 * shows. The live preview fills it in by itself; a capture reads one frame and
 * would keep the hole, so it draws again until nothing is missing.
 */
let pending = false;
let notes = 0;

/** A layer that never comes is not worth holding an export for longer. */
const SETTLE_TIMEOUT_MS = 20_000;

export function notePendingLayer(): void {
  pending = true;
  notes++;
}

/** How many times something was missing. Unchanged over a draw: that draw is whole and may be kept. */
export function pendingNotes(): number {
  return notes;
}

/** Whether a layer was missing since the last call. */
export function takePendingLayers(): boolean {
  const was = pending;

  pending = false;

  return was;
}

/** Draw again until every layer is on the canvas. Costs nothing when they are. */
export async function settleLayers(draw: () => void): Promise<void> {
  const deadline = performance.now() + SETTLE_TIMEOUT_MS;

  // The layers are drawn a microtask after the sketch itself (`p.draw` in
  // sketch.js awaits it), so the answer is only there once that has run.
  await Promise.resolve();

  while (takePendingLayers() && performance.now() < deadline) {
    // A timer, not `scheduler.yield()`: that one resumes ahead of every other
    // task, so the file being waited for would never get its turn.
    await new Promise((resolve) => setTimeout(resolve, 4));
    draw();
    await Promise.resolve();
  }
}
