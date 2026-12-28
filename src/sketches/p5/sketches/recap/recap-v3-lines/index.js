import options from "@/p5/utils/options.js";
import sketch, { getP5 } from "@/p5/utils/sketch.js";
import animation from "@/p5/utils/animation.js";
import probe from "@/p5/utils/probe.js";
import { createThreadRenderer, drawThreads } from "../_threads.js";
import { wordHill } from "../_word.js";

// A year as a sheet of lines, one per sketch, that a wave folds and a word
// lifts from underneath, or cuts out and turns. The shape is one number per pixel — how far through
// the year it is — so whatever bends it, no line ever crosses another.

const renderer = createThreadRenderer(`
  uniform vec2 uAxis;
  uniform float uCurve;
  uniform float uWaves;
  uniform float uDrape;
  uniform float uTravel;
  uniform float uFan;
  uniform float uRibs;
  uniform float uBend;
  uniform float uLift;
  uniform vec2 uTurned;
  uniform float uCut;
  uniform vec2 uWordSize;
  uniform sampler2D uWord;

  float wordAt( vec2 uv ) {
    vec2 at = clamp( uv, 0.0, 1.0 ) * uWordSize - 0.5;
    vec2 i = floor( at );
    vec2 f = at - i;

    return mix(
      mix( texture2D( uWord, ( i + 0.5 ) / uWordSize ).r, texture2D( uWord, ( i + vec2( 1.5, 0.5 ) ) / uWordSize ).r, f.x ),
      mix( texture2D( uWord, ( i + vec2( 0.5, 1.5 ) ) / uWordSize ).r, texture2D( uWord, ( i + 1.5 ) / uWordSize ).r, f.x ),
      f.y
    );
  }

  // x: how far through the year, y: how far along the line.
  vec2 sheet( vec2 p, vec2 axis, float curve ) {
    float wide = uResolution.x / uResolution.y;
    vec2 c = p - vec2( wide, 1.0 ) * 0.5;
    float u = dot( c, axis ) / ( wide * abs( axis.x ) + abs( axis.y ) ) + 0.5;
    float s = dot( c, vec2( -axis.y, axis.x ) ) / ( abs( axis.x ) + wide * abs( axis.y ) );
    float room = max( 0.05, 1.0 - 2.0 * curve - abs( uLift ) );
    float turn = s * uDrape * TAU;
    float wave = 0.68 * sin( TAU * u * uWaves + uTravel + turn ) + 0.32 * sin( TAU * u * uWaves * 1.7 - uTravel + 2.0 + turn * 0.7 );

    s = s * room + curve * wave;
    if ( uLift != 0.0 ) {
      s += uLift * ( wordAt( p / vec2( wide, 1.0 ) ) - 0.5 );
    }

    return vec2( s / max( 0.012, 1.0 - uFan * ( 1.0 - u ) ) + 0.5, u );
  }

  bool inWord( vec2 p ) {
    return uCut > 0.5 && wordAt( p / vec2( uResolution.x / uResolution.y, 1.0 ) ) > 0.5;
  }

  // Straight inside the word: it has to be read.
  vec2 here( vec2 p, bool inside ) {
    return sheet( p, inside ? uTurned : uAxis, inside ? 0.0 : uCurve );
  }

  vec2 wayAt( vec2 p ) {
    const float E = 0.0012;
    bool inside = inWord( p );

    return normalize( vec2( here( p + vec2( E, 0.0 ), inside ).x, here( p + vec2( 0.0, E ), inside ).x ) - here( p, inside ).x + 1e-9 );
  }

  vec4 scene( vec2 p ) {
    vec2 at = here( p, inWord( p ) );
    float s = at.x;

    // Ribbed glass: each rib slides what is behind it.
    if ( uRibs >= 1.0 ) {
      s += uBend * ( fract( at.y * uRibs ) - 0.5 );
    }

    return tube( findThread( s ), at.y, gWay, uGap );
  }
`);

const NO_WORD = {
  data: new Uint8Array(1),
  width: 1,
  height: 1,
  format: "luminance",
};

sketch.setup(() => {});

sketch.draw(() => {
  const p = getP5();
  const cfg = options.sketch;
  const { shape, word, glass } = cfg;
  const angle = (shape.angle * Math.PI) / 180;
  const hill = wordHill(word, p.width / p.height);
  const turned = angle + (word.turn * Math.PI) / 180;
  const cut = Boolean(hill) && word.does === "turn";
  const lift = hill && !cut ? word.lift : 0;
  const travel = Math.round(shape.travel) * animation.angle;

  probe("word.lift", lift, {
    label: "Word raised by",
    min: -0.3,
    max: 0.3,
  });

  drawThreads(renderer, cfg, {
    uniforms: {
      uAxis: [Math.cos(angle), Math.sin(angle)],
      uCurve: shape.curve,
      uWaves: shape.waves,
      uDrape: shape.drape,
      uTravel: travel,
      uFan: shape.fan,
      uRibs: Math.round(glass.ribs),
      uBend: glass.bend,
      uLift: lift,
      uTurned: [Math.cos(turned), Math.sin(turned)],
      uCut: cut ? 1 : 0,
      uWordSize: hill ? [hill.width, hill.height] : [1, 1],
    },
    textures: {
      uWord: hill ?? NO_WORD,
    },
  });
});
