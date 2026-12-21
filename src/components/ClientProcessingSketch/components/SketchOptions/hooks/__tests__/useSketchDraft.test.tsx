/**
 * @jest-environment jsdom
 */
import {
  act, renderHook
} from "@testing-library/react";
import {
  useForm
} from "react-hook-form";

import {
  keepPiece
} from "@/lib/gallery/keep";
import {
  getGalleryStore
} from "@/lib/gallery/store";
import {
  claimRun, startRun
} from "@/lib/planner/runStore";
import {
  readSketchDraft, readTabDraft, writeSketchDraft, writeTabDraft
} from "@/lib/sketchDraft";
import {
  resumeReactSketchOptionsSync, suspendReactSketchOptionsSync
} from "@/lib/syncSketchOptions";
import type {
  SketchOptionInput
} from "@/types/sketch.types";
import {
  useSketchDraft
} from "../useSketchDraft";

const SKETCH = "p5/voronoi/voronoi-v1-cells";
const NAME = "voronoi-v1-cells";
const PICTURE = "data:image/jpeg;base64,AA";
const edited = ( seed: number ) => ( {
  name: NAME,
  sketch: {
    seed
  }
} );

/** The page: a form on the sketch's defaults, and the hook opened as SketchOptions opens it. */
function mount( handedOver = false ) {
  const onRestored = jest.fn();
  const onOffer = jest.fn();
  const restoreThumbnails = jest.fn();
  const slideFields: Array<{ id: string }> = [
    {
      id: "a"
    }
  ];
  const thumbnails = {
    a: PICTURE
  };
  const page = renderHook( () => {
    const form = useForm<SketchOptionInput>( {
      defaultValues: edited( 0 ) as unknown as SketchOptionInput
    } );
    const draft = useSketchDraft( {
      enabled: true,
      sketch: SKETCH,
      name: NAME,
      form,
      slideFields,
      thumbnails,
      restoreThumbnails,
      apply: ( options ) => {
        form.reset( options as unknown as SketchOptionInput );

        return true;
      },
      onRestored,
      onOffer
    } );

    return {
      form,
      draft
    };
  } );
  const set = ( seed: number ) => act( () => page.result.current.form.setValue(
    "sketch.seed" as never,
    seed as never
  ) );
  const seed = () => page.result.current.form.getValues( "sketch.seed" as never );

  act( () => page.result.current.draft.open( handedOver ) );

  return {
    ...page,
    onRestored,
    onOffer,
    restoreThumbnails,
    set,
    seed
  };
}

const settle = () => act( () => jest.advanceTimersByTimeAsync( 1000 ) );
const draftSeed = () => ( readSketchDraft( SKETCH )?.options.sketch as { seed: number } | undefined )?.seed;

beforeEach( async() => {
  jest.useFakeTimers();
  localStorage.clear();
  sessionStorage.clear();
  await getGalleryStore().clear();
} );

afterEach( () => {
  resumeReactSketchOptionsSync();
  jest.useRealTimers();
} );

describe(
  "useSketchDraft",
  () => {
    it(
      "drafts an edit, not a sketch only looked at, and forgets it once back on the defaults",
      async() => {
        const page = mount();

        await settle();
        expect( readSketchDraft( SKETCH ) ).toBeNull();

        page.set( 3 );
        await settle();
        expect( draftSeed() ).toBe( 3 );
        expect( readTabDraft() ).toEqual( {
          sketch: SKETCH,
          thumbnails: [
            PICTURE
          ]
        } );

        page.set( 0 );
        await settle();
        expect( readSketchDraft( SKETCH ) ).toBeNull();
        expect( readTabDraft() ).toBeNull();
      }
    );

    it(
      "writes the last edit when the page goes away",
      () => {
        const page = mount();

        page.set( 4 );
        expect( readSketchDraft( SKETCH ) ).toBeNull();
        window.dispatchEvent( new Event( "pagehide" ) );
        expect( draftSeed() ).toBe( 4 );
      }
    );

    it(
      "comes back by itself in the tab that showed it, miniatures included",
      () => {
        writeSketchDraft(
          SKETCH,
          edited( 5 )
        );
        writeTabDraft( {
          sketch: SKETCH,
          thumbnails: [
            PICTURE
          ]
        } );

        const page = mount();

        expect( page.seed() ).toBe( 5 );
        expect( page.onRestored ).toHaveBeenCalledTimes( 1 );
        expect( page.onOffer ).not.toHaveBeenCalled();
        expect( page.restoreThumbnails ).toHaveBeenCalledWith( [
          PICTURE
        ] );
      }
    );

    it(
      "is offered, not applied, when the sketch is opened again",
      async() => {
        const first = mount();

        first.set( 6 );
        first.unmount();
        expect( draftSeed() ).toBe( 6 );
        expect( readTabDraft() ).toBeNull();

        const again = mount();

        await settle();
        expect( again.seed() ).toBe( 0 );
        expect( again.onRestored ).not.toHaveBeenCalled();

        const draft = again.onOffer.mock.calls[ 0 ][ 0 ];

        // Even once a new edit has taken its place in the browser.
        again.set( 7 );
        await settle();
        expect( draftSeed() ).toBe( 7 );
        act( () => {
          again.result.current.draft.resume( draft );
        } );
        expect( again.seed() ).toBe( 6 );
        await settle();
        expect( draftSeed() ).toBe( 6 );
      }
    );

    it(
      "is not offered when the gallery holds it",
      async() => {
        writeSketchDraft(
          SKETCH,
          edited( 8 )
        );
        await keepPiece(
          getGalleryStore(),
          {
            engine: "p5",
            category: "voronoi",
            name: NAME,
            options: edited( 8 ),
            origin: "keep",
            thumbnail: null
          }
        );

        const page = mount();

        await settle();
        expect( page.onOffer ).not.toHaveBeenCalled();
      }
    );

    it(
      "gives way to a document another page handed over",
      () => {
        writeSketchDraft(
          SKETCH,
          edited( 9 )
        );
        writeTabDraft( {
          sketch: SKETCH,
          thumbnails: []
        } );

        const page = mount( true );

        expect( page.seed() ).toBe( 0 );
        expect( page.onRestored ).not.toHaveBeenCalled();
      }
    );

    it(
      "leaves a Plan's render alone: nothing restored, nothing drafted",
      async() => {
        writeSketchDraft(
          SKETCH,
          edited( 10 )
        );
        writeTabDraft( {
          sketch: SKETCH,
          thumbnails: []
        } );
        claimRun( startRun(
          [
            "2027-01-01T10:00:00.000Z"
          ],
          "/gallery"
        ).id );

        const page = mount();

        await settle();
        expect( page.seed() ).toBe( 0 );
        page.set( 11 );
        await settle();
        expect( draftSeed() ).toBe( 10 );
      }
    );

    it(
      "does not draft the size an export has put in the form",
      async() => {
        const page = mount();

        suspendReactSketchOptionsSync();
        page.set( 12 );
        await settle();
        expect( readSketchDraft( SKETCH ) ).toBeNull();
      }
    );
  }
);
