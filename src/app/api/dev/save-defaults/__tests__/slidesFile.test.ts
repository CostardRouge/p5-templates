import {
  withDefaultSlides
} from "../slidesFile";

const deck = [
  {
    id: "a",
    name: "A",
    sketch: {
      count: 3
    }
  },
  {
    id: "b",
    name: "B",
    sketch: {
      count: 9
    }
  }
];

describe(
  "withDefaultSlides",
  () => {
    it(
      "writes the whole deck, in a sketch that had no options.json",
      () => {
        expect( JSON.parse( withDefaultSlides(
          null,
          deck
        ) as string ) ).toEqual( {
          slides: deck
        } );
      }
    );

    it(
      "keeps the file's other settings",
      () => {
        const animation = {
          framerate: 60,
          duration: 6
        };

        expect( JSON.parse( withDefaultSlides(
          JSON.stringify( {
            animation,
            slides: [
              deck[ 0 ]
            ]
          } ),
          deck
        ) as string ) ).toEqual( {
          animation,
          slides: deck
        } );
        expect( JSON.parse( withDefaultSlides(
          JSON.stringify( {
            animation,
            slides: deck
          } ),
          []
        ) as string ) ).toEqual( {
          animation
        } );
      }
    );

    it(
      "touches nothing when the deck is the one stored, or there is none on either side",
      () => {
        expect( withDefaultSlides(
          JSON.stringify( {
            slides: deck
          } ),
          deck
        ) ).toBeUndefined();
        expect( withDefaultSlides(
          null,
          []
        ) ).toBeUndefined();
      }
    );

    it(
      "leaves no empty file behind when the deck is removed",
      () => {
        expect( withDefaultSlides(
          JSON.stringify( {
            slides: deck
          } ),
          []
        ) ).toBeNull();
      }
    );
  }
);
