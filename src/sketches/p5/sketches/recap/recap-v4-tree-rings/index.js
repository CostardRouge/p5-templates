import options from "@/p5/utils/options.js";
import sketch, { getP5 } from "@/p5/utils/sketch.js";
import animation from "@/p5/utils/animation.js";
import probe from "@/p5/utils/probe.js";
import { createThreadRenderer, drawThreads } from "../_threads.js";

// A year as a sawn trunk: one ring per sketch, the first at the heart. What
// wood does to its rings is done to the distance from the heart — several
// hearts melt into one trunk, wind leans it, a knot is a hill high enough to
// close rings of its own — then cracks are cut out of the result.

const MAX_KNOTS = 6;
const MAX_CRACKS = 9;

const renderer = createThreadRenderer(`
  uniform vec2 uHeart;
  uniform float uSize;
  uniform float uHole;
  uniform float uHearts;
  uniform float uApart;
  uniform float uHeartTurn;
  uniform vec2 uLean;
  uniform float uRough;
  uniform float uGrain;
  uniform vec2 uSway;
  uniform float uSeed;
  uniform vec4 uKnots[ ${MAX_KNOTS} ];
  uniform float uCracks;
  uniform float uCrackWidth;
  uniform float uCrackDepth;

  // 0 at the heart, 1 at the bark.
  float age( vec2 c ) {
    float r = length( c );
    vec2 way = c / max( r, 1e-4 );

    if ( uHearts > 1.5 ) {
      float k = uApart * 0.45 + 0.01;
      float near = 0.0;

      for ( int i = 0; i < 4; i++ ) {
        float j = float( i );

        if ( j >= uHearts ) {
          break;
        }
        float a = TAU * j / uHearts + uHeartTurn;

        near += exp( -length( c - uApart * vec2( cos( a ), sin( a ) ) ) / k );
      }
      r = max( 0.0, -k * log( near ) );
    }

    r /= 1.0 + dot( way, uLean );
    r *= 1.0 + uRough * (
      0.6 * wander( way * 1.4 * uGrain + uSway + uSeed )
      + 0.28 * wander( way * 3.1 * uGrain - uSway + r * 4.0 + uSeed * 1.7 )
      + 0.1 * wander( way * 8.0 * uGrain + r * 15.0 + uSeed * 2.3 )
    );

    for ( int i = 0; i < ${MAX_KNOTS}; i++ ) {
      vec4 knot = uKnots[ i ];

      if ( knot.z > 0.0 ) {
        vec2 d = ( c - knot.xy ) / knot.z;

        r -= knot.w * knot.z * exp( -dot( d, d ) );
      }
    }

    return r / uSize;
  }

  vec2 wayAt( vec2 p ) {
    const float E = 0.0012;
    vec2 c = p - uHeart;

    return normalize( vec2( age( c + vec2( E, 0.0 ) ), age( c + vec2( 0.0, E ) ) ) - age( c ) + 1e-9 );
  }

  vec4 scene( vec2 p ) {
    vec2 c = p - uHeart;
    float r = age( c );
    float turn = fract( atan( c.x, -c.y ) / TAU + 1.0 );

    for ( int i = 0; i < ${MAX_CRACKS}; i++ ) {
      float j = float( i );

      if ( j >= uCracks ) {
        break;
      }
      float a = ( j + 0.7 * hash1( j + uSeed ) ) / uCracks + 0.012 * wander( vec2( r * 9.0, j * 3.1 + uSeed ) );
      float away = abs( fract( turn - a + 0.5 ) - 0.5 ) * TAU * length( c );
      float from = 1.0 - uCrackDepth * ( 0.55 + 0.45 * hash1( j * 2.3 + uSeed + 5.0 ) );

      if ( away < uCrackWidth * smoothstep( from, 1.15, r ) ) {
        return vec4( 0.0 );
      }
    }

    return tube( findThread( ( r - uHole ) / ( 1.0 - uHole ) ), turn, gWay, uGap );
  }
`);

const fract = (value) => value - Math.floor(value);
const random = (value) => fract(Math.sin(value * 127.1 + 11.7) * 43758.5453);

sketch.setup(() => {});

sketch.draw(() => {
  const p = getP5();
  const cfg = options.sketch;
  const { trunk, bark, knots, cracks } = cfg;
  const wide = p.width / p.height;
  const hearts = Math.round(trunk.hearts);
  const count = Math.min(MAX_KNOTS, Math.round(knots.count));
  const lean = (trunk.leanTo * Math.PI) / 180;
  const knotData = new Float32Array(MAX_KNOTS * 4);

  for (let index = 0; index < count; index++) {
    const turn = ((index + 0.6 * random(index + knots.seed)) / count + random(knots.seed)) * Math.PI * 2;
    const reach = trunk.size * (0.42 + 0.3 * random(index * 3.7 + knots.seed));

    knotData.set(
      [
        Math.sin(turn) * reach,
        -Math.cos(turn) * reach,
        knots.size * (0.7 + 0.6 * random(index * 5.1 + knots.seed)),
        knots.strength,
      ],
      index * 4,
    );
  }

  const sway = [Math.cos(animation.angle) * bark.sway, Math.sin(animation.angle) * bark.sway];

  probe("trunk.hearts", hearts, {
    label: "Hearts",
    decimals: 0,
  });
  probe("trunk.sway", sway[0], {
    label: "Sway",
    min: -1,
    max: 1,
  });

  drawThreads(renderer, cfg, {
    closed: true,
    uniforms: {
      uHeart: [(0.5 + trunk.heart.x) * wide, 0.5 + trunk.heart.y],
      uSize: trunk.size,
      uHole: trunk.hole,
      uHearts: hearts,
      uApart: trunk.apart,
      uHeartTurn: (trunk.turn * Math.PI) / 180 + Math.round(trunk.turns) * animation.angle,
      uLean: [Math.cos(lean) * trunk.lean, -Math.sin(lean) * trunk.lean],
      uRough: bark.rough,
      uGrain: bark.detail,
      uSway: sway,
      uSeed: bark.seed * 1.37,
      "uKnots[0]": {
        vec4v: knotData,
      },
      uCracks: Math.min(MAX_CRACKS, Math.round(cracks.count)),
      uCrackWidth: cracks.width,
      uCrackDepth: cracks.depth,
    },
  });
});
