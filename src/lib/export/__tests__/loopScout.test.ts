import { SCOUT_FRAMES, isScoutingLoop, requestLoopScout, scoutFrames, settleFrame, stopLoopScout } from "../loopScout";

describe("loop scout", () => {
  it("draws nothing more when nobody asks", async () => {
    const draw = jest.fn();

    await settleFrame(draw, 3);
    expect(draw).not.toHaveBeenCalled();
  });

  it("looks at the first frame, the last, and no more than it needs", () => {
    expect(scoutFrames(1)).toEqual([0]);
    expect(scoutFrames(4)).toEqual([0, 1, 2, 3]);

    const frames = scoutFrames(720);

    expect(frames).toHaveLength(SCOUT_FRAMES);
    expect([frames[0], frames.at(-1)]).toEqual([0, 719]);
  });

  it("goes round once, then draws the frame it was asked for", async () => {
    const seen: [number, boolean][] = [];
    const onEnd = jest.fn();
    const draw = (frame: number) => {
      seen.push([frame, isScoutingLoop()]);
    };

    requestLoopScout({
      totalFrames: 3,
      onEnd,
    });
    await settleFrame(draw, 1);
    expect(seen).toEqual([
      [0, true],
      [1, true],
      [2, true],
      [1, false],
    ]);
    expect(onEnd).toHaveBeenCalledWith(true);

    await settleFrame(draw, 2);
    expect(seen).toHaveLength(4);
  });

  it("stops on the way, and says it did not see everything", async () => {
    const onEnd = jest.fn();
    const draw = jest.fn((frame: number) => {
      if (frame === 5) {
        stopLoopScout();
      }
    });

    requestLoopScout({
      totalFrames: 60,
      onEnd,
    });
    await settleFrame(draw, 0);
    expect(draw).toHaveBeenCalledTimes(7);
    expect(onEnd).toHaveBeenCalledWith(false);
    expect(isScoutingLoop()).toBe(false);
  });
});
