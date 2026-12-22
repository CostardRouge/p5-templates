/**
 * @jest-environment jsdom
 */

import React from "react";
import {
  fireEvent, render, screen
} from "@testing-library/react";
import {
  readFileSync
} from "node:fs";
import {
  join
} from "node:path";

import SesameButton from "../SesameButton";

/**
 * « Sign in with Sésame » is copied from Sésame's reference (/brand on Sésame,
 * src/lib/signin-button.ts there): these hold the copy to it, so a local
 * "improvement" fails here instead of drifting from the other apps.
 */

describe(
  "the Sésame button",
  () => {
    it(
      "draws the reference's plate, arch with its vermilion dot, and words",
      () => {
        const {
          container
        } = render( <SesameButton href="/x" size="lg" wide /> );
        const link = container.querySelector( "a" );

        expect( link?.getAttribute( "class" ) ).toBe( "sesame-button lg wide" );
        expect( link?.getAttribute( "href" ) ).toBe( "/x" );
        expect( container.querySelector( "svg.sesame-arch" )?.getAttribute( "viewBox" ) ).toBe( "14 14 36 36" );
        expect( container.querySelector( "circle" )?.getAttribute( "fill" ) ).toBe( "#d9442a" );
        expect( container.querySelector( "path" )?.getAttribute( "stroke" ) ).toBe( "currentColor" );
        expect( screen.getByText( "Sign in with Sésame" ) ).toBeTruthy();
      }
    );

    it(
      "is a button when the sign-in starts in the tab",
      () => {
        const onClick = jest.fn();

        render( <SesameButton onClick={ onClick } /> );
        fireEvent.click( screen.getByRole(
          "button",
          {
            name: "Sign in with Sésame"
          }
        ) );
        expect( onClick ).toHaveBeenCalledTimes( 1 );
      }
    );

    it(
      "ships the reference's CSS, in Sésame's colours",
      () => {
        const css = readFileSync(
          join(
            __dirname,
            "../../app/globals.css"
          ),
          "utf8"
        );

        expect( css ).toContain( ".sesame-button { display: inline-flex; align-items: center; justify-content: center; gap: 10px; box-sizing: border-box; min-height: 44px; padding: 0 18px 0 14px; border: 1.5px solid #1b1813; border-radius: 10px; background: #1b1813; color: #f4f0e7; font: inherit; font-size: 15px; font-weight: 600; line-height: 1.2; text-decoration: none; white-space: nowrap; cursor: pointer; }" );
        expect( css ).toContain( ".sesame-button.lg { min-height: 52px; font-size: 16px; }" );
      }
    );
  }
);
