/** @jest-environment node */

const surface = {
  width: 1000,
  height: 1000,
  createVector: (x = 0, y = 0) => ({ x, y }),
  push: jest.fn(),
  pop: jest.fn(),
  translate: jest.fn(),
  rotate: jest.fn(),
  image: jest.fn(),
};

jest.mock("../sketch.js", () => ({ getP5: () => surface }));
jest.mock("../options.js", () => ({ __esModule: true, default: {} }));
jest.mock("../shapes.js", () => ({ __esModule: true, default: {} }));
jest.mock("@/p5/utils/common.js", () => ({ getAsset: jest.fn() }));

import imageUtils from "../imageUtils.js";

const draw = (img: unknown) => {
  const callback = jest.fn();

  imageUtils.marginImage({ img, center: true, callback });

  return callback;
};

describe("marginImage", () => {
  beforeEach(() => jest.clearAllMocks());

  it("draws a photo and hands back its center", () => {
    const callback = draw({ width: 400, height: 200 });

    expect(surface.image).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith(500, 500, 1000, 500);
  });

  // `photo.img` is null once a load fails, and `photo.img ?? photo` is then the asset.
  it.each([
    ["null", null],
    ["undefined", undefined],
    ["the asset of a failed photo", { path: "missing.jpg", img: null }],
  ])("draws nothing and calls nobody back for %s", (_name, img) => {
    const callback = draw(img);

    expect(surface.push).not.toHaveBeenCalled();
    expect(surface.image).not.toHaveBeenCalled();
    expect(callback).not.toHaveBeenCalled();
  });
});
