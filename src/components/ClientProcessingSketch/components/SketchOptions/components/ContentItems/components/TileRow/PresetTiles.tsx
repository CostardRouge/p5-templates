import { useFormContext, useWatch } from "react-hook-form";

import deepClone from "@/utils/deepClone";
import { useFormUndoRedo } from "../../../FormUndoRedo";
import { CONTROL_CARD_CLASS } from "../../constants/control-bar";
import type { PresetsConfig } from "../../constants/field-config";
import { CardLabelHeader } from "../ControlChrome";
import TileGroup from "./TileGroup";

const WIDTH = 48;
const HEIGHT = 34;
const WRITE = {
  shouldDirty: true,
  shouldTouch: true,
  shouldValidate: true,
};

type Picture = NonNullable<PresetsConfig["options"][number]["picture"]>;

/** The cells, and the window that goes over them; at rest for who asked for less motion. */
function CameraPicture({ picture, seconds }: { picture: Picture; seconds: number }) {
  const { cells, camera } = picture;
  const [x, y, size] = camera[0];
  const outline = { fill: "none", stroke: "currentColor", strokeWidth: 2 };
  const along = (of: (window: (typeof camera)[number]) => number) => camera.map((at) => of(at).toFixed(2)).join(";");
  const moves = {
    x: along(([left]) => left * WIDTH),
    y: along(([, top]) => top * HEIGHT),
    width: along(([, , share]) => share * WIDTH),
    height: along(([, , share]) => share * HEIGHT),
  };

  return (
    <svg aria-hidden viewBox={`-1 -1 ${WIDTH + 2} ${HEIGHT + 2}`} fill="currentColor" className="block w-full">
      {cells.map((cell) => (
        <rect
          key={`${cell.x}-${cell.y}`}
          x={cell.x * WIDTH + 0.6}
          y={cell.y * HEIGHT + 0.6}
          width={cell.w * WIDTH - 1.2}
          height={cell.h * HEIGHT - 1.2}
          opacity={cell.lit ? 0.5 : 0.16}
        />
      ))}
      <rect
        className="hidden motion-reduce:inline"
        x={x * WIDTH}
        y={y * HEIGHT}
        width={size * WIDTH}
        height={size * HEIGHT}
        {...outline}
      />
      <rect className="motion-reduce:hidden" {...outline}>
        {Object.entries(moves).map(([attribute, values]) => (
          <animate
            key={attribute}
            attributeName={attribute}
            values={values}
            dur={`${seconds}s`}
            repeatCount="indefinite"
          />
        ))}
      </rect>
    </svg>
  );
}

/** Where the loop a sketch's settings play in keeps its length: its slide's own, or the document's. */
export function durationPath(parent: string, getValues: (path: string) => unknown): string | null {
  const slide = /^(slides\.\d+)\.sketch$/.exec(parent);

  if (slide && getValues(`${slide[1]}.animation`)) {
    return `${slide[1]}.animation.duration`;
  }

  // A sketch played as a layer follows the loop of the page it is on.
  return slide || parent === "sketch" ? "animation.duration" : null;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

type PresetTilesProps = {
  name: string;
  config: PresetsConfig;
  label?: string;
};

/** Ready-made settings: a press writes them all, in one undo step. */
export default function PresetTiles({ name, config, label }: PresetTilesProps) {
  const { control, getValues, setValue } = useFormContext();
  const { capture } = useFormUndoRedo();
  const parent = name.split(".").slice(0, -1).join(".");
  const at = (path: string) => (parent ? `${parent}.${path}` : path);
  const paths = [...new Set(config.options.flatMap((option) => Object.keys(option.set)))];
  const values = useWatch({ control, name: paths.map(at) });
  const current = config.options.findIndex((option) =>
    paths.every((path, index) => !(path in option.set) || same(values[index], option.set[path])),
  );

  const pick = (index: number) => {
    const option = config.options[index];
    const loop = option.duration ? durationPath(parent, getValues) : null;

    // Closed on both sides, as a button's press is: the history's debounce
    // would fold it into the edit before.
    capture();
    for (const [path, value] of Object.entries(option.set)) {
      setValue(at(path), deepClone(value), WRITE);
    }
    if (loop) {
      setValue(loop, option.duration, WRITE);
    }
    capture(option.short ?? option.label);
  };

  return (
    <div className={CONTROL_CARD_CLASS}>
      <CardLabelHeader label={label} />
      <TileGroup
        label={config.label}
        current={current}
        onPick={pick}
        tiles={config.options.map((option) => ({
          key: option.label,
          label: option.label,
          short: option.short ?? option.label,
          picture: option.picture && <CameraPicture picture={option.picture} seconds={option.duration ?? 6} />,
        }))}
      />
    </div>
  );
}
