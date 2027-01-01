import { createClips } from "../_clips.js";

const LENGTH = 9;
const RATE = 20;
const flush = () => new Promise((resolve) => setTimeout(resolve));

/** A clip of nine seconds whose "canvas" is the number of its frame, counting what is opened. */
function fakeFile({ refusals = 0 } = {}) {
  const opened: number[] = [];
  let read = 0;

  return {
    opened,
    read: () => read,
    open: async () => ({
      length: LENGTH,
      async *frames(from: number) {
        opened.push(from);

        if (opened.length <= refusals) {
          throw new Error("too many decoders");
        }

        for (let n = Math.floor(from * RATE); n < LENGTH * RATE; n++) {
          read++;
          yield { canvas: n, timestamp: n / RATE };
        }
      },
      close: () => {},
    }),
  };
}

type Clips = ReturnType<typeof createClips>;

/** Ask again until the frame is the one, as a capture does. */
async function settle(clips: Clips, second: number, url = "a") {
  for (let tries = 0; tries < 50; tries++) {
    clips.begin();

    if (clips.length(url)) {
      const { canvas, exact } = clips.frame(url, second);

      if (exact) {
        return canvas as unknown as number;
      }
    }

    await flush();
  }

  throw new Error("never settled");
}

describe("a clip read by the second", () => {
  let clips: Clips;

  afterEach(() => clips.dispose());

  it("gives the frame that holds the second, and walks without starting again", async () => {
    const file = fakeFile();

    clips = createClips({ open: file.open as never });

    for (let n = 0; n < 120; n++) {
      const second = n / 30;

      expect(await settle(clips, second)).toBe(Math.floor(second * RATE + 1e-6));
    }

    expect(file.opened).toHaveLength(1);
  });

  it("goes round at its end, back on the first frame", async () => {
    const file = fakeFile();

    clips = createClips({ open: file.open as never });

    expect(await settle(clips, 8.9)).toBe(178);
    expect(await settle(clips, 8.99)).toBe(179);
    expect(await settle(clips, 0.02)).toBe(0);
    expect(await settle(clips, 0.06)).toBe(1);
    // Once for the jump to 8.9, once for the next lap.
    expect(file.opened).toHaveLength(2);
  });

  it("starts again on a jump, either way", async () => {
    const file = fakeFile();

    clips = createClips({ open: file.open as never });
    await settle(clips, 1);

    expect(await settle(clips, 6)).toBe(120);
    expect(await settle(clips, 4)).toBe(80);
    expect(file.read()).toBeLessThan(10);
  });

  it("keeps each tile its own second, and shares one when they agree", async () => {
    const file = fakeFile();
    const seen: unknown[][] = [];

    clips = createClips({ open: file.open as never });
    await settle(clips, 0);

    for (let n = 0; n < 60; n++) {
      clips.begin();

      const second = n / 30;
      const now = [second, second + 1, second].map((at) => clips.frame("a", at));

      await flush();
      seen.push(now.map(({ canvas }) => canvas));
    }

    const [one, other, same] = seen[59] as number[];

    expect(same).toBe(one);
    expect(other - one).toBeGreaterThanOrEqual(19);
    expect(file.opened.length).toBeLessThanOrEqual(3);
  });

  it("holds a tile's last frame until the one it jumps to has come", async () => {
    clips = createClips({ open: fakeFile().open as never });
    await settle(clips, 5);
    clips.begin();
    expect(clips.frame("a", 0)).toEqual({ canvas: 100, exact: false });
    expect(await settle(clips, 0)).toBe(0);
  });

  it("asks again for a decoder the browser refused, and only gives up after a while", async () => {
    jest.useFakeTimers({ advanceTimers: 200 });
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});

    try {
      const busy = fakeFile({ refusals: 3 });

      clips = createClips({ open: busy.open as never });
      clips.begin();
      clips.length("a");
      await flush();
      clips.frame("a", 1);
      await jest.advanceTimersByTimeAsync(1000);
      expect(clips.frame("a", 1)).toEqual({ canvas: 20, exact: true });
      expect(warn).not.toHaveBeenCalled();
      clips.dispose();

      clips = createClips({ open: fakeFile({ refusals: 99 }).open as never });
      clips.begin();
      clips.length("a");
      await flush();
      clips.frame("a", 1);
      await jest.advanceTimersByTimeAsync(10000);
      expect(clips.length("a")).toBe(0);
      expect(warn).toHaveBeenCalledTimes(1);
    } finally {
      warn.mockRestore();
      jest.useRealTimers();
    }
  });

  it("says when a frame that was missing has come", async () => {
    const onFrame = jest.fn();

    clips = createClips({ open: fakeFile().open as never, onFrame });
    await settle(clips, 1);
    onFrame.mockClear();

    clips.begin();
    expect(clips.frame("a", 1.5).exact).toBe(false);
    await flush();
    expect(onFrame).toHaveBeenCalledTimes(1);
  });

  it("gives up on a file it cannot read, and holds nothing up", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});

    clips = createClips({ open: (() => Promise.reject(new Error("no"))) as never });
    clips.begin();
    expect(clips.length("a")).toBeNull();
    await flush();
    expect(clips.length("a")).toBe(0);
    expect(clips.frame("a", 1)).toEqual({ canvas: null, exact: true });
    warn.mockRestore();
  });
});
