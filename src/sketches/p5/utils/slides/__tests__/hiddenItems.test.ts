/**
 * @jest-environment jsdom
 *
 * slides.render() is the one place that hides a layer, whatever its type: a
 * renderer is never asked to draw an item switched off, and the items around
 * it keep their own index (the address the drag layer and the bounds use).
 */

const drawSlideText = jest.fn();
const drawSlideBackground = jest.fn();

jest.mock(
  "../common/drawSlideText.js",
  () => ( {
    __esModule: true,
    default: ( item: unknown ) => drawSlideText( item )
  } )
);
jest.mock(
  "../common/drawSlideBackground.js",
  () => ( {
    __esModule: true,
    default: ( item: unknown ) => drawSlideBackground( item )
  } )
);

/* eslint-disable @typescript-eslint/no-require-imports */
const slides = require( "@/p5/utils/slides/index.js" ).default;
const registry = require( "@/p5/utils/slides/common/itemBoundsRegistry.js" );
/* eslint-enable @typescript-eslint/no-require-imports */

describe(
  "slides.render — hidden items",
  () => {
    beforeEach( () => {
      drawSlideText.mockReset();
      drawSlideBackground.mockReset();
      registry.clearItemBounds();
    } );

    it(
      "skips an item switched off and draws the others at their own index",
      () => {
        drawSlideText.mockImplementation( () => registry.reportItemBounds(
          1,
          2,
          3,
          4
        ) );

        slides.render( {
          content: [
            {
              type: "background",
              enabled: false
            },
            {
              type: "text",
              content: "hidden",
              enabled: false
            },
            {
              type: "text",
              content: "shown",
              enabled: true
            },
            {
              type: "text",
              content: "saved before the field"
            }
          ]
        } );

        expect( drawSlideBackground ).not.toHaveBeenCalled();
        expect( drawSlideText.mock.calls.map( ( [
          item
        ] ) => item.content ) ).toEqual( [
          "shown",
          "saved before the field"
        ] );
        expect( [
          0,
          1,
          2,
          3
        ].map( ( index ) => registry.getItemBounds(
          "global",
          index
        ) !== null ) ).toEqual( [
          false,
          false,
          true,
          true
        ] );
      }
    );
  }
);

// A module of its own: another test declares the same names at the top level.
export {};
