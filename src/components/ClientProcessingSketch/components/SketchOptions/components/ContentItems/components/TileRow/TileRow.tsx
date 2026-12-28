import React from "react";
import clsx from "clsx";
import { CONTROL_CARD_CLASS } from "../../constants/control-bar";
import type { SelectConfig } from "../../constants/field-config";
import { CardLabelHeader } from "../ControlChrome";
import TilePicture from "./TilePicture";

type TileRowProps = {
  config: SelectConfig;
  label?: string;
  value: unknown;
  isModified: boolean;
  onReset: (event: React.MouseEvent) => void;
  onPick: (option: SelectConfig["options"][number]) => void;
};

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/**
 * A select whose options are shapes: each one drawn, its name under it, in the
 * chrome of the Vector 3D's views. Four equal columns, so nothing moves with
 * the choice. One stop for the keyboard, the arrows going through the options.
 */
export default function TileRow({ config, label, value, isModified, onReset, onPick }: TileRowProps) {
  const { options } = config;
  const current = options.findIndex((option) => String(option.value) === String(value ?? ""));

  const onKeyDown = (event: React.KeyboardEvent) => {
    const step = STEPS[event.key];

    if (!step) {
      return;
    }

    event.preventDefault();

    const next = current < 0 ? 0 : (current + step + options.length) % options.length;

    onPick(options[next]);
    event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
  };

  return (
    <div className={CONTROL_CARD_CLASS}>
      <CardLabelHeader label={label} isModified={isModified} onReset={onReset} holdResetPlace />
      <div role="radiogroup" aria-label={config.label} className="grid grid-cols-4 gap-1.5 p-1.5" onKeyDown={onKeyDown}>
        {options.map((option, index) => {
          const checked = index === current;

          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={index === Math.max(0, current) ? 0 : -1}
              title={option.label}
              onClick={() => !checked && onPick(option)}
              className={clsx(
                "flex min-w-0 flex-col items-center gap-1 rounded-md border p-1.5 pb-1 text-xs leading-tight md:text-[10px] transition-colors focus:outline-hidden focus-visible:ring-1 focus-visible:ring-focus",
                checked
                  ? "border-focus text-foreground ring-1 ring-focus"
                  : "border-theme text-label hover:text-foreground",
              )}
            >
              {option.picture && <TilePicture name={option.picture} />}
              <span className="w-full truncate text-center">{option.short ?? option.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
