// The cross of a ticked box, as polygons. Pure geometry: no canvas clip, which
// a WEBGL sketch does not have.

// Keep the part of a polygon on one side of a line: where `side` is ≥ 0.
function keepSide(
  polygon, side
) {
  const out = [];

  polygon.forEach( (
    point, i
  ) => {
    const next = polygon[ ( i + 1 ) % polygon.length ];
    const here = side( point );
    const there = side( next );

    if ( here >= 0 ) {
      out.push( point );
    }

    if ( ( here >= 0 ) !== ( there >= 0 ) ) {
      const t = here / ( here - there );

      out.push( [
        point[ 0 ] + ( next[ 0 ] - point[ 0 ] ) * t,
        point[ 1 ] + ( next[ 1 ] - point[ 1 ] ) * t
      ] );
    }
  } );

  return out;
}

/**
 * The two strokes of an X in a square of side `side`, drawn up to `progress`:
 * the first diagonal over the first half, the second over the other half. Each
 * runs from corner to corner, square-ended and cut flush by the box itself.
 *
 * Returns 0, 1 or 2 polygons of [ x, y ] points, relative to the box's top
 * left corner.
 */
export default function crossShape(
  side, weight, progress
) {
  const half = weight / Math.SQRT2;
  // The band around the diagonal from (0, 0) to (side, side), within the box.
  const band = [
    [
      0,
      0
    ],
    [
      half,
      0
    ],
    [
      side,
      side - half
    ],
    [
      side,
      side
    ],
    [
      side - half,
      side
    ],
    [
      0,
      half
    ]
  ];

  const strokes = [];

  for ( const [
    drawn,
    mirrored
  ] of [
      [
        progress * 2,
        false
      ],
      [
        progress * 2 - 1,
        true
      ]
    ] ) {
    if ( drawn <= 0 ) {
      continue;
    }

    const stroke = drawn >= 1 ? band : keepSide(
      band,
      ( [
        x,
        y
      ] ) => 2 * side * drawn - x - y
    );

    strokes.push( mirrored
      ? stroke.map( ( [
        x,
        y
      ] ) => [
        side - x,
        y
      ] )
      : stroke );
  }

  return strokes;
}
