import {
  beginLayers,
  boxCoversCanvas,
  hasSounded,
  layersBelow,
  noteLayer,
  noteMovingLayer,
  notePage,
  noteSound,
  pageIsCovered,
  pageWasDrawn,
  pictureChanged,
  pictureVersion,
  resetPicture,
  setCoverTest,
} from "../picture.js";

describe("what lies under a layer", () => {
  const pass = (moving: boolean) => {
    beginLayers();
    noteLayer("slide:0:0:frames");

    if (moving) {
      noteMovingLayer("slide:0:1:text");
    }

    const under = layersBelow();

    noteMovingLayer("global:1:hud-badge");

    return under;
  };

  it("reads the same from one pass to the next under layers that say their changes", () => {
    expect(pass(false)).toBe(pass(false));
  });

  it("never reads the same under a layer that does not say", () => {
    expect(pass(true)).not.toBe(pass(true));
  });

  it("does not count what is drawn over it", () => {
    // The badge above moves on every pass: the reading under it stands.
    const first = pass(false);

    expect(layersBelow()).not.toBe(first);
    expect(pass(false)).toBe(first);
  });

  it("changes with the page, and with any layer that says it drew", () => {
    const before = pictureVersion();

    notePage(false);
    expect(pictureVersion()).toBe(before);
    expect(pageWasDrawn()).toBe(false);
    notePage(true);
    expect(pictureVersion()).toBe(before + 1);
    expect(pageWasDrawn()).toBe(true);
    pictureChanged();
    expect(pictureVersion()).toBe(before + 2);
  });
});

describe("a page hidden by a layer", () => {
  afterEach(() => setCoverTest(null));

  it("is drawn unless the layers say it is hidden", () => {
    expect(pageIsCovered()).toBe(false);
    setCoverTest(() => true);
    expect(pageIsCovered()).toBe(true);
    setCoverTest(() => undefined);
    expect(pageIsCovered()).toBe(false);
  });

  it("is drawn when the question fails: a doubt is a sketch drawn", () => {
    setCoverTest(() => {
      throw new Error("no slide");
    });
    expect(pageIsCovered()).toBe(false);
  });

  it("remembers a sound until the next sketch", () => {
    resetPicture();
    expect(hasSounded()).toBe(false);
    noteSound();
    expect(hasSounded()).toBe(true);
    resetPicture();
    expect(hasSounded()).toBe(false);
  });
});

describe("boxCoversCanvas", () => {
  const covers = (item: object, width = 1080, height = 1350) => boxCoversCanvas(item, 1080, 1350, width, height);

  it("takes a layer left as it is added for the whole canvas", () => {
    expect(covers({})).toBe(true);
    expect(covers({ blend: "source-over", opacity: 1, rotation: 0, position: { x: 0.5, y: 0.5 } })).toBe(true);
  });

  it("takes a larger layer too, wherever it still reaches every edge", () => {
    expect(covers({ position: { x: 0.6, y: 0.5 } }, 1400, 1750)).toBe(true);
    expect(covers({ position: { x: 0.9, y: 0.5 } }, 1400, 1750)).toBe(false);
  });

  it("refuses whatever lets the page show", () => {
    expect(covers({}, 1000, 1350)).toBe(false);
    expect(covers({ position: { x: 0.51, y: 0.5 } })).toBe(false);
    expect(covers({ rotation: 0.1 })).toBe(false);
    expect(covers({ opacity: 0.9 })).toBe(false);
    expect(covers({ blend: "multiply" })).toBe(false);
  });
});
