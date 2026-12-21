// The rectangle of a background panel around the text it stands behind.
// Pure geometry, shared by every overlay that paints one.

/**
 * How far a panel must stand off its content so that its rounded corners — and
 * the outline running along them — keep clear of the content's own corners.
 *
 * A corner of radius R centred R inside the panel leaves the content's corner,
 * `d = R - pad` away from that centre on both axes, inside the arc only while
 * `hypot( d, d ) <= R - margin`. `margin` is the panel's ordinary padding: the
 * text stays as far from the arc as it is from the straight edges, whatever
 * the outline's weight. Up to `margin` itself, a radius asks for nothing more.
 *
 * The panel clamps its radius to half its short side, which is where a large
 * radius draws a pill; the second bound is that case solved for the same rule.
 */
export function cornerPadding(
  radius, w, h, margin
) {
  if ( !( radius > margin ) ) {
    return margin;
  }

  const rounded = radius * ( 1 - Math.SQRT1_2 ) + margin * Math.SQRT1_2;
  const pill = ( Math.min(
    w,
    h
  ) / 2 ) * ( Math.SQRT2 - 1 ) + margin;

  return Math.min(
    rounded,
    pill
  );
}

/**
 * The panel around a content rectangle: the overlay's own hugging padding
 * (`padX` / `padY`), raised to what the corner radius needs, plus the
 * `padding` a person asked for. No radius and no asked padding is the panel as
 * it always was.
 */
export function panelBox( {
  x,
  y,
  w,
  h,
  padX = 0,
  padY = padX,
  padding = 0,
  radius = 0
} ) {
  const corner = cornerPadding(
    radius,
    w,
    h,
    Math.min(
      padX,
      padY
    )
  );
  const extra = Math.max(
    0,
    Number( padding ) || 0
  );
  const left = Math.max(
    padX,
    corner
  ) + extra;
  const top = Math.max(
    padY,
    corner
  ) + extra;

  return {
    x: x - left,
    y: y - top,
    w: w + left * 2,
    h: h + top * 2
  };
}
