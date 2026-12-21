/**
 * @jest-environment jsdom
 */
import {
  clearTabDraft, DRAFT_CAP, DRAFT_MAX_CHARS, readSketchDraft, readTabDraft, removeSketchDraft, writeSketchDraft, writeTabDraft
} from "../sketchDraft";

beforeEach( () => {
  localStorage.clear();
  sessionStorage.clear();
} );

afterEach( () => {
  jest.restoreAllMocks();
} );

describe(
  "a sketch's draft",
  () => {
    it(
      "is read back, one per sketch, until removed",
      () => {
        writeSketchDraft(
          "p5/a",
          {
            n: 1
          },
          10
        );
        writeSketchDraft(
          "p5/a",
          {
            n: 2
          },
          20
        );
        expect( readSketchDraft( "p5/a" ) ).toEqual( {
          at: 20,
          options: {
            n: 2
          }
        } );
        expect( readSketchDraft( "p5/b" ) ).toBeNull();

        removeSketchDraft( "p5/a" );
        expect( readSketchDraft( "p5/a" ) ).toBeNull();
      }
    );

    it(
      "drops the oldest past the cap, and touches no other key",
      () => {
        localStorage.setItem(
          "sketchbook.plan.v1",
          "{}"
        );
        for ( let i = 0; i <= DRAFT_CAP; i++ ) {
          writeSketchDraft(
            `p5/${ i }`,
            {},
            100 + i
          );
        }
        expect( readSketchDraft( "p5/0" ) ).toBeNull();
        expect( readSketchDraft( "p5/1" ) ).not.toBeNull();
        expect( localStorage.length ).toBe( DRAFT_CAP + 1 );
        expect( localStorage.getItem( "sketchbook.plan.v1" ) ).toBe( "{}" );
      }
    );

    it(
      "refuses a document too big, and reads anything else than a draft as none",
      () => {
        expect( writeSketchDraft(
          "p5/a",
          {
            text: "x".repeat( DRAFT_MAX_CHARS )
          }
        ) ).toBe( false );
        for ( const raw of [
          "not json",
          "null",
          "{\"at\":1,\"options\":[]}",
          "{\"options\":{}}"
        ] ) {
          localStorage.setItem(
            "sketchbook.draft.v1:p5/a",
            raw
          );
          expect( readSketchDraft( "p5/a" ) ).toBeNull();
        }
      }
    );
  }
);

describe(
  "what this tab was showing",
  () => {
    it(
      "keeps the miniatures by position, and only pictures",
      () => {
        writeTabDraft( {
          sketch: "p5/a",
          thumbnails: [
            "data:image/jpeg;base64,AA",
            null,
            "https://elsewhere.example/x.png"
          ]
        } );
        expect( readTabDraft() ).toEqual( {
          sketch: "p5/a",
          thumbnails: [
            "data:image/jpeg;base64,AA",
            null,
            null
          ]
        } );
        clearTabDraft();
        expect( readTabDraft() ).toBeNull();
      }
    );

    it(
      "keeps the mark when there is no room for the miniatures",
      () => {
        const real = Storage.prototype.setItem;

        jest.spyOn(
          Storage.prototype,
          "setItem"
        ).mockImplementation( function(
          this: Storage, key: string, value: string
        ) {
          if ( value.length > 100 ) {
            throw new DOMException( "full" );
          }
          real.call(
            this,
            key,
            value
          );
        } );
        writeTabDraft( {
          sketch: "p5/a",
          thumbnails: [
            `data:image/jpeg;base64,${ "A".repeat( 200 ) }`
          ]
        } );
        expect( readTabDraft() ).toEqual( {
          sketch: "p5/a",
          thumbnails: []
        } );
      }
    );
  }
);
