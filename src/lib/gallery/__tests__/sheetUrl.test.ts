import {
  galleryPlaceQuery, readGalleryPlace, type GalleryPlace
} from "../sheetUrl";

const read = ( query: string ) => readGalleryPlace( new URLSearchParams( query ) );

const EMPTY: GalleryPlace = {
  sheet: null,
  month: null,
  week: 0
};

describe(
  "the gallery's address",
  () => {
    it.each<[ string, GalleryPlace ]>( [
      [
        "the gallery as it opens",
        EMPTY
      ],
      [
        "a sketch's sheet over another month",
        {
          sheet: {
            kind: "sketch",
            sketchKey: "p5/iridescent-v6-peaks-knot",
            pieceId: "a1-b2",
            sendKey: "x|y&z"
          },
          month: {
            y: 2026,
            mo: 9
          },
          week: 0
        }
      ],
      [
        "a day's sheet, three weeks back",
        {
          sheet: {
            kind: "day",
            day: "2026-12-22"
          },
          month: null,
          week: -3
        }
      ]
    ] )(
      "reads back %s",
      (
        _, place
      ) => {
        expect( read( galleryPlaceQuery( place ) ) ).toEqual( place );
      }
    );

    it(
      "says nothing for the gallery as it opens",
      () => {
        expect( galleryPlaceQuery( EMPTY ) ).toBe( "" );
      }
    );

    it(
      "leaves out what is not one of its values",
      () => {
        expect( read( "sketch=../../etc&day=2026-13-40&month=soon&week=1e9" ) ).toEqual( EMPTY );
      }
    );

    it(
      "closes the sheet and keeps parameters that are not its own",
      () => {
        expect( galleryPlaceQuery(
          EMPTY,
          new URLSearchParams( "sketch=p5/a&piece=1&utm_source=x" )
        ) ).toBe( "?utm_source=x" );
      }
    );
  }
);
