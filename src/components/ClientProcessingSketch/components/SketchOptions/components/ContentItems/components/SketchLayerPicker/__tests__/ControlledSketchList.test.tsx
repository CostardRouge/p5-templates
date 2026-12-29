/**
 * @jest-environment jsdom
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { FormProvider, useForm, useWatch } from "react-hook-form";

import { formConfiguration, formValues } from "@/p5/sketches/recap/recap-v2-slices/options";
import type { SelectConfig, SketchListConfig } from "../../../constants/field-config";
import ControlledSketchList from "../ControlledSketchList";

const config = formConfiguration.picks as SketchListConfig;

function Picks() {
  const picks = useWatch({
    name: "sketch.picks",
  });

  return <output data-testid="picks">{JSON.stringify(picks)}</output>;
}

function Form({ sketch }: { sketch: Record<string, unknown> }) {
  const form = useForm({
    defaultValues: {
      sketch: {
        ...formValues,
        ...sketch,
      },
    },
  });

  return (
    <FormProvider {...form}>
      <ControlledSketchList name="sketch.picks" config={config} label="Sketches" />
      <Picks />
    </FormProvider>
  );
}

const tiles = () => screen.getAllByRole("button", { name: /^Remove / }).map((tile) => tile.getAttribute("aria-label"));
const stored = () => JSON.parse(screen.getByTestId("picks").textContent ?? "null");

describe("a list of sketches in a form", () => {
  it("draws every view of the recap as a tile, and its family from the catalogue", () => {
    const view = formConfiguration.view as SelectConfig;
    const series = formConfiguration.series as SelectConfig;

    expect(view.display).toBe("tiles");
    view.options.forEach((option) => expect(option.picture).toBeDefined());
    expect(series.options.map((option) => option.value)).toContain(formValues.series);
  });

  it("shows what the view picks while the list is empty, and keeps nothing of it", () => {
    render(<Form sketch={{ view: "family", series: "iridescent" }} />);

    expect(tiles().length).toBeGreaterThan(3);
    expect(tiles()[0]).toBe("Remove iridescent-v1-peaks-sphere");
    expect(screen.getByText(/from the view/)).toBeTruthy();
    expect(stored()).toEqual([]);
  });

  it("makes the list his at the first sketch taken out, and gives it back", () => {
    render(<Form sketch={{ view: "family", series: "iridescent" }} />);

    const before = tiles().length;

    fireEvent.click(screen.getByRole("button", { name: "Remove iridescent-v2-peaks-cylinder" }));

    expect(stored()).toHaveLength(before - 1);
    expect(stored()).not.toContain("iridescent-v2-peaks-cylinder");
    expect(stored()[0]).toBe("iridescent-v1-peaks-sphere");
    expect(screen.getByText(/yours/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Give the list back to the view" }));

    expect(stored()).toEqual([]);
    expect(tiles()).toHaveLength(before);
  });

  it("reads the names older documents typed, until the list is changed", () => {
    render(<Form sketch={{ view: "few", sketch: "iridescent-v6-peaks-knot, iridescent-v1-peaks-sphere" }} />);

    expect(tiles()).toEqual(["Remove iridescent-v6-peaks-knot", "Remove iridescent-v1-peaks-sphere"]);

    fireEvent.click(screen.getByRole("button", { name: "Remove iridescent-v6-peaks-knot" }));

    expect(stored()).toEqual(["iridescent-v1-peaks-sphere"]);
  });
});
