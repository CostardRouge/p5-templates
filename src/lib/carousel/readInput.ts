import { getMetadata, listSketchesForEngine } from "@/engines/metadata";
import type { RecapSketch } from "@/lib/recap/recap";
import { valuesOnScreen, type CarouselInput } from "./carousel";

/** Drawn whole on every frame. A sketch that builds itself up is black on the first one, the one a still takes. */
const WHOLE = ["raymarched", "mesh", "shader"];
/** Waiting for a hand or a picture: alone on a slide it would show nothing. */
const NEEDS_SOMEONE = ["interactive", "needs-photo"];

/** Whether a sketch can run as a layer, which a sheet, a cover or a panorama asks of the open one. */
export function canRepeat(engineId: string, name: string): boolean {
  if (engineId !== "p5") {
    return false;
  }

  const bare = name.split("/").pop();

  return listSketchesForEngine("p5").some((meta) => meta.name === bare && !meta.asyncDraw);
}

/** Whether a sketch shows itself when it plays alone inside a slide. */
export function canPlay(sketch: RecapSketch): boolean {
  const tags = listSketchesForEngine(sketch.engine).find((entry) => entry.name === sketch.name)?.tags ?? [];

  return (
    canRepeat(sketch.engine, sketch.name) &&
    tags.some((tag) => WHOLE.includes(tag)) &&
    !tags.some((tag) => NEEDS_SOMEONE.includes(tag))
  );
}

/** What a carousel is made from, read off the open document. */
export function readCarouselInput(
  engineId: string,
  name: string,
  document: Record<string, unknown>,
  configuration: unknown,
  slide: number | undefined,
): CarouselInput {
  return {
    document,
    configuration,
    values: valuesOnScreen(document, slide),
    canRepeat: canRepeat(engineId, name),
    catalogue: getMetadata() as readonly RecapSketch[],
    canPlay,
  };
}
