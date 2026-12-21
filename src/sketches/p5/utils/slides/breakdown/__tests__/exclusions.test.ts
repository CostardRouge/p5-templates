import {
  animatablePathsOf, leaveOut, leftOut, putBack
} from "../exclusions.js";

const ALL = [
  "body.enabled",
  "body.scale",
  "grid.cell.size",
  "grid.cell.gap",
  "size",
  "seed"
];

const stillOut = ( keys: string[] ) => ALL.filter( ( path ) => leftOut(
  [
    path
  ],
  keys
) === "all" );

describe(
  "breakdown exclusions",
  () => {
    it(
      "leaves a parameter out once, and a group in one entry",
      () => {
        expect( leaveOut(
          undefined,
          "body.scale"
        ) ).toEqual( [
          "body.scale"
        ] );
        expect( leaveOut(
          [
            "body"
          ],
          "body.scale"
        ) ).toEqual( [
          "body"
        ] );
        expect( leaveOut(
          [
            "seed",
            "body.scale"
          ],
          "body"
        ) ).toEqual( [
          "seed",
          "body"
        ] );
      }
    );

    it(
      "puts one parameter back without its neighbours",
      () => {
        expect( putBack(
          [
            "body",
            "seed"
          ],
          [
            "body.scale"
          ],
          ALL
        ) ).toEqual( [
          "seed",
          "body.enabled"
        ] );
      }
    );

    it(
      "spells out what a bare leaf name of an older piece also covered",
      () => {
        const next = putBack(
          [
            "size"
          ],
          [
            "size"
          ],
          ALL
        );

        expect( next ).toEqual( [
          "grid.cell.size"
        ] );
        expect( stillOut( next ) ).toEqual( [
          "grid.cell.size"
        ] );
      }
    );

    it(
      "puts a whole group back, whatever left it out",
      () => {
        expect( putBack(
          [
            "body.scale",
            "body.enabled",
            "grid.cell"
          ],
          [
            "body.enabled",
            "body.scale"
          ],
          ALL
        ) ).toEqual( [
          "grid.cell"
        ] );
      }
    );

    it(
      "says when a group is only partly out",
      () => {
        const body = [
          "body.enabled",
          "body.scale"
        ];

        expect( leftOut(
          body,
          []
        ) ).toBe( "none" );
        expect( leftOut(
          body,
          [
            "body.scale"
          ]
        ) ).toBe( "some" );
        expect( leftOut(
          body,
          [
            "body"
          ]
        ) ).toBe( "all" );
      }
    );

    it(
      "knows the parameters a control stands for",
      () => {
        expect( animatablePathsOf(
          "body.scale",
          2
        ) ).toEqual( [
          "body.scale"
        ] );
        expect( animatablePathsOf(
          "position",
          {
            x: 0,
            y: 1
          }
        ) ).toEqual( [
          "position.x",
          "position.y"
        ] );
        expect( animatablePathsOf(
          "color",
          [
            1,
            2,
            3
          ]
        ) ).toEqual( [
          "color"
        ] );
        expect( animatablePathsOf(
          "images",
          [
            "a.png"
          ]
        ) ).toEqual( [] );
        expect( animatablePathsOf(
          "interaction.smoothing",
          0.5
        ) ).toEqual( [] );
      }
    );
  }
);
