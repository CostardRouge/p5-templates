"use client";

import { type ReactNode, useId } from "react";
import clsx from "clsx";

import type { Ending, QrPlace } from "@/lib/carousel/carousel";

/**
 * The last slide of a carousel and the place of its QR code, chosen by their
 * drawing: a slide is 32 × 40 here, its band at the foot. A list of seven
 * names said nothing of what each ending looks like.
 */

export type EndingChoice = Ending | "none";

const ENDING_SHORT: Record<EndingChoice, string> = {
  none: "None",
  wall: "Wall",
  grid: "Grid",
  signature: "My name",
  thumbnail: "The piece",
  replay: "The slides",
  next: "Two others",
  code: "QR code",
};

const QR_SHORT: Record<QrPlace, string> = {
  none: "None",
  top: "Top",
  center: "Middle",
  "top-left": "Top left",
  "top-right": "Top right",
  "bottom-left": "Low left",
  "bottom-right": "Low right",
};

/** Where the code is drawn on the small slide, as its centre. */
const QR_SPOT: Record<Exclude<QrPlace, "none">, [number, number]> = {
  top: [16, 9],
  center: [16, 16],
  "top-left": [8, 8],
  "top-right": [24, 8],
  "bottom-left": [8, 23],
  "bottom-right": [24, 23],
};

const SHADES = [0.3, 0.8, 0.5, 0.95, 0.4, 0.65];

function Band() {
  return (
    <>
      <rect y="30" width="32" height="10" opacity="0.28" />
      <rect x="3" y="33" width="14" height="2" rx="1" opacity="0.95" />
      <rect x="3" y="36.5" width="8" height="1" rx="0.5" opacity="0.6" />
    </>
  );
}

/** The piece out of focus, which most endings stand on. */
function Soft() {
  const id = useId();

  return (
    <>
      <radialGradient id={id}>
        <stop offset="0.2" stopColor="currentColor" stopOpacity="0.55" />
        <stop offset="1" stopColor="currentColor" stopOpacity="0.05" />
      </radialGradient>
      <rect width="32" height="30" opacity="0.1" />
      <ellipse cx="16" cy="15" rx="16" ry="15" fill={`url(#${id})`} />
    </>
  );
}

function Code({ at, size = 7 }: { at: [number, number]; size?: number }) {
  const [cx, cy] = at;
  const x = cx - size / 2;
  const y = cy - size / 2;
  const eye = size * 0.3;

  return (
    <>
      <rect x={x - 1} y={y - 1} width={size + 2} height={size + 2} rx="0.8" fill="hsl(var(--background))" />
      <rect x={x} y={y} width={eye} height={eye} />
      <rect x={x + size - eye} y={y} width={eye} height={eye} />
      <rect x={x} y={y + size - eye} width={eye} height={eye} />
      <rect x={x + size * 0.45} y={y + size * 0.45} width={size * 0.55} height={size * 0.55} opacity="0.7" />
    </>
  );
}

function Tiles({ shifted, holes = [] }: { shifted: boolean; holes?: readonly number[] }) {
  return (
    <>
      {[0, 1, 2].flatMap((row) =>
        [0, 1, 2, 3, 4].map((column) => {
          const index = row * 5 + column;

          return holes.includes(index) ? null : (
            <rect
              key={index}
              x={column * 8.2 - (shifted && row % 2 ? 4.1 : 0)}
              y={row * 10.2}
              width="7.6"
              height="9.6"
              opacity={SHADES[(column + row * 2) % SHADES.length]}
            />
          );
        }),
      )}
    </>
  );
}

function EndingPicture({ ending }: { ending: EndingChoice }) {
  const id = useId();

  if (ending === "none") {
    return (
      <svg aria-hidden viewBox="0 0 32 40" fill="none" stroke="currentColor" className="block w-full">
        <rect x="0.75" y="0.75" width="30.5" height="38.5" rx="2" strokeDasharray="2.5 2" opacity="0.5" />
        <path d="M10 26 22 14" strokeLinecap="round" opacity="0.5" />
      </svg>
    );
  }

  return (
    <svg aria-hidden viewBox="0 0 32 40" fill="currentColor" className="block w-full">
      <clipPath id={id}>
        <rect width="32" height="40" rx="2" />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        {ending === "wall" && <Tiles shifted />}
        {ending === "grid" && (
          <>
            <Soft />
            <Tiles shifted={false} holes={[3, 6, 12]} />
          </>
        )}
        {ending === "signature" && <Soft />}
        {ending === "thumbnail" && (
          <>
            <Soft />
            <rect x="8" y="5" width="16" height="20" rx="1" fill="hsl(var(--background))" />
            <circle cx="16" cy="15" r="5" opacity="0.95" />
          </>
        )}
        {ending === "replay" && (
          <>
            <Soft />
            <rect x="8" y="5" width="16" height="20" rx="1" fill="hsl(var(--background))" />
            {[0, 1, 2, 3].map((strip) => (
              <rect key={strip} x={8 + strip * 4} y="5" width="4" height="20" opacity={SHADES[strip]} />
            ))}
          </>
        )}
        {ending === "next" && (
          <>
            <Soft />
            <rect x="3" y="4" width="12" height="15" rx="1" opacity="0.95" />
            <rect x="17" y="4" width="12" height="15" rx="1" opacity="0.7" />
          </>
        )}
        {ending === "code" && (
          <>
            <Soft />
            <Code at={[16, 14]} size={13} />
          </>
        )}
        <Band />
      </g>
    </svg>
  );
}

function PlacePicture({ place }: { place: QrPlace }) {
  return (
    <svg aria-hidden viewBox="0 0 32 40" fill="currentColor" className="block w-full">
      <rect width="32" height="30" rx="2" opacity="0.14" />
      <rect y="30" width="32" height="10" opacity="0.28" />
      {place === "none" ? (
        <path d="M11 20 21 10" fill="none" stroke="currentColor" strokeLinecap="round" opacity="0.5" />
      ) : (
        <Code at={QR_SPOT[place]} />
      )}
    </svg>
  );
}

type TilesProps<T extends string> = {
  label: string;
  options: readonly T[];
  value: T;
  names: Record<T, string>;
  short: Record<T, string>;
  /** Options that cannot be picked here, with the reason shown on hover. */
  shut?: readonly T[];
  columns: string;
  picture: (option: T) => ReactNode;
  onPick: (option: T) => void;
};

function PictureTiles<T extends string>({
  label,
  options,
  value,
  names,
  short,
  shut = [],
  columns,
  picture,
  onPick,
}: TilesProps<T>) {
  return (
    <div className="flex flex-col gap-1.5 text-xs text-label">
      <div className="flex items-baseline justify-between gap-3">
        <span>{label}</span>
        <span className="truncate text-foreground">{names[value]}</span>
      </div>
      <div role="radiogroup" aria-label={label} className={clsx("grid gap-1.5", columns)}>
        {options.map((option) => {
          const checked = option === value;
          const closed = shut.includes(option);

          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={checked}
              disabled={closed}
              title={closed ? `${names[option]} — not with these slides` : names[option]}
              onClick={() => !checked && onPick(option)}
              className={clsx(
                "flex min-w-0 flex-col items-center gap-1 rounded-lg border p-1.5 pb-1 text-[10px] leading-tight transition-colors",
                "focus:outline-hidden focus-visible:ring-1 focus-visible:ring-focus",
                closed && "cursor-not-allowed opacity-35",
                checked
                  ? "border-focus text-foreground ring-1 ring-focus"
                  : "border-theme text-label enabled:hover:text-foreground",
              )}
            >
              {picture(option)}
              <span className="w-full truncate text-center">{short[option]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function EndingTiles(props: {
  options: readonly EndingChoice[];
  value: EndingChoice;
  names: Record<EndingChoice, string>;
  shut: readonly EndingChoice[];
  onPick: (ending: EndingChoice) => void;
}) {
  return (
    <PictureTiles
      {...props}
      label="Last slide"
      short={ENDING_SHORT}
      columns="grid-cols-4 sm:grid-cols-8"
      picture={(ending) => <EndingPicture ending={ending} />}
    />
  );
}

export function QrPlaceTiles(props: {
  options: readonly QrPlace[];
  value: QrPlace;
  names: Record<QrPlace, string>;
  onPick: (place: QrPlace) => void;
}) {
  return (
    <PictureTiles
      {...props}
      label="QR code to the sketch"
      short={QR_SHORT}
      columns="grid-cols-4 sm:grid-cols-8"
      picture={(place) => <PlacePicture place={place} />}
    />
  );
}
