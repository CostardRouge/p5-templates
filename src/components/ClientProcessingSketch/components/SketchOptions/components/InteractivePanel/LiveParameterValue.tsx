"use client";

import React from "react";
import {
  useWatch
} from "react-hook-form";

import type {
  FieldConfig
} from "../ContentItems/constants/field-config";
import LiveBindingValue from "../ContentItems/components/BindingAffordance/LiveBindingValue";
import {
  type Binding, asRgba
} from "../ContentItems/components/BindingAffordance/bindingUtils";
import {
  describeFieldBinding
} from "../ContentItems/components/BindingAffordance/useFieldBinding";
import rgbaToHex from "../ContentItems/components/ControlledColorInput/utils/rgbaToHex";

const AXES = [
  "x",
  "y",
  "z"
] as const;

const numberText = (
  value: unknown, decimals: number
) => ( Number.isFinite( Number( value ?? NaN ) ) ? Number( value ).toFixed( decimals ) : "—" );

/**
 * What a driven parameter is worth right now, in the words its own control
 * uses: a number with the slider's decimals, an option's label, a colour's hex,
 * on / off, a point's coordinates. Nothing playing on it → the base value. A
 * parameter the form does not describe says nothing rather than guess a unit.
 */
export default function LiveParameterValue( {
  basePath, target, field, bindings, className
}: {
  basePath: string;
  target: string;
  field: FieldConfig | undefined;
  bindings: Binding[];
  className?: string;
} ) {
  const base = useWatch( {
    name: `${ basePath }.${ target }`
  } );

  switch ( field?.component ) {
    case "slider":
    case "number": {
      // The slider's own rule for decimals (SliderInput).
      const decimals = Number( field.step ?? 1 ) < 1 ? 2 : 0;

      return (
        <LiveBindingValue
          target={ target }
          decimals={ decimals }
          fallback={ numberText(
            base,
            decimals
          ) }
          className={ className }
        />
      );
    }

    case "vector2d":
    case "vector3d":
      return (
        <span className={ className }>
          {AXES.slice(
            0,
            field.component === "vector2d" ? 2 : 3
          ).map( (
            axis, index
          ) => (
            <React.Fragment key={ axis }>
              {index > 0 && ", "}
              <LiveBindingValue
                target={ target }
                axis={ axis }
                decimals={ 2 }
                fallback={ numberText(
                  base?.[ axis ],
                  2
                ) }
              />
            </React.Fragment>
          ) )}
        </span>
      );

    case "color":
      return (
        <LiveBindingValue
          target={ target }
          hex
          fallback={ rgbaToHex( asRgba(
            base,
            [
              0,
              0,
              0,
              255
            ]
          ) ) }
          className={ className }
        />
      );

    case "checkbox":
      return (
        <LiveBindingValue
          target={ target }
          labels={ [
            "off",
            "on"
          ] }
          fallback={ base ? "on" : "off" }
          className={ className }
        />
      );

    case "select":
    case "palette-picker": {
      const labelOf = ( value: unknown ) => field.options.find( ( option ) => String( option.value ) === String( value ) )?.label
        ?? String( value ?? "—" );

      return (
        <LiveBindingValue
          target={ target }
          labels={ describeFieldBinding(
            bindings,
            target
          ).values?.map( labelOf ) }
          fallback={ labelOf( base ) }
          className={ className }
        />
      );
    }

    default:
      return null;
  }
}
