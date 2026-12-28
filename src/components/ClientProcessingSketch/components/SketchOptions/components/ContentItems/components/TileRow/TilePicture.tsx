import { useId } from "react";

/** The shapes a tile can draw: a sheet is 48 × 32, the sketch on it a disc. */
export type TilePictureName = "grid" | "strips" | "single" | "inset" | "bands" | "lines" | "wall" | "cover" | "few";

const STRIPS = [0.3, 0.95, 0.5, 0.75, 0.2];
const COLUMNS = [0, 1, 2, 3];
const ROWS = [0, 1, 2];
const BANDS = [0.5, 0.95, 0.3, 0.7];
const LINES = [0.3, 0.55, 0.9, 0.45, 0.7, 0.25, 0.95, 0.5, 0.35, 0.8, 0.6];
const BRICKS = [0, 1, 2, 3, 4];
const BRICK_SHADES = [0.3, 0.75, 0.45, 0.95, 0.55];
const CARDS = [0, 1, 2];

/** Rows of tiles edge to edge, every other one moved by half a tile. */
function Wall() {
  const id = useId();

  return (
    <>
      <clipPath id={id}>
        <rect width="48" height="32" rx="1.5" />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        {ROWS.map((row) =>
          BRICKS.map((brick) => (
            <rect
              key={`${brick}-${row}`}
              x={brick * 12.5 - (row % 2 ? 6.25 : 0)}
              y={row * 11}
              width="11.5"
              height="10"
              opacity={BRICK_SHADES[(brick + row * 2) % BRICK_SHADES.length]}
            />
          )),
        )}
      </g>
    </>
  );
}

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
      {name === "bands" &&
        BANDS.map((opacity, index) => <rect key={opacity} y={index * 8} width="48" height="8" opacity={opacity} />)}
      {name === "lines" &&
        LINES.map((opacity, index) => (
          <rect key={`${index}-${opacity}`} y={index * 3} width="48" height="2" opacity={opacity} />
        ))}
      {name === "wall" && <Wall />}
      {name === "cover" && <rect width="48" height="32" rx="1.5" opacity="0.9" />}
      {name === "few" && (
        <>
          <rect width="48" height="32" rx="1.5" opacity="0.16" />
          {CARDS.map((card) => (
            <rect key={card} x={3 + card * 14.5} y="4" width="13" height="16" rx="1" opacity="0.95" />
          ))}
        </>
      )}
    </svg>
  );
}
