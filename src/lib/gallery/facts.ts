import type {
  GalleryEntry
} from "./types";

function isRecord( value: unknown ): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function positive( value: unknown ): number | null {
  return typeof value === "number" && Number.isFinite( value ) && value > 0 ? value : null;
}

/**
 * What a kept piece is, in a few words read off its own document: its canvas,
 * its slides when it has several, its loop. A document is whatever was stored,
 * so a part that does not read is left out rather than guessed.
 */
export function pieceFacts( entry: Pick<GalleryEntry, "options" | "width" | "height"> ): string[] {
  const {
    animation, slides
  } = entry.options;
  const duration = isRecord( animation ) ? positive( animation.duration ) : null;
  const framerate = isRecord( animation ) ? positive( animation.framerate ) : null;
  const facts = [
    `${ entry.width } × ${ entry.height }`
  ];

  if ( Array.isArray( slides ) && slides.length > 1 ) {
    facts.push( `${ slides.length } slides` );
  }
  if ( duration ) {
    facts.push( `${ Math.round( duration * 10 ) / 10 } s` );
  }
  if ( framerate ) {
    facts.push( `${ framerate } fps` );
  }

  return facts;
}
