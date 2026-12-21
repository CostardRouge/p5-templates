/**
 * @jest-environment jsdom
 */
import {
  act, renderHook
} from "@testing-library/react";

import {
  keepPiece
} from "@/lib/gallery/keep";
import {
  getGalleryStore
} from "@/lib/gallery/store";
import {
  useGalleryPiece
} from "../useGalleryPiece";

// jsdom has no IndexedDB: the store is the in-memory one, shared by the page.
const store = getGalleryStore();
const SKETCH = "p5/voronoi/voronoi-v1-cells";
const url = ( text: string ) => `data:image/jpeg;base64,${ btoa( text ) }`;

function twoSlides( seed: number ) {
  return {
    name: "voronoi-v1-cells",
    sketch: {
      seed
    },
    slides: [
      {
        name: "A"
      },
      {
        name: "B"
      }
    ]
  };
}

function keep( options: unknown ) {
  return keepPiece(
    store,
    {
      engine: "p5",
      category: "voronoi",
      name: "voronoi-v1-cells",
      options,
      origin: "keep",
      thumbnail: null
    }
  );
}

function mount( initial: { document: unknown;
  thumbnails: Record<string, string> } ) {
  const restoreThumbnails = jest.fn();
  const slideFields = [
    {
      id: "a"
    },
    {
      id: "b"
    }
  ];

  return {
    restoreThumbnails,
    ...renderHook(
      ( {
        document, thumbnails
      } ) => useGalleryPiece( {
        enabled: true,
        sketch: SKETCH,
        name: "voronoi-v1-cells",
        getDocument: () => document,
        slideFields,
        thumbnails,
        restoreThumbnails
      } ),
      {
        initialProps: initial
      }
    )
  };
}

/** Past the write delay, and the store's own promises. */
const settle = () => act( () => jest.advanceTimersByTimeAsync( 1000 ) );

const miniatures = async( id: string ) => ( await store.get( id ) )?.slideThumbnails?.map( ( blob ) => blob?.size ?? null );

beforeEach( async() => {
  jest.useFakeTimers();
  await store.clear();
} );

afterEach( () => {
  jest.useRealTimers();
} );

describe(
  "useGalleryPiece",
  () => {
    it(
      "stores the miniatures in the piece once kept, then follows them, until the document is edited",
      async() => {
        const document = twoSlides( 1 );
        const {
          rerender
        } = mount( {
          document,
          thumbnails: {
            a: url( "1" )
          }
        } );

        await settle();

        const {
          entry
        } = await keep( document );

        await settle();
        expect( await miniatures( entry.id ) ).toEqual( [
          1,
          null
        ] );

        rerender( {
          document,
          thumbnails: {
            a: url( "1" ),
            b: url( "22" )
          }
        } );
        await settle();
        expect( await miniatures( entry.id ) ).toEqual( [
          1,
          2
        ] );

        rerender( {
          document: twoSlides( 2 ),
          thumbnails: {
            a: url( "333" ),
            b: url( "333" )
          }
        } );
        await settle();
        expect( await miniatures( entry.id ) ).toEqual( [
          1,
          2
        ] );
      }
    );

    it(
      "gives a reopened piece its miniatures back and goes on storing them, though the form added defaults",
      async() => {
        const handedOver = twoSlides( 1 );
        const {
          entry
        } = await keep( handedOver );

        await store.setSlideThumbnails(
          entry.id,
          [
            null,
            new Blob( [
              "22"
            ] )
          ]
        );

        const inForm = {
          ...handedOver,
          added: "by the parse"
        };
        const {
          result, rerender, restoreThumbnails
        } = mount( {
          document: inForm,
          thumbnails: {}
        } );

        jest.useRealTimers();
        act( () => result.current.adopt( handedOver ) );
        await act( () => new Promise( ( resolve ) => setTimeout(
          resolve,
          50
        ) ) );
        expect( restoreThumbnails ).toHaveBeenCalledWith( [
          null,
          expect.stringContaining( "base64," )
        ] );

        jest.useFakeTimers();
        rerender( {
          document: inForm,
          thumbnails: {
            a: url( "4444" )
          }
        } );
        await settle();
        expect( await miniatures( entry.id ) ).toEqual( [
          4,
          2
        ] );
      }
    );

    it(
      "writes what was due when the page is left",
      async() => {
        const document = twoSlides( 1 );
        const {
          entry
        } = await keep( document );
        const {
          unmount
        } = mount( {
          document,
          thumbnails: {
            b: url( "1" )
          }
        } );

        unmount();
        await act( () => jest.advanceTimersByTimeAsync( 0 ) );
        expect( await miniatures( entry.id ) ).toEqual( [
          null,
          1
        ] );
      }
    );
  }
);
