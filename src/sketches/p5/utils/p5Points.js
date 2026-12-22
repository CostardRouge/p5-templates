// ── WebGL points as p5 1.x drew them ───────────────────────────────────────
//
// 1.x drew a point as one `gl.POINTS` vertex: a disc of `strokeWeight` pixels
// wherever it stands. 2.x has no such thing: a point is a zero-length line, two
// round caps built as geometry on the CPU, and it grows as the camera nears.
// That changes the picture (the peaks sketches are thousands of points) and
// costs a tessellation per point, so points keep a program of their own here.

const VERTEX_SHADER = `
precision highp float;
attribute vec3 aPosition;
attribute vec4 aColor;
uniform mat4 uModelViewMatrix;
uniform mat4 uProjectionMatrix;
uniform float uPointSize;
varying vec4 vColor;
varying float vPointSize;

void main() {
  gl_Position = uProjectionMatrix * uModelViewMatrix * vec4( aPosition, 1.0 );
  gl_PointSize = uPointSize;
  vPointSize = uPointSize;
  vColor = aColor;
}`;

// A point under 1.5 px stays the square the rasteriser gives it.
const FRAGMENT_SHADER = `
precision mediump float;
varying vec4 vColor;
varying float vPointSize;

void main() {
  float mask = step( 0.98, length( gl_PointCoord * 2.0 - 1.0 ) );
  mask = mix( 0.0, mask, clamp( floor( vPointSize - 0.5 ), 0.0, 1.0 ) );

  if ( mask > 0.98 ) {
    discard;
  }

  gl_FragColor = vec4( vColor.rgb, 1.0 ) * vColor.a;
}`;

const FLOATS_PER_POINT = 7;
const BYTES_PER_POINT = 4 * FLOATS_PER_POINT;

function compile(
  gl, type, source
) {
  const shader = gl.createShader( type );

  gl.shaderSource(
    shader,
    source
  );
  gl.compileShader( shader );

  return shader;
}

function createPointProgram( gl ) {
  const program = gl.createProgram();

  for ( const shader of [
    compile(
      gl,
      gl.VERTEX_SHADER,
      VERTEX_SHADER
    ),
    compile(
      gl,
      gl.FRAGMENT_SHADER,
      FRAGMENT_SHADER
    )
  ] ) {
    gl.attachShader(
      program,
      shader
    );
  }

  gl.linkProgram( program );

  // A lost context links nothing and says so elsewhere.
  if ( !gl.getProgramParameter(
    program,
    gl.LINK_STATUS
  ) && !gl.isContextLost() ) {
    throw new Error( `Point program: ${ gl.getProgramInfoLog( program ) }` );
  }

  const attribute = ( name ) => ( {
    location: gl.getAttribLocation(
      program,
      name
    )
  } );
  const uniform = ( name ) => gl.getUniformLocation(
    program,
    name
  );

  return {
    program,
    buffer: gl.createBuffer(),
    // The shape p5's own attribute bookkeeping reads.
    attributes: {
      aPosition: attribute( "aPosition" ),
      aColor: attribute( "aColor" )
    },
    modelView: uniform( "uModelViewMatrix" ),
    projection: uniform( "uProjectionMatrix" ),
    pointSize: uniform( "uPointSize" )
  };
}

const onePoint = new Float32Array( FLOATS_PER_POINT );

export function installWebglPoints( P5 ) {
  const proto = P5.Renderer3D.prototype;
  const nativePoint = proto.point;
  const nativeBeginShape = proto.beginShape;
  const nativeEndShape = proto.endShape;
  const nativeDrawShape = proto.drawShape;
  const {
    POINTS
  } = P5.prototype;
  // Keyed by context: p5 makes a new one when its attributes change.
  const programs = new WeakMap();

  function drawPoints(
    renderer, data, hasTransparency
  ) {
    const gl = renderer.GL;
    const {
      states
    } = renderer;
    let points = programs.get( gl );

    if ( !points ) {
      points = createPointProgram( gl );
      programs.set(
        gl,
        points
      );
    }

    if ( renderer._curShader !== points ) {
      gl.useProgram( points.program );
      // Not one of p5's shaders: its next one binds itself again.
      renderer._curShader = points;
      renderer._disableRemainingAttributes( points );
    }

    gl.uniformMatrix4fv(
      points.modelView,
      false,
      states.uModelMatrix.copy().mult( states.uViewMatrix ).mat4
    );
    gl.uniformMatrix4fv(
      points.projection,
      false,
      states.uPMatrix.mat4
    );
    gl.uniform1f(
      points.pointSize,
      states.strokeWeight * renderer._pixelDensity
    );

    gl.bindBuffer(
      gl.ARRAY_BUFFER,
      points.buffer
    );
    gl.bufferData(
      gl.ARRAY_BUFFER,
      data,
      gl.STREAM_DRAW
    );
    renderer._enableAttrib(
      points,
      points.attributes.aPosition,
      3,
      gl.FLOAT,
      false,
      BYTES_PER_POINT,
      0
    );
    renderer._enableAttrib(
      points,
      points.attributes.aColor,
      4,
      gl.FLOAT,
      false,
      BYTES_PER_POINT,
      12
    );

    renderer._applyColorBlend(
      states.curStrokeColor,
      hasTransparency
    );
    gl.drawArrays(
      gl.POINTS,
      0,
      data.length / FLOATS_PER_POINT
    );
  }

  proto.beginShape = function( ...args ) {
    this.openShape = args;
    nativeBeginShape.apply(
      this,
      args
    );
  };

  proto.endShape = function( ...args ) {
    this.openShape = null;
    nativeEndShape.apply(
      this,
      args
    );
  };

  proto.point = function(
    x, y, z = 0
  ) {
    if ( !this.GL || this.geometryBuilder || this.states.userStrokeShader ) {
      return nativePoint.call(
        this,
        x,
        y,
        z
      );
    }

    onePoint[ 0 ] = x;
    onePoint[ 1 ] = y;
    onePoint[ 2 ] = z;
    onePoint.set(
      this.states.curStrokeColor,
      3
    );
    drawPoints(
      this,
      onePoint,
      false
    );

    // 1.x drew a point through the shape being built, which then went on from
    // that point alone. Four published sketches show the points of their traces
    // and not the lines, because of it.
    if ( this.openShape ) {
      nativeBeginShape.apply(
        this,
        this.openShape
      );
      this.vertex(
        x,
        y,
        z
      );
    }

    return this;
  };

  proto.drawShape = function( shape ) {
    if (
      !this.GL
      || this.geometryBuilder
      || this.states.userStrokeShader
      || shape.contours[ 0 ]?.kind !== POINTS
    ) {
      return nativeDrawShape.call(
        this,
        shape
      );
    }

    if ( !this.states.strokeColor ) {
      return;
    }

    const vertices = shape.contours.flatMap( ( contour ) => contour.primitives.flatMap( ( primitive ) => primitive.vertices ) );
    const data = new Float32Array( vertices.length * FLOATS_PER_POINT );
    let hasTransparency = false;

    vertices.forEach( (
      {
        position, stroke
      }, index
    ) => {
      const color = stroke?._array ?? this.states.curStrokeColor;

      hasTransparency ||= color[ 3 ] < 1;
      data.set(
        [
          position.x,
          position.y,
          position.z,
          ...color
        ],
        index * FLOATS_PER_POINT
      );
    } );

    if ( vertices.length > 0 ) {
      drawPoints(
        this,
        data,
        hasTransparency
      );
    }
  };
}
