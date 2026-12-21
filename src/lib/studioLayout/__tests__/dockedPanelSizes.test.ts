import {
  clampPanel,
  DEFAULT_DOCKED_PANEL_SIZES,
  DOCKED_PANEL_LIMITS,
  DOCKED_VERTICAL_CHROME,
  filmstripThumbnailHeight,
  fitDockedPanelSizes,
  MIN_VIEWPORT_HEIGHT,
  MIN_VIEWPORT_WIDTH,
  parseDockedPanelSizes
} from "../dockedPanelSizes";

describe(
  "dockedPanelSizes",
  () => {
    it(
      "keeps today's fixed sizes as the defaults",
      () => {
        expect( DEFAULT_DOCKED_PANEL_SIZES ).toEqual( {
          left: 320,
          right: 288,
          filmstrip: 128
        } );
        expect( filmstripThumbnailHeight( DEFAULT_DOCKED_PANEL_SIZES.filmstrip ) ).toBe( 112 );
      }
    );

    it(
      "clamps a size to its panel's bounds and rounds it",
      () => {
        expect( clampPanel(
          "left",
          10
        ) ).toBe( DOCKED_PANEL_LIMITS.left[ 0 ] );
        expect( clampPanel(
          "right",
          5000
        ) ).toBe( DOCKED_PANEL_LIMITS.right[ 1 ] );
        expect( clampPanel(
          "filmstrip",
          150.6
        ) ).toBe( 151 );
        expect( clampPanel(
          "left",
          Number.NaN
        ) ).toBe( 320 );
      }
    );

    it(
      "never lets a filmstrip tile get too narrow for its toolbar",
      () => {
        // Two 28px buttons need ~62px of width; a 0.8 portrait tile is
        // height × 0.8 wide.
        const smallest = filmstripThumbnailHeight( DOCKED_PANEL_LIMITS.filmstrip[ 0 ] );

        expect( smallest * 0.8 ).toBeGreaterThanOrEqual( 62 );
      }
    );

    it(
      "reads a stored value field by field",
      () => {
        expect( parseDockedPanelSizes( null ) ).toEqual( DEFAULT_DOCKED_PANEL_SIZES );
        expect( parseDockedPanelSizes( "wide" ) ).toEqual( DEFAULT_DOCKED_PANEL_SIZES );
        expect( parseDockedPanelSizes( {
          left: 400,
          right: "wide",
          filmstrip: 9999
        } ) ).toEqual( {
          left: 400,
          right: 288,
          filmstrip: DOCKED_PANEL_LIMITS.filmstrip[ 1 ]
        } );
      }
    );

    it(
      "leaves sizes alone in a window big enough for them",
      () => {
        const sizes = {
          left: 480,
          right: 400,
          filmstrip: 200
        };

        expect( fitDockedPanelSizes(
          sizes,
          1920,
          1080
        ) ).toEqual( sizes );
      }
    );

    it(
      "shrinks both rails in proportion when the window is too narrow",
      () => {
        const fitted = fitDockedPanelSizes(
          {
            left: 600,
            right: 400,
            filmstrip: 128
          },
          1200,
          900
        );

        expect( fitted.left + fitted.right ).toBeLessThanOrEqual( 1200 - MIN_VIEWPORT_WIDTH );
        expect( fitted.left / fitted.right ).toBeCloseTo(
          1.5,
          1
        );
      }
    );

    it(
      "never takes a rail under its floor, however small the window",
      () => {
        const fitted = fitDockedPanelSizes(
          {
            left: 640,
            right: 560,
            filmstrip: 128
          },
          800,
          600
        );

        expect( fitted.left ).toBe( DOCKED_PANEL_LIMITS.left[ 0 ] );
        expect( fitted.right ).toBe( DOCKED_PANEL_LIMITS.right[ 0 ] );
      }
    );

    it(
      "lowers the filmstrip so the canvas keeps its minimum height",
      () => {
        const height = 600;
        const fitted = fitDockedPanelSizes(
          {
            left: 320,
            right: 288,
            filmstrip: 320
          },
          1440,
          height
        );

        expect( fitted.filmstrip ).toBe( height - DOCKED_VERTICAL_CHROME - MIN_VIEWPORT_HEIGHT );
      }
    );
  }
);
