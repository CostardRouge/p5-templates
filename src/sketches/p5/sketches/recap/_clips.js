// ── Videos read by the second, not played ───────────────────────────────────
//
// A tile asks for a clip at a second, and gets the very frame that holds that
// second, or the nearest one it has with the word that it is not the one. That
// is what lets a grid of videos be exported: a `<video>` element runs on its
// own clock, and seeking nine of them before each captured frame is slow and
// not exact everywhere.
//
// Each tile reads through a CURSOR: a decoder that walks its clip forwards, two
// frames in hand (the one shown and the next), round and round. Only a jump
// makes it start again from a keyframe. Tiles on the same second of the same
// clip share one.
//
// `open` is the only thing here that knows how a file is decoded, so the walk
// is tested without one.

/** A step further than this is a jump: starting again is sooner than walking. */
const JUMP = 1.5;
/** Calls to `begin()` a cursor may sit out before another second takes it over. */
const SPARE = 30;
/** And before its decoder is let go. */
const IDLE = 600;
/** With nothing drawn for this long, every decoder is let go, its frame kept. */
const ASLEEP_MS = 4000;
const MOST = 128;
/**
 * How long a refused decoder waits before it is asked for again, each time. A
 * browser refuses one when too many are at work, other tabs' included: the file
 * is fine, and giving it up would put its thumbnail in an export.
 */
const AGAIN_MS = [50, 100, 200, 400, 800, 1600, 3200];
/** A second that falls a hair before its frame is that frame's. */
const HAIR = 1e-3;

const wrap = (value, length) => ((value % length) + length) % length;

/**
 * `open( url )` resolves to `{ length, frames( from ), close() }`: the clip's
 * seconds, an async iterator of `{ canvas, timestamp }` from the frame at
 * `from` on, whose canvas lasts until three more were read, and the end of it.
 * `onFrame` is called when a frame someone was waiting for has come.
 */
export function createClips({ open, onFrame = () => {} }) {
  const clips = new Map();
  let turn = 0;
  let asleep = null;

  function clipOf(url) {
    let clip = clips.get(url);

    if (!clip) {
      clip = { url, file: null, failed: false, cursors: [], last: new Map(), used: turn };
      clips.set(url, clip);

      const mine = clip;

      open(url).then(
        (file) => {
          if (clips.get(url) !== mine || !(file.length > 0)) {
            file.close();
            mine.failed = true;
          } else {
            mine.file = file;
          }

          onFrame();
        },
        (error) => {
          console.warn(`[recap] ${url} cannot be read, its thumbnail stands in:`, error);
          mine.failed = true;
          onFrame();
        },
      );
    }

    clip.used = turn;

    return clip;
  }

  // ── Walking ──

  const exact = ({ shown, next, goal }) =>
    shown !== null && next !== null && shown.at <= goal + HAIR && next.at > goal + HAIR;

  const letGo = (cursor) => {
    cursor.frames?.return?.()?.catch?.(() => {});
    cursor.frames = null;
  };

  /** The frame after the last one read, on to the clip's start when it ends. */
  async function read(cursor, { file }) {
    let step = await cursor.frames.next();

    if (step.done) {
      cursor.lap += file.length;
      cursor.frames = file.frames(0);
      step = await cursor.frames.next();
    }
    if (step.done) {
      throw new Error("the clip holds no frame");
    }

    return { canvas: step.value.canvas, at: cursor.lap + step.value.timestamp };
  }

  /** One frame further, or the two frames a jump lands between. */
  async function advance(cursor, clip) {
    const jumps = cursor.jump || !cursor.frames;

    if (jumps) {
      letGo(cursor);
      cursor.jump = false;
      cursor.goal = wrap(cursor.goal, clip.file.length);
      cursor.lap = 0;
      cursor.frames = clip.file.frames(cursor.goal + HAIR);
    }

    // The frame shown stays until both of the new ones are there.
    const shown = jumps ? await read(cursor, clip) : cursor.next;

    if (cursor.jump || cursor.closed) {
      return;
    }

    const next = await read(cursor, clip);

    if (cursor.jump || cursor.closed) {
      return;
    }

    cursor.shown = shown;
    cursor.next = next;

    // A decoder slower than the loop falls behind: a whole turn late is on time.
    while (cursor.goal - cursor.shown.at > clip.file.length) {
      cursor.goal -= clip.file.length;
    }
  }

  async function walk(cursor, clip) {
    if (cursor.walking) {
      return;
    }

    cursor.walking = true;

    let refused = 0;

    while (!cursor.closed && !clip.failed && !(exact(cursor) && !cursor.jump)) {
      try {
        await advance(cursor, clip);
        refused = 0;
      } catch (error) {
        letGo(cursor);
        cursor.jump = true;

        if (refused === AGAIN_MS.length) {
          console.warn(`[recap] ${clip.url} stopped decoding, its thumbnail stands in:`, error);
          clip.failed = true;
        } else {
          await new Promise((resolve) => setTimeout(resolve, AGAIN_MS[refused]));
          refused += 1;
        }
      }
    }

    cursor.walking = false;

    if (cursor.closed) {
      letGo(cursor);
    } else if (cursor.awaited) {
      cursor.awaited = false;
      onFrame();
    }
  }

  // ── Who reads what ──

  const close = (cursor) => {
    cursor.closed = true;

    if (!cursor.walking) {
      letGo(cursor);
    }
  };

  function cursorFor(clip, second) {
    const { length } = clip.file;
    let best = null;
    let nearest = Infinity;
    let spare = null;

    for (const cursor of clip.cursors) {
      const step = wrap(second - cursor.second, length);

      if (step < HAIR || length - step < HAIR) {
        return cursor;
      }
      // One second per turn: a cursor already asked is another tile's.
      if (cursor.turn !== turn && step <= JUMP && step < nearest) {
        best = cursor;
        nearest = step;
      }
      if (turn - cursor.turn > SPARE) {
        spare = cursor;
      }
    }

    if (best || spare) {
      return best ?? spare;
    }

    const count = [...clips.values()].reduce((total, { cursors }) => total + cursors.length, 0);

    if (count >= MOST) {
      return null;
    }

    const cursor = {
      turn,
      second,
      goal: second,
      lap: 0,
      shown: null,
      next: null,
      frames: null,
      jump: true,
      walking: false,
      awaited: false,
      closed: false,
    };

    clip.cursors.push(cursor);

    return cursor;
  }

  function sleep() {
    for (const clip of clips.values()) {
      for (const cursor of clip.cursors) {
        if (!cursor.walking) {
          letGo(cursor);
        }
      }
    }
  }

  return {
    /** Once per draw, before its tiles ask. */
    begin() {
      turn += 1;

      for (const [url, clip] of clips) {
        clip.cursors = clip.cursors.filter((cursor) => {
          const idle = turn - cursor.turn > IDLE;

          if (idle) {
            close(cursor);
          }

          return !idle;
        });

        if (turn - clip.used > IDLE && !clip.cursors.length && (clip.file || clip.failed)) {
          clip.file?.close();
          clips.delete(url);
        }
      }

      clearTimeout(asleep);
      asleep = setTimeout(sleep, ASLEEP_MS);
    },

    /** The clip's seconds; null while it loads, 0 if it never will. */
    length(url) {
      const clip = clipOf(url);

      return clip.failed ? 0 : (clip.file?.length ?? null);
    },

    /**
     * The frame at a second of a clip whose `length` is known: its canvas, and
     * whether it is the one. Until it is, `tile` is given what it last showed
     * (null at first): a loop that starts again holds its frame, without a flash.
     */
    frame(url, second, tile = 0) {
      const clip = clipOf(url);
      const cursor = clip.failed || !clip.file ? null : cursorFor(clip, second);

      if (!cursor) {
        return { canvas: null, exact: true };
      }

      let step = wrap(second - cursor.second, clip.file.length);

      // Rounding can land a hair behind: that is no step back.
      if (clip.file.length - step < HAIR) {
        step = 0;
      }

      cursor.turn = turn;
      cursor.second = second;
      cursor.goal += step;

      if (step > JUMP) {
        cursor.jump = true;
      }

      const ready = exact(cursor) && !cursor.jump;

      if (!ready) {
        cursor.awaited = true;
        void walk(cursor, clip);
      }

      const canvas = cursor.shown?.canvas ?? clip.last.get(tile) ?? null;

      clip.last.set(tile, canvas);

      return { canvas, exact: ready };
    },

    dispose() {
      clearTimeout(asleep);

      for (const clip of clips.values()) {
        clip.cursors.forEach(close);
        clip.file?.close();
      }

      clips.clear();
    },
  };
}

// ── Files ───────────────────────────────────────────────────────────────────

/** Decoded frame by frame with WebCodecs, which reads them in order and exactly. */
async function openDecoded(blob) {
  const { ALL_FORMATS, BlobSource, CanvasSink, Input } = await import("mediabunny");
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) });
  const track = await input.getPrimaryVideoTrack();

  if (!track || !(await track.canDecode())) {
    input.dispose();

    return null;
  }

  return {
    length: await track.computeDuration(),
    // Four canvases in turn: two in hand, the one being read, and one to spare.
    frames: (from) => new CanvasSink(track, { poolSize: 4 }).canvases(from),
    close: () => input.dispose(),
  };
}

/** How far apart the frames of a sought video are taken: the previews run at 20 a second. */
const SOUGHT = 1 / 20;

/** A `<video>` sought frame by frame: slower, for a browser that cannot decode the file otherwise. */
async function openSought(blob) {
  const src = URL.createObjectURL(blob);

  const element = async () => {
    const video = document.createElement("video");

    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";

    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = () => reject(new Error("the video cannot be played"));
      video.src = src;
    });

    return video;
  };

  const first = await element();

  return {
    length: first.duration,
    async *frames(from) {
      const video = await element();

      try {
        for (let n = Math.floor(from / SOUGHT + HAIR); n * SOUGHT < video.duration - HAIR; n++) {
          await new Promise((resolve) => {
            video.onseeked = resolve;
            video.currentTime = (n + 0.5) * SOUGHT;
          });

          const canvas = document.createElement("canvas");

          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          canvas.getContext("2d").drawImage(video, 0, 0);

          yield { canvas, timestamp: n * SOUGHT };
        }
      } finally {
        video.removeAttribute("src");
        video.load();
      }
    },
    close: () => URL.revokeObjectURL(src),
  };
}

export async function openClip(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const blob = await response.blob();
  const decoded = typeof VideoDecoder === "undefined" ? null : await openDecoded(blob);

  return decoded ?? openSought(blob);
}
