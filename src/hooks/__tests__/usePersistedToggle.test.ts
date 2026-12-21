/**
 * @jest-environment jsdom
 */

import {
  act, renderHook
} from "@testing-library/react";

import {
  usePersistedToggle
} from "../usePersistedToggle";

const KEY = "sketchbook:test-toggle";

describe(
  "usePersistedToggle",
  () => {
    beforeEach( () => localStorage.clear() );

    it(
      "starts on its default and stores nothing until someone chooses",
      () => {
        const {
          result
        } = renderHook( () => usePersistedToggle( KEY ) );

        expect( result.current[ 0 ] ).toBe( false );
        expect( localStorage.getItem( KEY ) ).toBeNull();
      }
    );

    it(
      "remembers the last choice across mounts",
      () => {
        const first = renderHook( () => usePersistedToggle( KEY ) );

        act( () => first.result.current[ 1 ]( true ) );
        first.unmount();

        expect( renderHook( () => usePersistedToggle( KEY ) ).result.current[ 0 ] ).toBe( true );
      }
    );

    it(
      "keeps its default over a stored value it cannot read",
      () => {
        const warn = jest.spyOn(
          console,
          "warn"
        ).mockImplementation( () => {} );

        localStorage.setItem(
          KEY,
          "\"yes\""
        );
        expect( renderHook( () => usePersistedToggle( KEY ) ).result.current[ 0 ] ).toBe( false );

        localStorage.setItem(
          KEY,
          "{broken"
        );
        expect( renderHook( () => usePersistedToggle( KEY ) ).result.current[ 0 ] ).toBe( false );
        expect( warn ).toHaveBeenCalledTimes( 1 );
        warn.mockRestore();
      }
    );
  }
);
