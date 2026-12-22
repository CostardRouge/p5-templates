import {
  mapPooled
} from "../sync";

describe(
  "mapPooled",
  () => {
    it(
      "runs a few at a time and answers in the items' order",
      async() => {
        let running = 0;
        let most = 0;
        const answers = await mapPooled(
          [
            5,
            1,
            4,
            2,
            3
          ],
          2,
          async( ms ) => {
            running += 1;
            most = Math.max(
              most,
              running
            );
            await new Promise( ( resolve ) => setTimeout(
              resolve,
              ms
            ) );
            running -= 1;

            return ms * 10;
          }
        );

        expect( answers ).toEqual( [
          50,
          10,
          40,
          20,
          30
        ] );
        expect( most ).toBe( 2 );
      }
    );

    it(
      "fails when one item fails",
      async() => {
        await expect( mapPooled(
          [
            1,
            2
          ],
          2,
          async( n ) => {
            if ( n === 2 ) {
              throw new Error( "no answer" );
            }

            return n;
          }
        ) ).rejects.toThrow( "no answer" );
      }
    );
  }
);
