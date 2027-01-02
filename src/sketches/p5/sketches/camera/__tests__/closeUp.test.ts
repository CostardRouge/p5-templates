import { framingOf } from "@/lib/closeUp/framing";
import { buildCloseUp, cardIn, closeUpAt, MOVES, movesOf, PRESETS } from "../_closeUp.js";
import { formConfiguration, formValues } from "../close-up-v1/options";

const REEL = 1080 / 1920;
const PICTURE = 4 / 5;
const shots = formValues.shots;
const frame = { size: 0.9 };
const planOf = (moves: object, more: object = {}) =>
  buildCloseUp({ ...movesOf(moves), shots, frame, ...more }, REEL, PICTURE);
const phases = Array.from({ length: 400 }, (_, index) => index / 400);

describe("a close-up's framing", () => {
  it("has the picture's shape, and no edge in it at zoom 1", () => {
    for (const [aspect, sketch] of [
      [9 / 16, 4 / 5],
      [16 / 9, 4 / 5],
      [1, 1],
    ]) {
      const { x, y, w, h } = framingOf({ zoom: 1 }, aspect, sketch);

      expect((w * sketch) / h).toBeCloseTo(aspect);
      expect(Math.max(w, h)).toBeCloseTo(1);
      expect(Math.min(x, y)).toBeGreaterThanOrEqual(-1e-9);
    }
  });

  it("stays on the sketch, unless told not to", () => {
    const corner = { point: { x: 0, y: 0 }, zoom: 2 };

    expect(framingOf(corner, REEL, PICTURE)).toMatchObject({ x: 0, y: 0 });
    expect(framingOf(corner, REEL, PICTURE, false).x).toBeLessThan(0);
  });
});

describe("the camera on a sketch", () => {
  it.each(PRESETS)("$name: shows every close-up and the whole sketch, covering the picture", (preset) => {
    const plan = planOf(preset);
    const seen = new Set<number | null>();

    for (const phase of phases) {
      const { shot, views } = closeUpAt(plan, phase);

      seen.add(shot);
      expect(views.length).toBeGreaterThan(0);
      for (const { pose } of views) {
        expect(Number.isFinite(pose.x + pose.y + pose.w)).toBe(true);
        expect(pose.w).toBeGreaterThan(0);
      }
    }

    expect(seen).toEqual(new Set([0, 1, 2, null]));
  });

  it("frames what the form's outline shows", () => {
    const plan = planOf({ drift: { closeUp: 0 } });
    const card = cardIn(plan, closeUpAt(plan, 0).views[0]);
    const part = framingOf(shots[0], REEL, PICTURE);

    expect(-card.x / card.w).toBeCloseTo(part.x);
    expect(-card.y / card.h).toBeCloseTo(part.y);
    expect(1 / card.w).toBeCloseTo(part.w);
    expect(1 / card.h).toBeCloseTo(part.h);
  });

  it("moves without a jump while it travels, and comes back to where it began", () => {
    const plan = planOf(PRESETS.find(({ name }) => name === "Round trip")!);

    for (let phase = 0; phase < 1; phase += 0.0005) {
      const a = closeUpAt(plan, phase).views[0].pose;
      const b = closeUpAt(plan, (phase + 0.0005) % 1).views[0].pose;

      expect(Math.abs(Math.log(a.w / b.w))).toBeLessThan(0.05);
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.05);
    }
  });

  it("pushes one picture out as the next comes in, edge to edge", () => {
    const plan = planOf(PRESETS.find(({ name }) => name === "Slide")!);
    const pairs = phases.map((phase) => closeUpAt(plan, phase).views).filter((views) => views.length === 2);

    expect(pairs.length).toBeGreaterThan(0);
    for (const [out, into] of pairs) {
      expect(Math.abs(into.dx - out.dx) + Math.abs(into.dy - out.dy)).toBeCloseTo(1);
    }
  });

  it("draws the whole sketch alone when there is no close-up", () => {
    const plan = planOf({ camera: { whole: "never" } }, { shots: [] });

    expect(closeUpAt(plan, 0.5).shot).toBeNull();
  });
});

describe("its form", () => {
  it("opens on the first preset, and every preset writes settings the form has", () => {
    const [first] = formConfiguration.preset.options;

    for (const option of formConfiguration.preset.options) {
      for (const path of Object.keys(option.set)) {
        const [group, key] = path.split(".");

        expect(formConfiguration[group].fields).toHaveProperty(key);
      }
    }

    expect(formValues).toMatchObject(MOVES);
    expect(first.set["camera.between"]).toBe(formValues.camera.between);
  });
});
