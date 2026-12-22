import { pieceFacts } from "../facts";

const piece = (options: Record<string, unknown>) => ({
  options,
});

describe("pieceFacts", () => {
  it("says the slides and the loop", () => {
    expect(
      pieceFacts(
        piece({
          slides: [{}, {}, {}],
          animation: {
            duration: 12.04,
            framerate: 60,
          },
        }),
      ),
    ).toEqual(["3 slides", "12 s"]);
  });

  it("leaves out what the document does not say", () => {
    expect(
      pieceFacts(
        piece({
          slides: [{}],
          animation: {
            duration: "long",
          },
        }),
      ),
    ).toEqual([]);
  });
});
