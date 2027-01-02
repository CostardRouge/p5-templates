/**
 * Where a close-up stands on a sketch. Pure, shared by the camera that plays it
 * (`camera/_closeUp.js`) and by the control that draws it, so that the outline
 * dragged in the form is the picture that comes out.
 */

/** A close-up as stored: a place on the sketch (0 to 1 on both sides), how near, how long. */
export type Shot = {
  point: { x: number; y: number };
  /** 1: the largest picture with no edge in it. 2: twice nearer. Under 1, the edges show. */
  zoom: number;
  /** Its time on screen, as a multiple of what every close-up gets. */
  hold: number;
};

export type Framing = { x: number; y: number; w: number; h: number };

export const ZOOM = { min: 0.6, max: 8 };
export const HOLD = { min: 0.1, max: 4 };
export const MAX_SHOTS = 12;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const number = (value: unknown, fallback: number) => (Number.isFinite(value) ? (value as number) : fallback);

/** A shot with every value in its range, whatever a document holds. */
export function shotOf(shot: Partial<Shot> | null | undefined): Shot {
  return {
    point: {
      x: clamp(number(shot?.point?.x, 0.5), 0, 1),
      y: clamp(number(shot?.point?.y, 0.5), 0, 1),
    },
    zoom: clamp(number(shot?.zoom, 2), ZOOM.min, ZOOM.max),
    hold: clamp(number(shot?.hold, 1), HOLD.min, HOLD.max),
  };
}

/**
 * The part of the sketch a shot shows, in shares of the sketch. `aspect` is the
 * picture's width over its height, `sketchAspect` the sketch's. `inside` keeps
 * the part on the sketch; one larger than the sketch is centred on it.
 */
export function framingOf(shot: Partial<Shot>, aspect: number, sketchAspect: number, inside = true): Framing {
  const { point, zoom } = shotOf(shot);
  const w = Math.min(1, aspect / sketchAspect) / zoom;
  const h = Math.min(1, sketchAspect / aspect) / zoom;
  const along = (at: number, size: number) => {
    if (!inside) {
      return at - size / 2;
    }

    return size >= 1 ? (1 - size) / 2 : clamp(at - size / 2, 0, 1 - size);
  };

  return { x: along(point.x, w), y: along(point.y, h), w, h };
}
