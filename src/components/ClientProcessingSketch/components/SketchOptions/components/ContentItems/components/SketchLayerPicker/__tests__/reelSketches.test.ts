import { movedOpening, reelNames, reelWith, type ReelScene } from "../reelSketches";

const sketch = (name: string, more: Record<string, unknown> = {}): ReelScene => ({
  kind: "sketch",
  sketch: `family/${name}`,
  ...more,
});
const card: ReelScene = { kind: "splash", title: "2026" };
const pathOf = (name: string) => `family/${name}`;

describe("a reel as a list of sketches", () => {
  test("its names, cards left out; none for one sketch seen several ways", () => {
    expect(reelNames([card, sketch("a-v1"), sketch("b-v1")])).toEqual(["a-v1", "b-v1"]);
    expect(reelNames([sketch("a-v1"), sketch("a-v1")])).toBeNull();
    expect(reelNames([card])).toBeNull();
  });

  test("a scene that stays is the same scene, wherever it goes", () => {
    const a = sketch("a-v1", { progression: 0.4 });
    const b = sketch("b-v1");

    expect(reelWith([a, b], ["b-v1", "a-v1"], pathOf)).toEqual([b, a]);
    expect(reelWith([a, b], ["b-v1", "a-v1"], pathOf)[1]).toBe(a);
  });

  test("a card follows its sketch, or the one before when that one is taken out", () => {
    const [a, b, c] = ["a-v1", "b-v1", "c-v1"].map((name) => sketch(name));

    expect(reelWith([card, a, b, c], ["c-v1", "a-v1"], pathOf)).toEqual([card, c, a]);
    expect(reelWith([a, b, card, c], ["a-v1", "c-v1"], pathOf)).toEqual([a, card, c]);
  });

  test("a sketch that comes in takes the pace, the entrance and the kind of words of the others", () => {
    const a = sketch("a-v1", {
      label: "A",
      loops: 0.1,
      progression: 0.4,
      settings: { own: 1 },
      transition: { duration: 0, effect: { kind: "cut" } },
    });
    const [, added] = reelWith([a], ["a-v1", "rings-v3-letter-orbit"], pathOf);

    expect(added).toMatchObject({
      sketch: "family/rings-v3-letter-orbit",
      label: "Letter orbit",
      title: "",
      loops: 0.1,
      progression: 0,
      settings: {},
      transition: { duration: 0, effect: { kind: "cut" } },
    });
  });

  test("the scene the loop opens on is followed, and let go when it is taken out", () => {
    const [a, b] = [sketch("a-v1"), sketch("b-v1")];

    expect(movedOpening([a, b], [b, a], 1)).toBe(2);
    expect(movedOpening([a, b], [b], 1)).toBe(0);
    expect(movedOpening([a, b], [b, a], 0)).toBe(0);
  });
});
