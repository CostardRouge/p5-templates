/**
 * A sketch's `options.json` once its default deck is `slides`: every other key
 * is kept as it was, and an empty deck leaves none behind.
 *
 * Answers the file's new text, `null` when nothing is left to keep (the file
 * should go), or `undefined` when the deck is already the one stored.
 */
export function withDefaultSlides(
  current: string | null, slides: unknown[]
): string | null | undefined {
  const {
    slides: before = [], ...rest
  } = JSON.parse( current ?? "{}" ) as Record<string, unknown>;

  if ( JSON.stringify( before ) === JSON.stringify( slides ) ) {
    return undefined;
  }

  const next = slides.length > 0
    ? {
      ...rest,
      slides
    }
    : rest;

  return Object.keys( next ).length > 0
    ? `${ JSON.stringify(
      next,
      null,
      2
    ) }\n`
    : null;
}
