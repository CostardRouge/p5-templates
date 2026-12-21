import {
  entry
} from "@/lib/gallery/__tests__/store.test";

import {
  pieceBody, pieceFrom, pieceHash
} from "../sync";

const mockFiles = new Map<string, Blob>();

jest.mock(
  "../client",
  () => ( {
    StockageError: class extends Error {},
    sha256Hex: async( blob: Blob ) => `sha-${ await blob.text() }`,
    putFile: async(
      id: string, blob: Blob
    ) => {
      mockFiles.set(
        id,
        blob
      );
    },
    getFile: async( id: string ) => mockFiles.get( id ) ?? null
  } )
);

const jpeg = ( text: string ) => new Blob(
  [
    text
  ],
  {
    type: "image/jpeg"
  }
);

describe(
  "a piece in the store",
  () => {
    it(
      "hashes the same whatever its pictures, but not when a slide gains its first",
      () => {
        const bare = entry( {
          id: "a"
        } );
        const one = pieceHash( {
          ...bare,
          slideThumbnails: [
            jpeg( "1" ),
            null
          ]
        } );

        expect( pieceHash( {
          ...bare,
          thumbnail: jpeg( "cover" ),
          slideThumbnails: [
            null,
            null
          ]
        } ) ).toBe( pieceHash( bare ) );
        expect( one ).not.toBe( pieceHash( bare ) );
        expect( pieceHash( {
          ...bare,
          slideThumbnails: [
            jpeg( "newer" ),
            null
          ]
        } ) ).toBe( one );
      }
    );

    it(
      "travels with its slides' miniatures and comes back the same piece",
      async() => {
        const piece = entry( {
          id: "a",
          thumbnail: jpeg( "cover" ),
          slideThumbnails: [
            jpeg( "1" ),
            null,
            jpeg( "3" )
          ]
        } );
        const body = await pieceBody(
          piece,
          new Set()
        );

        expect( body.doc.slideThumbnails ).toEqual( [
          {
            id: "sha-1",
            type: "image/jpeg"
          },
          null,
          {
            id: "sha-3",
            type: "image/jpeg"
          }
        ] );

        const back = await pieceFrom( body.doc );

        expect( await Promise.all( back.slideThumbnails!.map( ( blob ) => blob?.text() ) ) ).toEqual( [
          "1",
          undefined,
          "3"
        ] );
        expect( await back.thumbnail?.text() ).toBe( "cover" );
        expect( pieceHash( back ) ).toBe( pieceHash( piece ) );
      }
    );

    it(
      "leaves a piece without miniatures as it always was",
      async() => {
        const body = await pieceBody(
          entry( {
            id: "a"
          } ),
          new Set()
        );

        expect( body.doc ).not.toHaveProperty( "slideThumbnails" );
        expect( await pieceFrom( body.doc ) ).not.toHaveProperty( "slideThumbnails" );
      }
    );
  }
);
