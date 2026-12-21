/**
 * @jest-environment jsdom
 */
import {
  type AnimationBridge, registerAnimationBridge, unregisterAnimationBridge
} from "@/lib/animationBridge";
import {
  ensureSlideFrame, isSlideFramePending, settleSlideFrame, showSlide
} from "@/lib/slideFrame";

/** A sketch on the page: `draw` is one frame of its loop. */
function mount( repaintsOnSwitch: boolean ) {
  document.body.innerHTML = "<div class=\"sketch-canvas-container\"><canvas data-slide=\"0\"></canvas></div>";

  const canvas = document.querySelector( "canvas" )!;
  const subscribers = new Set<( progression: number ) => void>();
  let index = 0;
  const draw = () => {
    canvas.dataset.slide = String( index );
    subscribers.forEach( ( cb ) => cb( 0 ) );
  };

  window.setSlide = jest.fn( ( next: number ) => {
    index = next;
    if ( repaintsOnSwitch ) {
      canvas.dataset.slide = String( next );
    }
  } );
  registerAnimationBridge( {
    subscribe: ( cb: ( progression: number ) => void ) => {
      subscribers.add( cb );

      return () => subscribers.delete( cb );
    }
  } as unknown as AnimationBridge );

  return {
    canvas,
    draw,
    subscribers
  };
}

afterEach( () => {
  settleSlideFrame();
  unregisterAnimationBridge();
  document.body.innerHTML = "";
  delete ( window as { setSlide?: unknown } ).setSlide;
} );

describe(
  "slide frame",
  () => {
    it(
      "keeps a paused slide pending until the engine draws",
      () => {
        const {
          canvas, draw, subscribers
        } = mount( false );

        showSlide(
          1,
          true
        );

        expect( window.setSlide ).toHaveBeenCalledWith( 1 );
        expect( isSlideFramePending() ).toBe( true );
        // The old stamp named a slide the canvas no longer shows.
        expect( canvas.dataset.slide ).toBeUndefined();

        draw();
        expect( isSlideFramePending() ).toBe( false );
        expect( subscribers.size ).toBe( 0 );
      }
    );

    it(
      "is not pending while playing, nor for an engine that repaints on the switch",
      () => {
        mount( false );
        showSlide(
          1,
          false
        );
        expect( isSlideFramePending() ).toBe( false );

        mount( true );
        showSlide(
          1,
          true
        );
        expect( isSlideFramePending() ).toBe( false );
      }
    );

    it(
      "waits once whatever the number of switches",
      () => {
        const {
          subscribers
        } = mount( false );

        showSlide(
          1,
          true
        );
        showSlide(
          2,
          true
        );
        expect( subscribers.size ).toBe( 1 );

        showSlide(
          0,
          false
        );
        expect( subscribers.size ).toBe( 0 );
        expect( isSlideFramePending() ).toBe( false );
      }
    );

    it(
      "draws the pending slide before it is read, and nothing otherwise",
      async() => {
        const {
          draw
        } = mount( false );
        // p5 finishes a frame a microtask after `redraw()` returns.
        const redraw = jest.fn( () => void Promise.resolve().then( draw ) );

        await ensureSlideFrame( {
          redraw
        } );
        expect( redraw ).not.toHaveBeenCalled();

        showSlide(
          1,
          true
        );
        await ensureSlideFrame( {
          redraw
        } );
        expect( redraw ).toHaveBeenCalledTimes( 1 );
        expect( isSlideFramePending() ).toBe( false );
      }
    );
  }
);
