import React from "react";
import clsx from "clsx";
import { ArrowLeft, ArrowRight, Plus, Trash2 } from "lucide-react";
import { useController, useFormContext, useWatch } from "react-hook-form";

import { framingOf, HOLD, MAX_SHOTS, type Shot, shotOf, ZOOM } from "@/lib/closeUp/framing";
import { STAGE_WIDTH, watchStage } from "@/lib/closeUp/stage";
import { findEmbeddableSketch } from "@/lib/sketchLayerCatalogue";
import { resolveRelativePath } from "../../../../utils/resolveRelativePath";
import { CONTROL_CARD_CLASS } from "../../constants/control-bar";
import type { CloseUpsConfig } from "../../constants/field-config";
import { CardLabelHeader } from "../ControlChrome";
import SliderInput from "../ControlledSliderInput/SliderInput";

type ControlledCloseUpsProps = {
  name: string;
  config: CloseUpsConfig;
  label?: string;
  isModified: boolean;
  onReset: (event: React.MouseEvent) => void;
};

type Drag = { kind: "move" | "zoom"; index: number; dx: number; dy: number; shot: Shot };

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const round = (value: number) => Math.round(value * 1000) / 1000;

function ratioOf(format: unknown): number {
  const [w, h] = String(format).split(":").map(Number);

  return w > 0 && h > 0 ? w / h : 4 / 5;
}

/** The size of the picture these settings play in: their slide's own, or the document's. */
function usePictureAspect(name: string): number {
  const slide = /^slides\.\d+/.exec(name)?.[0];
  const [own, root] = useWatch({ name: [slide ? `${slide}.size` : "size", "size"] });
  const size = own?.width && own?.height ? own : root;

  return size?.width > 0 && size?.height > 0 ? size.width / size.height : 9 / 16;
}

/**
 * Close-ups framed on the sketch as it plays: an outline per close-up, dragged
 * to move it and by its corner to come nearer, numbered in the order the
 * camera goes through them.
 */
export default function ControlledCloseUps({ name, config, label, isModified, onReset }: ControlledCloseUpsProps) {
  const { control } = useFormContext();
  const { field } = useController({ control, name });
  const path = (relative: string) => resolveRelativePath(name, relative) ?? name;
  const [sketch, format, inside] = useWatch({
    control,
    name: [path(config.sketch), path(config.format), path(config.inside)],
  });
  const aspect = usePictureAspect(name);
  const sketchAspect = ratioOf(format);
  const shots: Shot[] = (Array.isArray(field.value) ? field.value : []).map(shotOf);
  const [selected, setSelected] = React.useState(0);
  const current = Math.min(selected, shots.length - 1);
  const stage = React.useRef<HTMLDivElement>(null);
  const live = React.useRef<HTMLCanvasElement>(null);
  const drag = React.useRef<Drag | null>(null);
  const thumbnail = findEmbeddableSketch(sketch)?.thumbnail;

  React.useEffect(
    () =>
      watchStage((picture, width, height) => {
        const canvas = live.current;

        if (!canvas) {
          return;
        }

        const rows = Math.round((STAGE_WIDTH * height) / width);

        if (canvas.width !== STAGE_WIDTH || canvas.height !== rows) {
          canvas.width = STAGE_WIDTH;
          canvas.height = rows;
        }

        canvas.getContext("2d")?.drawImage(picture, 0, 0, STAGE_WIDTH, rows);
      }),
    [],
  );

  const framing = (shot: Shot) => framingOf(shot, aspect, sketchAspect, inside !== false);

  const write = (index: number, change: Partial<Shot>) => {
    field.onChange(
      shots.map((shot, at) => {
        if (at !== index) {
          return shot;
        }

        const next = shotOf({ ...shot, ...change });

        return {
          point: { x: round(next.point.x), y: round(next.point.y) },
          zoom: round(next.zoom),
          hold: round(next.hold),
        };
      }),
    );
  };

  /** The middle of what is shown: a point kept in by the edge would not follow the next drag. */
  const middleOf = (shot: Shot) => {
    const { x, y, w, h } = framing(shot);

    return { x: x + w / 2, y: y + h / 2 };
  };

  const placeOf = (event: React.PointerEvent) => {
    const box = stage.current?.getBoundingClientRect();

    return box?.width && box.height
      ? { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height }
      : { x: 0.5, y: 0.5 };
  };

  const start = (event: React.PointerEvent, index: number, kind: Drag["kind"]) => {
    event.preventDefault();
    event.stopPropagation();
    // preventDefault keeps the focus away, and the arrow keys need it.
    (event.currentTarget.closest("[data-shot]") as HTMLElement | null)?.focus({ preventScroll: true });
    stage.current?.setPointerCapture?.(event.pointerId);
    setSelected(index);

    const at = placeOf(event);
    const middle = middleOf(shots[index]);

    drag.current = { kind, index, dx: middle.x - at.x, dy: middle.y - at.y, shot: { ...shots[index], point: middle } };
  };

  const move = (event: React.PointerEvent) => {
    const now = drag.current;

    if (!now) {
      return;
    }

    const at = placeOf(event);

    if (now.kind === "move") {
      write(now.index, { point: { x: at.x + now.dx, y: at.y + now.dy } });
      return;
    }

    // The corner follows the pointer, the middle stays: read along the longer way.
    const { point } = now.shot;
    const whole = framingOf({ ...now.shot, zoom: 1 }, aspect, sketchAspect, false);
    const share = Math.max((2 * (at.x - point.x)) / whole.w, (2 * (at.y - point.y)) / whole.h, 0.05);

    write(now.index, { point, zoom: 1 / share });
  };

  const stop = () => {
    drag.current = null;
  };

  const press = (event: React.KeyboardEvent, index: number) => {
    const shot = shots[index];
    const arrow = ARROWS[event.key];

    if (arrow) {
      const step = event.shiftKey ? 0.1 : 0.01;
      const middle = middleOf(shot);

      event.preventDefault();
      write(index, { point: { x: middle.x + arrow[0] * step, y: middle.y + arrow[1] * step } });
    } else if (event.key === "+" || event.key === "=" || event.key === "-") {
      event.preventDefault();
      write(index, { zoom: shot.zoom * (event.key === "-" ? 1 / 1.05 : 1.05) });
    }
  };

  const add = () => {
    const last = shots[current] ?? shotOf(null);
    const { x, y } = last.point;

    // Across from the one it follows: on top of it, it could not be seen.
    field.onChange([
      ...shots.slice(0, current + 1),
      { ...last, point: { x: round(1 - x), y: round(Math.abs(y - 0.5) < 0.1 ? 0.25 : 1 - y) } },
      ...shots.slice(current + 1),
    ]);
    setSelected(current + 1);
  };

  const remove = () => {
    field.onChange(shots.filter((_, index) => index !== current));
    setSelected(Math.max(0, current - 1));
  };

  const shift = (by: number) => {
    const next = shots.slice();
    const [shot] = next.splice(current, 1);

    next.splice(current + by, 0, shot);
    field.onChange(next);
    setSelected(current + by);
  };

  const tool =
    "flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-label transition-colors hover:bg-hover hover:text-foreground disabled:pointer-events-none disabled:opacity-30 md:h-6 md:w-6";

  return (
    <div className={CONTROL_CARD_CLASS}>
      <CardLabelHeader label={label} isModified={isModified} onReset={onReset} holdResetPlace />

      <div className="flex flex-col gap-1.5 p-1.5">
        <div
          ref={stage}
          role="group"
          aria-label={config.label}
          className="relative mx-auto w-full touch-none select-none overflow-hidden rounded-md bg-foreground/10 bg-cover bg-center"
          style={{
            aspectRatio: String(sketchAspect),
            maxWidth: `${Math.min(1, sketchAspect) * 20}rem`,
            backgroundImage: thumbnail ? `url("${thumbnail}")` : undefined,
          }}
          onPointerMove={move}
          onPointerUp={stop}
          onPointerCancel={stop}
        >
          <canvas ref={live} width={1} height={1} className="pointer-events-none absolute inset-0 h-full w-full" />

          {shots.map((shot, index) => {
            const { x, y, w, h } = framing(shot);
            const on = index === current;

            return (
              <div
                key={index}
                data-shot={index}
                role="button"
                tabIndex={0}
                aria-pressed={on}
                aria-label={`Close-up ${index + 1}: arrow keys move it, plus and minus zoom`}
                onFocus={() => setSelected(index)}
                onKeyDown={(event) => press(event, index)}
                onPointerDown={(event) => start(event, index, "move")}
                className={clsx(
                  "absolute cursor-move rounded-xs border-2 focus:outline-hidden",
                  // Light within dark, to be seen on any sketch; the rest dims around the one being framed.
                  on
                    ? "z-10 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.8),0_0_0_100rem_rgb(0_0_0/0.35)]"
                    : "border-white shadow-[0_0_0_1px_rgb(0_0_0/0.6)]",
                )}
                style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }}
              >
                <span
                  className={clsx(
                    "absolute left-0 top-0 min-w-4 px-1 text-center text-[10px] leading-4 tabular-nums",
                    on ? "bg-white text-black" : "bg-black/70 text-white",
                  )}
                >
                  {index + 1}
                </span>
                {on && (
                  <span
                    data-corner
                    onPointerDown={(event) => start(event, index, "zoom")}
                    className="absolute -bottom-3 -right-3 flex h-7 w-7 cursor-nwse-resize items-center justify-center"
                  >
                    <span className="h-3 w-3 rounded-full border-2 border-black bg-white" />
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-0.5">
          <span className="min-w-0 flex-1 truncate px-1 text-label">
            {shots.length ? `Close-up ${current + 1} of ${shots.length}` : "No close-up"}
          </span>
          <button type="button" className={tool} disabled={current <= 0} onClick={() => shift(-1)} title="Earlier">
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className={tool}
            disabled={current < 0 || current >= shots.length - 1}
            onClick={() => shift(1)}
            title="Later"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button type="button" className={tool} disabled={!shots.length} onClick={remove} title="Remove this close-up">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className={tool}
            disabled={shots.length >= MAX_SHOTS}
            onClick={add}
            title="Add a close-up"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        {shots[current] && (
          <>
            <SliderInput
              label="Zoom"
              value={shots[current].zoom}
              min={ZOOM.min}
              max={ZOOM.max}
              step={0.05}
              onChange={(zoom) => write(current, { zoom })}
            />
            <SliderInput
              label="Time, times the others'"
              value={shots[current].hold}
              min={HOLD.min}
              max={HOLD.max}
              step={0.1}
              onChange={(hold) => write(current, { hold })}
            />
          </>
        )}
      </div>
    </div>
  );
}
