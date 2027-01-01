"use client";

import clsx from "clsx";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { useController, useFormContext, useWatch } from "react-hook-form";

import { LABEL_SPACING, TITLE_SIZE, layoutBand, layoutPill } from "@/p5/utils/band/layout";
import { lettering } from "@/p5/utils/band/lettering";
import { makeGlass, paintBand } from "@/p5/utils/band/paint";
import { histogramOf, readPalette } from "@/p5/utils/band/palette";
import { chooseInk } from "@/p5/utils/band/readable";
import { bandAddress, getBandPicture, getBandReadout, subscribeBandReadout } from "@/p5/utils/band/readout";
import { BAND_COLOR_AUTO, BAND_STYLES, bandStyleOf } from "@/p5/utils/band/styles";
import type { ContentItem } from "@/types/sketch.types";
import { CONTROL_CARD_CLASS } from "../../constants/control-bar";
import { CardLabelHeader, ToggleSwitch } from "../ControlChrome";

type BandItem = Extract<ContentItem, { type: "band" }>;

type Readout = {
  five: number[][];
  main: number;
  tint: number;
  veil: number;
  weakest: number;
  good: boolean;
};

type Picture = { pixels: Uint8ClampedArray; width: number; height: number; font: unknown };

type ControlProps = {
  name: string;
  itemPath: string;
  label?: string;
  isModified?: boolean;
  onReset?: (event: React.MouseEvent) => void;
};

const css = (color: number[]) => `rgb(${color.join(" ")})`;

/** What the running sketch last found for the band at this form path. */
function useReadout(itemPath: string): Readout | null {
  const address = bandAddress(itemPath);

  return useSyncExternalStore(
    subscribeBandReadout,
    () => (address ? getBandReadout(address) : null),
    () => null,
  );
}

// A pill has no edge: the style that is only a line there would be Clear twice.
const PILL_STYLES = BAND_STYLES.filter(({ values }) => values.fill !== "clear" || values.edge === "none");

/** Draw one style on the picture, as the canvas would: same modules. */
function paintTile(canvas: HTMLCanvasElement, picture: Picture, item: BandItem) {
  const { width, height } = canvas;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    return;
  }

  const source = document.createElement("canvas");

  source.width = picture.width;
  source.height = picture.height;
  source.getContext("2d")?.putImageData(new ImageData(picture.pixels.slice(), picture.width, picture.height), 0, 0);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, width, height);

  const title = lettering(picture.font, "Aa", LABEL_SPACING);
  const stands = {
    width,
    height,
    bandHeight: item.height,
    place: item.place,
    labelWidth: 0,
  };
  const layout =
    item.shape === "pill"
      ? layoutPill({
          ...stands,
          titleWidth: title?.width ?? 0,
        })
      : layoutBand({
          ...stands,
          titleWidth: (title?.width ?? 0) * TITLE_SIZE,
          edge: item.edge,
          edgeSize: item.edgeSize,
        });
  const glass = makeGlass(picture, {
    width,
    item,
    layout,
  });
  const palette = readPalette(histogramOf(picture.pixels, 8));
  const color = palette.five[palette.main];
  const [whole, ...parts] = glass.areas;

  paintBand(ctx, {
    width,
    height,
    item,
    layout,
    glass,
    five: palette.five,
    color,
    choice: chooseInk({
      areas: {
        whole: [whole],
        parts,
      },
      fill: item.fill,
      color,
      amount: item.amount / 100,
      ink: item.ink,
      five: palette.five,
      auto: true,
    }),
    title,
    label: null,
  });
}

/**
 * The one-click styles, each drawn on the picture that is playing. A style is
 * not a stored setting: a tile is lit when the item's values amount to it, and
 * picking one writes only the values a style decides.
 */
export function BandStyleTiles({ itemPath }: { itemPath: string }) {
  const { setValue, control } = useFormContext();
  const item = useWatch({
    control,
    name: itemPath,
  }) as BandItem | undefined;
  const picture = useSyncExternalStore(
    subscribeBandReadout,
    () => getBandPicture() as Picture | null,
    () => null,
  );
  const canvases = useRef<Array<HTMLCanvasElement | null>>([]);
  const current = bandStyleOf(item);
  const height = item?.height ?? 270;
  const place = item?.place ?? "bottom";
  const shape = item?.shape ?? "full";
  const styles = shape === "pill" ? PILL_STYLES : BAND_STYLES;

  useEffect(() => {
    if (!picture) {
      return;
    }

    styles.forEach((style, index) => {
      const canvas = canvases.current[index];

      if (canvas) {
        canvas.width = 180;
        canvas.height = Math.round((180 * picture.height) / picture.width);
        paintTile(canvas, picture, {
          ...style.values,
          type: "band",
          slider: "none",
          height,
          place,
          shape,
        } as BandItem);
      }
    });
  }, [picture, height, place, shape, styles]);

  return (
    <div role="group" aria-label="Style">
      <h4 className="mb-2 text-xs font-medium text-label">Style</h4>
      <div className="grid grid-cols-4 gap-1.5">
        {styles.map((style, index) => (
          <button
            key={style.id}
            type="button"
            aria-pressed={style.id === current}
            onClick={() => {
              for (const [key, value] of Object.entries(style.values)) {
                setValue(`${itemPath}.${key}`, value, {
                  shouldDirty: true,
                });
              }
            }}
            className={clsx(
              "flex min-w-0 flex-col gap-1 rounded-lg border p-1 text-[11px] leading-4 transition-colors focus:outline-hidden focus-visible:ring-1 focus-visible:ring-focus",
              style.id === current
                ? "border-focus font-medium text-foreground ring-1 ring-focus"
                : "border-theme text-label hover:text-foreground",
            )}
          >
            <canvas
              ref={(element) => {
                canvases.current[index] = element;
              }}
              aria-hidden="true"
              className={clsx(
                "block aspect-square w-full rounded-md bg-foreground/5 object-cover",
                place === "top" ? "object-top" : "object-bottom",
              )}
            />
            <span className="w-full text-center text-balance">{style.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Which of the picture's five colours fills the band: its main one, or a picked one. */
export function BandColorPicker({ name, itemPath, label, isModified, onReset }: ControlProps) {
  const { control } = useFormContext();
  const { field } = useController({
    name,
    control,
  });
  const readout = useReadout(itemPath);
  const picked = Number(field.value ?? BAND_COLOR_AUTO);
  const choices = [BAND_COLOR_AUTO, 0, 1, 2, 3, 4];

  return (
    <div className={CONTROL_CARD_CLASS}>
      <CardLabelHeader label={label} isModified={isModified} onReset={onReset} />
      <div role="group" aria-label={label ?? "Color"} className="flex gap-1.5 p-1.5">
        {choices.map((choice) => {
          const auto = choice === BAND_COLOR_AUTO;
          const color = readout?.five[auto ? readout.main : choice];

          return (
            <button
              key={choice}
              type="button"
              aria-pressed={picked === choice}
              aria-label={auto ? "The image's main color" : `Color ${choice + 1} of the image`}
              title={auto ? "The image's main color" : undefined}
              onClick={() => field.onChange(choice)}
              style={
                color && !auto
                  ? {
                      background: css(color),
                    }
                  : undefined
              }
              className={clsx(
                "h-10 min-w-0 flex-1 rounded-md border text-xs transition-shadow md:h-7 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-focus",
                picked === choice ? "border-focus ring-1 ring-focus" : "border-theme",
                auto && "text-foreground",
              )}
            >
              {auto ? "Auto" : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function helpText(readout: Readout, on: boolean, asked: number, tinted: boolean) {
  if (!on) {
    return "Off";
  }

  if (readout.veil > 0) {
    return `Veil added: ${readout.veil} %`;
  }

  return tinted && readout.tint > asked ? `Tint raised to ${readout.tint} %` : "Nothing added";
}

/** The readability switch, with what it had to add and the weakest contrast left. */
export function BandReadableSwitch({ name, itemPath, label }: ControlProps) {
  const { register, control } = useFormContext();
  const readout = useReadout(itemPath);
  const item = useWatch({
    control,
    name: itemPath,
  }) as BandItem | undefined;

  return (
    <div className={clsx(CONTROL_CARD_CLASS, "p-2.5")}>
      <label className="flex items-center justify-between gap-2 text-base md:text-xs">
        <span className="text-foreground">{label}</span>
        <ToggleSwitch inputProps={register(name)} />
      </label>
      {readout && (
        <p className="mt-1.5 flex flex-wrap justify-between gap-x-2 text-[11px] leading-4 text-label">
          <span>{helpText(readout, item?.readable !== false, item?.amount ?? 0, item?.fill === "tint")}</span>
          <span className={clsx(!readout.good && "font-medium text-foreground")}>
            Weakest spot {readout.weakest.toFixed(1)} · {readout.good ? "Good" : "Too low"}
          </span>
        </p>
      )}
    </div>
  );
}
