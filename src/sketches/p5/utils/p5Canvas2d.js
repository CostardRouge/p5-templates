// ── 2D drawing straight onto the canvas, as p5 1.x did ─────────────────────
//
// 2.x builds a Shape, its contours, primitives and vertices, visits them into
// a Path2D and draws that — for every single circle, line or point. Sketches
// here draw thousands of them a frame. The canvas takes the same geometry
// directly, so the everyday primitives and `beginShape()` go straight to it.
//
// The picture is a reason too. 1.x drew a point as a disc of its own, whatever
// the stroke cap, and gave each point, line or triangle of a `beginShape( kind )`
// the colours in force at its vertices; 2.x strokes them all with the last one.
//
// Clipping, and any shape mixing kinds of vertices, stay with p5.

const VERTEX = 0;
const BEZIER = 1;
const SPLINE = 2;
const CONTOUR = 3;
const CONTOUR_END = 4;

export function installCanvas2dDrawing( P5 ) {
  const proto = P5.Renderer2D.prototype;
  const {
    CLOSE, EXCLUDE, LINES, POINTS, TRIANGLES
  } = P5.prototype;
  const native = {};

  for ( const name of [
    "arc",
    "ellipse",
    "line",
    "point",
    "quad",
    "rect",
    "triangle",
    "beginShape",
    "vertex",
    "bezierVertex",
    "splineVertex",
    "beginContour",
    "endContour",
    "endShape"
  ] ) {
    native[ name ] = proto[ name ];
  }

  const paint = ( renderer ) => {
    if ( renderer.states.fillColor ) {
      renderer.drawingContext.fill();
    }

    if ( renderer.states.strokeColor ) {
      renderer.drawingContext.stroke();
    }

    return renderer;
  };

  proto.ellipse = function( args ) {
    if ( this._clipping ) {
      return native.ellipse.call(
        this,
        args
      );
    }

    const radiusX = parseFloat( args[ 2 ] ) / 2;
    const radiusY = parseFloat( args[ 3 ] ) / 2;
    const context = this.drawingContext;

    context.beginPath();
    context.ellipse(
      parseFloat( args[ 0 ] ) + radiusX,
      parseFloat( args[ 1 ] ) + radiusY,
      radiusX,
      radiusY,
      0,
      0,
      2 * Math.PI
    );
    context.closePath();

    return paint( this );
  };

  proto.arc = function(
    x, y, w, h, start, stop, mode
  ) {
    if ( this._clipping ) {
      return native.arc.call(
        this,
        x,
        y,
        w,
        h,
        start,
        stop,
        mode
      );
    }

    const {
      CHORD, OPEN, PIE, TWO_PI
    } = P5.prototype;
    const context = this.drawingContext;
    const centerX = x + w / 2;
    const centerY = y + h / 2;
    const isSlice = !( mode === CHORD || mode === OPEN || ( stop - start ) % TWO_PI === 0 );
    const trace = () => {
      context.beginPath();
      context.ellipse(
        centerX,
        centerY,
        w / 2,
        h / 2,
        0,
        start,
        stop
      );
    };

    if ( this.states.fillColor ) {
      trace();

      if ( isSlice ) {
        context.lineTo(
          centerX,
          centerY
        );
      }

      context.closePath();
      context.fill();
    }

    if ( this.states.strokeColor ) {
      trace();

      if ( mode === PIE && isSlice ) {
        context.lineTo(
          centerX,
          centerY
        );
      }

      if ( mode === PIE || mode === CHORD ) {
        context.closePath();
      }

      context.stroke();
    }

    return this;
  };

  proto.line = function(
    x1, y1, x2, y2
  ) {
    if ( this._clipping ) {
      return native.line.call(
        this,
        x1,
        y1,
        x2,
        y2
      );
    }

    if ( this.states.strokeColor ) {
      const context = this.drawingContext;

      context.beginPath();
      context.moveTo(
        x1,
        y1
      );
      context.lineTo(
        x2,
        y2
      );
      context.stroke();
    }

    return this;
  };

  proto.point = function(
    x, y
  ) {
    if ( this._clipping ) {
      return native.point.call(
        this,
        x,
        y
      );
    }

    if ( this.states.strokeColor ) {
      const context = this.drawingContext;
      const fill = this._getFill();

      this._setFill( this._getStroke() );
      context.beginPath();
      context.arc(
        x,
        y,
        context.lineWidth / 2,
        0,
        2 * Math.PI,
        false
      );
      context.fill();
      this._setFill( fill );
    }

    return this;
  };

  proto.triangle = function( args ) {
    if ( this._clipping ) {
      return native.triangle.call(
        this,
        args
      );
    }

    const context = this.drawingContext;

    context.beginPath();
    context.moveTo(
      args[ 0 ],
      args[ 1 ]
    );
    context.lineTo(
      args[ 2 ],
      args[ 3 ]
    );
    context.lineTo(
      args[ 4 ],
      args[ 5 ]
    );
    context.closePath();

    return paint( this );
  };

  proto.quad = function( ...points ) {
    if ( this._clipping ) {
      return native.quad.apply(
        this,
        points
      );
    }

    const context = this.drawingContext;

    context.beginPath();
    context.moveTo(
      points[ 0 ],
      points[ 1 ]
    );

    for ( let index = 2; index < 8; index += 2 ) {
      context.lineTo(
        points[ index ],
        points[ index + 1 ]
      );
    }

    context.closePath();

    return paint( this );
  };

  proto.rect = function( args ) {
    if ( this._clipping ) {
      return native.rect.call(
        this,
        args
      );
    }

    const context = this.drawingContext;
    const [
      x,
      y,
      w,
      h,
      topLeft,
      topRight = topLeft,
      bottomRight = topRight,
      bottomLeft = bottomRight
    ] = args;

    context.beginPath();

    if ( topLeft === undefined ) {
      context.rect(
        x,
        y,
        w,
        h
      );
    } else {
      const width = Math.abs( w );
      const height = Math.abs( h );
      const fit = ( radius ) => {
        const fitted = width < 2 * radius ? width / 2 : radius;

        return height < 2 * fitted ? height / 2 : fitted;
      };

      context.roundRect(
        x,
        y,
        w,
        h,
        [
          fit( topLeft ),
          fit( topRight ),
          fit( bottomRight ),
          fit( bottomLeft )
        ]
      );
    }

    return paint( this );
  };

  /* ---- beginShape … endShape ---------------------------------------- */

  // What a shape is made of is known at its end only, so its calls are kept
  // until then, flat: [ type, x, y, type, x, y… ].
  const isDirectKind = ( kind ) => kind === undefined
    || kind === null
    || kind === POINTS
    || kind === LINES
    || kind === TRIANGLES;

  proto.beginShape = function( kind ) {
    if ( this._clipping || !isDirectKind( kind ) ) {
      this._shapeCalls = null;

      return native.beginShape.apply(
        this,
        arguments
      );
    }

    this._shapeKind = kind ?? null;
    this._shapeCalls = [];
    this._shapeStyles = kind === undefined || kind === null ? null : [];
  };

  const record = (
    type, name
  ) => function(
    x, y, z, u, v
  ) {
    if ( !this._shapeCalls ) {
      return native[ name ].call(
        this,
        x,
        y,
        z,
        u,
        v
      );
    }

    this._shapeCalls.push(
      type,
      x,
      y
    );

    if ( this._shapeStyles ) {
      this._shapeStyles.push(
        this.states.fillColor,
        this.states.strokeColor
      );
    }
  };

  proto.vertex = record(
    VERTEX,
    "vertex"
  );
  proto.bezierVertex = record(
    BEZIER,
    "bezierVertex"
  );
  proto.splineVertex = record(
    SPLINE,
    "splineVertex"
  );

  proto.beginContour = function( kind ) {
    if ( !this._shapeCalls ) {
      return native.beginContour.call(
        this,
        kind
      );
    }

    this._shapeCalls.push(
      CONTOUR,
      kind,
      0
    );
  };

  proto.endContour = function( mode ) {
    if ( !this._shapeCalls ) {
      return native.endContour.call(
        this,
        mode
      );
    }

    this._shapeCalls.push(
      CONTOUR_END,
      mode,
      0
    );
  };

  proto.endShape = function(
    mode, count
  ) {
    const calls = this._shapeCalls;

    if ( !calls ) {
      return native.endShape.call(
        this,
        mode,
        count
      );
    }

    this._shapeCalls = null;

    if ( calls.length === 0 || !( this.states.fillColor || this.states.strokeColor ) ) {
      return;
    }

    if ( this._shapeStyles ) {
      return drawEach(
        this,
        calls,
        this._shapeStyles
      );
    }

    if ( !tracePath(
      this,
      calls,
      mode === CLOSE
    ) ) {
      return replay(
        this,
        calls,
        mode,
        count
      );
    }

    if ( mode === CLOSE ) {
      this.drawingContext.closePath();
    }

    paint( this );
  };

  /** POINTS, LINES, TRIANGLES: one drawing each, in its last vertex's colours. */
  function drawEach(
    renderer, calls, styles
  ) {
    const {
      _pInst: p, _shapeKind: kind
    } = renderer;
    const size = kind === POINTS ? 1 : kind === LINES ? 2 : 3;
    const hasFill = Boolean( renderer.states.fillColor );
    const hasStroke = Boolean( renderer.states.strokeColor );

    for ( let first = 0; ( first + size ) * 3 <= calls.length; first += size ) {
      const at = first * 3;
      const last = first + size - 1;
      const fill = styles[ 2 * last ];
      const stroke = styles[ 2 * last + 1 ];

      if ( hasStroke && stroke ) {
        p.stroke( stroke );
      }

      if ( kind === POINTS ) {
        renderer.point(
          calls[ at + 1 ],
          calls[ at + 2 ]
        );
      } else if ( kind === LINES ) {
        renderer.line(
          calls[ at + 1 ],
          calls[ at + 2 ],
          calls[ at + 4 ],
          calls[ at + 5 ]
        );
      } else {
        if ( hasFill && fill ) {
          p.fill( fill );
        }

        renderer.triangle( [
          calls[ at + 1 ],
          calls[ at + 2 ],
          calls[ at + 4 ],
          calls[ at + 5 ],
          calls[ at + 7 ],
          calls[ at + 8 ]
        ] );
      }
    }
  }

  /** Puts the shape on the context's path; false when p5 has to draw it. */
  function tracePath(
    renderer, calls, isClosed
  ) {
    const context = renderer.drawingContext;
    const {
      bezierOrder, splineProperties
    } = renderer.states;
    let hasSpline = false;
    let hasOther = false;
    let hasContour = false;

    for ( let at = 0; at < calls.length; at += 3 ) {
      hasSpline ||= calls[ at ] === SPLINE;
      hasOther ||= calls[ at ] === VERTEX || calls[ at ] === BEZIER;
      hasContour ||= calls[ at ] === CONTOUR;

      if ( calls[ at ] === CONTOUR && calls[ at + 1 ] !== undefined ) {
        return false;
      }
    }

    if ( hasSpline ) {
      return !hasOther && !hasContour && splineProperties.ends === EXCLUDE && traceSpline(
        context,
        calls,
        1 - splineProperties.tightness,
        isClosed
      );
    }

    context.beginPath();

    let startsContour = true;

    for ( let at = 0; at < calls.length; at += 3 ) {
      const type = calls[ at ];

      if ( type === CONTOUR || type === CONTOUR_END ) {
        // 1.x closed the outline and each of its holes, whatever the mode.
        if ( !startsContour ) {
          context.closePath();
        }

        startsContour = true;
      } else if ( startsContour ) {
        context.moveTo(
          calls[ at + 1 ],
          calls[ at + 2 ]
        );
        startsContour = false;
      } else if ( type === VERTEX ) {
        context.lineTo(
          calls[ at + 1 ],
          calls[ at + 2 ]
        );
      } else {
        const last = at + 3 * ( bezierOrder - 1 );

        if ( calls[ last ] !== BEZIER ) {
          return false;
        }

        if ( bezierOrder === 2 ) {
          context.quadraticCurveTo(
            calls[ at + 1 ],
            calls[ at + 2 ],
            calls[ at + 4 ],
            calls[ at + 5 ]
          );
        } else {
          context.bezierCurveTo(
            calls[ at + 1 ],
            calls[ at + 2 ],
            calls[ at + 4 ],
            calls[ at + 5 ],
            calls[ at + 7 ],
            calls[ at + 8 ]
          );
        }

        at = last;
      }
    }

    return true;
  }

  /** Catmull-Rom through every vertex but the two ends: 1.x's curveVertex. */
  function traceSpline(
    context, calls, looseness, isClosed
  ) {
    const count = calls.length / 3;

    if ( count < 4 ) {
      return false;
    }

    const x = ( index ) => calls[ 3 * ( index % count ) + 1 ];
    const y = ( index ) => calls[ 3 * ( index % count ) + 2 ];
    // Closed, 1.x repeated the first vertex, then drew a line to it.
    const total = isClosed ? count + 1 : count;
    const s = looseness / 6;

    context.beginPath();
    context.moveTo(
      x( 1 ),
      y( 1 )
    );

    for ( let index = 1; index + 2 < total; index++ ) {
      context.bezierCurveTo(
        x( index ) + s * ( x( index + 1 ) - x( index - 1 ) ),
        y( index ) + s * ( y( index + 1 ) - y( index - 1 ) ),
        x( index + 1 ) + s * ( x( index ) - x( index + 2 ) ),
        y( index + 1 ) + s * ( y( index ) - y( index + 2 ) ),
        x( index + 1 ),
        y( index + 1 )
      );
    }

    if ( isClosed ) {
      context.lineTo(
        x( total - 1 ),
        y( total - 1 )
      );
    }

    return true;
  }

  function replay(
    renderer, calls, mode, count
  ) {
    native.beginShape.call( renderer );

    for ( let at = 0; at < calls.length; at += 3 ) {
      const type = calls[ at ];

      if ( type === CONTOUR ) {
        native.beginContour.call(
          renderer,
          calls[ at + 1 ]
        );
      } else if ( type === CONTOUR_END ) {
        native.endContour.call(
          renderer,
          calls[ at + 1 ]
        );
      } else {
        native[ type === VERTEX ? "vertex" : type === BEZIER ? "bezierVertex" : "splineVertex" ].call(
          renderer,
          calls[ at + 1 ],
          calls[ at + 2 ]
        );
      }
    }

    native.endShape.call(
      renderer,
      mode,
      count
    );
  }
}
