import { ContentItemSchema } from "@/types/sketch.types";
import { cellsOf, cellsThisFrame, densityOf, windowOf, withLook } from "../cells.js";

const frames = (seed: Record<string, unknown> = {}) =>
  ContentItemSchema.parse({
    type: "frames",
    ...seed,
  });

describe("an inset: the frame small on its own blur", () => {
  it("is the whole frame once, and its window keeps the canvas' shape and never leaves it", () => {
    expect(cellsOf(frames({ layout: "inset" }))).toEqual([
      { x: 0, y: 0, w: 1, h: 1, sx: 0, sy: 0, sw: 1, sh: 1, phase: 0, look: null },
    ]);
    expect(windowOf(frames({ layout: "inset" }))).toEqual({ x: 0.2, y: 0.2, w: 0.6, h: 0.6 });

    const corner = windowOf(frames({ layout: "inset", window: 0.5, center: { x: 1, y: 0 } }));

    expect(corner).toEqual({ x: 0.5, y: 0, w: 0.5, h: 0.5 });
  });

  it("has no window at 0, and no other layout has one", () => {
    expect(windowOf(frames({ layout: "inset", window: 0 }))).toBeNull();
    expect(windowOf(frames({ layout: "single" }))).toBeNull();
  });

  it("holds its first look, and playing gives each an equal share of the loop", () => {
    const item = (play: boolean) => frames({ layout: "inset", play, looks: [{ a: 1 }, { a: 2 }, { a: 3 }] });
    const lookAt = (now: number) => cellsOf(item(true), now)[0].look;

    expect(cellsOf(item(false), 0.9)[0].look).toBe(0);
    expect([0, 0.33, 0.34, 0.66, 0.67, 0.999, 1, 1.5].map(lookAt)).toEqual([0, 0, 1, 1, 2, 2, 0, 1]);
  });
});

describe("cellsOf", () => {
  it("spreads the loop over the sheet, in reading order", () => {
    const cells = cellsOf(frames());

    expect(cells).toHaveLength(25);
    expect(cells[0]).toMatchObject({ x: 0, y: 0, phase: 0, look: null });
    expect(cells[13]).toMatchObject({ x: 3 / 5, y: 2 / 5 });
    expect(cells[13].phase).toBeCloseTo(13 / 25);
  });

  it("shows looks side by side at the same moment, each its own part of the frame", () => {
    const cells = cellsOf(frames({ layout: "strips", moment: 0.4, looks: [{}, { a: 1 }] }));

    expect(cells.map((cell) => [cell.x, cell.sx, cell.phase, cell.look])).toEqual([
      [0, 0, 0.4, 0],
      [0.5, 0.5, 0.4, 1],
    ]);
  });

  it("cuts a frame into panels that meet, and never leaves it", () => {
    const panel = (x: number) => cellsOf(frames({ layout: "single", zoom: 3, center: { x, y: 0.5 } }))[0];

    expect(panel(1 / 6).sx).toBeCloseTo(0);
    expect(panel(0.5).sx).toBeCloseTo(panel(1 / 6).sx + panel(1 / 6).sw);
    expect(panel(1).sx + panel(1).sw).toBeCloseTo(1);
  });

  it("asks for more pixels up close and fewer on a sheet", () => {
    expect(densityOf(cellsOf(frames({ layout: "single", zoom: 3 })), 1350)).toBeCloseTo(3);
    expect(densityOf(cellsOf(frames({ layout: "single", zoom: 4 })), 1350)).toBeCloseTo(4096 / 1350);
    expect(densityOf(cellsOf(frames()), 1350)).toBeLessThan(0.5);
  });
});

describe("withLook", () => {
  it("lays a look over the parameters without touching them", () => {
    const own = { peaks: { length: 1, width: 2 }, colors: [1, 2] };

    expect(withLook(own, { peaks: { length: 9 }, colors: [3] })).toEqual({
      peaks: { length: 9, width: 2 },
      colors: [3],
    });
    expect(own.peaks.length).toBe(1);
  });
});

describe("cellsThisFrame", () => {
  it("starts with one cell, since nothing says yet what one costs", () => {
    expect(cellsThisFrame({}, 0)).toBe(1);
    expect(cellsThisFrame({ cells: 1, at: null }, 500)).toBe(1);
  });

  it("doubles while frames come fast, and halves after one that came late", () => {
    expect(cellsThisFrame({ cells: 4, at: 100 }, 116)).toBe(8);
    expect(cellsThisFrame({ cells: 4, at: 100 }, 145)).toBe(4);
    expect(cellsThisFrame({ cells: 4, at: 100 }, 430)).toBe(2);
    expect(cellsThisFrame({ cells: 1, at: 100 }, 430)).toBe(1);
  });
});
