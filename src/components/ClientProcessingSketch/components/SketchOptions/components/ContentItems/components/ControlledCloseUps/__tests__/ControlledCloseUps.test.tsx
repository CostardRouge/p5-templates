/**
 * @jest-environment jsdom
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { FormProvider, useForm, useWatch } from "react-hook-form";

import { formConfiguration, formValues } from "@/p5/sketches/camera/close-up-v1/options";
import type { CloseUpsConfig } from "../../../constants/field-config";
import ControlledCloseUps from "../ControlledCloseUps";

function Values() {
  return <output data-testid="values">{JSON.stringify(useWatch())}</output>;
}

function Form() {
  const form = useForm({
    defaultValues: { size: { width: 1080, height: 1920 }, sketch: formValues } as Record<string, any>,
  });

  return (
    <FormProvider {...form}>
      <ControlledCloseUps
        name="sketch.shots"
        config={formConfiguration.shots as CloseUpsConfig}
        isModified={false}
        onReset={() => {}}
      />
      <Values />
    </FormProvider>
  );
}

const shots = () => JSON.parse(screen.getByTestId("values").textContent ?? "null").sketch.shots;
const outline = (index: number) => screen.getByRole("button", { name: new RegExp(`^Close-up ${index}:`) });

describe("the close-ups' control", () => {
  it("moves and zooms the focused close-up from the keyboard", () => {
    render(<Form />);
    fireEvent.focus(outline(2));
    fireEvent.keyDown(outline(2), { key: "ArrowRight" });
    expect(shots()[1].point.x).toBeCloseTo(formValues.shots[1].point.x + 0.01);
    fireEvent.keyDown(outline(2), { key: "-" });
    expect(shots()[1].zoom).toBeLessThan(formValues.shots[1].zoom);
    expect(shots()[0]).toEqual(formValues.shots[0]);
  });

  it("adds after the one selected, changes the order and removes", () => {
    render(<Form />);
    fireEvent.click(screen.getByTitle("Add a close-up"));
    expect(shots()).toHaveLength(4);
    expect(shots()[2]).toEqual(formValues.shots[1]);
    expect(screen.getByText("Close-up 2 of 4")).toBeTruthy();

    fireEvent.click(screen.getByTitle("Remove this close-up"));
    expect(shots()).toEqual(formValues.shots);

    fireEvent.click(screen.getByTitle("Later"));
    expect(shots()[1]).toEqual(formValues.shots[0]);
  });

  it("may be left with none", () => {
    render(<Form />);
    for (let left = formValues.shots.length; left > 0; left--) {
      fireEvent.click(screen.getByTitle("Remove this close-up"));
    }
    expect(shots()).toEqual([]);
    expect(screen.getByText("No close-up")).toBeTruthy();
  });
});
