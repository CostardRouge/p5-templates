/**
 * Every content item can be hidden by the eye of its layer row. The eye writes
 * a top-level `enabled`, so a type whose schema lacks it would lose the value
 * at the next parse (zod drops unknown keys) and show the layer again. These
 * walk the whole union: a new type without the field fails here.
 */

import {
  ContentItemSchema
} from "@/types/sketch.types";
import {
  formConfig
} from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/constants/field-config";

const TYPES = ContentItemSchema.options.map( ( schema ) => schema.shape.type.value );

describe(
  "layer visibility",
  () => {
    it.each( TYPES )(
      "%s is shown by default, an item saved before the field included",
      ( type ) => {
        expect( ContentItemSchema.parse( {
          type
        } ).enabled ).toBe( true );
      }
    );

    it.each( TYPES )(
      "%s stays hidden through a parse",
      ( type ) => {
        expect( ContentItemSchema.parse( {
          type,
          enabled: false
        } ).enabled ).toBe( false );
      }
    );

    it.each( TYPES )(
      "%s has the switch in its settings",
      ( type ) => {
        expect( formConfig[ type ].enabled ).toMatchObject( {
          component: "checkbox"
        } );
      }
    );
  }
);
