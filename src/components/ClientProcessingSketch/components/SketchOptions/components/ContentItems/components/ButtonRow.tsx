import React from "react";
import clsx from "clsx";
import { bindingValueVarName } from "@/lib/channelBridge";
import { CONTROL_BAR_CLASS } from "../constants/control-bar";
import type { SelectConfig } from "../constants/field-config";
import { BarLabelSegment } from "./ControlChrome";

type ButtonRowProps = {
  config: SelectConfig;
  name: string;
  label?: string;
  value: unknown;
  isModified: boolean;
  onReset: (event: React.MouseEvent) => void;
  onPick: (option: SelectConfig["options"][number]) => void;
  /** Set while a binding cycles the row through some of its options. */
  live: { target: string; values: readonly unknown[] } | null;
};

/**
 * A select as a row of buttons: every option in sight, the current one pressed.
 * The bar gives up its fixed height so the row can wrap. Where a button stands
 * depends on the width alone, never on which one is pressed: they share the row
 * equally while their names fit, the pressed one is not bolder, and the reset
 * keeps its place.
 */
export default function ButtonRow({ config, name, label, value, isModified, onReset, onPick, live }: ButtonRowProps) {
  const held = String(value ?? "");
  const baseIndex = live ? live.values.findIndex((candidate) => String(candidate) === held) : -1;
  const index = live ? `var(${bindingValueVarName(live.target)}, ${baseIndex >= 0 ? baseIndex : -9})` : "";

  return (
    <div
      className={clsx(
        CONTROL_BAR_CLASS,
        "h-auto md:h-auto min-h-10 md:min-h-7 items-stretch [&>span]:h-auto",
        live && "binding-live-ring",
      )}
      role="group"
      aria-label={config.label ?? name}
    >
      <BarLabelSegment label={label} isModified={isModified} onReset={onReset} holdResetPlace />
      <div className="flex min-w-0 flex-1 flex-wrap">
        {config.options.map((option) => {
          const pressed = String(option.value) === held;
          const at = live ? live.values.findIndex((candidate) => String(candidate) === String(option.value)) : -1;

          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={pressed}
              onClick={() => onPick(option)}
              className={clsx(
                "relative h-10 md:h-7 min-w-max flex-1 whitespace-nowrap px-2 text-base md:text-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus",
                pressed ? "bg-foreground/10 text-foreground" : "text-label hover:bg-hover hover:text-foreground",
              )}
            >
              {option.label}
              {/* Under each option the binding reaches, lit on the one the
                  sketch is on, like the lane of the select's own bar. */}
              {at >= 0 && (
                <span
                  aria-hidden
                  className="absolute inset-x-1 bottom-0.5 h-[3px] overflow-hidden rounded-full bg-foreground/15"
                >
                  <span
                    className="binding-iridescent absolute inset-0"
                    style={{
                      opacity: `max(0, 1 - max(${index} - ${at}, ${at} - ${index}))`,
                    }}
                  />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
