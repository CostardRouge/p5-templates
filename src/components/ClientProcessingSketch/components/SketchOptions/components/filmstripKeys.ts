/**
 * The arrow keys of the filmstrip: on a thumbnail, Left and Right go to the
 * neighbouring slide. Kept apart from the component so the rule is read, and
 * tested, without a DOM.
 */

type ArrowKeyEvent = {
  key: string;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
};

/** -1 for Left, 1 for Right, 0 for any other key or an arrow held with a modifier (the browser's own shortcut). */
export function arrowStep(event: ArrowKeyEvent): -1 | 0 | 1 {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return 0;
  }

  if (event.key === "ArrowLeft") {
    return -1;
  }

  return event.key === "ArrowRight" ? 1 : 0;
}

/** The slide a step leads to from `index`, or null at either end of the deck: the strip does not wrap. */
export function slideAfterStep(index: number, step: -1 | 0 | 1, count: number): number | null {
  const next = index + step;

  if (!step || !Number.isInteger(index) || next < 0 || next >= count) {
    return null;
  }

  return next;
}
