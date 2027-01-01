// The sketches of a reel as a list of names, and the reel a changed list
// makes. Pure: what each scene keeps when the list moves is held by a test.

import { sketchTitle } from "@/sketches/p5/utils/band/words.js";
import { SequenceSceneSchema } from "@/types/sketch.types";

export type ReelScene = { kind?: string; sketch?: string; title?: string; label?: string } & Record<string, unknown>;

const nameOf = (scene: ReelScene) =>
  scene.kind === "sketch"
    ? String(scene.sketch ?? "")
        .split("/")
        .pop() || null
    : null;

/**
 * The sketches a reel plays, in order; null when it is not a reel of sketches
 * but one sketch seen several ways (the cover of a step by step), where a name
 * says nothing about which scene is meant.
 */
export function reelNames(scenes: readonly ReelScene[]): string[] | null {
  const names = scenes.flatMap((scene) => nameOf(scene) ?? []);

  return names.length && new Set(names).size === names.length ? names : null;
}

/**
 * The scenes for `names`: a sketch that stays keeps its whole scene, one that
 * comes in takes the pace and the entrance of the last one, and a card stays
 * behind the sketch it follows (or at the head).
 */
export function reelWith(
  scenes: readonly ReelScene[],
  names: readonly string[],
  pathOf: (name: string) => string,
): ReelScene[] {
  const held = new Map<string, ReelScene>();
  const cards = new Map<string | null, ReelScene[]>();
  let after: string | null = null;
  let model: ReelScene | null = null;

  for (const scene of scenes) {
    const name = nameOf(scene);

    if (name) {
      held.set(name, scene);
      model = scene;
      after = names.includes(name) ? name : after;
    } else {
      cards.set(after, [...(cards.get(after) ?? []), scene]);
    }
  }

  const added = (name: string): ReelScene =>
    SequenceSceneSchema.parse({
      ...model,
      kind: "sketch",
      sketch: pathOf(name),
      settings: {},
      progression: 0,
      // Its name goes where the others have theirs.
      title: model?.title ? sketchTitle(name) : "",
      label: model?.label ? sketchTitle(name) : "",
    });

  return [
    ...(cards.get(null) ?? []),
    ...names.flatMap((name) => [held.get(name) ?? added(name), ...(cards.get(name) ?? [])]),
  ];
}

/** Where the scene the loop opens on went, counted from 1; 0 when it is gone. */
export function movedOpening(before: readonly ReelScene[], after: readonly ReelScene[], opensOn: number): number {
  return opensOn > 0 ? after.indexOf(before[opensOn - 1]) + 1 : 0;
}
