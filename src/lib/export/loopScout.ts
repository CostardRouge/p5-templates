import { settleLayers } from "@/lib/assets/pendingLayers";
import { yieldToEventLoop } from "./nextFrame";

/**
 * See the whole loop before keeping any frame of it.
 *
 * Something drawn on the picture may only be right once the loop is known: a
 * slider following a value the sketch works out has no ends until its lowest
 * and highest have been met. Found out while recording, they would move inside
 * the file. So the layer asks, and the capture goes round the loop once, then
 * draws the frame it was asked for. A capture nobody asked this of costs
 * nothing.
 */
type ScoutRequest = {
  totalFrames: number;
  /** Called once the loop has been round, or was stopped on the way (`whole` false). */
  onEnd: (whole: boolean) => void;
};

/** Enough to meet the highest point of a wave to about 1 % of its height, six waves to the loop. */
export const SCOUT_FRAMES = 120;

let requests: ScoutRequest[] = [];
let scouting = false;
let stopped = false;

export function requestLoopScout(request: ScoutRequest): void {
  requests.push(request);
}

/** True while frames are drawn to be looked at, never kept: nothing should sound. */
export function isScoutingLoop(): boolean {
  return scouting;
}

/** Cut the round short: the export it was for was cancelled. */
export function stopLoopScout(): void {
  stopped = scouting;
}

/** The frames to look at: the first, the last, and evenly between. */
export function scoutFrames(totalFrames: number): number[] {
  const last = Math.max(0, Math.round(totalFrames) - 1);
  const count = Math.min(last + 1, SCOUT_FRAMES);

  return Array.from({ length: count }, (_, i) => (count > 1 ? Math.round((i * last) / (count - 1)) : 0));
}

/** Go round the loop if the last draw asked for it. Says whether it did: the frame is then to be drawn again. */
async function scoutLoop(draw: (frame: number) => void): Promise<boolean> {
  if (requests.length === 0) {
    return false;
  }

  const asked = requests;

  requests = [];
  scouting = true;
  stopped = false;

  let whole = false;

  try {
    for (const frame of scoutFrames(Math.max(...asked.map(({ totalFrames }) => totalFrames)))) {
      if (stopped) {
        break;
      }

      draw(frame);
      await yieldToEventLoop();
    }

    whole = !stopped;
  } finally {
    scouting = false;
    // Asked again by the frames it drew: the round just made answers them too.
    requests = [];
    asked.forEach(({ onEnd }) => onEnd(whole));
  }

  return true;
}

/** After `draw( frame )`: wait for what was missing, look at the loop if asked, leave the frame whole. */
export async function settleFrame(draw: (frame: number) => void, frame: number): Promise<void> {
  const again = () => draw(frame);

  await settleLayers(again);

  if (await scoutLoop(draw)) {
    again();
    await settleLayers(again);
  }
}
