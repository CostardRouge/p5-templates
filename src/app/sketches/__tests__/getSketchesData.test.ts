import fs from "node:fs";
import path from "node:path";
import { getSketchesData } from "../getSketchesData";

/** A card that asks for a file that is not there never plays, and says nothing. */
test("no card is given a picture or a video that does not exist", async () => {
  const { sketchesByEngine } = await getSketchesData();
  const items = Object.values(sketchesByEngine).flat();
  const missing = items
    .flatMap(({ thumbnail, preview, previewMd }) => [thumbnail, preview, previewMd])
    .filter((url): url is string => url !== null)
    .filter((url) => !fs.existsSync(path.join(process.cwd(), "public", url)));

  expect(items.length).toBeGreaterThan(300);
  expect(items.some(({ previewMd }) => previewMd !== null)).toBe(true);
  expect(missing).toEqual([]);
});
