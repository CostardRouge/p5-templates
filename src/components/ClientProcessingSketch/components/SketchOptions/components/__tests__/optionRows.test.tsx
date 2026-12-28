/**
 * @jest-environment jsdom
 */

import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import ButtonRow from "../ContentItems/components/ButtonRow";
import TileRow from "../ContentItems/components/TileRow/TileRow";
import { formConfig } from "../ContentItems/constants/field-config";
import type { SelectConfig } from "../ContentItems/constants/field-config";

const layout = (formConfig.frames as Record<string, unknown>).layout as SelectConfig;

function Tiles({ onPick }: { onPick: (value: unknown) => void }) {
  const [value, setValue] = useState<unknown>("strips");

  return (
    <TileRow
      config={layout}
      label="Layout"
      value={value}
      isModified={value !== "strips"}
      onReset={() => setValue("strips")}
      onPick={(option) => {
        setValue(option.value);
        onPick(option.value);
      }}
    />
  );
}

describe("options in sight", () => {
  it("draws every layout of a frames layer, under a name short enough for its tile", () => {
    expect(layout.display).toBe("tiles");

    for (const option of layout.options) {
      expect(option.picture).toBeDefined();
      expect((option.short ?? option.label).length).toBeLessThanOrEqual(6);
    }
  });

  it("picks a tile by a click or the arrows, and goes round", () => {
    const onPick = jest.fn();

    render(<Tiles onPick={onPick} />);
    expect(screen.getByRole("radio", { checked: true }).textContent).toBe("Strips");

    fireEvent.click(screen.getByRole("radio", { name: "Blur" }));
    fireEvent.keyDown(screen.getByRole("radiogroup"), { key: "ArrowRight" });

    expect(onPick.mock.calls).toEqual([["inset"], ["grid"]]);
    expect(document.activeElement?.textContent).toBe("Grid");
    expect(document.activeElement?.getAttribute("aria-checked")).toBe("true");
  });

  it("holds the reset's place, so a row's buttons do not move when it appears", () => {
    const row = (isModified: boolean) => (
      <ButtonRow
        config={{ component: "select", display: "buttons", label: "Fill", options: [{ value: "a", label: "A" }] }}
        name="fill"
        label="Fill"
        value="a"
        isModified={isModified}
        onReset={() => {}}
        onPick={() => {}}
        live={null}
      />
    );
    const { rerender } = render(row(false));

    expect(screen.getByTitle("Reset to saved value").className).toMatch(/\binvisible\b/);
    rerender(row(true));
    expect(screen.getByTitle("Reset to saved value").className).not.toMatch(/\binvisible\b/);
  });
});
