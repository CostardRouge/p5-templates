import resolveMontageSources from "./resolveMontageSources.js";
import { mapProgressionToSegment } from "./segmentMapper.js";

/**
 * The words of the slide a montage shows at `progression`: its own band's when
 * it has typed some, else its name. Halfway through a morph the next one takes
 * over. The first source has none: it opens the loop, and there the montage
 * speaks for itself. Null when the slide is not a montage.
 *
 * @returns {{ title: string, label: string } | {} | null}
 */
export default function montageStep(montageSlide, allSlides, progression) {
  const transition = montageSlide?.transition;

  if (!transition?.enabled) {
    return null;
  }

  const sources = resolveMontageSources(montageSlide, allSlides);

  if (sources.length < 2) {
    return null;
  }

  const { fromIndex, toIndex, localT } = mapProgressionToSegment(progression, sources.length, transition);
  const index = localT < 0.5 ? fromIndex : toIndex;

  if (index === 0) {
    return {};
  }

  const slide = sources[index];
  const band = slide.content?.find?.((item) => item?.type === "band");

  return {
    title: band?.title || slide.name || "",
    label: band?.label || "",
  };
}
