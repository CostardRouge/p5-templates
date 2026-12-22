// ── Loaded fonts laid out, sampled and drawn as p5 1.x did ─────────────────
//
// 1.x read a font file itself and drew its outlines. 2.x hands the file to the
// browser, asks the canvas for its metrics and samples the outlines another way:
// letters move by a few pixels, a variable font takes another weight, and
// `textToPoints` returns other points, so a cloud of them morphs differently.
//
// 2.x keeps the file on `font.data`, parsed by a reader that rounds the points
// it infers on a curve and knows no kerning table. opentype.js, which 1.x
// bundled, reads the same bytes, and the 1.x layout is rebuilt on it here with
// 1.x's signatures: `textBounds( str, x, y, size )` and
// `textToPoints( str, x, y, size, options )`. Text in a font of the browser
// ("monospace") stays with p5, and so do 2.x's own calls (contours, models).

import {
  parse as parseFontFile
} from "opentype.js";

const CLOSED = "Z";
const DEFAULT_LEADING = 1.25;
const MAX_CACHED_LINES = 2000;

const caches = new WeakMap();

function cacheOf( font ) {
  let cache = caches.get( font );

  if ( !cache ) {
    cache = {
      characters: new Map(),
      glyphs: new Map(),
      lines: new Map()
    };
    caches.set(
      font,
      cache
    );
  }

  return cache;
}

const parseBytes = ( bytes ) => parseFontFile( bytes.buffer.slice(
  bytes.byteOffset,
  bytes.byteOffset + bytes.byteLength
) );

/** The font as opentype.js reads it, parsed once from the bytes p5 kept. */
function outlinesOf( font ) {
  const cache = cacheOf( font );

  if ( !cache.outlines ) {
    cache.outlines = parseBytes( font.data._data );
  }

  return cache.outlines;
}

/** A glyph in font units, y down: its outline, its box, its advance. */
function glyphOf(
  font, source
) {
  const {
    glyphs
  } = cacheOf( font );
  let glyph = glyphs.get( source.index );

  if ( !glyph ) {
    const commands = source.path.commands.map( ( {
      type, x1, y1, x2, y2, x, y
    } ) => {
      switch ( type ) {
        case "C":
          return [
            type,
            x1,
            -y1,
            x2,
            -y2,
            x,
            -y
          ];
        case "Q":
          return [
            type,
            x1,
            -y1,
            x,
            -y
          ];
        case CLOSED:
          return [
            type
          ];
        default:
          return [
            type,
            x,
            -y
          ];
      }
    } );
    const advance = source.advanceWidth ?? 0;
    const xs = commands.flatMap( ( command ) => command.filter( (
      _, at
    ) => at % 2 === 1 ) );
    const ys = commands.flatMap( ( command ) => command.filter( (
      _, at
    ) => at > 0 && at % 2 === 0 ) );

    glyph = {
      index: source.index,
      commands,
      advance,
      // Control points included, as 1.x measured it.
      left: xs.length ? Math.min( ...xs ) : 0,
      right: xs.length ? Math.max( ...xs ) : advance,
      top: ys.length ? Math.min( ...ys ) : 0,
      bottom: ys.length ? Math.max( ...ys ) : 0
    };
    glyphs.set(
      source.index,
      glyph
    );
  }

  return glyph;
}

/** The glyphs of a line, each with the kerning that follows it. */
function layoutLine(
  font, line
) {
  const {
    lines
  } = cacheOf( font );
  let layout = lines.get( line );

  if ( !layout ) {
    const outlines = outlinesOf( font );

    layout = [];

    // At one unit per em unit, the pen moves in font units.
    outlines.forEachGlyph(
      line,
      0,
      0,
      outlines.unitsPerEm,
      {
        kerning: true,
        features: {
          liga: true,
          rlig: true
        }
      },
      (
        source, penX
      ) => {
        const previous = layout.at( -1 );

        if ( previous ) {
          previous.kerning = penX - previous.penX - previous.glyph.advance;
        }

        layout.push( {
          glyph: glyphOf(
            font,
            source
          ),
          penX,
          kerning: 0
        } );
      }
    );

    if ( lines.size >= MAX_CACHED_LINES ) {
      lines.clear();
    }

    lines.set(
      line,
      layout
    );
  }

  return layout;
}

/**
 * The glyphs `text()` draws: one per character, without ligature or kerning.
 * 1.x aligned a line by its kerned width, then drew it unkerned.
 */
function drawnGlyphs(
  font, line
) {
  const {
    characters
  } = cacheOf( font );

  return Array.from(
    line,
    ( character ) => {
      let glyph = characters.get( character );

      if ( !glyph ) {
        [
          {
            glyph
          }
        ] = layoutLine(
          font,
          character
        );
        characters.set(
          character,
          glyph
        );
      }

      return glyph;
    }
  );
}

const scaleOf = (
  font, size
) => 1 / outlinesOf( font ).unitsPerEm * size;
const ascentOf = (
  font, size
) => outlinesOf( font ).ascender * scaleOf(
  font,
  size
);
const descentOf = (
  font, size
) => -outlinesOf( font ).descender * scaleOf(
  font,
  size
);

/** Walks a line's glyphs with their pen position; returns where it ends. */
function walkLine(
  font, line, x, size, visit
) {
  const scale = scaleOf(
    font,
    size
  );

  for ( const {
    glyph, kerning
  } of layoutLine(
      font,
      line
    ) ) {
    visit?.(
      glyph,
      x
    );
    x += glyph.advance * scale;
    x += kerning * scale;
  }

  return x;
}

const widthOf = (
  font, line, size
) => walkLine(
  font,
  line,
  0,
  size
);

function alignedOrigin(
  font, renderer, line, x, y, width
) {
  const {
    textAlign, textBaseline, textSize
  } = renderer.states;

  if ( textAlign === "center" || textAlign === "right" ) {
    const lineWidth = width ?? widthOf(
      font,
      line,
      textSize
    );

    x -= textAlign === "center" ? lineWidth / 2 : lineWidth;
  }

  if ( textBaseline === "top" ) {
    y += ascentOf(
      font,
      textSize
    );
  } else if ( textBaseline === "middle" ) {
    y += ascentOf(
      font,
      textSize
    ) / 2;
  } else if ( textBaseline === "bottom" ) {
    y -= descentOf(
      font,
      textSize
    );
  }

  return {
    x,
    y
  };
}

/* ---- textBounds -------------------------------------------------------- */

function textBounds(
  font, renderer, text, x, y, size
) {
  const scale = scaleOf(
    font,
    size
  );
  const leading = renderer.states.textLeading;
  const lines = [
    {
      left: Infinity,
      right: -Infinity
    }
  ];
  let top = Infinity;
  let bottom = -Infinity;

  walkLine(
    font,
    text,
    x,
    size,
    (
      glyph, penX
    ) => {
      // A character the font lacks, a line break among them, starts a line.
      if ( glyph.index === 0 ) {
        lines.push( {
          left: Infinity,
          right: -Infinity
        } );

        return;
      }

      const line = lines.at( -1 );
      const baseline = y + ( lines.length - 1 ) * leading;

      line.left = Math.min(
        line.left,
        penX + glyph.left * scale,
        penX + glyph.right * scale
      );
      line.right = Math.max(
        line.right,
        penX + glyph.left * scale,
        penX + glyph.right * scale
      );
      top = Math.min(
        top,
        baseline + glyph.top * scale
      );
      bottom = Math.max(
        bottom,
        baseline + glyph.bottom * scale
      );
    }
  );

  const left = Math.min( ...lines.map( ( line ) => line.left ) );
  const width = Math.max(
    0,
    ...lines.map( ( line ) => line.right - line.left )
  );
  const advance = left - x;

  return {
    ...alignedOrigin(
      font,
      renderer,
      text,
      left,
      top,
      width + advance
    ),
    h: bottom - top,
    w: width,
    advance
  };
}

/* ---- textToPoints ------------------------------------------------------ */
// Arc length along Bézier segments, after Dmitry Baranovskiy's Raphaël (MIT),
// as in 1.x: the samples must land where its points did.

const LEGENDRE_T = [
  -0.1252,
  0.1252,
  -0.3678,
  0.3678,
  -0.5873,
  0.5873,
  -0.7699,
  0.7699,
  -0.9041,
  0.9041,
  -0.9816,
  0.9816
];
const LEGENDRE_C = [
  0.2491,
  0.2491,
  0.2335,
  0.2335,
  0.2032,
  0.2032,
  0.1601,
  0.1601,
  0.1069,
  0.1069,
  0.0472,
  0.0472
];

function slope(
  t, a, b, c, d
) {
  const t1 = -3 * a + 9 * b - 9 * c + 3 * d;
  const t2 = t * t1 + 6 * a - 12 * b + 6 * c;

  return t * t2 - 3 * a + 3 * b;
}

function curveLength(
  curve, until = 1
) {
  const half = until / 2;
  let sum = 0;

  for ( let index = 0; index < LEGENDRE_T.length; index++ ) {
    const t = half * LEGENDRE_T[ index ] + half;
    const dx = slope(
      t,
      curve[ 0 ],
      curve[ 2 ],
      curve[ 4 ],
      curve[ 6 ]
    );
    const dy = slope(
      t,
      curve[ 1 ],
      curve[ 3 ],
      curve[ 5 ],
      curve[ 7 ]
    );

    sum += LEGENDRE_C[ index ] * Math.sqrt( dx * dx + dy * dy );
  }

  return half * sum;
}

function timeAtLength(
  curve, length
) {
  let step = 0.5;
  let t = 0.5;
  let reached = curveLength(
    curve,
    t
  );

  // Below 1e-9 the step moves nothing: 1.x would have gone on for ever.
  while ( Math.abs( reached - length ) > 0.01 && step > 1e-9 ) {
    step /= 2;
    t += ( reached < length ? 1 : -1 ) * step;
    reached = curveLength(
      curve,
      t
    );
  }

  return t;
}

function pointOnCurve(
  curve, t
) {
  const [
    x1,
    y1,
    x2,
    y2,
    x3,
    y3,
    x4,
    y4
  ] = curve;
  const t1 = 1 - t;
  const t13 = Math.pow(
    t1,
    3
  );
  const t12 = Math.pow(
    t1,
    2
  );
  const tt = t * t;
  const t3 = tt * t;
  const mx = x1 + 2 * t * ( x2 - x1 ) + tt * ( x3 - 2 * x2 + x1 );
  const my = y1 + 2 * t * ( y2 - y1 ) + tt * ( y3 - 2 * y2 + y1 );
  const nx = x2 + 2 * t * ( x3 - x2 ) + tt * ( x4 - 2 * x3 + x2 );
  const ny = y2 + 2 * t * ( y3 - y2 ) + tt * ( y4 - 2 * y3 + y2 );
  let alpha = 90 - Math.atan2(
    mx - nx,
    my - ny
  ) * 180 / Math.PI;

  if ( mx > nx || my < ny ) {
    alpha += 180;
  }

  return {
    x: t13 * x1 + t12 * 3 * t * x2 + t1 * 3 * t * t * x3 + t3 * x4,
    y: t13 * y1 + t12 * 3 * t * y2 + t1 * 3 * t * t * y3 + t3 * y4,
    alpha
  };
}

/** The contours of a glyph at a place and a scale, as lists of cubic curves. */
function contoursOf(
  glyph, originX, originY, scale
) {
  const contours = [];
  let startX = 0;
  let startY = 0;
  let x = 0;
  let y = 0;
  let curves;

  const add = (
    x2, y2, x3, y3, x4, y4
  ) => {
    const curve = [
      x,
      y,
      x2,
      y2,
      x3,
      y3,
      x4,
      y4
    ];

    curves.push( curve );
    x = x4;
    y = y4;
  };

  for ( const command of glyph.commands ) {
    const at = command.map( (
      value, index
    ) => index === 0 ? value : index % 2 ? originX + value * scale : originY + value * scale );

    switch ( command[ 0 ] ) {
      case "M":
        [
          ,
          startX,
          startY
        ] = at;
        x = startX;
        y = startY;
        curves = [];
        contours.push( curves );
        break;
      case "L":
        add(
          x,
          y,
          at[ 1 ],
          at[ 2 ],
          at[ 1 ],
          at[ 2 ]
        );
        break;
      case "Q":
        add(
          1 / 3 * x + 2 / 3 * at[ 1 ],
          1 / 3 * y + 2 / 3 * at[ 2 ],
          1 / 3 * at[ 3 ] + 2 / 3 * at[ 1 ],
          1 / 3 * at[ 4 ] + 2 / 3 * at[ 2 ],
          at[ 3 ],
          at[ 4 ]
        );
        break;
      case "C":
        add( ...at.slice( 1 ) );
        break;
      case CLOSED:
        add(
          x,
          y,
          startX,
          startY,
          startX,
          startY
        );
        break;
    }
  }

  return contours.filter( ( contour ) => contour.length > 0 );
}

function sampleContour(
  curves, sampleFactor
) {
  const lengths = curves.map( ( curve ) => curveLength( curve ) );
  const total = lengths.reduce(
    (
      sum, length
    ) => sum + length,
    0
  );
  const step = total / ( total * sampleFactor );
  const points = [];
  let index = 0;
  let before = 0;

  for ( let at = 0; at < total; at += step ) {
    while ( index < curves.length && !( before + lengths[ index ] > at ) ) {
      before += lengths[ index ];
      index++;
    }

    if ( index === curves.length ) {
      const last = curves.at( -1 );

      points.push( {
        ...pointOnCurve(
          last,
          1
        )
      } );
    } else {
      points.push( pointOnCurve(
        curves[ index ],
        timeAtLength(
          curves[ index ],
          at - before
        )
      ) );
    }
  }

  return points;
}

/** Drops the points that turn by less than `threshold` radians. */
function simplify(
  points, threshold
) {
  const at = ( index ) => points[ index < 0 ? index % points.length + points.length : index % points.length ];

  for ( let index = points.length - 1; points.length > 3 && index >= 0; --index ) {
    const a = at( index - 1 );
    const b = at( index );
    const c = at( index + 1 );
    const abX = b.x - a.x;
    const abY = b.y - a.y;
    const bcX = c.x - b.x;
    const bcY = c.y - b.y;
    const angle = Math.acos( ( abX * bcX + abY * bcY ) / ( Math.sqrt( abX * abX + abY * abY ) * Math.sqrt( bcX * bcX + bcY * bcY ) ) );

    if ( angle < threshold ) {
      points.splice(
        index % points.length,
        1
      );
    }
  }
}

function textToPoints(
  font, renderer, text, x, y, size, options
) {
  const {
    sampleFactor = 0.1, simplifyThreshold = 0
  } = options ?? {};
  const scale = scaleOf(
    font,
    size
  );
  const result = [];

  for ( const rawLine of text.split( /\r?\n|\r|\n/g ) ) {
    const line = rawLine.replace(
      /\t/g,
      "  "
    );
    let offset = 0;

    // Placed by their advance alone: 1.x sampled without kerning.
    for ( const {
      glyph
    } of layoutLine(
        font,
        line
      ) ) {
      for ( const contour of contoursOf(
        glyph,
        x,
        y,
        scale
      ) ) {
        const points = sampleContour(
          contour,
          sampleFactor
        );

        if ( simplifyThreshold ) {
          simplify(
            points,
            simplifyThreshold
          );
        }

        for ( const point of points ) {
          result.push( Object.assign(
            point,
            alignedOrigin(
              font,
              renderer,
              line,
              point.x + offset,
              point.y
            )
          ) );
        }
      }

      offset += glyph.advance * scale;
    }

    y += renderer.states.textLeading;
  }

  return result;
}

/* ---- text -------------------------------------------------------------- */

function traceLine(
  target, font, line, x, y, size
) {
  const scale = scaleOf(
    font,
    size
  );

  for ( const glyph of drawnGlyphs(
    font,
    line
  ) ) {
    for ( const command of glyph.commands ) {
      switch ( command[ 0 ] ) {
        case "M":
          target.moveTo(
            x + command[ 1 ] * scale,
            y + command[ 2 ] * scale
          );
          break;
        case "L":
          target.lineTo(
            x + command[ 1 ] * scale,
            y + command[ 2 ] * scale
          );
          break;
        case "Q":
          target.quadraticCurveTo(
            x + command[ 1 ] * scale,
            y + command[ 2 ] * scale,
            x + command[ 3 ] * scale,
            y + command[ 4 ] * scale
          );
          break;
        case "C":
          target.bezierCurveTo(
            x + command[ 1 ] * scale,
            y + command[ 2 ] * scale,
            x + command[ 3 ] * scale,
            y + command[ 4 ] * scale,
            x + command[ 5 ] * scale,
            y + command[ 6 ] * scale
          );
          break;
        case CLOSED:
          target.closePath();
          break;
      }
    }

    x += glyph.advance * scale;
  }
}

function drawLine(
  renderer, font, line, x, y
) {
  const {
    states, drawingContext: context
  } = renderer;
  const origin = alignedOrigin(
    font,
    renderer,
    line,
    x,
    y
  );

  // 2.x keeps 1.x's glyph shader; it asks the font for the glyphs of the line.
  if ( renderer.isP3D ) {
    renderer._renderText(
      line,
      origin.x,
      origin.y,
      Infinity,
      -Infinity
    );

    return;
  }

  if ( renderer._clipping ) {
    const path = new Path2D();

    traceLine(
      path,
      font,
      line,
      origin.x,
      origin.y,
      states.textSize
    );
    renderer.clipPath.addPath(
      path,
      renderer._clipBaseTransform.inverse().multiply( context.getTransform() )
    );

    return;
  }

  context.beginPath();
  traceLine(
    context,
    font,
    line,
    origin.x,
    origin.y,
    states.textSize
  );

  if ( states.strokeColor && states.strokeSet ) {
    context.stroke();
  }

  if ( states.fillColor ) {
    if ( states.fillSet ) {
      context.fill();
    } else {
      const fill = renderer._getFill();

      renderer._setFill( "#000000" );
      context.fill();
      renderer._setFill( fill );
    }
  }
}

/** 1.x's wrapping: a line breaks before the word (or letter) that overflows. */
function wrap(
  font, lines, maxWidth, size, byWord
) {
  const separator = byWord ? " " : "";
  const wrapped = [];

  for ( const source of lines ) {
    let line = "";

    for ( const part of source.split( separator ) ) {
      const candidate = line + part + separator;

      if ( line.length > 0 && widthOf(
        font,
        candidate,
        size
      ) > maxWidth ) {
        wrapped.push( line );
        line = part + separator;
      } else {
        line = candidate;
      }
    }

    wrapped.push( line );
  }

  return wrapped;
}

function drawText(
  renderer, font, value, x, y, maxWidth, maxHeight
) {
  const {
    textAlign, textBaseline, textLeading, textSize, textWrap, rectMode
  } = renderer.states;
  const isMiddle = textBaseline === "middle";
  const isBottom = textBaseline === "bottom";
  let lines = String( value ).replace(
    /\t/g,
    "  "
  )
    .split( "\n" );
  let minY = y;
  let maxY = Infinity;

  if ( maxWidth !== undefined ) {
    if ( rectMode === "center" ) {
      x -= maxWidth / 2;
    }

    if ( textAlign === "center" ) {
      x += maxWidth / 2;
    } else if ( textAlign === "right" ) {
      x += maxWidth;
    }

    if ( maxHeight !== undefined ) {
      if ( rectMode === "center" ) {
        y -= maxHeight / 2;
        minY -= maxHeight / 2;
      }

      const top = y;
      const ascent = ascentOf(
        font,
        textSize
      );

      if ( isBottom ) {
        y = Math.max(
          y + maxHeight,
          y
        );
        minY += ascent;
      } else if ( isMiddle ) {
        y = Math.max(
          y + maxHeight / 2,
          y
        );
        minY += ascent / 2;
      }

      maxY = isMiddle ? top + maxHeight - ascent / 2 : y + maxHeight - ascent;
    } else if ( isBottom || isMiddle ) {
      const height = textSize * textLeading;

      minY = y - height / 2;
      maxY = y + height / 2;
    }

    lines = wrap(
      font,
      lines,
      maxWidth,
      textSize,
      textWrap === "WORD"
    ).map( ( line ) => line.trim() );
  }

  const offset = ( lines.length - 1 ) * textLeading * ( isMiddle ? 0.5 : isBottom ? 1 : 0 );

  if ( maxWidth === undefined ) {
    minY -= offset;
  }

  lines.forEach( (
    line, index
  ) => {
    const lineY = y + index * textLeading - offset;

    if ( lineY >= minY && lineY < maxY ) {
      drawLine(
        renderer,
        font,
        line,
        x,
        lineY
      );
    }
  } );
}

/* ---- on p5 ------------------------------------------------------------- */

export function installFontLayout( P5 ) {
  const fontProto = P5.Font.prototype;
  const proto = P5.Renderer.prototype;
  const parseFontData = P5.prototype.parseFontData;
  const native = {
    textBounds: fontProto.textBounds,
    textToPoints: fontProto.textToPoints,
    positionGlyphs: fontProto._positionGlyphs,
    singleShapeToPath: fontProto._singleShapeToPath,
    text: proto.text,
    textWidth: proto.textWidth,
    textAscent: proto.textAscent,
    textDescent: proto.textDescent,
    setTextSize: proto._setTextSize
  };

  // p5's reader throws on some files (Playfair Display). 2.x then keeps no data,
  // and every sketch that waits for the outlines would wait for ever.
  P5.prototype.parseFontData = async function( source ) {
    const bytes = source instanceof Uint8Array ? source : await P5.prototype.loadBytes( source );

    try {
      return await parseFontData.call(
        this,
        bytes
      );
    } catch( error ) {
      try {
        return {
          _data: bytes,
          // What WebGL text sizes its glyphs by.
          head: {
            unitsPerEm: parseBytes( bytes ).unitsPerEm
          }
        };
      } catch {
        throw error;
      }
    }
  };

  /** The loaded font in force, or nothing when the browser owns the text. */
  const loadedFont = ( renderer ) => {
    const {
      font
    } = renderer.states.textFont;

    return font?.data?._data ? font : null;
  };

  // Where 1.x kept the parsed file: sketches wait for it, name their caches (and
  // a saved sculpture's signature) after the family in it.
  Object.defineProperty(
    fontProto,
    "font",
    {
      configurable: true,
      get() {
        return this.data?._data ? outlinesOf( this ) : undefined;
      }
    }
  );

  fontProto.textBounds = function(
    text, x = 0, y = 0, size, options
  ) {
    if ( !this.data?._data ) {
      return native.textBounds.apply(
        this,
        arguments
      );
    }

    const renderer = options?.renderer ?? this._pInst._renderer;

    return textBounds(
      this,
      renderer,
      String( text ),
      x,
      y,
      size || renderer.states.textSize
    );
  };

  // The two calls WebGL text makes: which glyphs, how far along the line, and
  // the outline of each. A placed glyph carries its outline from one to the other.
  fontProto._positionGlyphs = function(
    text, options
  ) {
    if ( !this.data?._data ) {
      return native.positionGlyphs.call(
        this,
        text,
        options
      );
    }

    return layoutLine(
      this,
      text
    ).map( ( {
      glyph, penX
    } ) => ( {
      x: penX,
      index: glyph.index,
      shape: glyph
    } ) );
  };

  fontProto._singleShapeToPath = function(
    shape, options
  ) {
    return shape.commands
      ? {
        glyph: {
          path: {
            commands: shape.commands
          }
        }
      }
      : native.singleShapeToPath.call(
        this,
        shape,
        options
      );
  };

  fontProto.textToPoints = function(
    text, x = 0, y = 0, size, options
  ) {
    if ( !this.data?._data ) {
      return native.textToPoints.apply(
        this,
        arguments
      );
    }

    const renderer = this._pInst._renderer;

    return textToPoints(
      this,
      renderer,
      String( text ),
      x,
      y,
      size || renderer.states.textSize,
      options
    );
  };

  proto.text = function(
    text, x, y, maxWidth, maxHeight
  ) {
    const font = loadedFont( this );

    if ( !font ) {
      return native.text.apply(
        this,
        arguments
      );
    }

    if ( text !== undefined && ( this.states.fillColor || this.states.strokeColor ) ) {
      drawText(
        this,
        font,
        text,
        x,
        y,
        maxWidth,
        maxHeight
      );
    }
  };

  proto.textWidth = function( text ) {
    const font = loadedFont( this );

    if ( !font ) {
      return native.textWidth.call(
        this,
        text
      );
    }

    // `p.textWidth()` measured its widest line.
    return Math.max( ...String( text ).replace(
      /\t/g,
      "  "
    )
      .split( /\r?\n|\r|\n/g )
      .map( ( line ) => widthOf(
        font,
        line,
        this.states.textSize
      ) ) );
  };

  proto.textAscent = function( ...args ) {
    const font = loadedFont( this );

    return font
      ? ascentOf(
        font,
        this.states.textSize
      )
      : native.textAscent.apply(
        this,
        args
      );
  };

  proto.textDescent = function( ...args ) {
    const font = loadedFont( this );

    return font
      ? descentOf(
        font,
        this.states.textSize
      )
      : native.textDescent.apply(
        this,
        args
      );
  };

  proto._setTextSize = function( size ) {
    const changed = native.setTextSize.call(
      this,
      size
    );

    if ( !this.states.leadingSet ) {
      this.states.setValue(
        "textLeading",
        this.states.textSize * DEFAULT_LEADING
      );
    }

    return changed;
  };
}
