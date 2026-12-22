/**
 * What the pads of the connected controller should show — published by the
 * editor, read by the engine, never written to the document.
 *
 * The editor knows which option a row of buttons holds; the engine owns the MIDI
 * output and knows which port is open. Neither imports the other: the same
 * module-singleton shape as `declaredBindings` and `channelBridge` carries the
 * wish list across, keyed by ABSTRACT control (`pad.3`) so the editor never
 * names a note number.
 */

export interface PadLedEntry {
  /** Abstract pad control, e.g. `"pad.3"`. */
  control: string;
  /** Palette index 0–127; 0 is off. */
  color: number;
}

let wishes: PadLedEntry[] = [];

/** Replace the wish list. An empty one switches every pad off. */
export function publishPadLeds( next: PadLedEntry[] ): void {
  wishes = next;
}

/**
 * The live wish list. The SAME array until the next publish, which is how the
 * engine's per-frame read knows there is nothing to send.
 */
export function getPadLeds(): PadLedEntry[] {
  return wishes;
}
