import {
  contentItemPathOf, recallBranch, rememberBranch
} from "../branchMemory";

const PATH = "content.0.sound.repeat";

describe(
  "branchMemory",
  () => {
    it(
      "gives a branch back as it was left, detached from the form's own object",
      () => {
        const form = {};
        const burst = {
          type: "burst",
          times: 9
        };

        rememberBranch(
          form,
          PATH,
          "breakdown",
          "burst",
          burst
        );
        burst.times = 3;

        expect( recallBranch(
          form,
          PATH,
          "breakdown",
          "burst"
        ) ).toEqual( {
          type: "burst",
          times: 9
        } );
      }
    );

    it(
      "knows nothing of another form, another branch or another kind of item",
      () => {
        const form = {};

        rememberBranch(
          form,
          PATH,
          "breakdown",
          "burst",
          {
            type: "burst"
          }
        );

        expect( recallBranch(
          {},
          PATH,
          "breakdown",
          "burst"
        ) ).toBeUndefined();
        expect( recallBranch(
          form,
          PATH,
          "breakdown",
          "once"
        ) ).toBeUndefined();
        expect( recallBranch(
          form,
          PATH,
          "specs",
          "burst"
        ) ).toBeUndefined();
      }
    );

    it(
      "finds the content item a field lives in, shared or owned by a slide",
      () => {
        expect( contentItemPathOf( PATH ) ).toBe( "content.0" );
        expect( contentItemPathOf( "slides.2.content.4.sound.repeat" ) ).toBe( "slides.2.content.4" );
        expect( contentItemPathOf( "sketch.grid.layout" ) ).toBeNull();
      }
    );
  }
);
