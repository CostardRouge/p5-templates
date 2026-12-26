import sketch from "@/p5/utils/sketch.js";
import animation from "@/p5/utils/animation.js";
import easing from "@/p5/utils/easing.js";
import probe from "@/p5/utils/probe.js";
import { paintBackground, resolveBackground } from "@/p5/utils/background.js";
import createNoiseFieldRenderer from "@/p5/utils/noiseFieldGpu.js";
import { getMetadata } from "@/engines/metadata";
import { buildRecap } from "@/lib/recap/recap";
import { seriesOf } from "@/lib/timeline/timeline";
import {
  INDEX_CELLS,
  describeDates,
  layoutThreads,
  lensAt,
  lookOf,
  orderThreads,
  packLayout,
  weightOf,
} from "./_layout.js";
import { coloursOf } from "./_thumbnails.js";

// ─────────────────────────────────────────────────────────────────────────────
// A year as threads: one per sketch, in its own colours.
//
// recap-v3 to v6 (lines, tree rings, strata, braid) are one fragment pass each
// over the same three textures: the colours along every thread, where each one
// starts and ends in 0..1, and an index to find it in a few steps. A sketch
// gives the shape alone, as `vec4 scene( vec2 p )` — p in canvas heights, y
// down, straight alpha back — and everything the four share is here: colours,
// tubes, light, order, lens, focus and growth.
//
// The layout is made on the CPU on every frame, from the loop phase alone.
// ─────────────────────────────────────────────────────────────────────────────

const STOPS = 128;
const GROWN_AWAY = 0.1;

const GLSL = `

  uniform sampler2D uColors;
  uniform sampler2D uPlaces;
  uniform sampler2D uIndex;
  uniform float uThreads;   // rows of the two first textures
  uniform float uLaid;      // threads that show
  uniform float uPhase;
  uniform float uRepeat;
  uniform float uOffset;
  uniform float uFlow;
  uniform float uGap;
  uniform float uRelief;
  uniform float uGloss;
  uniform vec3 uLight;
  uniform float uSamples;

  // The way 0..1 grows under this pixel: wayAt() at its middle, once for all its samples.
  vec2 gWay;

  struct Thread {
    float id;     // -1: nothing here
    float at;     // its place among those that show
    float v;      // across it, -1..1
    float start;
    float end;
    float lit;
    float busy;
  };

  float two( vec2 bytes ) {
    vec2 b = floor( bytes * 255.0 + 0.5 );

    return b.x * 256.0 + b.y;
  }

  Thread threadOf( float at, float s ) {
    vec4 place = texture2D( uPlaces, vec2( ( at + 0.5 ) / uThreads, 0.25 ) );
    vec4 more = texture2D( uPlaces, vec2( ( at + 0.5 ) / uThreads, 0.75 ) );
    Thread t;

    t.at = at;
    t.start = two( place.xy ) / 65535.0;
    t.end = two( place.zw ) / 65535.0;
    t.id = two( more.xy );
    t.lit = more.z;
    t.busy = more.w;
    t.v = ( s - t.start ) / max( t.end - t.start, 1e-6 ) * 2.0 - 1.0;

    return t;
  }

  Thread nothing() {
    return Thread( -1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0 );
  }

  Thread findThread( float s ) {
    if ( s < 0.0 || s >= 1.0 || uLaid < 1.0 ) {
      return nothing();
    }

    float at = two( texture2D( uIndex, vec2( ( floor( s * ${INDEX_CELLS}.0 ) + 0.5 ) / ${INDEX_CELLS}.0, 0.5 ) ).xy );
    Thread t = nothing();

    for ( int i = 0; i < 48; i++ ) {
      if ( at >= uLaid ) {
        return nothing();
      }
      t = threadOf( at, s );
      if ( s < t.end ) {
        break;
      }
      at += 1.0;
    }

    if ( s < t.start || s >= t.end ) {
      return nothing();
    }

    return t;
  }

  // The thread's colour at u along it. Its gradient goes there and back over 1.
  vec3 colorOf( Thread t, float u ) {
    float w = u * uRepeat + uOffset * fract( t.id * 0.61803 ) + uFlow * uPhase;
    float x = ( 1.0 - abs( 2.0 * fract( w ) - 1.0 ) ) * ${STOPS - 1}.0;
    float y = ( t.id + 0.5 ) / uThreads;
    float i = min( floor( x ), ${STOPS - 2}.0 );

    return mix(
      texture2D( uColors, vec2( ( i + 0.5 ) / ${STOPS}.0, y ) ).rgb,
      texture2D( uColors, vec2( ( i + 1.5 ) / ${STOPS}.0, y ) ).rgb,
      x - i
    );
  }

  // Lit from uLight. relief 0 leaves the colour as it is.
  vec3 lit( vec3 color, vec3 n, float relief ) {
    float d = max( 0.0, dot( n, uLight ) );
    float h = max( 0.0, dot( n, normalize( uLight + vec3( 0.0, 0.0, 1.0 ) ) ) );

    return mix( color, color * ( 0.14 + 1.06 * d ), relief ) + uGloss * ( 0.55 * pow( h, 42.0 ) + 0.12 * pow( h, 7.0 ) );
  }

  // A thread as a tube: n is the way 0..1 grows on the canvas. gap is the part left empty.
  vec4 tube( Thread t, float u, vec2 n, float gap ) {
    float body = 1.0 - gap;

    if ( t.id < 0.0 || abs( t.v ) > body ) {
      return vec4( 0.0 );
    }

    float v = t.v / body;
    vec3 color = lit( colorOf( t, u ), vec3( n * v, sqrt( max( 0.0, 1.0 - v * v ) ) ), uRelief );

    return vec4( color * mix( 0.12, 1.0, t.lit ), 1.0 );
  }

  float hash1( float x ) {
    return fract( sin( x * 127.1 + 11.7 ) * 43758.5453 );
  }

  vec2 slopeAt( vec2 cell ) {
    vec3 q = fract( cell.xyx * vec3( 0.1031, 0.1030, 0.0973 ) );

    q += dot( q, q.yzx + 33.33 );

    float a = TAU * fract( ( q.x + q.y ) * q.z );

    return vec2( cos( a ), sin( a ) );
  }

  // Smooth noise, about -1..1. Slopes rather than heights at the corners, or
  // every hill would flatten on the same grid lines.
  float wander( vec2 p ) {
    vec2 i = floor( p );
    vec2 f = p - i;
    vec2 w = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );

    return 1.45 * mix(
      mix( dot( slopeAt( i ), f ), dot( slopeAt( i + vec2( 1.0, 0.0 ) ), f - vec2( 1.0, 0.0 ) ), w.x ),
      mix( dot( slopeAt( i + vec2( 0.0, 1.0 ) ), f - vec2( 0.0, 1.0 ) ), dot( slopeAt( i + 1.0 ), f - 1.0 ), w.x ),
      w.y
    );
  }
`;

const MAIN = `
  void main() {
    vec4 sum = vec4( 0.0 );
    vec2 middle = vec2( vUv.x, 1.0 - vUv.y ) * uResolution;

    gWay = wayAt( middle / uResolution.y );

    for ( int i = 0; i < 9; i++ ) {
      float k = float( i );

      if ( k >= uSamples * uSamples ) {
        break;
      }

      vec2 inside = ( vec2( mod( k, uSamples ), floor( k / uSamples ) ) + 0.5 ) / uSamples - 0.5;
      vec4 c = scene( ( middle + inside ) / uResolution.y );

      sum += vec4( clamp( c.rgb, 0.0, 1.0 ) * clamp( c.rgb, 0.0, 1.0 ) * c.a, c.a );
    }

    // Averaged as light, then handed over premultiplied: nothing here stays see-through.
    gl_FragColor = sum.a > 0.0 ? vec4( sqrt( sum.rgb / sum.a ), 1.0 ) * ( sum.a / ( uSamples * uSamples ) ) : vec4( 0.0 );
  }
`;

const NO_WAY = `
  vec2 wayAt( vec2 p ) {
    return vec2( 0.0 );
  }
`;

/** The renderer of one shape: GLSL that defines `vec4 scene( vec2 p )`, and `vec2 wayAt( vec2 p )` if it reads gWay. */
export function createThreadRenderer(scene) {
  return createNoiseFieldRenderer(GLSL + scene + (scene.includes("vec2 wayAt(") ? "" : NO_WAY) + MAIN);
}

const held = sketch.state(() => ({
  year: null,
  threads: [],
  waiting: true,
  colorKey: "",
  colorData: null,
}));

const clamp01 = (value) => Math.min(1, Math.max(0, value));

/** The year's sketches, with what their dates and their pictures say. */
function threadsOf(year) {
  if (held.year !== year) {
    const { sketches } = buildRecap(getMetadata(), {
      year,
    });
    const dates = describeDates(sketches);

    held.year = year;
    held.waiting = true;
    held.colorKey = "";
    held.threads = sketches.map((entry, rank) => ({
      entry,
      rank,
      family: seriesOf(entry),
      ...dates[rank],
      hue: 0,
      light: 0.5,
      vivid: 0.3,
      look: null,
    }));
  }

  if (held.waiting) {
    held.waiting = false;

    for (const thread of held.threads) {
      if (thread.look) {
        continue;
      }

      const look = coloursOf(thread.entry);

      if (look) {
        Object.assign(thread, lookOf(look.colors, look.shares), {
          look,
        });
      } else {
        held.waiting = true;
      }
    }
  }

  return held.threads;
}

const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const chroma = (color) => Math.max(...color) - Math.min(...color);

/** The colours a thread wears, dark to light: the `count` that say most about the picture. */
function stopsOf(look, count) {
  if (count >= look.colors.length) {
    return look.colors;
  }

  return look.colors
    .map((color, index) => ({
      color,
      weight: look.shares[index] * (1 + chroma(color) / 60),
    }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, count)
    .map(({ color }) => color)
    .sort((a, b) => luma(a) - luma(b));
}

function colorTexture(threads, colors) {
  const count = Math.round(colors.count);
  const loaded = threads.reduce((sum, { look }) => sum + (look ? 1 : 0), 0);
  const key = [held.year, loaded, colors.source, count, colors.blend, colors.vivid].join();

  if (held.colorKey === key) {
    return held.colorData;
  }

  const data = new Uint8Array(STOPS * Math.max(1, threads.length) * 4);
  const soft = colors.blend / 2 + 0.001;

  threads.forEach(({ look }, row) => {
    const slit = colors.source === "slice";
    const stops = look ? (slit ? look.slit : stopsOf(look, count)) : [[28, 28, 30]];

    for (let x = 0; x < STOPS; x++) {
      const at = slit ? (x / (STOPS - 1)) * (stops.length - 1) : (x / (STOPS - 1)) * stops.length - 0.5;
      const low = Math.floor(at);
      const a = stops[Math.max(0, Math.min(stops.length - 1, low))];
      const b = stops[Math.max(0, Math.min(stops.length - 1, low + 1))];
      const t = slit ? at - low : clamp01((at - low - 0.5 + soft) / (2 * soft));
      const mixed = a.map((value, channel) => value + (b[channel] - value) * t);
      const grey = luma(mixed);
      const to = (row * STOPS + x) * 4;

      for (let channel = 0; channel < 3; channel++) {
        data[to + channel] = Math.max(0, Math.min(255, grey + (mixed[channel] - grey) * colors.vivid));
      }

      data[to + 3] = 255;
    }
  });

  held.colorKey = key;
  held.colorData = data;

  return data;
}

function isLit(thread, focus) {
  switch (focus.by) {
    case "family":
      return (
        thread.family ===
        String(focus.family ?? "")
          .trim()
          .toLowerCase()
      );
    case "month":
      return thread.month === Math.round(focus.month);
    case "favorites":
      return Boolean(thread.entry.favorite);
    default:
      return true;
  }
}

/** How much of the year is there: all of it, or growing in then leaving at the end of the loop. */
function grownAt(motion, phase) {
  if (motion.mode !== "grow") {
    return 1;
  }

  const ease = easing[motion.easing] ?? easing.easeInOutSine;

  return (
    ease(clamp01(phase / motion.share)) * (1 - easing.easeInOutCubic(clamp01((phase - 1 + GROWN_AWAY) / GROWN_AWAY)))
  );
}

/**
 * Draw the year in one shape.
 *
 * @param {object} renderer  from `createThreadRenderer`
 * @param {object} cfg       the sketch's options, the shared blocks of `_form.ts` in it
 * @param {object} [shape]
 * @param {object} [shape.uniforms]  the shape's own
 * @param {object} [shape.textures]
 * @param {Function} [shape.late]    `(laid, ordered) => ({ uniforms, textures })`, once the year is laid out
 * @param {number} [shape.groups=1]  parts of 0..1 the threads are dealt out to
 * @param {string} [shape.deal]      "dealt" | "runs"
 * @param {boolean} [shape.closed]   the threads close on themselves: whole repeats only
 */
export function drawThreads(
  renderer,
  cfg,
  { uniforms = {}, textures = {}, late, groups = 1, deal, closed = false } = {},
) {
  const { order, weight, lens, focus, colors, material, motion } = cfg;
  const phase = animation.progression;
  const threads = threadsOf(Math.round(cfg.year));
  const ordered = orderThreads(threads, order.by, order.reverse);
  const count = threads.length;
  const position = (((lens.position + Math.round(lens.turns) * phase) % 1) + 1) % 1;
  const grown = grownAt(motion, phase);
  const laid = layoutThreads(ordered, {
    groups,
    deal,
    grown,
    fill: motion.fill,
    weigh: (thread, index) =>
      weightOf(thread, weight.by, weight.amount) *
      lensAt(index, count, {
        ...lens,
        position,
      }) *
      (focus.by !== "none" && isLit(thread, focus) ? focus.widen : 1),
  });
  const rows = Math.max(1, count);
  const { rows: rowData, index } = packLayout(laid, rows, (thread) => (isLit(thread, focus) ? 1 : 1 - focus.dim));
  const angle = (material.light * Math.PI) / 180 + Math.round(material.lightTurns) * phase * Math.PI * 2;
  const under = ordered[Math.min(count - 1, Math.floor(position * count))];

  probe("year.sketches", laid.length, {
    label: "Sketches there",
    min: 0,
    max: count,
    decimals: 0,
  });
  probe("year.grown", grown, {
    label: "Year grown",
    min: 0,
    max: 1,
  });
  probe("lens.position", position, {
    label: "Lens",
    min: 0,
    max: 1,
  });
  probe("lens.sketch", under?.entry.name ?? "", {
    label: "Under the lens",
  });
  probe("lens.date", under?.entry.createdAt ?? "", {
    label: "Its date",
  });
  probe("light.angle", (((angle * 180) / Math.PI) % 360) + 0, {
    label: "Light",
    unit: "°",
    decimals: 0,
  });

  paintBackground(
    resolveBackground(cfg.background, {
      fallback: [0, 0, 0],
    }),
  );

  if (!count) {
    return;
  }

  const more = late?.(laid, ordered);
  const light = [Math.cos(angle) * 0.62, -Math.sin(angle) * 0.62, 0.785];

  renderer.render({
    columns: 1,
    rows: 1,
    uniforms: {
      uThreads: rows,
      uLaid: laid.length,
      uPhase: phase,
      uRepeat: closed ? Math.max(1, Math.round(colors.repeat)) : colors.repeat,
      uOffset: colors.offset,
      uFlow: Math.round(colors.flow),
      uGap: material.gap,
      uRelief: material.relief,
      uGloss: material.gloss,
      uLight: light,
      uSamples: Math.max(1, Math.min(3, Math.round(cfg.quality.samples))),
      ...uniforms,
      ...more?.uniforms,
    },
    textures: {
      uColors: {
        data: colorTexture(threads, colors),
        width: STOPS,
        height: rows,
      },
      uPlaces: {
        data: rowData,
        width: rows,
        height: 2,
      },
      uIndex: {
        data: index,
        width: INDEX_CELLS,
        height: 1,
      },
      ...textures,
      ...more?.textures,
    },
  });
}
