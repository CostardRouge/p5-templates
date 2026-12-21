/**
 * The sizes of the docked layout's three resizable panels — the inspector
 * (left rail), the content rail (right) and the slide filmstrip band — and
 * the rules that keep them sane. Pure: no DOM, no storage; the store lives in
 * `src/hooks/useDockedPanelSizes.ts`.
 *
 * One set of sizes for every sketch, per browser (the maintainer's call when
 * the feature was drawn, 2026-12-21): a width is about the screen and the
 * person, not about the sketch on it.
 */

export type DockedPanel = "left" | "right" | "filmstrip";

export type DockedPanelSizes = Record<DockedPanel, number>;

/** Today's fixed sizes: w-80, w-72, and the 8rem band (112px tiles + 16px). */
export const DEFAULT_DOCKED_PANEL_SIZES: DockedPanelSizes = {
  left: 320,
  right: 288,
  filmstrip: 128
};

/**
 * Bounds in CSS pixels. The filmstrip's floor is set by the tile's hover
 * toolbar, not by taste: two 28px buttons need ~62px of tile width, and a
 * 0.8 portrait tile is `height × 0.8` wide — an 80px tile (96px band) is the
 * smallest that still holds them (`studio-ui.md`, the thumbnail entry). The
 * filmstrip stops at its floor rather than folding away.
 */
export const DOCKED_PANEL_LIMITS: Record<DockedPanel, readonly [ number, number ]> = {
  left: [
    240,
    640
  ],
  right: [
    220,
    560
  ],
  filmstrip: [
    96,
    320
  ]
};

/** The strip's uniform padding, twice: the band is the tile plus 16px. */
export const FILMSTRIP_PADDING = 16;

/** The centre column never gets narrower than this when the rails widen. */
export const MIN_VIEWPORT_WIDTH = 360;

/** The canvas keeps at least this much height when the filmstrip grows. */
export const MIN_VIEWPORT_HEIGHT = 240;

/**
 * Chrome that sits above or below the viewport in the docked layout besides
 * the filmstrip: the 3rem top bar and the 3rem transport bar.
 */
export const DOCKED_VERTICAL_CHROME = 96;

export function clampPanel(
  panel: DockedPanel, value: number
): number {
  const [
    min,
    max
  ] = DOCKED_PANEL_LIMITS[ panel ];

  if ( !Number.isFinite( value ) ) {
    return DEFAULT_DOCKED_PANEL_SIZES[ panel ];
  }

  return Math.round( Math.min(
    max,
    Math.max(
      min,
      value
    )
  ) );
}

/**
 * Reads a stored value back. Anything that is not an object of numbers falls
 * back to the defaults field by field, so one bad field never costs the
 * others.
 */
export function parseDockedPanelSizes( raw: unknown ): DockedPanelSizes {
  const source = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const read = ( panel: DockedPanel ) => {
    const value = source[ panel ];

    return typeof value === "number"
      ? clampPanel(
        panel,
        value
      )
      : DEFAULT_DOCKED_PANEL_SIZES[ panel ];
  };

  return {
    left: read( "left" ),
    right: read( "right" ),
    filmstrip: read( "filmstrip" )
  };
}

/**
 * The sizes actually laid out in a window of `width` × `height`: the stored
 * ones, shrunk where the window cannot hold them, so the viewport keeps
 * `MIN_VIEWPORT_WIDTH` × `MIN_VIEWPORT_HEIGHT`. The rails give way in
 * proportion to their widths; nothing goes under its own floor, so a window
 * too small for even the floors simply gets the floors. The stored sizes are
 * left untouched — widen the window again and they come back.
 */
export function fitDockedPanelSizes(
  sizes: DockedPanelSizes,
  width: number,
  height: number
): DockedPanelSizes {
  let {
    left,
    right
  } = sizes;
  const room = width - MIN_VIEWPORT_WIDTH;

  if ( Number.isFinite( room ) && left + right > room ) {
    const excess = left + right - room;
    const total = left + right;

    left = clampPanel(
      "left",
      left - excess * ( left / total )
    );
    right = clampPanel(
      "right",
      right - excess * ( right / total )
    );
  }

  const tallest = height - DOCKED_VERTICAL_CHROME - MIN_VIEWPORT_HEIGHT;
  const filmstrip = Number.isFinite( tallest )
    ? clampPanel(
      "filmstrip",
      Math.min(
        sizes.filmstrip,
        tallest
      )
    )
    : sizes.filmstrip;

  return {
    left,
    right,
    filmstrip
  };
}

/** The thumbnail height a band of `filmstrip` px holds. */
export function filmstripThumbnailHeight( filmstrip: number ): number {
  return filmstrip - FILMSTRIP_PADDING;
}
