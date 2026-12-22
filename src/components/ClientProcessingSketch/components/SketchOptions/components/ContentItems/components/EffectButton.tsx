import React from "react";
import {
  Zap
} from "lucide-react";
import clsx from "clsx";
import {
  CONTROL_BAR_CLASS
} from "../constants/control-bar";
import type {
  ButtonConfig
} from "../constants/field-config";
import {
  effectLabel
} from "../../../utils/fieldEffects";
import {
  BarLabelSegment
} from "./ControlChrome";

type EffectButtonProps = {
  id: string;
  config: ButtonConfig;
  /** The label segment, absent in a row that already names the field. */
  label?: string;
  onPress: () => void;
};

/**
 * A push button in the bar chrome: no value, nothing registered, no reset
 * arrow. The label names what it acts on, the button says what it does.
 */
export default function EffectButton( {
  id, config, label, onPress
}: EffectButtonProps ) {
  const verb = effectLabel( config.effect );

  return (
    <div className={ CONTROL_BAR_CLASS }>
      <BarLabelSegment label={ label } />
      <button
        type="button"
        id={ id }
        aria-label={ config.label ? `${ verb } ${ config.label }` : verb }
        onClick={ onPress }
        className={ clsx(
          "flex h-full min-w-0 flex-1 items-center justify-center gap-1.5 px-2.5 text-base md:text-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus",
          config.variant === "danger"
            ? "text-red-500 hover:bg-red-500/10"
            : "text-foreground/80 hover:bg-hover hover:text-foreground"
        ) }
      >
        <Zap aria-hidden className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{label ? verb : config.label ?? verb}</span>
      </button>
    </div>
  );
}
