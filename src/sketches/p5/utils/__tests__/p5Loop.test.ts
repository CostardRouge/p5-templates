/**
 * The live loop leaves the page room to work after a slow frame, and never
 * runs two chains of frames at once while it waits.
 */
import {
  installLoop
} from "../p5Loop.js";
import {
  pauseLoop, resumeLoop
} from "../loopControl.js";

type Task = () => void;

let clock = 0;
let frames: Map<number, ( now: number ) => void>;
let background: Task[];
const saved: Record<string, unknown> = {};
const globals = globalThis as any;

function createSketch( drawMs: number ): any {
  class P5 {
    _loop = true;
    _targetFrameRate = 60;
    _lastTargetFrameTime = -100;
    _lastRealFrameTime = -100;
    _requestAnimId = 0;
    drawn = 0;

    isLooping() {
      return this._loop;
    }

    noLoop() {
      this._loop = false;
    }

    loop() {
      this._loop = true;
      ( this as any )._draw();
    }

    redraw() {
      this.drawn += 1;
      clock += drawMs;
    }
  }

  installLoop( P5 );

  return new P5();
}

function runBackground() {
  background.splice( 0 ).forEach( ( task ) => task() );
}

function runFrame() {
  const due = [
    ...frames.values()
  ];

  frames.clear();
  clock += 17;
  due.forEach( ( frame ) => frame( clock ) );
}

beforeEach( () => {
  let handle = 0;

  jest.useFakeTimers();
  clock = 1000;
  frames = new Map();
  background = [];

  for ( const name of [
    "requestAnimationFrame",
    "cancelAnimationFrame",
    "scheduler"
  ] ) {
    saved[ name ] = globals[ name ];
  }

  globals.requestAnimationFrame = ( callback: ( now: number ) => void ) => {
    frames.set(
      ++handle,
      callback
    );

    return handle;
  };
  globals.cancelAnimationFrame = ( id: number ) => frames.delete( id );
  globals.scheduler = {
    postTask: ( task: Task ) => background.push( task )
  };
  jest.spyOn(
    performance,
    "now"
  ).mockImplementation( () => clock );
} );

afterEach( () => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  Object.assign(
    globals,
    saved
  );
} );

describe(
  "p5Loop",
  () => {
    it(
      "asks for the next frame at once after a quick one",
      () => {
        const p = createSketch( 3 );

        p._draw();

        expect( frames.size ).toBe( 1 );
        expect( background ).toHaveLength( 0 );
      }
    );

    it(
      "lets the page work before the next frame after a slow one",
      () => {
        const p = createSketch( 40 );

        p._draw();
        expect( frames.size ).toBe( 0 );

        runBackground();
        expect( frames.size ).toBe( 1 );

        runFrame();
        expect( p.drawn ).toBe( 2 );
      }
    );

    it(
      "makes room again only a quarter of a second later",
      () => {
        const p = createSketch( 40 );

        p._draw();
        runBackground();

        // 17 + 40 ms a frame: the fifth ends 285 ms after the first.
        for ( let index = 0; index < 4; index++ ) {
          runFrame();
          expect( frames.size ).toBe( 1 );
        }

        runFrame();
        expect( frames.size ).toBe( 0 );
        expect( background ).toHaveLength( 1 );
      }
    );

    it(
      "does not wait for ever for a page that is never done",
      () => {
        const p = createSketch( 40 );

        p._draw();
        jest.advanceTimersByTime( 100 );
        expect( frames.size ).toBe( 1 );

        // The task that comes late does not ask for a second frame.
        runBackground();
        expect( frames.size ).toBe( 1 );
      }
    );

    it(
      "leaves a pause where the browser cannot order tasks",
      () => {
        delete globals.scheduler;

        const p = createSketch( 40 );

        p._draw();
        expect( frames.size ).toBe( 0 );

        jest.advanceTimersByTime( 16 );
        expect( frames.size ).toBe( 1 );
      }
    );

    it(
      "draws nothing more once paused while it waits",
      () => {
        const p = createSketch( 40 );

        p._draw();
        pauseLoop( p );
        runBackground();

        expect( frames.size ).toBe( 0 );
      }
    );

    it(
      "keeps one chain when paused and resumed while it waits",
      () => {
        const p = createSketch( 40 );

        p._draw();
        pauseLoop( p );
        resumeLoop( p );
        runBackground();

        expect( frames.size ).toBe( 1 );
      }
    );
  }
);
