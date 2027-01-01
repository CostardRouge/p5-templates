// ── The step on screen, for whatever names it ───────────────────────────────
//
// A slide that plays several looks in one loop (a reel of scenes, a window
// whose looks take turns, a montage) says here which one is showing, and in
// which words. A band drawn over it reads them when it is told to follow.
//
// Written and read inside one pass over the layers, and emptied at its start:
// nothing outlives a frame, so a capture reads what the preview reads.
//
// Import-free, like picture.js: the layers write it and the band reads it.

let step = null;

/** A new pass over the layers starts: no step is known. */
export function forgetStep() {
  step = null;
}

/**
 * What is on screen now. Empty words are a step that has none, which leaves
 * the band its own. `sketch`: the one a reel is showing, when its scenes are
 * different sketches.
 *
 * @param { { title?: string, label?: string, sketch?: string } | null | undefined } words
 */
export function noteStep(words) {
  step = {
    title: String(words?.title ?? "").trim(),
    label: String(words?.label ?? "").trim(),
    sketch: String(words?.sketch ?? ""),
  };
}

/** The last step noted in this pass, or null. */
export function stepOnScreen() {
  return step;
}
