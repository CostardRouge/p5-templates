/**
 * @jest-environment jsdom
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { FormProvider, useForm, useWatch } from "react-hook-form";

import { formConfiguration, formValues } from "@/p5/sketches/recap/recap-v7-grid/options";
import WhenVisible from "../../../../WhenVisible";
import type { CellPickerConfig, PresetsConfig, SelectConfig } from "../../../constants/field-config";
import ControlledCellPicker, { pressCell } from "../../ControlledCellPicker/ControlledCellPicker";
import PresetTiles, { durationPath } from "../PresetTiles";

const captured: unknown[] = [];

jest.mock("../../../../FormUndoRedo", () => ({
  useFormUndoRedo: () => ({ capture: (label?: string) => captured.push(label) }),
}));

const presets = formConfiguration.preset as PresetsConfig;
const cells = formConfiguration.camera.fields.tiles as CellPickerConfig;

function Values() {
  return <output data-testid="values">{JSON.stringify(useWatch())}</output>;
}

function Form({ sketch = {} }: { sketch?: Record<string, unknown> }) {
  const form = useForm({
    defaultValues: { animation: { duration: 7 }, sketch: { ...formValues, ...sketch } } as Record<string, any>,
  });

  return (
    <FormProvider {...form}>
      <PresetTiles name="sketch.preset" config={presets} label="Preset" />
      <WhenVisible basePath="sketch.camera" config={formConfiguration.camera.fields.count}>
        <span>How many</span>
      </WhenVisible>
      <ControlledCellPicker name="sketch.camera.tiles" config={cells} isModified={false} onReset={() => {}} />
      <Values />
    </FormProvider>
  );
}

const values = () => JSON.parse(screen.getByTestId("values").textContent ?? "null");
const pressed = () => screen.getAllByRole("radio").filter((tile) => tile.getAttribute("aria-checked") === "true");
const cell = (column: number, row: number) =>
  screen.getByRole("button", { name: new RegExp(`^Column ${column}, row ${row}(,|$)`) });

beforeEach(() => {
  captured.length = 0;
});

describe("the recap grid's form", () => {
  it("offers what plays as five drawn tiles, always by default", () => {
    const play = formConfiguration.videos.fields.play as SelectConfig;

    expect(play.display).toBe("tiles");
    expect(play.options.map(({ value }) => value)).toEqual(["always", "tile", "grid", "seen", "never"]);
    play.options.forEach((option) => expect(option.picture).toBeDefined());
    expect(formValues.videos.play).toBe("always");
  });

  it("opens on a preset, and every preset writes settings the form has", () => {
    render(<Form />);
    expect(pressed().map((tile) => tile.title)).toEqual([presets.options[0].label]);

    for (const option of presets.options) {
      for (const path of Object.keys(option.set)) {
        const [group, key] = path.split(".");

        expect(formConfiguration[group].fields).toHaveProperty(key);
      }
    }
  });

  it("writes a whole preset and its loop in one undo step, and lights up by the values alone", () => {
    render(<Form />);
    const snake = presets.options.find(({ short }) => short === "Snake")!;

    fireEvent.click(screen.getByRole("radio", { name: "Snake" }));

    expect(values().animation.duration).toBe(snake.duration);
    expect(values().sketch.camera).toMatchObject({ animation: "tour", stops: "all", order: "snake" });
    expect(values().sketch.preset).toBeUndefined();
    expect(values().sketch.videos).toEqual(formValues.videos);
    expect(captured).toEqual([undefined, "Snake"]);
    expect(pressed().map((tile) => tile.textContent)).toEqual(["Snake"]);

    fireEvent.click(cell(2, 2));
    expect(pressed()).toEqual([]);
  });

  it("writes the loop of the slide it is in, and leaves a page's alone from a layer", () => {
    const own = () => ({ duration: 3 });

    expect(durationPath("sketch", own)).toBe("animation.duration");
    expect(durationPath("slides.1.sketch", own)).toBe("slides.1.animation.duration");
    expect(durationPath("slides.1.sketch", () => undefined)).toBe("animation.duration");
    expect(durationPath("content.0.settings", own)).toBeNull();
  });

  it("picks one cell for a reveal, several in order for a tour of picked ones", () => {
    const { unmount } = render(<Form />);

    fireEvent.click(cell(3, 2));
    expect(values().sketch.camera.tiles).toEqual(["2,1"]);
    unmount();

    render(
      <Form sketch={{ camera: { ...formValues.camera, animation: "tour", stops: "picked", tiles: ["0,0", "1,1"] } }} />,
    );
    fireEvent.click(cell(3, 1));
    expect(values().sketch.camera.tiles).toEqual(["0,0", "1,1", "2,0"]);
    fireEvent.click(cell(1, 1));
    expect(values().sketch.camera.tiles).toEqual(["1,1", "2,0"]);
    expect(cell(3, 1).getAttribute("aria-label")).toBe("Column 3, row 1, stop 2");
  });

  it("never leaves the camera without a cell", () => {
    expect(pressCell(["0,0"], "0,0", true)).toEqual(["0,0"]);
  });

  it("hides inside a group what its siblings make meaningless", () => {
    const { unmount } = render(<Form />);

    expect(screen.queryByText("How many")).toBeNull();
    unmount();
    render(<Form sketch={{ camera: { ...formValues.camera, animation: "tour", stops: "few" } }} />);
    expect(screen.queryByText("How many")).not.toBeNull();
  });
});
