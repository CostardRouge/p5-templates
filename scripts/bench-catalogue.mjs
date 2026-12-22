#!/usr/bin/env node

/**
 * Compare two builds of the app over the whole sketch catalogue: same frames,
 * same pixels, same speed, no new error. Written for the p5 1.x → 2.x move;
 * good for any change under every sketch (an engine, a shared helper).
 *
 *   node scripts/bench-catalogue.mjs --mode pixels --a http://localhost:4101 \
 *     --b http://localhost:4102 --out tmp/bench/pixels
 *   node scripts/bench-catalogue.mjs --mode speed  --a … --b … --out tmp/bench/speed
 *
 *   --only <text,text>   sketches whose path contains one of these
 *   --engine p5          engine to walk (default p5)
 *   --size WxH           canvas (default 540x675 for pixels, 1080x1350 for speed)
 *   --resize WxH         pixels only: B starts at this size, then goes to --size;
 *                        A opens at --size. Both must end on the same picture.
 *   --workers 4          pixels only; speed always runs one page at a time
 *   --rounds 1           speed only; each round measures A then B, next B then A
 *   --list <file>        paths to run, one per line
 *
 * pixels: opens A and B (and A again when they differ), renders the loop's first, middle and last
 * frame, and compares them. A against A is the noise floor: a sketch that
 * differs from itself (live state, wall clock) cannot convict B.
 * speed: the live preview (frames shown per second, main-thread ms per frame),
 * then deterministic frames, each timed until the GPU has finished it.
 *
 * Results land in <out>/results.jsonl as they come, so a run can be stopped and
 * started again: what is already there is skipped. Math.random is seeded, since
 * most noise sketches never seed p5's; it restarts at every microtask, so one
 * more random call somewhere does not shift every later one.
 *
 * The camera and the microphone are Chromium's fake ones (a test pattern, a
 * beep): enough to run the code that reads them, not to track a hand.
 *
 * It runs Playwright's full Chromium (`channel: "chromium"`), not the headless
 * shell: the shell falls back to SwiftShader on macOS whatever its flags.
 */

import fs from "fs";
import path from "path";
import {
  fileURLToPath
} from "url";
import {
  chromium
} from "playwright";

const ROOT = path.join(
  path.dirname( fileURLToPath( import.meta.url ) ),
  ".."
);

function parseArgs( argv ) {
  const args = {};

  for ( let index = 0; index < argv.length; index += 2 ) {
    args[ argv[ index ].replace(
      /^--/,
      ""
    ) ] = argv[ index + 1 ];
  }

  return args;
}

const args = parseArgs( process.argv.slice( 2 ) );
const mode = args.mode ?? "pixels";
const out = path.resolve( args.out ?? `tmp/bench/${ mode }` );
const [
  width,
  height
] = ( args.size ?? ( mode === "speed" ? "1080x1350" : "540x675" ) ).split( "x" ).map( Number );
const startSize = args.resize?.split( "x" ).map( Number );
const resultsFile = path.join(
  out,
  "results.jsonl"
);

function sketchPaths() {
  if ( args.list ) {
    return fs.readFileSync(
      args.list,
      "utf8"
    ).split( "\n" )
      .filter( Boolean );
  }

  const engine = args.engine ?? "p5";
  const only = args.only?.split( "," );

  return JSON.parse( fs.readFileSync(
    path.join(
      ROOT,
      "src/sketches/metadata.json"
    ),
    "utf8"
  ) )
    .filter( ( sketch ) => sketch.engine === engine )
    .map( ( sketch ) => [
      sketch.engine,
      sketch.category,
      sketch.name
    ].filter( Boolean ).join( "/" ) )
    .filter( ( sketch ) => !only || only.some( ( text ) => sketch.includes( text ) ) );
}

const resizes = ( base ) => Boolean( startSize ) && base === args.b;

function pageUrl(
  base, sketch
) {
  const options = Buffer.from( JSON.stringify( {
    interaction: {
      mouse: {
        enabled: false
      }
    }
  } ) ).toString( "base64url" );

  return `${ base }/embed/${ sketch }#o=${ options }&s=${ resizes( base ) ? "fill" : `${ width }x${ height }` }`;
}

function seedRandom() {
  let state = 1;
  let pending = false;

  Math.random = () => {
    if ( !pending ) {
      pending = true;
      state = 1;
      queueMicrotask( () => {
        pending = false;
      } );
    }

    state = ( state + 0x6D2B79F5 ) | 0;

    let mixed = Math.imul(
      state ^ ( state >>> 15 ),
      1 | state
    );

    mixed = ( mixed + Math.imul(
      mixed ^ ( mixed >>> 7 ),
      61 | mixed
    ) ) ^ mixed;

    return ( ( mixed ^ ( mixed >>> 14 ) ) >>> 0 ) / 4294967296;
  };
}

/** A page that never answers fails its sketch, not the run. */
function withDeadline( promise ) {
  let timer;

  return Promise.race( [
    promise,
    new Promise( (
      _, reject
    ) => {
      timer = setTimeout(
        () => reject( new Error( "no answer in 60 s" ) ),
        60000
      );
    } )
  ] ).finally( () => clearTimeout( timer ) );
}

async function openSketch(
  browser, base, sketch, work
) {
  const context = await browser.newContext( {
    viewport: {
      width: resizes( base ) ? startSize[ 0 ] : width,
      height: resizes( base ) ? startSize[ 1 ] : height
    }
  } );
  const page = await context.newPage();
  const problems = [];

  page.on(
    "console",
    ( message ) => {
      if ( [
        "error",
        "warning"
      ].includes( message.type() ) && !/net::|GPU stall|GL Driver Message|umami|insight/.test( message.text() ) ) {
        problems.push( `${ message.type() }: ${ message.text().slice(
          0,
          300
        ) }` );
      }
    }
  );
  page.on(
    "pageerror",
    ( error ) => problems.push( `pageerror: ${ error.message.slice(
      0,
      300
    ) }` )
  );
  await page.addInitScript( seedRandom );

  try {
    await page.goto(
      pageUrl(
        base,
        sketch
      ),
      {
        waitUntil: "domcontentloaded",
        timeout: 30000
      }
    );
    await page.waitForFunction(
      () => Boolean( window.__sketchCapture ),
      null,
      {
        timeout: 20000
      }
    );

    return {
      ...await withDeadline( work(
        page,
        context
      ) ),
      problems: summarize( problems )
    };
  } catch( error ) {
    return {
      failed: error.message.split( "\n" )[ 0 ],
      problems: summarize( problems )
    };
  } finally {
    await context.close();
  }
}

function summarize( problems ) {
  const counts = new Map();

  problems.forEach( ( problem ) => counts.set(
    problem,
    ( counts.get( problem ) ?? 0 ) + 1
  ) );

  return [
    ...counts
  ].slice(
    0,
    8
  ).map( ( [
    problem,
    count
  ] ) => count > 1 ? `${ problem } (×${ count })` : problem );
}

/* ---- pixels ------------------------------------------------------- */

async function capturePixels( page ) {
  if ( page.url().includes( "s=fill" ) ) {
    // `s=fill` keeps the canvas on the frame's box: the live resize an embed
    // goes through, which rebuilds every buffer of the sketch.
    await page.waitForTimeout( 500 );
    await page.setViewportSize( {
      width,
      height
    } );
    await page.waitForTimeout( 500 );
  }

  await page.evaluate( () => window.__sketchCapture.prepare() );
  await page.waitForTimeout( 700 );

  const total = await page.evaluate( () => window.__sketchCapture.timing().totalFrames );
  const indices = [
    0,
    Math.floor( total / 2 ),
    total - 1
  ];
  const frames = [];

  for ( const index of indices ) {
    const frame = await page.evaluate(
      async( frameIndex ) => {
        const source = document.querySelector( "canvas.p5Canvas" ) ?? document.querySelector( "canvas" );

        await window.__sketchCapture.renderFrame( frameIndex );

        const copy = new OffscreenCanvas(
          source.width,
          source.height
        );
        const context = copy.getContext( "2d" );

        context.drawImage(
          source,
          0,
          0
        );

        const bytes = context.getImageData(
          0,
          0,
          copy.width,
          copy.height
        ).data;
        let binary = "";

        for ( let offset = 0; offset < bytes.length; offset += 0x8000 ) {
          binary += String.fromCharCode.apply(
            null,
            bytes.subarray(
              offset,
              offset + 0x8000
            )
          );
        }

        return {
          size: `${ copy.width }x${ copy.height }`,
          data: btoa( binary )
        };
      },
      index
    );

    frames.push( {
      size: frame.size,
      data: Buffer.from(
        frame.data,
        "base64"
      )
    } );
  }

  return {
    indices,
    frames
  };
}

function compareFrames(
  a, b
) {
  if ( a.size !== b.size ) {
    return {
      size: `${ a.size } / ${ b.size }`
    };
  }

  let over8 = 0;
  let over40 = 0;
  let max = 0;
  let sum = 0;

  for ( let index = 0; index < a.data.length; index += 4 ) {
    let delta = 0;

    for ( let channel = 0; channel < 4; channel++ ) {
      delta = Math.max(
        delta,
        Math.abs( a.data[ index + channel ] - b.data[ index + channel ] )
      );
    }

    over8 += delta > 8 ? 1 : 0;
    over40 += delta > 40 ? 1 : 0;
    max = Math.max(
      max,
      delta
    );
    sum += delta;
  }

  const pixels = a.data.length / 4;

  return {
    over8: round( 100 * over8 / pixels ),
    over40: round( 100 * over40 / pixels ),
    mean: round( sum / pixels ),
    max
  };
}

function isUniform( frame ) {
  for ( let index = 4; index < frame.data.length; index++ ) {
    if ( frame.data[ index ] !== frame.data[ index % 4 ] ) {
      return false;
    }
  }

  return true;
}

const round = ( value ) => Math.round( value * 1000 ) / 1000;

async function savePng(
  frame, name
) {
  const {
    default: sharp
  } = await import( "sharp" );
  const [
    w,
    h
  ] = frame.size.split( "x" ).map( Number );

  await sharp(
    frame.data,
    {
      raw: {
        width: w,
        height: h,
        channels: 4
      }
    }
  ).png()
    .toFile( path.join(
      out,
      `${ name }.png`
    ) );
}

async function comparePixels(
  browser, sketch
) {
  const open = ( base ) => openSketch(
    browser,
    base,
    sketch,
    capturePixels
  );
  const [
    first,
    other
  ] = await Promise.all( [
    open( args.a ),
    open( args.b )
  ] );
  const isSame = first.frames && other.frames
    && first.frames.every( (
      frame, index
    ) => frame.data.equals( other.frames[ index ].data ) );
  // Nothing to convict B of: no need to know how noisy A is.
  const again = isSame ? first : await open( args.a );
  const result = {
    sketch,
    failedA: first.failed ?? again.failed,
    failedB: other.failed,
    problemsA: first.problems,
    problemsB: other.problems
  };

  if ( first.frames && again.frames && other.frames ) {
    result.frames = first.indices;
    result.noise = first.frames.map( (
      frame, index
    ) => compareFrames(
      frame,
      again.frames[ index ]
    ) );
    result.diff = first.frames.map( (
      frame, index
    ) => compareFrames(
      frame,
      other.frames[ index ]
    ) );
    result.uniformA = first.frames.map( isUniform );
    result.uniformB = other.frames.map( isUniform );
    result.frozenB = other.frames.every( ( frame ) => frame.data.equals( other.frames[ 0 ].data ) );
    result.frozenA = first.frames.every( ( frame ) => frame.data.equals( first.frames[ 0 ].data ) );

    const worst = result.diff.reduce(
      (
        best, value, index
      ) => ( value.mean ?? 255 ) > ( result.diff[ best ].mean ?? 255 ) ? index : best,
      0
    );

    if ( ( result.diff[ worst ].mean ?? 255 ) > 0.05 ) {
      const name = sketch.replaceAll(
        "/",
        "__"
      );

      await savePng(
        first.frames[ worst ],
        `${ name }.a`
      );
      await savePng(
        other.frames[ worst ],
        `${ name }.b`
      );
    }
  }

  return result;
}

/* ---- speed -------------------------------------------------------- */

async function captureSpeed(
  page, context
) {
  const session = await context.newCDPSession( page );

  await session.send( "Performance.enable" );

  const taskSeconds = async() => ( await session.send( "Performance.getMetrics" ) ).metrics
    .find( ( metric ) => metric.name === "TaskDuration" ).value;

  await page.waitForTimeout( 800 );

  const before = await taskSeconds();
  const live = await page.evaluate( () => new Promise( ( resolve ) => {
    const started = performance.now();
    let shown = 0;
    let last = null;

    const tick = () => {
      const progression = window.getAnimationProgression?.();

      shown += progression !== last ? 1 : 0;
      last = progression;

      if ( performance.now() - started > 1500 ) {
        resolve( {
          shown,
          seconds: ( performance.now() - started ) / 1000
        } );
      } else {
        requestAnimationFrame( tick );
      }
    };

    requestAnimationFrame( tick );
  } ) );
  const busy = await taskSeconds() - before;

  await page.evaluate( () => window.__sketchCapture.prepare() );

  const times = await page.evaluate( async() => {
    const source = document.querySelector( "canvas.p5Canvas" ) ?? document.querySelector( "canvas" );
    const probe = document.createElement( "canvas" );

    probe.width = 1;
    probe.height = 1;

    const context = probe.getContext(
      "2d",
      {
        willReadFrequently: true
      }
    );
    const channel = new MessageChannel();
    const nextTask = () => new Promise( ( resolve ) => {
      channel.port1.onmessage = resolve;
      channel.port2.postMessage( 0 );
    } );
    const measured = [];
    const started = performance.now();

    for ( let index = 0; index < 64 && performance.now() - started < 2500; index++ ) {
      const begin = performance.now();

      await window.__sketchCapture.renderFrame( index );

      const drawn = performance.now();

      // Reading a pixel back is what waits for the GPU.
      context.drawImage(
        source,
        0,
        0,
        1,
        1
      );
      context.getImageData(
        0,
        0,
        1,
        1
      );

      if ( index >= 4 || performance.now() - started > 2000 ) {
        measured.push( [
          performance.now() - begin,
          drawn - begin
        ] );
      }

      await nextTask();
    }

    return measured;
  } );

  return {
    fps: live.shown / live.seconds,
    busy: 1000 * busy / Math.max(
      1,
      live.shown
    ),
    times
  };
}

function quantile(
  values, q
) {
  const sorted = [
    ...values
  ].sort( (
    a, b
  ) => a - b );

  return sorted[ Math.min(
    sorted.length - 1,
    Math.floor( q * sorted.length )
  ) ];
}

function digest( runs ) {
  const good = runs.filter( ( run ) => run.times?.length );

  if ( !good.length ) {
    return {
      failed: runs[ 0 ]?.failed ?? "no frame"
    };
  }

  const totals = good.flatMap( ( run ) => run.times.map( ( [
    total
  ] ) => total ) );

  return {
    median: round( quantile(
      totals,
      0.5
    ) ),
    p95: round( quantile(
      totals,
      0.95
    ) ),
    cpu: round( quantile(
      good.flatMap( ( run ) => run.times.map( ( pair ) => pair[ 1 ] ) ),
      0.5
    ) ),
    runs: good.map( ( run ) => round( quantile(
      run.times.map( ( [
        total
      ] ) => total ),
      0.5
    ) ) ),
    fps: round( quantile(
      good.map( ( run ) => run.fps ),
      0.5
    ) ),
    busy: round( quantile(
      good.map( ( run ) => run.busy ),
      0.5
    ) ),
    frames: totals.length
  };
}

async function compareSpeed(
  browser, sketch, position
) {
  const runs = {
    a: [],
    b: []
  };

  for ( let index = 0; index < Number( args.rounds ?? 1 ); index++ ) {
    const order = ( index + position ) % 2 ? [
      "b",
      "a"
    ] : [
      "a",
      "b"
    ];

    for ( const side of order ) {
      runs[ side ].push( await openSketch(
        browser,
        args[ side ],
        sketch,
        captureSpeed
      ) );
    }
  }

  const a = digest( runs.a );
  const b = digest( runs.b );

  return {
    sketch,
    ratio: a.median && b.median ? round( b.median / a.median ) : null,
    busyRatio: a.busy && b.busy ? round( b.busy / a.busy ) : null,
    a,
    b
  };
}

/* ---- run ---------------------------------------------------------- */

fs.mkdirSync(
  out,
  {
    recursive: true
  }
);

const done = new Set( fs.existsSync( resultsFile )
  ? fs.readFileSync(
    resultsFile,
    "utf8"
  ).split( "\n" )
    .filter( Boolean )
    .map( ( line ) => JSON.parse( line ).sketch )
  : [] );
const queue = sketchPaths().filter( ( sketch ) => !done.has( sketch ) );
const total = queue.length;
let position = 0;

console.log( `${ mode }: ${ total } sketches at ${ width }x${ height } (${ done.size } already done)` );

await Promise.all( Array.from(
  {
    length: mode === "speed" ? 1 : Number( args.workers ?? 4 )
  },
  async() => {
    let browser = null;

    for ( let count = 0; queue.length; count++ ) {
      // A fresh browser now and then: no run inherits an hour of heap.
      if ( count % 20 === 0 ) {
        browser?.close().catch( () => {} );
        browser = await chromium.launch( {
          channel: "chromium",
          args: [
            "--ignore-gpu-blocklist",
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream"
          ]
        } );
      }

      const sketch = queue.shift();
      const index = position++;
      const result = mode === "speed"
        ? await compareSpeed(
          browser,
          sketch,
          index
        )
        : await comparePixels(
          browser,
          sketch
        );

      fs.appendFileSync(
        resultsFile,
        `${ JSON.stringify( result ) }\n`
      );
      console.log( `${ index + 1 }/${ total } ${ sketch } ${ mode === "speed"
        ? `${ result.a.median ?? result.a.failed } → ${ result.b.median ?? result.b.failed } ms (×${ result.ratio }), live ${ result.a.fps } → ${ result.b.fps } fps, busy ${ result.a.busy } → ${ result.b.busy }`
        : result.diff
          ? `diff ${ result.diff.map( ( value ) => value.mean ?? value.size ).join( " " ) } | noise ${ result.noise.map( ( value ) => value.mean ?? value.size ).join( " " ) }${ result.problemsB.length ? ` | ${ result.problemsB.length } problems` : "" }`
          : `FAILED a: ${ result.failedA } b: ${ result.failedB }` }` );
    }

    await Promise.race( [
      browser?.close(),
      new Promise( ( resolve ) => setTimeout(
        resolve,
        5000
      ) )
    ] );
  }
) );

// A browser that will not close must not hold a finished run.
process.exit( 0 );
