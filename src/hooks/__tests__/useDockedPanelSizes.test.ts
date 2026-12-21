/**
 * @jest-environment jsdom
 */

import {
  act, renderHook
} from "@testing-library/react";

import {
  __resetDockedPanelSizes,
  commitDockedPanelSizes,
  resetDockedPanelSize,
  setDockedPanelSize,
  useDockedPanelSizes
} from "../useDockedPanelSizes";

const STORAGE_KEY = "sketchbook:docked-panel-sizes";

describe(
  "useDockedPanelSizes",
  () => {
    beforeEach( () => {
      localStorage.clear();
      __resetDockedPanelSizes();
    } );

    it(
      "starts on today's sizes",
      () => {
        const {
          result
        } = renderHook( () => useDockedPanelSizes() );

        expect( result.current ).toEqual( {
          left: 320,
          right: 288,
          filmstrip: 128
        } );
      }
    );

    it(
      "moves a panel in memory and writes it only when committed",
      () => {
        const {
          result
        } = renderHook( () => useDockedPanelSizes() );

        act( () => setDockedPanelSize(
          "left",
          420
        ) );

        expect( result.current.left ).toBe( 420 );
        expect( localStorage.getItem( STORAGE_KEY ) ).toBeNull();

        act( () => commitDockedPanelSizes() );

        expect( JSON.parse( localStorage.getItem( STORAGE_KEY ) ?? "{}" ) ).toEqual( {
          left: 420,
          right: 288,
          filmstrip: 128
        } );
      }
    );

    it(
      "reads the sizes this browser kept",
      () => {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify( {
            left: 400,
            right: 300,
            filmstrip: 200
          } )
        );

        const {
          result
        } = renderHook( () => useDockedPanelSizes() );

        expect( result.current ).toEqual( {
          left: 400,
          right: 300,
          filmstrip: 200
        } );
      }
    );

    it(
      "gives a panel its original size back and keeps it",
      () => {
        const {
          result
        } = renderHook( () => useDockedPanelSizes() );

        act( () => setDockedPanelSize(
          "filmstrip",
          240
        ) );
        act( () => resetDockedPanelSize( "filmstrip" ) );

        expect( result.current.filmstrip ).toBe( 128 );
        expect( JSON.parse( localStorage.getItem( STORAGE_KEY ) ?? "{}" ).filmstrip ).toBe( 128 );
      }
    );
  }
);
