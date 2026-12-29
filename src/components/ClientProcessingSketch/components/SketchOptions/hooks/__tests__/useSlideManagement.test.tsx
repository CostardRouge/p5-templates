/**
 * @jest-environment jsdom
 */

import { act, renderHook } from "@testing-library/react";

import { showSlide } from "@/lib/slideFrame";
import { useSlideManagement } from "../useSlideManagement";

jest.mock("@/lib/slideFrame", () => ({
  isSlideFramePending: () => false,
  showSlide: jest.fn(),
}));

const slideFields = ["a", "b", "c", "d"].map((id) => ({
  id,
})) as never;

/** One capture per call, settled by hand: the order they answer in is the test's to choose. */
function captures() {
  const pending: Array<() => void> = [];
  const captureThumbnail = jest.fn(
    () =>
      new Promise<void>((resolve) => {
        pending.push(resolve);
      }),
  );

  return {
    captureThumbnail,
    settle: async (index: number) => {
      await act(async () => {
        pending[index]();
        await Promise.resolve();
      });
    },
  };
}

function mount(captureThumbnail: jest.Mock) {
  const unused = jest.fn() as never;

  return renderHook(() =>
    useSlideManagement({
      slideFields,
      appendSlide: unused,
      insertSlide: unused,
      moveSlide: unused,
      removeSlide: unused,
      getValues: unused,
      setValue: unused,
      sketchFormValues: {},
      captureThumbnail,
      enableThumbnails: true,
      pendingThumbnailCaptureRef: {
        current: null,
      },
    }),
  );
}

describe("selecting slides faster than they switch", () => {
  beforeEach(() => {
    (showSlide as jest.Mock).mockClear();
  });

  it("lands on the last slide asked for, whatever order the outgoing captures settle in", async () => {
    const { captureThumbnail, settle } = captures();
    const { result } = mount(captureThumbnail);

    expect(result.current.activeSlideIndex).toBe(0);

    // Three selections before any switch: an arrow key held on the filmstrip.
    act(() => {
      result.current.handleSlideSelect(1);
      result.current.handleSlideSelect(2);
      result.current.handleSlideSelect(1);
    });

    // The last one's capture answers first, the superseded ones after it.
    await settle(2);
    expect(result.current.activeSlideIndex).toBe(1);

    await settle(1);
    await settle(0);
    expect(result.current.activeSlideIndex).toBe(1);

    const shown = (showSlide as jest.Mock).mock.calls.map(([index]) => index);

    expect(shown[shown.length - 1]).toBe(1);
    expect(shown).not.toContain(2);
  });

  it("still switches on a single selection", async () => {
    const { captureThumbnail, settle } = captures();
    const { result } = mount(captureThumbnail);

    act(() => {
      result.current.handleSlideSelect(3);
    });
    await settle(0);

    expect(result.current.activeSlideIndex).toBe(3);
  });

  it("comes back to the slide it left when asked to, mid-switch", async () => {
    const { captureThumbnail, settle } = captures();
    const { result } = mount(captureThumbnail);

    act(() => {
      result.current.handleSlideSelect(2);
      result.current.handleSlideSelect(0);
    });
    await settle(0);
    await settle(1);

    expect(result.current.activeSlideIndex).toBe(0);
  });
});
