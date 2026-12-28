/**
 * @jest-environment node
 */
import { COLUMNS, TALLEST, heightAt, landHeights, plainAt, reachAt, skyline } from "../_land.js";
import {
  INDEX_CELLS,
  describeDates,
  growthOf,
  layoutThreads,
  lensAt,
  lookOf,
  orderThreads,
  packLayout,
  weightOf,
} from "../_layout.js";

type Thread = {
  rank: number;
  family: string;
  hue: number;
  light: number;
  vivid: number;
  quiet: number;
  busy: number;
};

const thread = (rank: number, more: Partial<Thread> = {}): Thread => ({
  rank,
  family: "a",
  hue: 0,
  light: 0.5,
  vivid: 0.5,
  quiet: 0,
  busy: 0,
  ...more,
});
const year = (count: number) =>
  Array.from(
    {
      length: count,
    },
    (_, rank) => thread(rank),
  );
const same = () => 1;

describe("a year laid out as threads", () => {
  it("fills 0..1 with no hole and no overlap", () => {
    const laid = layoutThreads(year(158), {
      weigh: (_: Thread, index: number) => 1 + (index % 7),
    });

    expect(laid).toHaveLength(158);
    expect(laid[0].start).toBe(0);
    expect(laid[157].end).toBeCloseTo(1, 9);
    laid.slice(1).forEach(({ start }, index) => {
      expect(start).toBe(laid[index].end);
    });
  });

  it("deals every thread out once, each strand in its own part", () => {
    for (const deal of ["dealt", "runs"]) {
      const laid = layoutThreads(year(20), {
        weigh: same,
        groups: 3,
        deal,
      });

      expect(new Set(laid.map(({ thread: { rank } }) => rank)).size).toBe(20);
      laid.forEach(({ start, end }) => {
        expect(Math.floor(start * 3 + 1e-9)).toBe(Math.ceil(end * 3 - 1e-9) - 1);
      });
    }
  });

  it("grows in the order the sketches came, and leaves the rest of the room empty unless told to fill", () => {
    const half = {
      weigh: same,
      grown: 0.5,
    };
    const open = layoutThreads(year(100), half);
    const full = layoutThreads(year(100), {
      ...half,
      fill: true,
    });

    expect(open.at(-1)!.end).toBeLessThan(0.7);
    expect(full.at(-1)!.end).toBeCloseTo(1, 9);
    expect(open[0].end - open[0].start).toBeCloseTo(0.01, 9);
    expect(
      layoutThreads(year(100), {
        weigh: same,
        grown: 0,
      }),
    ).toEqual([]);
    expect(growthOf(99, 100, 1)).toBe(1);
  });

  it("closes the lens on the loop", () => {
    const lens = {
      amount: 4,
      width: 6,
    };

    expect(
      lensAt(0, 100, {
        ...lens,
        position: 0.999,
      }),
    ).toBeGreaterThan(4);
    expect(
      lensAt(3, 100, {
        ...lens,
        position: 0,
      }),
    ).toBeCloseTo(
      lensAt(3, 100, {
        ...lens,
        position: 1,
      }),
      12,
    );
  });

  it("reads silence and full days off the dates", () => {
    const [first, second, third] = describeDates(
      ["2026-01-12", "2026-01-12", "2026-06-01"].map((createdAt) => ({
        createdAt,
      })),
    );

    expect([first.quiet, second.quiet, third.quiet]).toEqual([11, 0, 140]);
    expect(first.busy).toBe(1);
    expect(third.busy).toBe(0.5);
    expect(weightOf(third, "quiet", 1)).toBeGreaterThan(weightOf(second, "quiet", 1));
    expect(weightOf(third, "quiet", 0)).toBe(1);
  });

  it("orders by hue with the greys last, and keeps equals in the order they came", () => {
    const grey = lookOf([[90, 90, 92]], [1]);
    const red = lookOf([[220, 20, 20]], [1]);
    const threads = [thread(0, grey), thread(1, red), thread(2, red)];

    expect(orderThreads(threads, "hue", false).map(({ rank }: Thread) => rank)).toEqual([1, 2, 0]);
    expect(orderThreads(threads, "date", true).map(({ rank }: Thread) => rank)).toEqual([2, 1, 0]);
  });

  it("packs an index that never starts past the thread it looks for", () => {
    const laid = layoutThreads(year(158), {
      weigh: (_: Thread, index: number) => (index === 40 ? 300 : 0.2),
    });
    const { index } = packLayout(laid, 158, () => 1);

    for (let cell = 0; cell < INDEX_CELLS; cell++) {
      const from = index[cell * 4] * 256 + index[cell * 4 + 1];
      const wanted = laid.findIndex(({ end }) => end > cell / INDEX_CELLS + 1e-4);

      expect(from).toBeLessThanOrEqual(wanted === -1 ? laid.length : wanted);
      expect((wanted === -1 ? laid.length : wanted) - from).toBeLessThan(48);
    }
  });
});

describe("the land", () => {
  const input = {
    detail: 2.4,
    change: 5,
    ridge: 0.35,
    seed: 5.48,
    swell: [0.3, 0],
  };

  it("keeps its heights where the bytes can hold them", () => {
    for (let i = 0; i < 4000; i++) {
      const h = heightAt((i % 97) / 97, i / 4000, {
        ...input,
        ridge: (i % 3) / 2,
      });

      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThanOrEqual(TALLEST);
    }
  });

  it("never lets the skyline miss a hill, whatever the scroll", () => {
    const view = {
      height: 0.36,
      horizon: 0.3,
      depth: 0.5,
      busy: 0.6,
    };
    const threads = year(60).map((entry) => ({
      ...entry,
      busy: (entry.rank % 10) / 10,
    }));
    const laid = layoutThreads(threads, {
      weigh: same,
    });
    const heights = landHeights(threads, input);

    for (const scroll of [0, 0.37, 0.995]) {
      const { tops, first } = skyline(laid, heights, scroll, view);

      for (let row = 0; row < 60; row++) {
        const { thread: shown, start, end } = laid[(first - row + 60) % 60];
        const middle = (start + end) / 2 + scroll;
        const here = middle >= 1 ? middle - 1 : middle;

        for (const column of [0, 99, COLUMNS - 2]) {
          const edge = plainAt(here, view) - heights[shown.rank * COLUMNS + column] * reachAt(here, shown.busy, view);

          expect(tops[row * (COLUMNS - 1) + column]).toBeLessThanOrEqual(edge);
        }
      }
    }
  });
});
