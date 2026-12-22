"use client";

import React, {
  createContext, useCallback, useContext
} from "react";
import {
  get, useFormContext
} from "react-hook-form";
import useSketch from "@/components/ClientProcessingSketch/components/SketchProvider/hooks/useSketch";
import type {
  ButtonConfig, FieldConfig
} from "../components/ContentItems/constants/field-config";
import {
  getSketchScope
} from "../components/ContentItems/components/BindingAffordance/bindingUtils";
import {
  useFormUndoRedo
} from "../components/FormUndoRedo";
import {
  applyFieldEffect, effectLabel
} from "../utils/fieldEffects";
import {
  findFieldConfig
} from "../utils/findFieldConfig";

type SketchForm = {
  /** Form path the sketch's parameters live under. */
  basePath: string;
  configuration: Record<string, FieldConfig>;
  /** The values the sketch ships with. */
  defaults: Record<string, unknown>;
};

const EmbeddedSketchFormContext = createContext<SketchForm | null>( null );

/**
 * Names the sketch whose controls are rendered below, when it is not the page's:
 * a sketch layer's own parameters. A button there acts on that sketch.
 */
export const EmbeddedSketchFormProvider = EmbeddedSketchFormContext.Provider;

/**
 * Press a button field: one write to the value it targets, and one undo step.
 *
 * The step is closed on both sides rather than left to the history's debounce,
 * which folds whatever happens within 400 ms into one entry: two presses in a
 * row were undone together, and with the slider moved just before.
 */
export default function usePressButton(): ( button: ButtonConfig, fieldPath: string ) => void {
  const {
    getValues, setValue
  } = useFormContext();
  const {
    capture
  } = useFormUndoRedo();
  const embedded = useContext( EmbeddedSketchFormContext );
  const [
    {
      sketchFormConfiguration, sketchFormValues
    }
  ] = useSketch();

  return useCallback(
    (
      button, fieldPath
    ) => {
      const basePath = embedded?.basePath ?? getSketchScope( fieldPath );
      const configuration = embedded?.configuration ?? sketchFormConfiguration;
      const defaults = embedded?.defaults ?? sketchFormValues;

      if ( !basePath ) {
        return;
      }

      capture();
      applyFieldEffect(
        button.effect,
        {
          getValues,
          setValue,
          getDefault: ( target ) => get(
            defaults,
            target
          )
        },
        basePath,
        ( target ) => findFieldConfig(
          configuration,
          target,
          ( path ) => getValues( `${ basePath }.${ path }` )
        )
      );
      capture( button.label ?? effectLabel( button.effect ) );
    },
    [
      capture,
      embedded,
      getValues,
      setValue,
      sketchFormConfiguration,
      sketchFormValues
    ]
  );
}
