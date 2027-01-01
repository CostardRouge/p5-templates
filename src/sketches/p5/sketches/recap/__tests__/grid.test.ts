import { buildGrid, cameraAt, inView, MOVES, movesOf, playback, PRESETS, tileIn } from "../_grid.js";

const REEL = 1080 / 1920;
const plans = PRESETS.map((preset) => ({ preset, plan: buildGrid(movesOf(preset), REEL) }));
const phases = Array.from({ length: 200 }, (_, index) => index / 200);

describe("the grid's camera", () => {
  it.each(plans)("$preset.name: never looks outside the grid, and shows it whole once", ({ plan }) => {
    let widest = 0;

    for (const phase of phases) {
      const { w, x, y } = cameraAt(plan, phase);

      expect(w).toBeGreaterThan(0);
      expect(x).toBeGreaterThanOrEqual(-1e-9);
      expect(y).toBeGreaterThanOrEqual(-1e-9);
      expect(x + w).toBeLessThanOrEqual(1 + 1e-9);
      expect(y + w).toBeLessThanOrEqual(1 + 1e-9);
      widest = Math.max(widest, w);
    }

    expect(widest).toBe(1);
  });

  it("moves without a jump, but where the loop ends on a cut", () => {
    for (const { plan } of plans) {
      for (let phase = 0; phase < 0.999; phase += 0.0005) {
        const a = cameraAt(plan, phase);
        const b = cameraAt(plan, phase + 0.0005);

        expect(Math.abs(Math.log(a.w / b.w))).toBeLessThan(0.12);
      }
    }
  });

  it("closes its loop when it travels back", () => {
    const plan = buildGrid({ ...MOVES, camera: { ...MOVES.camera, end: "back" } }, REEL);
    const a = cameraAt(plan, 0);
    const b = cameraAt(plan, 0.99999);

    expect(b.w).toBeCloseTo(a.w, 3);
    expect(b.x).toBeCloseTo(a.x, 3);
  });

  it("fills the picture with the tile at zoom 1, and shows the whole grid at zoom 0", () => {
    const on = (zoom: number) => {
      const plan = buildGrid({ ...MOVES, camera: { ...MOVES.camera, tiles: ["1,1"], zoom } }, REEL);

      return tileIn(plan, 4, cameraAt(plan, 0));
    };

    expect(on(1)).toEqual({
      x: expect.closeTo(0),
      y: expect.closeTo(0),
      w: expect.closeTo(1),
      h: expect.closeTo(1),
    });
    expect(on(0).w).toBeCloseTo(1 / 3);
  });

  it("keeps the cells at 4:5 when asked", () => {
    const plan = buildGrid({ ...MOVES, grid: { ...MOVES.grid, cells: "keep" } }, REEL);

    for (const cell of plan.cells) {
      expect((cell.w / cell.h) * REEL).toBeCloseTo(0.8);
    }
  });

  it("drops a tile picked on a larger grid, and falls back to the first", () => {
    const at = (tiles: string[]) =>
      buildGrid({ grid: { columns: 2, rows: 2 }, camera: { animation: "tour", tiles } }, REEL).path;

    expect(at(["4,4", "1,1"])).toEqual([3]);
    expect(at(["4,4"])).toEqual([0]);
  });

  it("goes through every tile once, from the one picked", () => {
    for (const order of ["rows", "snake", "spiral", "shuffle"]) {
      const { path } = buildGrid(
        { grid: { columns: 4, rows: 3 }, camera: { animation: "tour", stops: "all", order, tiles: ["2,1"] } },
        REEL,
      );

      expect(path[0]).toBe(6);
      expect([...path].sort((a, b) => a - b)).toEqual(Array.from({ length: 12 }, (_, index) => index));
    }
  });

  it("holds something even with every time at zero", () => {
    const plan = buildGrid({ timing: { tile: 0, move: 0, grid: 0 } }, REEL);

    expect(cameraAt(plan, 0.5)).toEqual({ w: 1, x: 0, y: 0 });
  });

  it("sees the tile it is on, and not the far one", () => {
    const { plan } = plans[1];

    expect(inView(tileIn(plan, 4, cameraAt(plan, 0)))).toBe(true);
    expect(inView(tileIn(plan, 0, cameraAt(plan, 0)))).toBe(false);
  });
});

describe("which videos play", () => {
  // Out of the center tile of nine.
  const { plan } = plans[1];
  const count = (play: string, phase: number) => {
    const film = playback(plan, { play }, 5);

    return plan.cells.filter((_, tile) => film.at(tile, phase, 9).on).length;
  };

  it("follows the choice, on the tile then on the grid", () => {
    expect([count("always", 0.1), count("always", 0.9)]).toEqual([9, 9]);
    expect([count("tile", 0.1), count("tile", 0.9)]).toEqual([1, 0]);
    expect([count("grid", 0.1), count("grid", 0.9)]).toEqual([0, 9]);
    expect([count("seen", 0.1), count("seen", 0.9)]).toEqual([1, 1]);
    expect([count("never", 0.1), count("never", 0.9)]).toEqual([0, 0]);
  });

  it("switches when the camera leaves, is halfway, or arrives", () => {
    // The move runs from 0.25 to 0.45 of the loop.
    const at = (switches: string, phase: number) => playback(plan, { play: "grid", switches }, 5).at(0, phase, 9).on;

    expect([at("leave", 0.24), at("leave", 0.26)]).toEqual([false, true]);
    expect([at("half", 0.34), at("half", 0.36)]).toEqual([false, true]);
    expect([at("arrive", 0.44), at("arrive", 0.46)]).toEqual([false, true]);
  });

  it("closes its loop on whole turns of the clip", () => {
    const film = playback(plan, { play: "always", turns: 2 }, 5);

    expect(film.at(3, 0, 9).second).toBe(0);
    expect(film.at(3, 0.25, 9).second).toBeCloseTo(4.5);
    expect(film.at(3, 0.5, 9).second).toBeCloseTo(0);
    expect(film.at(3, 0.9999, 9).second).toBeCloseTo(9, 1);
  });

  it("runs at its speed from the moment it starts, and holds its frame after", () => {
    const grid = playback(plan, { play: "grid", speed: 2 }, 5);

    expect(grid.at(0, 0.2, 9).second).toBe(0);
    expect(grid.at(0, 0.45, 9).second).toBeCloseTo(2, 1);

    const tile = playback(plan, { play: "tile" }, 5);

    expect(tile.at(4, 0.6, 9).second).toBeCloseTo(1.25, 1);
    expect(tile.at(4, 0.9, 9).second).toBe(tile.at(4, 0.6, 9).second);
  });

  it("covers a still video only when asked, and uncovers it in a fade", () => {
    const at = (still: string, phase: number) => playback(plan, { play: "grid", still }, 5).at(0, phase, 9).cover;

    expect(at("frame", 0.1)).toBe(0);
    expect(at("cover", 0.1)).toBe(1);
    expect(at("cover", 0.275)).toBeCloseTo(0.5, 1);
    expect(at("cover", 0.9)).toBe(0);
  });

  it("keeps the last frame across a loop whose camera travels back", () => {
    const back = buildGrid({ ...movesOf(PRESETS[1]), camera: { ...plan.camera, direction: "in", end: "back" } }, REEL);
    const film = playback(back, { play: "tile" }, 5);

    expect(film.at(4, 0.999, 9).second).toBeCloseTo(film.at(4, 0, 9).second, 1);
    expect(film.at(4, 0, 9).second).toBeGreaterThan(0);
  });
});
