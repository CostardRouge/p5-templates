/**
 * @jest-environment jsdom
 */

import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { SketchOptionInput } from "@/types/sketch.types";
import OptionsImportExport from "../CaptureActions/components/OptionsImportExport";

const options = { name: "a-sketch" } as unknown as SketchOptionInput;

const chooseFile = (container: HTMLElement, content: string) => {
  const file = new File([content], "options.json", { type: "application/json" });

  // jsdom's File has no text().
  Object.defineProperty(file, "text", { value: async () => content });

  fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, {
    target: { files: [file] },
  });
};

describe("OptionsImportExport", () => {
  it("hands a chosen file's document over", async () => {
    const onImport = jest.fn();
    const { container } = render(<OptionsImportExport options={options} name="a-sketch" onImportInMemory={onImport} />);

    chooseFile(container, '{"name":"another"}');

    await waitFor(() => expect(onImport).toHaveBeenCalledWith({ name: "another" }));
  });

  // Its hosts are glass, and a fixed child of a backdrop filter is placed
  // against that host: from the docked top bar the message was off screen.
  it("says a file is unreadable outside of the panel that hosts it", async () => {
    const onImport = jest.fn();
    const { container } = render(<OptionsImportExport options={options} name="a-sketch" onImportInMemory={onImport} />);

    chooseFile(container, "not json");

    const message = await screen.findByText("Invalid JSON file");

    expect(container.contains(message)).toBe(false);
    expect(onImport).not.toHaveBeenCalled();
  });
});
