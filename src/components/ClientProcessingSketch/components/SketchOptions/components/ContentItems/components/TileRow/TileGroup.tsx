import React from "react";
import clsx from "clsx";

export type Tile = {
  key: string;
  /** In full, on hover. */
  label: string;
  /** Under the drawing. */
  short: string;
  picture?: React.ReactNode;
};

type TileGroupProps = {
  label?: string;
  tiles: readonly Tile[];
  /** -1 when none is the current one. */
  current: number;
  onPick: (index: number) => void;
};

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/**
 * Drawn choices in equal columns, so nothing moves with the choice. One stop
 * for the keyboard, the arrows going through the tiles.
 */
export default function TileGroup({ label, tiles, current, onPick }: TileGroupProps) {
  const onKeyDown = (event: React.KeyboardEvent) => {
    const step = STEPS[event.key];

    if (!step) {
      return;
    }

    event.preventDefault();

    const next = current < 0 ? 0 : (current + step + tiles.length) % tiles.length;

    onPick(next);
    event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={clsx("grid p-1.5", tiles.length === 5 ? "grid-cols-5 gap-1" : "grid-cols-4 gap-1.5")}
      onKeyDown={onKeyDown}
    >
      {tiles.map((tile, index) => {
        const checked = index === current;

        return (
          <button
            key={tile.key}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={index === Math.max(0, current) ? 0 : -1}
            title={tile.label}
            onClick={() => !checked && onPick(index)}
            className={clsx(
              "flex min-w-0 flex-col items-center gap-1 rounded-md border pb-1 text-xs leading-tight md:text-[10px] transition-colors focus:outline-hidden focus-visible:ring-1 focus-visible:ring-focus",
              tiles.length === 5 ? "px-1 pt-1.5" : "p-1.5",
              checked
                ? "border-focus text-foreground ring-1 ring-focus"
                : "border-theme text-label hover:text-foreground",
            )}
          >
            {tile.picture}
            <span className="w-full truncate text-center">{tile.short}</span>
          </button>
        );
      })}
    </div>
  );
}
