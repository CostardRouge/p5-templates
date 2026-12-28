import options from "@/p5/utils/options.js";
import sketch, { getP5 } from "@/p5/utils/sketch.js";
import animation from "@/p5/utils/animation.js";
import probe from "@/p5/utils/probe.js";
import { createThreadRenderer, drawThreads } from "../_threads.js";

// A year as a rope: one thread per sketch, dealt out to strands that are
// twisted then braided. A pixel asks every strand if it is over it and keeps
// the nearest. Bent into a circle, the same rope is a wreath, which is why its
// crossings and its twist are whole there.

const MAX_STRANDS = 6;

const renderer = createThreadRenderer(`
  uniform float uStrands;
  uniform float uThick;
  uniform float uCross;
  uniform float uSpread;
  uniform float uTwist;
  uniform float uWraps;
  uniform float uSwell;
  uniform float uPull;
  uniform float uFray;
  uniform float uShade;
  uniform float uTravel;
  uniform vec2 uTilt;
  uniform vec2 uCenter2;
  uniform float uWreath;
  uniform float uRadius;

  vec4 scene( vec2 p ) {
    float wide = min( 1.0, uResolution.x / uResolution.y );
    vec2 c = p - uCenter2;
    vec2 q;      // across the rope, along it
    vec2 across; // the way across, on the canvas

    if ( uWreath > 0.5 ) {
      float r = length( c );

      across = c / max( r, 1e-4 );
      q = vec2( r - uRadius, atan( c.x, -c.y ) / TAU );
    } else {
      across = uTilt;
      q = vec2( dot( c, uTilt ), dot( c, vec2( -uTilt.y, uTilt.x ) ) );
    }

    float loose = uFray * smoothstep( 0.05, -0.62, q.y ) * ( 1.0 - uWreath );
    float spread = ( uStrands < 1.5 ? 0.0 : uSpread ) * wide * 0.5 * ( 1.0 + 1.3 * loose );
    float gap = max( uGap, loose * 0.8 );
    float along = uWreath > 0.5 ? 1.0 / max( 0.05, TAU * uRadius ) : 1.0;

    float bestZ = -9.0;
    float bestX = 0.0;
    float bestJ = -1.0;
    float bestR = 1.0;
    float lean = 0.0;
    vec4 color = vec4( 0.0 );

    for ( int i = 0; i < ${MAX_STRANDS}; i++ ) {
      float j = float( i );

      if ( j >= uStrands ) {
        break;
      }

      float a = TAU * ( q.y * uCross + uTravel + j / uStrands );
      float x0 = spread * sin( a );
      float z0 = spread * cos( a );
      float dx = spread * cos( a ) * TAU * uCross * along;
      float radius = wide * uThick * 0.5 / sqrt( uStrands )
        * ( 1.0 + uSwell * sin( a * 2.0 + 1.0 ) )
        * ( 1.0 - uPull * pow( abs( cos( a ) ), 6.0 ) );
      float x = ( q.x - x0 ) / sqrt( 1.0 + dx * dx ) / radius;

      if ( abs( x ) >= 1.0 ) {
        continue;
      }

      float round2 = sqrt( 1.0 - x * x );
      float z = z0 + radius * round2;

      if ( z < bestZ ) {
        continue;
      }

      float turn = asin( x ) / TAU * uWraps + q.y * uTwist + uTravel * uWraps;
      Thread t = findThread( ( j + fract( turn ) ) / uStrands );
      float body = 1.0 - gap;

      if ( t.id < 0.0 || abs( t.v ) > body ) {
        continue;
      }

      float v = t.v / body;
      // The strand's own roundness, then the thread's bump on it.
      vec3 n = normalize( vec3( across * ( x + v * uRelief * 0.75 * round2 ), max( 0.05, round2 ) + 0.25 * sqrt( 1.0 - v * v ) ) );

      color = vec4( lit( colorOf( t, q.y * ( uWreath > 0.5 ? 1.0 : 0.8 ) + 0.5 ), n, max( uRelief, 0.35 ) ), 1.0 );
      color.rgb *= mix( 0.12, 1.0, t.lit );
      bestZ = z;
      bestX = x;
      bestJ = j;
      bestR = radius;
    }

    if ( bestJ < 0.0 ) {
      return vec4( 0.0 );
    }

    // What the strands passing over it keep from the light.
    for ( int i = 0; i < ${MAX_STRANDS}; i++ ) {
      float j = float( i );

      if ( j >= uStrands ) {
        break;
      }
      if ( j == bestJ ) {
        continue;
      }

      float a = TAU * ( q.y * uCross + uTravel + j / uStrands );
      float above = spread * cos( a ) - bestZ + bestR;
      float dx = spread * cos( a ) * TAU * uCross * along;
      float away = abs( q.x - spread * sin( a ) ) / sqrt( 1.0 + dx * dx ) / bestR - 0.95;

      if ( above > 0.0 && away > 0.0 ) {
        color.rgb *= 1.0 - uShade * exp( -away * 3.2 ) * smoothstep( 0.0, bestR, above );
      }
    }

    return color;
  }
`);

sketch.setup(() => {});

sketch.draw(() => {
  const p = getP5();
  const cfg = options.sketch;
  const { rope, strands, ends } = cfg;
  const wreath = rope.form === "wreath";
  const count = Math.max(1, Math.min(MAX_STRANDS, Math.round(strands.count)));
  const tilt = (rope.tilt * Math.PI) / 180;
  const whole = (value) => (wreath ? Math.round(value) : value);
  const wraps = Math.round(strands.wraps);
  const crossings = whole(wreath ? rope.crossings * 4 : rope.crossings);

  probe("rope.crossings", crossings, {
    label: "Crossings",
  });

  drawThreads(renderer, cfg, {
    groups: count,
    deal: strands.deal,
    closed: wreath,
    uniforms: {
      uStrands: count,
      uThick: rope.thickness * (wreath ? 0.42 : 1),
      uCross: crossings,
      uSpread: rope.spread * (wreath ? 0.42 : 1),
      uTwist: whole(wreath ? strands.twist * 6 : strands.twist),
      uWraps: wraps,
      uSwell: strands.swell,
      uPull: strands.pull,
      uFray: ends.fray,
      uShade: strands.shade,
      uTravel: Math.round(rope.travel) * animation.progression,
      uTilt: [Math.cos(tilt), Math.sin(tilt)],
      uCenter2: [(0.5 + rope.center.x) * (p.width / p.height), 0.5 + rope.center.y],
      uWreath: wreath ? 1 : 0,
      uRadius: ends.radius * Math.min(1, p.width / p.height),
    },
  });
});
