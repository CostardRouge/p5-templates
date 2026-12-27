import type { CSSProperties } from "react";
import clsx from "clsx";

import { paperGradient, rampGradient, type Paper, type Rgb } from "./paletteSwatch";

/** What a swatch draws of a look: its ramp, how hard its bands are, its paper. */
export type PaletteLook = {
  stops?: Rgb[];
  hardness?: number;
  paper?: Paper;
};

/**
 * A palette drawn as what it is: the ramp as a strip, on its own paper. The
 * strip is inset so the paper shows around it — a riso ink set on cream and
 * the same set on graphite are different looks, and the tile has to say so.
 */
export default function LookSwatch({
  look,
  className,
  style,
}: {
  look: PaletteLook;
  className?: string;
  style?: CSSProperties;
}) {
  const ramp = rampGradient(look.stops, look.hardness);
  const paper = paperGradient(look.paper);

  return (
    <span
      aria-hidden
      className={clsx("block overflow-hidden rounded-md border border-theme", className)}
      style={{
        ...style,
        background: paper ?? undefined,
      }}
    >
      <span
        className="block h-full w-full rounded-[3px]"
        style={{
          background: ramp ?? undefined,
        }}
      />
    </span>
  );
}
