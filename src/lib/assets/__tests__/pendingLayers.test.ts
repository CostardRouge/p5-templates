import { notePendingLayer, pendingNotes, settleLayers, takePendingLayers } from "../pendingLayers";

describe("settleLayers", () => {
  it("draws nothing more when nothing is missing", async () => {
    const draw = jest.fn();

    await settleLayers(draw);

    expect(draw).not.toHaveBeenCalled();
  });

  it("draws again until nothing is missing", async () => {
    let left = 3;
    const draw = jest.fn(() => {
      left--;

      if (left > 0) {
        notePendingLayer();
      }
    });

    notePendingLayer();
    await settleLayers(draw);

    expect(draw).toHaveBeenCalledTimes(3);
    expect(takePendingLayers()).toBe(false);
  });

  // The layers are drawn a microtask after the sketch, so the note comes late.
  it("sees a layer noted a microtask after the draw", async () => {
    const draw = jest.fn();

    void Promise.resolve().then(notePendingLayer);
    await settleLayers(draw);

    expect(draw).toHaveBeenCalledTimes(1);
  });

  it("counts notes, so a draw can tell whether it was whole", () => {
    const before = pendingNotes();

    notePendingLayer();
    expect(pendingNotes()).toBe(before + 1);
    takePendingLayers();
    expect(pendingNotes()).toBe(before + 1);
  });
});
