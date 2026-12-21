/**
 * Window event dispatched by the on-canvas content-item drag (contentDrag.js)
 * when an item is pressed/grabbed, so the options panel can reveal that item's
 * form section — open its zone (global content / the right slide), open the
 * item, scroll it into view and pulse it. The `detail` mirrors the drag target:
 * `{ scope: "global" | "slide:<n>", index: number | "montage-title", part }`.
 * The literal is duplicated (not imported) in contentDrag.js — keep them in
 * sync, the same way syncSketchOptions' "sketch-options" twin is.
 */
export const CONTENT_ITEM_SELECT_EVENT = "studio:content-item-select";

/**
 * Window event dispatched by contentDrag.js on a right-click over a content
 * item that has an on-canvas menu (today the Vector 3D element's views).
 * `detail`: `{ scope: "global" | "slide:<n>", index, type, clientX, clientY }`.
 * Same duplicated-literal rule as CONTENT_ITEM_SELECT_EVENT.
 */
export const CONTENT_ITEM_MENU_EVENT = "studio:content-item-menu";

/**
 * Root-level CSS variable holding the rendered height of the open mobile
 * drawer (0 when collapsed or on desktop). The sketch viewport subtracts it
 * from its own height so fit-to-viewport targets the visible area above the
 * drawer.
 */
export const STUDIO_DRAWER_HEIGHT_VAR = "--studio-drawer-height";

/**
 * Root-level CSS variable holding the height of the docked slide filmstrip
 * band (0 outside the docked desktop layout). Published by SketchOptions;
 * the sketch viewport subtracts it from its own height and the filmstrip band
 * reads it back — one source of truth for the band's size in both places.
 */
export const STUDIO_FILMSTRIP_HEIGHT_VAR = "--studio-filmstrip-height";

/**
 * Root-level CSS variable holding the height of the docked Interactive band,
 * the filmstrip's counterpart at the top (absent when nothing is bound, and
 * outside the docked desktop layout). Published by the band itself, which is
 * what knows whether it is there and open; the sketch viewport starts below it
 * and loses that much height.
 */
export const STUDIO_INTERACTIVE_HEIGHT_VAR = "--studio-interactive-height";

/**
 * Root-level CSS variable holding the height of the transport bar, the one
 * full-width bar pinned to the bottom edge in every layout. Everything above
 * it — the docked rails, the filmstrip band, the floating islands, the mobile
 * stack and the sketch viewport itself — offsets by this value, so the bar's
 * height is stated once.
 */
export const STUDIO_TRANSPORT_HEIGHT_VAR = "--studio-transport-height";

/**
 * Root-level CSS variables holding the docked inspector's (left rail) and
 * content rail's (right) widths, which the person drags in the docked layout
 * (`DockedPanels.tsx`). Published by `DockedPanelSizesPublisher`; the rails,
 * the filmstrip band, the transport bar between them and the sketch viewport
 * all read them back, each with today's default as its fallback.
 */
export const STUDIO_LEFT_RAIL_WIDTH_VAR = "--studio-left-rail-width";
export const STUDIO_RIGHT_RAIL_WIDTH_VAR = "--studio-right-rail-width";

/** `var(...)` reads of the two rail widths, with the defaults as fallbacks. */
export const LEFT_RAIL_WIDTH = `var(${ STUDIO_LEFT_RAIL_WIDTH_VAR }, 20rem)`;
export const RIGHT_RAIL_WIDTH = `var(${ STUDIO_RIGHT_RAIL_WIDTH_VAR }, 18rem)`;
