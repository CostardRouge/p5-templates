// ── WebGL shapes and lights as p5 1.x drew them ────────────────────────────
//
// Three places where 2.x throws or paints differently for the same calls.

// 2.x's own formula, with what 1.x never weakened on a translucent surface (a
// set ambient, the highlight, the glow) divided by the opacity its shader
// multiplies back in.
const COMBINE_COLORS = `(ColorComponents components) {
  float opacity = max( components.opacity, 0.001 );
  vec4 color = vec4( 0. );
  color.rgb += components.diffuse * components.baseColor;
  color.rgb += components.ambient * components.ambientColor / ( uHasSetAmbient ? opacity : 1. );
  color.rgb += components.specular * components.specularColor / opacity;
  color.rgb += components.emissive / opacity;
  color.a = components.opacity;
  return color;
}`;

/**
 * 1.x stamped each vertex with the last stroke and fill, in force or not, so a
 * line could get its `stroke()` between `beginShape()` and `endShape()`. 2.x
 * stamps nothing after `noStroke()`, then throws when the line is drawn.
 */
function stampLastColors( P5 ) {
  const proto = P5.Renderer3D.prototype;
  const getCommonVertexProperties = proto.getCommonVertexProperties;

  // Asked for again at every vertex; the state's array is one per colour.
  const colors = new WeakMap();
  const unitMaxes = {
    rgb: [
      1,
      1,
      1,
      1
    ]
  };

  const lastColor = ( components ) => {
    let color = colors.get( components );

    if ( !color ) {
      color = new P5.Color(
        components,
        "rgb",
        unitMaxes
      );
      colors.set(
        components,
        color
      );
    }

    return color;
  };

  proto.getCommonVertexProperties = function() {
    const properties = getCommonVertexProperties.call( this );

    properties.stroke ??= lastColor( this.states.curStrokeColor );
    properties.fill ??= lastColor( this.states.curFillColor );

    return properties;
  };
}

/** A shape with no vertex draws nothing; closing one throws in 2.x. */
function closeEmptyShapes( P5 ) {
  const proto = P5.Shape.prototype;
  const endContour = proto.endContour;

  proto.endContour = function(
    closeMode, index = this.contours.length - 1
  ) {
    if ( this.contours.at( index )?.primitives.length > 0 ) {
      endContour.call(
        this,
        closeMode,
        index
      );
    }
  };
}

function keepTranslucentLights( P5 ) {
  const proto = P5.RendererGL.prototype;
  const getLightShader = proto._getLightShader;

  proto._getLightShader = function( ...args ) {
    const shader = getLightShader.apply(
      this,
      args
    );

    // Read when the shader compiles, at its first use.
    if ( shader.hooks.fragment[ "vec4 combineColors" ] ) {
      shader.hooks.fragment[ "vec4 combineColors" ] = COMBINE_COLORS;
    }

    return shader;
  };
}

/** Positions and normals go to the GPU: written once, into what it takes. */
function flattenVectorsOnce( P5 ) {
  P5.Renderer3D.prototype._vToNArray = ( vectors ) => {
    const flat = new Float32Array( vectors.length * 3 );
    let at = 0;

    for ( const vector of vectors ) {
      flat[ at++ ] = vector.x;
      flat[ at++ ] = vector.y;
      flat[ at++ ] = vector.z;
    }

    return flat;
  };
}

/** Appends `count` copies of three numbers to one of a geometry's buffers. */
function repeatTriple(
  target, x, y, z, count
) {
  target.ensureLength( target.length + count * 3 );

  const data = target.data;
  let at = target.length;

  for ( let copy = 0; copy < count; copy++ ) {
    data[ at++ ] = x;
    data[ at++ ] = y;
    data[ at++ ] = z;
  }

  target.length = at;
}

/**
 * A stroke is six vertices per segment. 2.x spreads each through arrays and a
 * variadic `push`; the numbers are the same, written in place, and a long
 * animated outline costs a third less.
 */
function writeSegmentsInPlace( P5 ) {
  const proto = P5.Geometry.prototype;

  proto._addSegment = function(
    begin, end, fromColor, toColor, dir
  ) {
    const vertices = this.lineVertices;

    this.lineSides.push(
      1,
      1,
      -1,
      1,
      -1,
      -1
    );
    repeatTriple(
      this.lineTangentsIn,
      dir.x,
      dir.y,
      dir.z,
      6
    );
    repeatTriple(
      this.lineTangentsOut,
      dir.x,
      dir.y,
      dir.z,
      6
    );
    vertices.ensureLength( vertices.length + 18 );

    const simple = this.renderer?._simpleLines;
    const colors = this.lineVertexColors;

    if ( !simple ) {
      colors.ensureLength( colors.length + 24 );
    }

    for ( let corner = 0; corner < 6; corner++ ) {
      // begin, end, begin, end, end, begin
      const atEnd = corner === 1 || corner === 3 || corner === 4;
      const point = atEnd ? end : begin;

      vertices.data[ vertices.length++ ] = point.x;
      vertices.data[ vertices.length++ ] = point.y;
      vertices.data[ vertices.length++ ] = point.z;

      if ( !simple ) {
        const color = atEnd ? toColor : fromColor;

        colors.data[ colors.length++ ] = color[ 0 ];
        colors.data[ colors.length++ ] = color[ 1 ];
        colors.data[ colors.length++ ] = color[ 2 ];
        colors.data[ colors.length++ ] = color[ 3 ];
      }
    }

    return this;
  };
}

/**
 * 2.x measures WebGL text on a 1 × 1 canvas it puts BEFORE the sketch's own.
 * Whoever asks the container for its canvas (the slides, the capture) would get
 * that one, and a buffer taken out of the page has no container to put it in.
 */
function measureTextAside( P5 ) {
  P5.Renderer3D.prototype.textCanvas = function() {
    if ( !this._textCanvas ) {
      this._textCanvas = document.createElement( "canvas" );
      this._textCanvas.width = 1;
      this._textCanvas.height = 1;
      this._textCanvas.style.display = "none";
      document.body.appendChild( this._textCanvas );
    }

    return this._textCanvas;
  };
}

export function installWebglShapes( P5 ) {
  measureTextAside( P5 );
  writeSegmentsInPlace( P5 );
  flattenVectorsOnce( P5 );
  stampLastColors( P5 );
  closeEmptyShapes( P5 );
  keepTranslucentLights( P5 );
}
