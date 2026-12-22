// ── p5.Vector with p5 1.x's semantics ──────────────────────────────────────
//
// 2.x vectors have as many dimensions as they were given arguments, and hold
// them in an array behind accessors. Three things follow that sketches written
// for 1.x do not expect, none of which throws: setting `z` on a 2D vector does
// nothing, an operation between a 2D and a 3D vector truncates the longer one,
// and a single `undefined` argument empties the whole vector. They are also
// slower to create and to read, and sketches do both per point per frame.
//
// So `p5.Vector` is this class instead: three plain number fields. Its
// prototype chains to the native one, which keeps p5's own `instanceof` checks
// true and lends it whatever is not redefined here.

/** 2.x's operands, for the vectors p5 creates for itself. */
function normalizeNativeArithmetic( NativeVector ) {
  const proto = NativeVector.prototype;

  // 2.x's own methods only take an array (or one number); a decorator turns
  // every other call into that. The decorators are gone (see p5Compat.js), and
  // p5's geometry and camera code relies on them.
  const operand = (
    args, soloNumber
  ) => {
    const first = args[ 0 ];

    if ( first instanceof NativeVector ) {
      return first.values;
    }

    if ( Array.isArray( first ) ) {
      return first;
    }

    return soloNumber && args.length === 1 ? first : args;
  };

  for ( const [
    name,
    soloNumber
  ] of [
      [
        "add",
        false
      ],
      [
        "sub",
        false
      ],
      [
        "mult",
        true
      ],
      [
        "div",
        true
      ],
      [
        "rem",
        true
      ]
    ] ) {
    const native = proto[ name ];

    proto[ name ] = function( ...args ) {
      return args.length === 0 ? this : native.call(
        this,
        operand(
          args,
          soloNumber
        )
      );
    };
  }

  const lerp = proto.lerp;

  proto.lerp = function( ...args ) {
    const amount = args.length > 1 ? args.pop() : 0;

    return lerp.call(
      this,
      operand(
        args,
        false
      ),
      amount
    );
  };
}

function isFiniteNumber( value ) {
  return typeof value === "number" && Number.isFinite( value );
}

export function createSketchVector( NativeVector ) {
  normalizeNativeArithmetic( NativeVector );

  class SketchVector {
    constructor(
      x, y, z, fourth, fifth
    ) {
      // `p.createVector()` passes the instance's angle conversions first.
      if ( typeof x === "function" ) {
        this.x = z || 0;
        this.y = fourth || 0;
        this.z = fifth || 0;
        this.isPInst = true;
        this._fromRadians = x;
        this._toRadians = y;
      } else {
        this.x = x || 0;
        this.y = y || 0;
        this.z = z || 0;
      }
    }

    static fromAngle(
      angle, length = 1
    ) {
      return new SketchVector(
        length * Math.cos( angle ),
        length * Math.sin( angle ),
        0
      );
    }

    static fromAngles(
      theta, phi, length = 1
    ) {
      const sinTheta = Math.sin( theta );

      return new SketchVector(
        length * sinTheta * Math.sin( phi ),
        -length * Math.cos( theta ),
        length * sinTheta * Math.cos( phi )
      );
    }

    static random3D() {
      const angle = Math.random() * Math.PI * 2;
      const z = Math.random() * 2 - 1;
      const base = Math.sqrt( 1 - z * z );

      return new SketchVector(
        base * Math.cos( angle ),
        base * Math.sin( angle ),
        z
      );
    }

    // What p5 2.x reads on a vector handed to it.
    get values() {
      return [
        this.x,
        this.y,
        this.z
      ];
    }

    get dimensions() {
      return 3;
    }

    get isVector() {
      return true;
    }

    getValue( index ) {
      return this.values[ index ];
    }

    setValue(
      index, value
    ) {
      this[ "xyz"[ index ] ] = value;
    }

    /** A vector of the same kind: angles stay in the instance's angle mode. */
    _like(
      x, y, z
    ) {
      return this.isPInst
        ? new SketchVector(
          this._fromRadians,
          this._toRadians,
          x,
          y,
          z
        )
        : new SketchVector(
          x,
          y,
          z
        );
    }

    toString() {
      return `p5.Vector Object : [${ this.x }, ${ this.y }, ${ this.z }]`;
    }

    set(
      x, y, z
    ) {
      if ( x instanceof NativeVector ) {
        this.x = x.x || 0;
        this.y = x.y || 0;
        this.z = x.z || 0;
      } else if ( Array.isArray( x ) ) {
        this.x = x[ 0 ] || 0;
        this.y = x[ 1 ] || 0;
        this.z = x[ 2 ] || 0;
      } else {
        this.x = x || 0;
        this.y = y || 0;
        this.z = z || 0;
      }

      return this;
    }

    copy() {
      return this._like(
        this.x,
        this.y,
        this.z
      );
    }

    add(
      x, y, z
    ) {
      if ( x instanceof NativeVector ) {
        this.x += x.x || 0;
        this.y += x.y || 0;
        this.z += x.z || 0;
      } else if ( Array.isArray( x ) ) {
        this.x += x[ 0 ] || 0;
        this.y += x[ 1 ] || 0;
        this.z += x[ 2 ] || 0;
      } else {
        this.x += x || 0;
        this.y += y || 0;
        this.z += z || 0;
      }

      return this;
    }

    sub(
      x, y, z
    ) {
      if ( x instanceof NativeVector ) {
        this.x -= x.x || 0;
        this.y -= x.y || 0;
        this.z -= x.z || 0;
      } else if ( Array.isArray( x ) ) {
        this.x -= x[ 0 ] || 0;
        this.y -= x[ 1 ] || 0;
        this.z -= x[ 2 ] || 0;
      } else {
        this.x -= x || 0;
        this.y -= y || 0;
        this.z -= z || 0;
      }

      return this;
    }

    mult( ...args ) {
      if ( args.length === 1 && isFiniteNumber( args[ 0 ] ) ) {
        this.x *= args[ 0 ];
        this.y *= args[ 0 ];
        this.z *= args[ 0 ];

        return this;
      }

      const factors = componentsOf( args );

      if ( !factors.every( isFiniteNumber ) ) {
        return this;
      }

      if ( factors.length === 1 ) {
        return this.mult( factors[ 0 ] );
      }

      if ( factors.length === 2 || factors.length === 3 ) {
        this.x *= factors[ 0 ];
        this.y *= factors[ 1 ];
        this.z *= factors[ 2 ] ?? 1;
      }

      return this;
    }

    div( ...args ) {
      const divisors = componentsOf( args );

      if ( !divisors.every( isFiniteNumber ) ) {
        return this;
      }

      // Two flat vectors: 1.x leaves z alone rather than refusing 0 / 0.
      const isFlat = args[ 0 ] instanceof NativeVector
        && divisors[ 2 ] === 0
        && this.z === 0;

      if ( isFlat ) {
        divisors.length = 2;
      }

      if ( divisors.includes( 0 ) ) {
        return this;
      }

      if ( divisors.length === 1 ) {
        this.x /= divisors[ 0 ];
        this.y /= divisors[ 0 ];
        this.z /= divisors[ 0 ];
      } else if ( divisors.length === 2 || divisors.length === 3 ) {
        this.x /= divisors[ 0 ];
        this.y /= divisors[ 1 ];
        this.z /= divisors[ 2 ] ?? 1;
      }

      return this;
    }

    rem( ...args ) {
      const divisors = componentsOf( args );

      if ( !divisors.every( isFiniteNumber ) ) {
        return this;
      }

      const [
        x,
        y = args.length === 1 && divisors.length === 1 ? x : 0,
        z = args.length === 1 && divisors.length === 1 ? x : 0
      ] = divisors;

      if ( x ) {
        this.x %= x;
      }

      if ( y ) {
        this.y %= y;
      }

      if ( z ) {
        this.z %= z;
      }

      return this;
    }

    mag() {
      return Math.sqrt( this.magSq() );
    }

    magSq() {
      return this.x * this.x + this.y * this.y + this.z * this.z;
    }

    dot(
      x, y, z
    ) {
      if ( x instanceof NativeVector ) {
        return this.x * ( x.x || 0 ) + this.y * ( x.y || 0 ) + this.z * ( x.z || 0 );
      }

      return this.x * ( x || 0 ) + this.y * ( y || 0 ) + this.z * ( z || 0 );
    }

    cross( v ) {
      return this._like(
        this.y * v.z - this.z * v.y,
        this.z * v.x - this.x * v.z,
        this.x * v.y - this.y * v.x
      );
    }

    dist( v ) {
      const x = v.x - this.x;
      const y = v.y - this.y;
      const z = v.z - this.z;

      return Math.sqrt( x * x + y * y + z * z );
    }

    setHeading( angle ) {
      const radians = this.isPInst ? this._toRadians( angle ) : angle;
      const magnitude = this.mag();

      this.x = magnitude * Math.cos( radians );
      this.y = magnitude * Math.sin( radians );

      return this;
    }

    lerp(
      x, y, z, amount
    ) {
      if ( x instanceof NativeVector ) {
        return this.lerp(
          x.x,
          x.y,
          x.z,
          y
        );
      }

      this.x += ( x - this.x ) * amount || 0;
      this.y += ( y - this.y ) * amount || 0;
      this.z += ( z - this.z ) * amount || 0;

      return this;
    }

    reflect( surfaceNormal ) {
      const normal = surfaceNormal.copy().normalize();

      return this.sub( normal.mult( 2 * this.dot( normal ) ) );
    }

    equals(
      x, y, z
    ) {
      const [
        a,
        b,
        c
      ] = x instanceof NativeVector || Array.isArray( x )
        ? componentsOf( [
          x
        ] )
        : [
          x,
          y,
          z
        ];

      return this.x === ( a || 0 ) && this.y === ( b || 0 ) && this.z === ( c || 0 );
    }

    clampToZero() {
      this.x = this._clampToZero( this.x );
      this.y = this._clampToZero( this.y );
      this.z = this._clampToZero( this.z );

      return this;
    }
  }

  function componentsOf( args ) {
    const first = args[ 0 ];

    if ( first instanceof NativeVector ) {
      return [
        first.x,
        first.y,
        first.z
      ];
    }

    return Array.isArray( first ) ? [
      ...first
    ] : args;
  }

  // The native prototype has x, y, z as accessors over its array: an assignment
  // would call them. Plain writable values in front make it an own field.
  Object.assign(
    SketchVector.prototype,
    {
      x: 0,
      y: 0,
      z: 0
    }
  );

  // Not `extends`: that would run the native constructor for every vector.
  Object.setPrototypeOf(
    SketchVector.prototype,
    NativeVector.prototype
  );
  Object.setPrototypeOf(
    SketchVector,
    NativeVector
  );

  return SketchVector;
}
