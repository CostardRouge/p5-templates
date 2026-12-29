import { cleanNames, moveName, toggleName } from "../sketchList";

describe("a list of sketches", () => {
  it("keeps each name once, trimmed, and drops what is not one", () => {
    expect(cleanNames([" rings-v1 ", "flame", "", "rings-v1", null, 3, "smoke"])).toEqual([
      "rings-v1",
      "flame",
      "smoke",
    ]);
  });

  it("puts a sketch that comes in first, and takes out one that was there", () => {
    expect(toggleName(["a", "b"], "c")).toEqual(["c", "a", "b"]);
    expect(toggleName(["a", "b", "c"], "b")).toEqual(["a", "c"]);
  });

  it("moves a sketch to where another stands, either way", () => {
    expect(moveName(["a", "b", "c", "d"], "a", "c")).toEqual(["b", "c", "a", "d"]);
    expect(moveName(["a", "b", "c", "d"], "d", "b")).toEqual(["a", "d", "b", "c"]);
    expect(moveName(["a", "b"], "a", "a")).toEqual(["a", "b"]);
    expect(moveName(["a", "b"], "a", "nobody")).toEqual(["a", "b"]);
  });
});
