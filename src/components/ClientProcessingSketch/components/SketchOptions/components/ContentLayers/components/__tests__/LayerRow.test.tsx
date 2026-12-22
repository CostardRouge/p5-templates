/**
 * @jest-environment jsdom
 */
import {
  fireEvent, render, screen
} from "@testing-library/react";
import React from "react";
import {
  FormProvider, useForm, useWatch
} from "react-hook-form";

import LayerRow from "../LayerRow";

/** The stored item, printed where the test can read it. */
function Stored() {
  return (
    <output>
      {JSON.stringify( useWatch( {
        name: "content.0"
      } ) )}
    </output>
  );
}

function Harness( {
  item, onSelect
}: {
  item: Record<string, unknown>;
  onSelect: () => void;
} ) {
  const form = useForm( {
    defaultValues: {
      content: [
        item
      ]
    }
  } );

  return (
    <FormProvider { ...form }>
      <LayerRow
        itemPath="content.0"
        selected={ false }
        onSelect={ onSelect }
        onDuplicate={ jest.fn() }
        onRemove={ jest.fn() }
      />
      <Stored />
    </FormProvider>
  );
}

const stored = () => JSON.parse( screen.getByRole( "status" ).textContent ?? "" );

describe(
  "LayerRow",
  () => {
    it(
      "hides and shows any layer from its eye, without selecting it",
      () => {
        const onSelect = jest.fn();

        render( <Harness
          item={ {
            type: "text",
            content: "Hello"
          } }
          onSelect={ onSelect }
        /> );

        // No `enabled` yet: shown, so the first press hides.
        fireEvent.click( screen.getByRole(
          "button",
          {
            name: "Hide layer"
          }
        ) );
        expect( stored().enabled ).toBe( false );

        fireEvent.click( screen.getByRole(
          "button",
          {
            name: "Show layer"
          }
        ) );
        expect( stored().enabled ).toBe( true );
        expect( onSelect ).not.toHaveBeenCalled();
      }
    );
  }
);
