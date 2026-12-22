import {
  pieceFacts
} from "../facts";

const piece = ( options: Record<string, unknown> ) => ( {
  options,
  width: 1080,
  height: 1350
} );

describe(
  "pieceFacts",
  () => {
    it(
      "says the canvas, the slides and the loop",
      () => {
        expect( pieceFacts( piece( {
          slides: [
            {},
            {},
            {}
          ],
          animation: {
            duration: 12.04,
            framerate: 60
          }
        } ) ) ).toEqual( [
          "1080 × 1350",
          "3 slides",
          "12 s",
          "60 fps"
        ] );
      }
    );

    it(
      "leaves out what the document does not say",
      () => {
        expect( pieceFacts( piece( {
          slides: [
            {}
          ],
          animation: {
            duration: "long"
          }
        } ) ) ).toEqual( [
          "1080 × 1350"
        ] );
      }
    );
  }
);
