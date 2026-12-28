/**
 * @jest-environment jsdom
 */

/**
 * The embed renders the studio's own fields with none of the studio around
 * them: a field that starts needing a provider the embed does not mount takes
 * the whole page down, sketch included.
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { FieldConfig } from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/constants/field-config";
import EmbedControlPanel from "@/components/EmbedSketch/EmbedControlPanel";
import { getSketchOptions, replaceSketchOptions } from "@/lib/syncSketchOptions";
import type { SketchOption } from "@/types/sketch.types";

// jsdom has none, and the JSON fallback of deepClone refuses undefined.
globalThis.structuredClone ??= ((value: unknown) =>
  value === undefined ? undefined : JSON.parse(JSON.stringify(value))) as typeof structuredClone;

const CONFIGURATION = {
  size: {
    component: "slider",
    label: "Size",
    min: 0,
    max: 10,
  },
  back: {
    component: "button",
    label: "Back to the start",
    effect: {
      kind: "reset",
      target: "size",
    },
  },
} as unknown as Record<string, FieldConfig>;

it("renders the fields a link exposes, and a button acts on the sketch", async () => {
  const options = {
    sketch: {
      size: 7,
    },
  } as unknown as SketchOption;

  replaceSketchOptions(options, "embed");
  render(
    <EmbedControlPanel
      mountOptions={options}
      defaults={{
        size: 2,
      }}
      formConfiguration={CONFIGURATION}
      controls={["*"]}
    />,
  );

  expect(screen.getByText("Size")).toBeTruthy();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /Back to the start/ }));
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(getSketchOptions().sketch.size).toBe(2);
});
