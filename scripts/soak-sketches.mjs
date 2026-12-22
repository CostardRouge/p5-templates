#!/usr/bin/env node

/**
 * Does the app hold over time? Memory and WebGL contexts of a running build,
 * after a long run of one sketch, after opening many, and after many slide
 * switches.
 *
 *   node scripts/soak-sketches.mjs --base http://localhost:3000 \
 *     [--mode run|mount|slides] [--seconds 60] [--rounds 40] [--sketches a,b]
 *
 * run: stays on each sketch and reads the heap every quarter of the time.
 * mount: walks from sketch to sketch inside one tab, as a visitor does (client
 *   navigation, no reload), `rounds` pages in all.
 * slides: gives the first sketch three slides and switches `rounds` times.
 *
 * Heap is read after a forced collection. A context is live until it is lost or
 * collected; browsers drop the oldest past 16 or so, which shows as a canvas
 * gone black.
 */

import {
  chromium
} from "playwright";

const args = {
  base: "http://localhost:3000",
  mode: "mount",
  seconds: "60",
  rounds: "40",
  sketches: [
    "p5/peaks/peaks-sphere",
    "p5/sculpt/sculpt-v2-letter-relief",
    "p5/text/text-layered-spline",
    "p5/iridescent/iridescent-v1-peaks-sphere",
    "p5/letter-grid/letter-grid-v2-extrude",
    "p5/noise-grid/noise-grid-v9-drifting"
  ].join( "," )
};

for ( let index = 2; index < process.argv.length; index += 2 ) {
  args[ process.argv[ index ].slice( 2 ) ] = process.argv[ index + 1 ];
}

const sketches = args.sketches.split( "," );
const rounds = Number( args.rounds );
const browser = await chromium.launch( {
  channel: "chromium",
  args: [
    "--ignore-gpu-blocklist",
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream"
  ]
} );
const page = await browser.newPage( {
  viewport: {
    width: 1280,
    height: 900
  }
} );
const problems = new Map();
const session = await page.context().newCDPSession( page );

page.on(
  "pageerror",
  ( error ) => problems.set(
    error.message,
    ( problems.get( error.message ) ?? 0 ) + 1
  )
);
await page.addInitScript( () => {
  // A sketch slower than the screen leaves React no idle time, and the router's
  // transition may then never land. Navigation is not what is measured here:
  // frames are spaced out while a page change is pending.
  const requestFrame = window.requestAnimationFrame.bind( window );

  window.requestAnimationFrame = ( callback ) => requestFrame( window.__navigating
    ? ( now ) => setTimeout(
      () => callback( now ),
      100
    )
    : callback );

  const contexts = [];
  const getContext = HTMLCanvasElement.prototype.getContext;

  window.__liveContexts = () => contexts.filter( ( reference ) => {
    const context = reference.deref();

    return context && !context.isContextLost();
  } ).length;
  window.__lostContexts = 0;

  HTMLCanvasElement.prototype.getContext = function(
    kind, ...rest
  ) {
    const context = getContext.call(
      this,
      kind,
      ...rest
    );

    if ( context && /webgl/.test( kind ) && !contexts.some( ( reference ) => reference.deref() === context ) ) {
      contexts.push( new WeakRef( context ) );
    }

    return context;
  };
} );

async function read( label ) {
  await session.send( "HeapProfiler.collectGarbage" );
  await session.send( "HeapProfiler.collectGarbage" );

  const {
    usedSize
  } = await session.send( "Runtime.getHeapUsage" );
  const page1 = await page.evaluate( () => ( {
    contexts: window.__liveContexts(),
    canvases: document.querySelectorAll( "canvas" ).length
  } ) );
  const counters = await session.send( "Memory.getDOMCounters" );

  console.log( `${ label.padEnd( 44 ) } heap ${ ( usedSize / 1e6 ).toFixed( 1 ) } MB, contexts ${ page1.contexts }, canvases ${ page1.canvases }, nodes ${ counters.nodes }, listeners ${ counters.jsEventListeners }` );
}

const ready = () => page.waitForFunction(
  () => window.__sketchCapture,
  null,
  {
    timeout: 30000
  }
);

const drawn = () => page.evaluate( () => {
  const canvas = document.querySelector( "canvas.p5Canvas, .sketch-canvas-container canvas" );

  return canvas ? `${ canvas.width }x${ canvas.height }` : "none";
} );

if ( args.mode === "run" ) {
  for ( const sketch of sketches ) {
    await page.goto( `${ args.base }/embed/${ sketch }` );
    await ready();
    await page.waitForTimeout( 3000 );
    await read( `${ sketch } 0 s` );

    for ( let quarter = 1; quarter <= 4; quarter++ ) {
      await page.waitForTimeout( Number( args.seconds ) * 250 );
      await read( `${ sketch } ${ quarter * args.seconds / 4 } s` );
    }
  }
}

if ( args.mode === "mount" ) {
  await page.goto( `${ args.base }/sketches/${ sketches[ 0 ] }` );
  await ready();
  await page.waitForTimeout( 1500 );
  await read( "first page" );

  for ( let round = 1; round <= rounds; round++ ) {
    const sketch = sketches[ round % sketches.length ];

    for ( let attempt = 1; ; attempt++ ) {
      await page.evaluate(
        ( path ) => {
          window.__navigating = true;
          window.__mark = window.__sketchCapture;
          window.next.router.push( path );
        },
        `/sketches/${ sketch }`
      );

      const opened = await page.waitForFunction(
        () => window.__sketchCapture && window.__sketchCapture !== window.__mark,
        null,
        {
          timeout: 8000
        }
      ).catch( () => null );

      if ( opened ) {
        break;
      }

      if ( attempt === 3 ) {
        throw new Error( `round ${ round }: ${ sketch } never started, the page is ${ page.url() }` );
      }

      console.log( `round ${ round }: ${ sketch } asked for again, the page is ${ page.url() }` );
    }

    await page.evaluate( () => {
      window.__navigating = false;
    } );
    await page.waitForTimeout( 600 );

    if ( round % sketches.length === 0 ) {
      await read( `${ round } pages later, ${ await drawn() }` );
    }
  }
}

if ( args.mode === "slides" ) {
  for ( const sketch of sketches ) {
    await page.goto( "about:blank" );
    await page.goto( `${ args.base }/embed/${ sketch }` );
    await ready();
    await page.evaluate( () => {
      window.sketchOptions.slides = [
        {},
        {
          size: {
            width: 1080,
            height: 1080
          }
        },
        {
          size: {
            width: 1080,
            height: 1920
          }
        }
      ];
      window.setSlide( 0 );
    } );
    await page.waitForTimeout( 1500 );
    await read( `${ sketch } start, ${ await drawn() }` );

    for ( let round = 1; round <= rounds; round++ ) {
      await page.evaluate(
        ( index ) => window.setSlide( index ),
        round % 3
      );
      await page.waitForTimeout( 150 );
    }

    await page.waitForTimeout( 500 );
    await read( `${ sketch } ${ rounds } switches, ${ await drawn() }` );
  }
}

for ( const [
  message,
  count
] of problems ) {
  console.log( `page error ×${ count }: ${ message }` );
}

await browser.close();
