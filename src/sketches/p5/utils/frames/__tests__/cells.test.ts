import { ContentItemSchema } from "@/types/sketch.types";
import { cellsOf, cellsThisFrame, densityOf, regionOf, windowOf, withLook, zoneOf } from "../cells.js";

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

  it("opens the loop on the look asked for, and goes round from there", () => {
    const at = (opensOn: number, now: number) =>
      cellsOf(frames({ layout: "inset", play: true, opensOn, looks: [{ a: 1 }, { a: 2 }, { a: 3 }] }), now)[0].look;

    expect([0, 0.34, 0.67].map((now) => at(2, now))).toEqual([1, 2, 0]);
    expect([0, 1].map((opensOn) => at(opensOn, 0))).toEqual([0, 0]);
  });
});

describe("a grid and its band", () => {
  const foot = { y: 0.8, h: 0.2 };
  const head = { y: 0, h: 0.2 };

  it("stands beside its band with full cells unless told otherwise, and only a grid does", () => {
    expect(frames()).toMatchObject({ area: "fill" });
    expect(zoneOf(frames(), foot)).toEqual({ x: 0, y: 0, w: 1, h: 0.8 });
    expect(zoneOf(frames(), head)).toEqual({ x: 0, y: 0.2, w: 1, h: 0.8 });
    expect(zoneOf(frames({ area: "under" }), foot)).toBeNull();
    expect(zoneOf(frames(), null)).toBeNull();
    expect(zoneOf(frames({ layout: "strips" }), foot)).toBeNull();
    expect(zoneOf(frames({ layout: "inset" }), foot)).toBeNull();
    // A band that leaves next to nothing: the sheet stays under it.
    expect(zoneOf(frames(), { y: 0.1, h: 0.9 })).toBeNull();
  });

  it("is the very same sheet as before without a band, to the last bit", () => {
    const item = frames({ columns: 7, rows: 3 });
    const cells = cellsOf(item, 0, zoneOf(item, null));

    cells.forEach((cell, i) => {
      expect(cell.x).toBe((i % 7) / 7);
      expect(cell.y).toBe(Math.floor(i / 7) / 3);
      expect(cell.w).toBe(1 / 7);
      expect(cell.h).toBe(1 / 3);
    });
    expect(cellsOf(frames({ columns: 7, rows: 3, area: "under" }), 0, null)).toEqual(cells);
  });

  it("fills what the band leaves, each cell showing the middle of its frame", () => {
    const item = frames({ columns: 5, rows: 5 });
    const cells = cellsOf(item, 0, zoneOf(item, foot));

    expect(regionOf(cells).h).toBeCloseTo(0.8);
    expect(cells[24].y + cells[24].h).toBeCloseTo(0.8);
    // Wider than the canvas' shape: the frame loses its head and its foot, evenly.
    expect(cells[0]).toMatchObject({ sx: 0, sw: 1 });
    expect(cells[0].sh).toBeCloseTo(0.8);
    expect(cells[0].sy).toBeCloseTo(0.1);

    const under = cellsOf(item, 0, zoneOf(item, head));

    expect(under[0].y).toBeCloseTo(0.2);
  });

  it("keeps every frame whole, as large as they fit, the grid in the middle of what is left", () => {
    const item = frames({ columns: 5, rows: 5, area: "whole" });
    const cells = cellsOf(item, 0, zoneOf(item, foot));
    const region = regionOf(cells);

    expect(cells.every((cell) => cell.sx === 0 && cell.sy === 0 && cell.sw === 1 && cell.sh === 1)).toBe(true);
    expect(cells[0].w).toBeCloseTo(cells[0].h);
    expect(region.w).toBeCloseTo(0.8);
    expect(region.x).toBeCloseTo(0.1);
    expect(region.y).toBeCloseTo(0);
    expect(region.h).toBeCloseTo(0.8);

    // With no band, a sheet of three columns and five rows still shows whole frames.
    const tall = regionOf(cellsOf(frames({ columns: 3, rows: 5, area: "whole" })));

    expect(tall.w).toBeCloseTo(0.6);
    expect(tall.x).toBeCloseTo(0.2);
    expect(tall.h).toBeCloseTo(1);
  });

  it("spreads the loop and the looks the same way wherever the sheet stands", () => {
    const item = frames({ columns: 4, rows: 4, looks: [{ a: 1 }, { a: 2 }, { a: 3 }] });
    const pick = (cells: ReturnType<typeof cellsOf>) => cells.map((cell) => [cell.phase, cell.look]);

    expect(pick(cellsOf(item, 0, zoneOf(item, foot)))).toEqual(pick(cellsOf(item)));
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
