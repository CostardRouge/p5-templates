import { useId } from "react";

/** The shapes a tile can draw: a sheet is 48 × 32, the sketch on it a disc. */
export type TilePictureName = "grid" | "strips" | "single" | "inset";

const STRIPS = [0.3, 0.95, 0.5, 0.75, 0.2];
const COLUMNS = [0, 1, 2, 3];
const ROWS = [0, 1, 2];

function Blurred() {
  const id = useId();

  return (
    <>
      <radialGradient id={id}>
        <stop offset="0.35" stopColor="currentColor" stopOpacity="0.65" />
        <stop offset="1" stopColor="currentColor" stopOpacity="0" />
      </radialGradient>
      <rect width="48" height="32" rx="1.5" opacity="0.16" />
      <ellipse cx="24" cy="16" rx="23" ry="16" fill={`url(#${id})`} />
      <rect x="14" y="5" width="20" height="22" rx="1.5" fill="hsl(var(--background))" />
      <circle cx="24" cy="16" r="6" opacity="0.95" />
    </>
  );
}

export default function TilePicture({ name }: { name: TilePictureName }) {
  return (
    <svg aria-hidden viewBox="0 0 48 32" fill="currentColor" className="block w-full">
      {name === "grid" &&
        ROWS.map((row) =>
          COLUMNS.map((column) => (
            <rect
              key={`${column}-${row}`}
              x={column * 12.2}
              y={row * 11}
              width="11"
              height="10"
              rx="1"
              opacity={column === 1 && row === 1 ? 0.95 : 0.3}
            />
          )),
        )}
      {name === "strips" &&
        STRIPS.map((opacity, index) => (
          <rect key={opacity} x={index * 9.6} width="9.6" height="32" opacity={opacity} />
        ))}
      {name === "single" && (
        <>
          <rect width="48" height="32" rx="1.5" opacity="0.22" />
          <circle cx="24" cy="16" r="10" opacity="0.95" />
        </>
      )}
      {name === "inset" && <Blurred />}
    </svg>
  );
}
