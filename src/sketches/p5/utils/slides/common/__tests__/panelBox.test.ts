import {
  cornerPadding, panelBox
} from "../panelBox.js";

const TEXT = {
  x: 100,
  y: 50,
  w: 400,
  h: 120,
  padX: 14
};

// Distance from the content's corner to the panel's outline, measured along
// the corner arc: what is left between the text and the middle of the stroke.
function cornerClearance(
  content: typeof TEXT, panel: { x: number;
    y: number;
    w: number;
    h: number }, radius: number
): number {
  const r = Math.min(
    radius,
    panel.w / 2,
    panel.h / 2
  );
  const dx = Math.max(
    0,
    panel.x + r - content.x
  );
  const dy = Math.max(
    0,
    panel.y + r - content.y
  );

  if ( dx === 0 || dy === 0 ) {
    return Math.min(
      content.x - panel.x,
      content.y - panel.y
    );
  }

  return r - Math.hypot(
    dx,
    dy
  );
}

describe(
  "panelBox",
  () => {
    it(
      "is the panel as it always was with no radius and no asked padding",
      () => {
        expect( panelBox( TEXT ) ).toEqual( {
          x: 86,
          y: 36,
          w: 428,
          h: 148
        } );
        expect( panelBox( {
          ...TEXT,
          padX: 4,
          padY: 3
        } ) ).toEqual( {
          x: 96,
          y: 47,
          w: 408,
          h: 126
        } );
      }
    );

    it(
      "adds the asked padding on every side, and never takes any away",
      () => {
        expect( panelBox( {
          ...TEXT,
          padding: 20
        } ) ).toEqual( {
          x: 66,
          y: 16,
          w: 468,
          h: 188
        } );
        expect( panelBox( {
          ...TEXT,
          padding: -50
        } ) ).toEqual( panelBox( TEXT ) );
      }
    );

    it(
      "keeps the outline off the text at every radius, on a tall block and on a single line",
      () => {
        for ( const content of [
          TEXT,
          {
            ...TEXT,
            h: 12,
            padX: 5
          },
          {
            ...TEXT,
            w: 30,
            h: 900
          }
        ] ) {
          for ( let radius = 0; radius <= 200; radius++ ) {
            const panel = panelBox( {
              ...content,
              radius
            } );

            expect( cornerClearance(
              content,
              panel,
              radius
            ) ).toBeGreaterThanOrEqual( content.padX - 1e-6 );
          }
        }
      }
    );

    it(
      "never grows past what a pill needs",
      () => {
        const once = cornerPadding(
          60,
          400,
          20,
          6
        );

        expect( cornerPadding(
          200,
          400,
          20,
          6
        ) ).toBe( once );
      }
    );
  }
);
