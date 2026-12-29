/**
 * @jest-environment jsdom
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { FormProvider, useForm } from "react-hook-form";

import { arrowStep, slideAfterStep } from "../filmstripKeys";
import SlideFilmstrip from "../SlideFilmstrip";

// The live mirror reads the running sketch: there is none here, and the keys do not depend on it.
jest.mock("../../utils/useLiveThumbnail", () => ({
  useLiveThumbnail: () => ({
    liveEnabled: false,
    mirroring: false,
  }),
}));

// jsdom has no matchMedia, and the strip's collapsible asks it about reduced motion.
beforeAll(() => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  });
});

describe("the filmstrip's arrow keys, as a rule", () => {
  it("reads Left and Right, and nothing else", () => {
    expect(arrowStep({ key: "ArrowLeft" })).toBe(-1);
    expect(arrowStep({ key: "ArrowRight" })).toBe(1);
    expect(arrowStep({ key: "ArrowDown" })).toBe(0);
    expect(arrowStep({ key: "a" })).toBe(0);
  });

  it("leaves an arrow held with a modifier to the browser", () => {
    for (const modifier of ["altKey", "ctrlKey", "metaKey", "shiftKey"]) {
      expect(arrowStep({ key: "ArrowRight", [modifier]: true })).toBe(0);
    }
  });

  it("stops at both ends of the deck", () => {
    expect(slideAfterStep(0, 1, 3)).toBe(1);
    expect(slideAfterStep(2, -1, 3)).toBe(1);
    expect(slideAfterStep(0, -1, 3)).toBeNull();
    expect(slideAfterStep(2, 1, 3)).toBeNull();
    expect(slideAfterStep(1, 0, 3)).toBeNull();
    expect(slideAfterStep(Number.NaN, 1, 3)).toBeNull();
  });
});

const slides = ["a", "b", "c"].map((id) => ({
  id,
  value: {
    name: id.toUpperCase(),
  },
}));

function Strip({ onSelect, activeIndex = 0 }: { onSelect: (index: number) => void; activeIndex?: number }) {
  const form = useForm({
    defaultValues: {
      size: {
        width: 1080,
        height: 1350,
      },
    },
  });
  const nothing = () => {};

  return (
    <FormProvider {...form}>
      <SlideFilmstrip
        slideFields={slides}
        thumbnails={{}}
        activeIndex={activeIndex}
        isAdding={false}
        onSelect={onSelect}
        onReorder={nothing}
        onAdd={nothing}
        onDuplicate={nothing}
        onDelete={nothing}
        onRename={nothing}
        readCarouselInput={null}
        onBuildCarousel={nothing}
      />
    </FormProvider>
  );
}

const tile = (index: number) =>
  document.querySelector<HTMLElement>(`[data-slide-index="${index}"] [data-slide-tile]`) as HTMLElement;

/** True when the key was taken: the browser will not scroll the strip with it. */
const press = (element: HTMLElement, key: string, init: KeyboardEventInit = {}) =>
  !fireEvent.keyDown(element, {
    key,
    ...init,
  });

describe("the filmstrip's arrow keys, on its thumbnails", () => {
  it("goes to the next slide and takes the focus there, so a second press goes on", () => {
    const onSelect = jest.fn();

    render(<Strip onSelect={onSelect} />);
    tile(0).focus();

    expect(press(tile(0), "ArrowRight")).toBe(true);
    expect(onSelect).toHaveBeenLastCalledWith(1);
    expect(document.activeElement).toBe(tile(1));

    expect(press(document.activeElement as HTMLElement, "ArrowRight")).toBe(true);
    expect(onSelect).toHaveBeenLastCalledWith(2);
    expect(document.activeElement).toBe(tile(2));
  });

  it("goes back with Left", () => {
    const onSelect = jest.fn();

    render(<Strip onSelect={onSelect} activeIndex={2} />);
    tile(2).focus();

    expect(press(tile(2), "ArrowLeft")).toBe(true);
    expect(onSelect).toHaveBeenLastCalledWith(1);
    expect(document.activeElement).toBe(tile(1));
  });

  it("takes the key at either end without leaving the slide, so the strip does not scroll", () => {
    const onSelect = jest.fn();

    render(<Strip onSelect={onSelect} />);
    tile(0).focus();

    expect(press(tile(0), "ArrowLeft")).toBe(true);
    expect(press(tile(2), "ArrowRight")).toBe(true);
    expect(onSelect).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(tile(0));
  });

  it("works from a button of the thumbnail, which is still that slide", () => {
    const onSelect = jest.fn();

    render(<Strip onSelect={onSelect} />);

    const inside = tile(1).querySelector("button") as HTMLElement;

    expect(inside).not.toBeNull();
    expect(press(inside, "ArrowRight")).toBe(true);
    expect(onSelect).toHaveBeenLastCalledWith(2);
  });

  it("leaves the keys alone off a thumbnail, with a modifier, and for any other key", () => {
    const onSelect = jest.fn();

    render(<Strip onSelect={onSelect} />);

    expect(press(screen.getByRole("button", { name: "Add new slide" }), "ArrowRight")).toBe(false);
    expect(press(tile(0), "ArrowRight", { shiftKey: true })).toBe(false);
    expect(press(tile(0), "ArrowDown")).toBe(false);
    expect(onSelect).not.toHaveBeenCalled();
  });
});
