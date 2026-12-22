// ── p5.Color with p5 1.x's arithmetic ──────────────────────────────────────
//
// 2.x colours go through colorjs.io: they are parsed lazily, serialised as hex
// and lerped in the colour space asked for. The picture moves with it — a
// channel is TRUNCATED to 8 bits where 1.x rounded it, and alpha, a float in
// 1.x's `rgba()` string, is cut to 8 bits too — and a colour costs many times
// more, when sketches build one or several per point per frame.
//
// So a colour made in RGB, HSB or HSL is this class: four normalised channels,
// converted once, by 1.x's own formulas. Its prototype chains to the native
// class, so p5's `instanceof` checks hold and the other modes (lab, oklch…)
// still come from 2.x.

const clamp01 = ( value ) => Math.max(
  Math.min(
    value,
    1
  ),
  0
);

function hsbToRgb( [
  h,
  s,
  value
] ) {
  if ( s === 0 ) {
    return [
      value,
      value,
      value
    ];
  }

  const hue = h * 6;
  const sector = Math.floor( hue );
  const low = value * ( 1 - s );
  const falling = value * ( 1 - s * ( hue - sector ) );
  const rising = value * ( 1 - s * ( 1 + sector - hue ) );

  switch ( sector ) {
    case 1:
      return [
        falling,
        value,
        low
      ];
    case 2:
      return [
        low,
        value,
        rising
      ];
    case 3:
      return [
        low,
        falling,
        value
      ];
    case 4:
      return [
        rising,
        low,
        value
      ];
    case 5:
      return [
        value,
        low,
        falling
      ];
    default:
      return [
        value,
        rising,
        low
      ];
  }
}

function hslToRgb( [
  h,
  s,
  lightness
] ) {
  if ( s === 0 ) {
    return [
      lightness,
      lightness,
      lightness
    ];
  }

  const high = lightness < 0.5
    ? ( 1 + s ) * lightness
    : lightness + s - lightness * s;
  const low = 2 * lightness - high;
  const channel = ( offset ) => {
    let hue = h * 6 + offset;

    if ( hue < 0 ) {
      hue += 6;
    } else if ( hue >= 6 ) {
      hue -= 6;
    }

    if ( hue < 1 ) {
      return low + ( high - low ) * hue;
    }

    if ( hue < 3 ) {
      return high;
    }

    return hue < 4 ? low + ( high - low ) * ( 4 - hue ) : low;
  };

  return [
    channel( 2 ),
    channel( 0 ),
    channel( -2 )
  ];
}

/** Hue, 0–1, with the two extremes HSB and HSL are both derived from. */
function hueOf( [
  red,
  green,
  blue
] ) {
  const high = Math.max(
    red,
    green,
    blue
  );
  const chroma = high - Math.min(
    red,
    green,
    blue
  );

  if ( chroma === 0 ) {
    return {
      hue: 0,
      high,
      chroma
    };
  }

  let hue;

  if ( red === high ) {
    hue = ( green - blue ) / chroma;
  } else if ( green === high ) {
    hue = 2 + ( blue - red ) / chroma;
  } else {
    hue = 4 + ( red - green ) / chroma;
  }

  return {
    hue: ( hue < 0 ? hue + 6 : hue ) / 6,
    high,
    chroma
  };
}

export function rgbToHsb( rgba ) {
  const {
    hue, high, chroma
  } = hueOf( rgba );

  return [
    hue,
    chroma === 0 ? 0 : chroma / high,
    high,
    rgba[ 3 ]
  ];
}

export function rgbToHsl( rgba ) {
  const {
    hue, high, chroma
  } = hueOf( rgba );
  const doubled = 2 * high - chroma;

  return [
    hue,
    chroma === 0 ? 0 : chroma / ( doubled < 1 ? doubled : 2 - doubled ),
    doubled / 2,
    rgba[ 3 ]
  ];
}

const TO_RGB = {
  hsb: hsbToRgb,
  hsl: hslToRgb
};
const HEX = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/;
const HSB_STRING = /^hsba?\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*(?:,\s*([\d.]+)\s*)?\)$/;
const PARSED_LIMIT = 1000;

function createStringParser( NativeColor ) {
  const parsed = new Map();

  const parse = ( text ) => {
    const hex = HEX.exec( text )?.[ 1 ];

    if ( hex ) {
      const size = hex.length > 4 ? 2 : 1;
      const channels = hex
        .match( size === 2 ? /../g : /./g )
        .map( ( digits ) => parseInt(
          size === 2 ? digits : digits + digits,
          16
        ) / 255 );

      return channels.length === 3 ? [
        ...channels,
        1
      ] : channels;
    }

    const hsb = HSB_STRING.exec( text );

    if ( hsb ) {
      return [
        ...hsbToRgb( [
          clamp01( hsb[ 1 ] / 360 ),
          clamp01( hsb[ 2 ] / 100 ),
          clamp01( hsb[ 3 ] / 100 )
        ] ),
        clamp01( hsb[ 4 ] ?? 1 )
      ];
    }

    try {
      return new NativeColor( [
        text
      ] )._getRGBA()
        .map( ( channel ) => clamp01( channel ?? 0 ) );
    } catch {
      // 1.x's answer to a string it cannot read.
      return [
        1,
        1,
        1,
        1
      ];
    }
  };

  return ( string ) => {
    let channels = parsed.get( string );

    if ( !channels ) {
      channels = parse( string.trim().toLowerCase() );

      if ( parsed.size >= PARSED_LIMIT ) {
        parsed.clear();
      }

      parsed.set(
        string,
        channels
      );
    }

    return channels.slice();
  };
}

const hexByte = ( level ) => level.toString( 16 ).padStart(
  2,
  "0"
);

export function installSketchColor( P5 ) {
  const NativeColor = P5.Color;
  const parseString = createStringParser( NativeColor );

  function channelsFrom(
    values, mode, maxes
  ) {
    const count = values.length;
    const [
      first,
      second,
      third,
      fourth
    ] = values;

    if ( count >= 3 ) {
      const alpha = typeof fourth === "number" ? clamp01( fourth / maxes[ 3 ] ) : 1;
      const channels = [
        clamp01( first / maxes[ 0 ] ),
        clamp01( second / maxes[ 1 ] ),
        clamp01( third / maxes[ 2 ] ),
        alpha
      ];

      if ( mode === "rgb" ) {
        return channels;
      }

      const rgba = TO_RGB[ mode ]( channels );

      rgba.push( alpha );

      return rgba;
    }

    if ( typeof first === "string" ) {
      return parseString( first );
    }

    if ( typeof first === "number" ) {
      const gray = clamp01( first / maxes[ 2 ] );

      return [
        gray,
        gray,
        gray,
        typeof second === "number" ? clamp01( second / maxes[ 3 ] ) : 1
      ];
    }

    throw new Error( `${ values } is not a valid color representation.` );
  }

  class SketchColor {
    constructor(
      values, mode, allMaxes
    ) {
      this.mode = mode;
      this.maxes = allMaxes;
      this._array = channelsFrom(
        values,
        mode,
        allMaxes[ mode ]
      );
      this._levels = null;
      this._css = null;
    }

    get isColor() {
      return true;
    }

    /** 0–255 integers. ~20 sketches destructure them, per point per frame. */
    get levels() {
      return this._levels ??= this._array.map( ( channel ) => Math.round( channel * 255 ) );
    }

    /** The colorjs.io object, for the parts of 2.x this class does not cover. */
    get _color() {
      return new NativeColor(
        this._array.slice(),
        "rgb"
      )._color;
    }

    array() {
      return this._array;
    }

    toString( format ) {
      if ( format === undefined || format === "rgba" ) {
        if ( this._css === null ) {
          const [
            red,
            green,
            blue
          ] = this.levels;

          this._css = `rgba(${ red },${ green },${ blue },${ this._array[ 3 ] })`;
        }

        return this._css;
      }

      const [
        red,
        green,
        blue,
        alpha
      ] = this.levels;

      switch ( format ) {
        case "#rrggbb":
          return `#${ hexByte( red ) }${ hexByte( green ) }${ hexByte( blue ) }`;
        case "#rrggbbaa":
          return `#${ hexByte( red ) }${ hexByte( green ) }${ hexByte( blue ) }${ hexByte( alpha ) }`;
        case "rgb":
          return `rgb(${ red }, ${ green }, ${ blue })`;
        default:
          return new NativeColor(
            this._array.slice(),
            "rgb"
          ).toString( format );
      }
    }

    lerp(
      color, amount, mode
    ) {
      const settings = typeof amount === "object" ? amount : {
        amount,
        lerpMode: mode
      };

      return lerpColors(
        this,
        color,
        settings.amount,
        settings.lerpMode ?? "rgb",
        this.maxes
      );
    }

    _changed() {
      this._levels = null;
      this._css = null;
    }

    _getRGBA( maxes ) {
      return maxes
        ? this._array.map( (
          channel, index
        ) => channel * maxes[ index ] )
        : this._array.slice();
    }

    _getMode() {
      return this.mode;
    }
  }

  // p5 re-wraps these accessors on `p5.Color.prototype` for EVERY instance it
  // starts, one layer deeper per sketch opened. Theirs only look up the maxima
  // a colour already carries here, so the assignment is let through unheard.
  const channelMethods = {
    setRed( value ) {
      this._array[ 0 ] = value / this.maxes.rgb[ 0 ];
      this._changed();
    },
    setGreen( value ) {
      this._array[ 1 ] = value / this.maxes.rgb[ 1 ];
      this._changed();
    },
    setBlue( value ) {
      this._array[ 2 ] = value / this.maxes.rgb[ 2 ];
      this._changed();
    },
    setAlpha( value ) {
      this._array[ 3 ] = value / this.maxes[ this.mode ][ 3 ];
      this._changed();
    },
    _getRed() {
      return this._array[ 0 ] * this.maxes.rgb[ 0 ];
    },
    _getGreen() {
      return this._array[ 1 ] * this.maxes.rgb[ 1 ];
    },
    _getBlue() {
      return this._array[ 2 ] * this.maxes.rgb[ 2 ];
    },
    _getAlpha() {
      return this._array[ 3 ] * this.maxes[ this.mode ][ 3 ];
    },
    _getHue() {
      const mode = this.mode === "hsb" ? "hsb" : "hsl";

      return hueOf( this._array ).hue * this.maxes[ mode ][ 0 ];
    },
    _getSaturation() {
      return this.mode === "hsb"
        ? rgbToHsb( this._array )[ 1 ] * this.maxes.hsb[ 1 ]
        : rgbToHsl( this._array )[ 1 ] * this.maxes.hsl[ 1 ];
    },
    _getBrightness() {
      return rgbToHsb( this._array )[ 2 ] * this.maxes.hsb[ 2 ];
    },
    _getLightness() {
      return rgbToHsl( this._array )[ 2 ] * this.maxes.hsl[ 2 ];
    }
  };

  for ( const [
    name,
    method
  ] of Object.entries( channelMethods ) ) {
    Object.defineProperty(
      SketchColor.prototype,
      name,
      {
        configurable: true,
        get: () => method,
        set() {}
      }
    );
  }

  // As in p5Vector.js: the native accessors of the same names must not catch
  // the constructor's assignments, nor its constructor run.
  for ( const name of [
    "mode",
    "maxes",
    "_array"
  ] ) {
    Object.defineProperty(
      SketchColor.prototype,
      name,
      {
        configurable: true,
        writable: true,
        value: undefined
      }
    );
  }

  Object.setPrototypeOf(
    SketchColor.prototype,
    NativeColor.prototype
  );
  Object.setPrototypeOf(
    SketchColor,
    NativeColor
  );

  function lerpColors(
    from, to, amount, mode, maxes
  ) {
    const t = clamp01( amount );
    let start;
    let stop;

    if ( mode === "rgb" ) {
      start = from.levels.map( ( level ) => level / 255 );
      stop = to.levels.map( ( level ) => level / 255 );
    } else {
      const convert = mode === "hsb" ? rgbToHsb : rgbToHsl;

      start = convert( from._array );
      stop = convert( to._array );

      // Hue goes the short way round.
      if ( Math.abs( start[ 0 ] - stop[ 0 ] ) > 0.5 ) {
        ( start[ 0 ] > stop[ 0 ] ? stop : start )[ 0 ] += 1;
      }
    }

    const channels = start.map( (
      value, index
    ) => t * ( stop[ index ] - value ) + value );

    if ( mode !== "rgb" && channels[ 0 ] >= 1 ) {
      channels[ 0 ] -= 1;
    }

    return new SketchColor(
      channels.map( (
        channel, index
      ) => channel * maxes[ mode ][ index ] ),
      mode,
      maxes
    );
  }

  const {
    color: nativeColor,
    lerpColor: nativeLerpColor
  } = P5.prototype;
  const isCovered = ( mode ) => mode === "rgb" || mode === "hsb" || mode === "hsl";

  P5.prototype.color = function( ...args ) {
    const first = args[ 0 ];

    if ( first instanceof NativeColor ) {
      return first;
    }

    const {
      colorMode, colorMaxes
    } = this._renderer.states;

    if ( !isCovered( colorMode ) ) {
      return nativeColor.apply(
        this,
        args
      );
    }

    return new SketchColor(
      Array.isArray( first ) ? first : args,
      colorMode,
      colorMaxes
    );
  };

  P5.prototype.lerpColor = function(
    from, to, amount
  ) {
    const {
      colorMode, colorMaxes
    } = this._renderer.states;
    const start = this.color( from );
    const stop = this.color( to );

    if (
      typeof amount !== "number"
      || !isCovered( colorMode )
      || !( start instanceof SketchColor )
      || !( stop instanceof SketchColor )
    ) {
      return nativeLerpColor.call(
        this,
        start,
        stop,
        amount
      );
    }

    return lerpColors(
      start,
      stop,
      amount,
      colorMode,
      colorMaxes
    );
  };

  // A buffer has its own copy of these two.
  P5.Graphics.prototype.color = P5.prototype.color;
  P5.Graphics.prototype.lerpColor = P5.prototype.lerpColor;

  P5.Color = SketchColor;
}
