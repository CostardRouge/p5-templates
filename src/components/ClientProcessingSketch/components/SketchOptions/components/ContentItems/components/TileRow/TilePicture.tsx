import { useId } from "react";

/** The shapes a tile can draw: a sheet is 48 × 32, the sketch on it a disc. */
export type TilePictureName =
  "grid" | "strips" | "single" | "inset" | "bands" | "lines" | "wall" | "cover" | "few" | PlayPictureName;

/** What plays while a camera is on one tile, then on the whole grid. */
type PlayPictureName = keyof typeof PLAYS;

const STRIPS = [0.3, 0.95, 0.5, 0.75, 0.2];
const COLUMNS = [0, 1, 2, 3];
const ROWS = [0, 1, 2];
const BANDS = [0.5, 0.95, 0.3, 0.7];
const LINES = [0.3, 0.55, 0.9, 0.45, 0.7, 0.25, 0.95, 0.5, 0.35, 0.8, 0.6];
const BRICKS = [0, 1, 2, 3, 4];
const BRICK_SHADES = [0.3, 0.75, 0.45, 0.95, 0.55];
const CARDS = [0, 1, 2];
const NINE = [0, 1, 2, 3, 4, 5, 6, 7, 8];
/** The tile up close, the edge of its neighbors, and which of the nine play on the grid. */
const PLAYS = {
  "play-always": { tile: true, neighbors: true, grid: NINE },
  "play-tile": { tile: true, neighbors: false, grid: [] as number[] },
  "play-grid": { tile: false, neighbors: false, grid: NINE },
  "play-seen": { tile: true, neighbors: false, grid: [0, 4] },
  "play-never": { tile: false, neighbors: false, grid: [] as number[] },
};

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

/** Up close on the left, the grid on the right: dark is playing, pale is still. */
function Playing({ name }: { name: PlayPictureName }) {
  const { tile, neighbors, grid } = PLAYS[name];
  const shade = (on: boolean) => (on ? 0.9 : 0.18);

  return (
    <>
      <rect y="2" width="16" height="21" opacity={shade(tile)} />
      <rect x="17" y="2" width="4" height="21" opacity={shade(neighbors)} />
      <rect y="24" width="16" height="5" opacity={shade(neighbors)} />
      <rect x="17" y="24" width="4" height="5" opacity={shade(neighbors)} />
      {NINE.map((cell) => (
        <rect
          key={cell}
          x={26 + (cell % 3) * 7.5}
          y={2 + Math.floor(cell / 3) * 9.2}
          width="6.5"
          height="8.2"
          opacity={shade(grid.includes(cell))}
        />
      ))}
    </>
  );
}

const isPlaying = (name: TilePictureName): name is PlayPictureName => name in PLAYS;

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
      {isPlaying(name) && <Playing name={name} />}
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
