import options from "@/p5/utils/options.js";
import sketch from "@/p5/utils/sketch.js";
import animation from "@/p5/utils/animation.js";
import probe from "@/p5/utils/probe.js";
import { createThreadRenderer, drawThreads } from "../_threads.js";
import { COLUMNS, TALLEST, bytesOf, landHeights, skyline } from "../_land.js";

// A year as land: one layer per sketch, each hiding part of the one before it,
// higher where the days were full. Seen from above the horizon, near layers
// are the wide ones. The heights are worked out once per frame (_land.js) and
// a pixel only looks for the first layer that reaches it.

const renderer = createThreadRenderer(`
  uniform float uHorizon;
  uniform float uHeight;
  uniform float uDepth;
  uniform float uBusy;
  uniform sampler2D uLand;
  uniform sampler2D uTops;
  uniform float uFirst;
  uniform float uScroll;
  uniform float uSeed;
  uniform float uFaults;
  uniform float uThrow;
  uniform float uSlant;
  uniform float uHaze;

  // As plainAt() in _land.js.
  float plainAt( float here ) {
    return uHorizon + ( 1.0 + uHeight * ${TALLEST} - uHorizon ) * pow( max( here, 0.0 ), 1.0 + uDepth * 1.6 );
  }

  float reachOf( float here ) {
    return mix( 1.0, 0.18 + 0.82 * here, uDepth ) * smoothstep( 0.0, 0.08, here );
  }

  // Height of the land over the layer of thread t, seen from here (0..1 of the way to us).
  float land( float x, Thread t, float here ) {
    float at = clamp( x, 0.0, 1.0 ) * ${COLUMNS - 1}.0;
    float i = min( floor( at ), ${COLUMNS - 2}.0 );
    float y = ( t.id + 0.5 ) / uThreads;
    float h = mix(
      two( texture2D( uLand, vec2( ( i + 0.5 ) / ${COLUMNS}.0, y ) ).xy ),
      two( texture2D( uLand, vec2( ( i + 1.5 ) / ${COLUMNS}.0, y ) ).xy ),
      at - i
    ) / 65535.0 * ${TALLEST};

    return h * uHeight * mix( 1.0, 0.25 + 0.75 * t.busy, uBusy ) * reachOf( here );
  }

  vec4 scene( vec2 p ) {
    float wide = uResolution.x / uResolution.y;
    float x = p.x / wide;

    // Faults: blocks of land slipped past each other.
    if ( uFaults >= 1.0 ) {
      float along = ( x + ( p.y - 0.5 ) * uSlant ) * ( uFaults + 1.0 );

      p.y += uThrow * ( hash1( floor( along ) + uSeed ) - 0.5 ) * 2.0;
    }

    if ( uLaid < 1.0 ) {
      return vec4( 0.0 );
    }

    // The nearest layer that may reach this high: the land only rises going back.
    float column = ( min( floor( clamp( x, 0.0, 1.0 ) * ${COLUMNS - 1}.0 ), ${COLUMNS - 2}.0 ) + 0.5 ) / ${COLUMNS - 1}.0;
    float low = 0.0;
    float high = uLaid;

    for ( int i = 0; i < 10; i++ ) {
      if ( low >= high ) {
        break;
      }
      float mid = floor( ( low + high ) * 0.5 );
      float top = two( texture2D( uTops, vec2( column, ( mid + 0.5 ) / uLaid ) ).xy ) / 65535.0 * 4.0 - 1.0;

      if ( top <= p.y + 1e-4 ) {
        high = mid;
      } else {
        low = mid + 1.0;
      }
    }

    // Then back from there until one does.
    for ( int i = 0; i < 40; i++ ) {
      float row = low + float( i );

      if ( row >= uLaid ) {
        break;
      }

      Thread t = threadOf( mod( uFirst - row + uLaid, uLaid ), 0.0 );
      float here = ( t.start + t.end ) * 0.5 + uScroll;

      here -= step( 1.0, here );

      float edge = plainAt( here ) - land( x, t, here );

      if ( p.y < edge ) {
        continue;
      }

      float into = ( p.y - edge ) / max( 0.0015, plainAt( here + t.end - t.start ) - plainAt( here ) );

      if ( into < uGap * 1.5 ) {
        return vec4( 0.0 );
      }

      const float E = 0.006;
      float slope = ( land( x + E, t, here ) - land( x - E, t, here ) ) / ( 2.0 * E * wide );
      float down = 1.0 - exp( -into * 0.35 );
      vec3 n = normalize( vec3( -slope * 0.9, -1.0 + 1.25 * down, 0.35 + down ) );
      vec3 color = lit( colorOf( t, x ), n, uRelief );

      color *= mix( 1.0, 1.0 - 0.45 * down, uRelief ) * mix( 0.12, 1.0, t.lit );

      return vec4( color, mix( 1.0, smoothstep( -0.05, 0.75, here ), uHaze ) );
    }

    return vec4( 0.0 );
  }
`);

sketch.setup(() => {});

sketch.draw(() => {
  const cfg = options.sketch;
  const { land, ground, faults } = cfg;
  const run = Math.round(ground.run) * animation.progression;
  const scroll = run - Math.floor(run);

  probe("land.scroll", scroll, {
    label: "Through the year",
    min: 0,
    max: 1,
  });

  drawThreads(renderer, cfg, {
    uniforms: {
      uHorizon: land.horizon,
      uHeight: land.height,
      uDepth: land.depth,
      uBusy: land.busy,
      uScroll: scroll,
      uSeed: land.seed * 1.37,
      uFaults: Math.round(faults.count),
      uThrow: faults.throw,
      uSlant: faults.slant,
      uHaze: land.haze,
    },
    late: (laid, ordered) => {
      const heights = landHeights(ordered, {
        detail: land.detail,
        change: 2 + land.change * 14,
        ridge: land.ridge,
        seed: land.seed * 1.37,
        swell: [Math.cos(animation.angle) * ground.swell, Math.sin(animation.angle) * ground.swell],
      });
      const { tops, first } = skyline(laid, heights, scroll, land);

      return {
        uniforms: {
          uFirst: first,
        },
        textures: {
          uLand: {
            data: bytesOf(heights, 0, TALLEST),
            width: COLUMNS,
            height: Math.max(1, ordered.length),
          },
          uTops: {
            data: bytesOf(tops, -1, 3),
            width: COLUMNS - 1,
            height: Math.max(1, laid.length),
          },
        },
      };
    },
  });
});
