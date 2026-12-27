import { FILL, filled, fillOrder, travelling } from "../_wall.js";

describe("a wall that fills", () => {
  it("brings every tile in once, in the same disorder on every run", () => {
    const order = fillOrder(22);

    expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: 22 }, (_, i) => i));
    expect(order).not.toEqual(Array.from({ length: 22 }, (_, i) => i));
    expect(fillOrder(22)).toEqual(order);
  });

  it("is whole at both ends of the loop, so a still is whole and the loop closes", () => {
    expect(filled(0, 20)).toBe(20);
    expect(filled(0.999, 20)).toBe(20);
    expect(filled(FILL.from, 20)).toBe(0);
    expect(filled(FILL.to, 20)).toBe(20);
  });

  it("never takes a tile back while it fills", () => {
    let last = 0;

    for (let phase = FILL.from; phase < FILL.to; phase += 0.003) {
      const now = filled(phase, 20);

      expect(now).toBeGreaterThanOrEqual(last);
      expect(now).toBeLessThan(20);
      last = now;
    }
    expect(last).toBe(19);
  });
});

describe("a wall that travels", () => {
  const seen = (columns: number, phase: number, moved = 0) =>
    travelling(columns, phase, moved).filter((slot) => slot.at > -1 && slot.at < columns);

  it("ends its loop on the frame it started on", () => {
    expect(travelling(5, 1)).toEqual(travelling(5, 0));
    expect(travelling(5, 0, 1)[0]).toEqual({ at: -0.5, tile: 0 });
  });

  it("covers the row at every moment, and never shows a tile twice at once", () => {
    for (const moved of [0, 1]) {
      for (let phase = 0; phase < 1; phase += 0.013) {
        const slots = seen(5, phase, moved);
        const tiles = slots.map((slot) => slot.tile);

        expect(Math.min(...slots.map((slot) => slot.at))).toBeLessThanOrEqual(0);
        expect(Math.max(...slots.map((slot) => slot.at + 1))).toBeGreaterThanOrEqual(5);
        expect(new Set(tiles).size).toBe(tiles.length);
      }
    }
  });

  it("goes right to left at one speed: a ring of tiles a loop", () => {
    const at = (phase: number) => travelling(5, phase)[1].at;

    expect(at(0.05) - at(0.1)).toBeCloseTo(0.3);
    expect(at(0.1)).toBeLessThan(at(0.05));
  });
});
