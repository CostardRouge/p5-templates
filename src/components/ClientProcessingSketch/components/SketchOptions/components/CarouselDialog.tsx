"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, X } from "lucide-react";
import clsx from "clsx";

import {
  buildCarousel,
  carouselChoices,
  defaultPicks,
  kindsOf,
  ENDINGS,
  QR_PLACES,
  MAX_PALETTES,
  MAX_PANELS,
  MAX_STEPS,
  type CarouselInput,
  type CarouselKind,
  type CarouselPicks,
  type Ending,
  type QrPlace,
} from "@/lib/carousel/carousel";
import { buildRecap, monthName, recapSeries, seriesTitle } from "@/lib/recap/recap";

type CarouselDialogProps = {
  /** What the sketch is now, read once: the page behind does not change while this is open. */
  input: CarouselInput;
  slideCount: number;
  onBuild: (document: Record<string, unknown>) => void;
  onClose: () => void;
};

const ENDING_NAMES: Record<Ending, string> = {
  wall: "My latest sketches, travelling",
  grid: "My latest sketches, filling a grid",
  signature: "My name on the piece, soft",
  thumbnail: "The piece, small on its own blur",
  replay: "The slides again, in a window",
  next: "Two other sketches",
  code: "A QR code to this sketch",
};

const QR_NAMES: Record<QrPlace, string> = {
  none: "None",
  top: "Top",
  center: "Middle",
  "top-left": "Top left",
  "top-right": "Top right",
  "bottom-left": "Bottom left",
  "bottom-right": "Bottom right",
};

const KINDS: Record<CarouselKind, { title: string; line: string }> = {
  steps: {
    title: "Step by step",
    line: "One control comes in on each slide.",
  },
  slider: {
    title: "One slider",
    line: "The same picture, one value moved.",
  },
  palettes: {
    title: "Palette switch",
    line: "The same picture in other colors.",
  },
  sheet: {
    title: "Contact sheet",
    line: "The whole loop, then one frame up close.",
  },
  panorama: {
    title: "Panorama",
    line: "One frame running over several slides.",
  },
  family: {
    title: "A family",
    line: "One cut of every version, then each on its own.",
  },
  month: {
    title: "A month",
    line: "One band of every sketch made that month, then each on its own.",
  },
  year: {
    title: "A year",
    line: "One line of color for every sketch, then one sketch a month.",
  },
};

const FIELD =
  "rounded-lg border border-theme bg-hover/30 px-2 py-1.5 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-focus";

/** What a kind looks like, in a few rectangles. */
function Sketchlet({ kind }: { kind: CarouselKind }) {
  const cells: Record<CarouselKind, [number, number, number, number, number][]> = {
    steps: [0, 1, 2, 3].map((i) => [2 + i * 12, 22 - i * 6, 9, 10 + i * 6, 0.3 + i * 0.2]),
    slider: [
      [2, 15, 45, 2, 0.35],
      [28, 9, 5, 14, 1],
    ],
    palettes: [0, 1, 2, 3, 4].map((i) => [2 + i * 9, 3, 9, 28, [0.25, 0.9, 0.45, 0.7, 0.15][i]]),
    sheet: Array.from(
      {
        length: 15,
      },
      (_, i) => [2 + (i % 5) * 9.2, 3 + Math.floor(i / 5) * 9.6, 8, 8.4, i === 7 ? 1 : 0.28],
    ),
    panorama: [
      [2, 6, 14, 22, 0.75],
      [17.5, 6, 14, 22, 0.5],
      [33, 6, 14, 22, 0.3],
    ],
    family: [0, 1, 2, 3, 4, 5].map((i) => [2 + i * 7.6, 3, 6.8, 28, 0.25 + (i % 3) * 0.3]),
    month: [0, 1, 2, 3].map((i) => [2, 3 + i * 7.2, 45, 6.2, 0.25 + ((i * 2) % 5) * 0.18]),
    year: Array.from(
      {
        length: 14,
      },
      (_, i) => [2, 3 + i * 2, 45, 1.4, 0.2 + ((i * 3) % 5) * 0.18],
    ),
  };

  return (
    <svg viewBox="0 0 49 34" className="h-9 w-13" aria-hidden="true">
      {cells[kind].map(([x, y, width, height, opacity]) => (
        <rect
          key={`${x}-${y}`}
          x={x}
          y={y}
          width={width}
          height={height}
          rx={1.2}
          fill="currentColor"
          opacity={opacity}
        />
      ))}
    </svg>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex items-center justify-between gap-3 text-xs text-label">
      <span>{label}</span>
      {children}
    </label>
  );
}

function NumberField({
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <input
      type="number"
      className={clsx(FIELD, "w-24 tabular-nums")}
      value={Number.isNaN(value) ? "" : value}
      min={min}
      max={max}
      step={step}
      onChange={(event) => onChange(event.target.valueAsNumber)}
    />
  );
}

/** Tick what goes on a slide; the numbers say in which order. */
function TickList<T>({
  items,
  picked,
  limit,
  onChange,
}: {
  items: { value: T; label: string }[];
  picked: T[];
  limit: number;
  onChange: (picked: T[]) => void;
}) {
  return (
    <div className="flex max-h-56 flex-wrap content-start gap-1.5 overflow-y-auto">
      {items.map((item) => {
        const rank = picked.indexOf(item.value);
        const on = rank >= 0;

        return (
          <button
            key={String(item.value)}
            type="button"
            aria-pressed={on}
            disabled={!on && picked.length >= limit}
            onClick={() => onChange(on ? picked.filter((value) => value !== item.value) : [...picked, item.value])}
            className={clsx(
              "flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs transition-colors",
              "focus:outline-hidden focus:ring-1 focus:ring-focus disabled:opacity-40",
              on ? "border-focus text-foreground" : "border-theme text-label hover:text-foreground",
            )}
          >
            {on && <span className="tabular-nums text-label">{rank + 1}</span>}
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Turns the open sketch into a carousel: pick a kind, a few options, and the
 * slides are written in the document. The slides it will make are named at the
 * foot before anything changes (`src/lib/carousel/carousel.ts` builds them).
 */
export default function CarouselDialog({ input, slideCount, onBuild, onClose }: CarouselDialogProps) {
  const choices = useMemo(() => carouselChoices(input.configuration, input.values), [input]);
  const kinds = kindsOf(input.document.name);
  const [kind, setKind] = useState<CarouselKind>(kinds[0]);
  const [picksOf, setPicksOf] = useState<Partial<Record<CarouselKind, CarouselPicks>>>({});
  const picks = picksOf[kind] ?? defaultPicks(kind, choices, input.values);
  const result = useMemo(() => buildCarousel(kind, picks, input), [kind, picks, input]);
  const names = result.ok ? (result.document.slides as { name: string }[]).map((slide) => slide.name) : [];
  // The endings these slides cannot have, greyed out: asked of the builder, so
  // the list and the button never disagree.
  const shut = useMemo(() => {
    const ends = (change: Partial<CarouselPicks>) =>
      buildCarousel(
        kind,
        {
          ...picks,
          ...change,
        },
        input,
      ).ok;

    return ends({
      end: false,
    })
      ? ENDINGS.filter(
          (ending) =>
            !ends({
              end: true,
              ending,
            }),
        )
      : [];
  }, [kind, picks, input]);

  const patch = (change: Partial<CarouselPicks>) =>
    setPicksOf((held) => ({
      ...held,
      [kind]: {
        ...picks,
        ...change,
      },
    }));

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const families = useMemo(
    () =>
      kinds.includes("family")
        ? recapSeries(
            buildRecap(input.catalogue ?? [], {
              year: 9999,
              scope: "all",
            }),
            {
              min: 2,
            },
          )
        : [],
    [kinds, input],
  );
  const slider = choices.sliders.find((entry) => entry.path === picks.slider);
  // The other kinds open on a slide of their own, which takes the title.
  const coverless = kind === "steps" || kind === "slider" || kind === "palettes";
  const palette = choices.palettes.find((entry) => entry.path === picks.palette);

  return createPortal(
    <div
      className="fixed inset-0 z-100 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Make a carousel"
    >
      <div className="absolute inset-0 bg-black/50 backdrop-blur-xs" onClick={onClose} />

      <div className="relative z-10 flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-theme bg-background shadow-2xl">
        <div className="flex items-center border-b border-theme px-4 py-3">
          <h2 className="text-sm font-semibold text-foreground">Make a carousel</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="ml-auto rounded-lg p-1.5 text-label transition-colors hover:bg-hover hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-4 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {kinds.map((entry) => (
              <button
                key={entry}
                type="button"
                aria-pressed={entry === kind}
                onClick={() => setKind(entry)}
                className={clsx(
                  "flex flex-col gap-2 rounded-xl border p-2.5 text-left transition-colors",
                  "focus:outline-hidden focus:ring-1 focus:ring-focus",
                  entry === kind
                    ? "border-focus text-foreground ring-1 ring-focus"
                    : "border-theme text-label hover:text-foreground",
                )}
              >
                <Sketchlet kind={entry} />
                <span className="text-xs font-medium">{KINDS[entry].title}</span>
              </button>
            ))}
          </div>

          <p className="text-xs text-label">{KINDS[kind].line}</p>

          <div className="flex flex-col gap-3">
            {kind === "steps" && (
              <TickList
                items={choices.steps.map((step) => ({
                  value: step.path,
                  label: step.name,
                }))}
                picked={picks.steps}
                limit={MAX_STEPS}
                onChange={(steps) =>
                  patch({
                    steps,
                  })
                }
              />
            )}

            {kind === "slider" && slider && (
              <>
                <Row label="Slider">
                  <select
                    className={clsx(FIELD, "max-w-72")}
                    value={picks.slider}
                    onChange={(event) => {
                      const next = choices.sliders.find((entry) => entry.path === event.target.value);

                      if (next) {
                        patch({
                          slider: next.path,
                          from: next.min,
                          to: next.max,
                        });
                      }
                    }}
                  >
                    {choices.sliders.map((entry) => (
                      <option key={entry.path} value={entry.path}>
                        {entry.name}
                      </option>
                    ))}
                  </select>
                </Row>
                <Row label="From">
                  <NumberField
                    value={picks.from}
                    min={slider.min}
                    max={slider.max}
                    step={slider.step}
                    onChange={(from) =>
                      patch({
                        from,
                      })
                    }
                  />
                </Row>
                <Row label="To">
                  <NumberField
                    value={picks.to}
                    min={slider.min}
                    max={slider.max}
                    step={slider.step}
                    onChange={(to) =>
                      patch({
                        to,
                      })
                    }
                  />
                </Row>
                <Row label="Slides">
                  <NumberField
                    value={picks.count}
                    min={3}
                    max={MAX_STEPS}
                    onChange={(count) =>
                      patch({
                        count,
                      })
                    }
                  />
                </Row>
              </>
            )}

            {kind === "palettes" && palette && (
              <>
                {choices.palettes.length > 1 && (
                  <Row label="Palette control">
                    <select
                      className={clsx(FIELD, "max-w-72")}
                      value={picks.palette}
                      onChange={(event) =>
                        patch({
                          palette: event.target.value,
                          looks: (choices.palettes.find((entry) => entry.path === event.target.value)?.options ?? [])
                            .slice(0, 5)
                            .map((option) => option.value),
                        })
                      }
                    >
                      {choices.palettes.map((entry) => (
                        <option key={entry.path} value={entry.path}>
                          {entry.name}
                        </option>
                      ))}
                    </select>
                  </Row>
                )}
                <TickList
                  items={palette.options}
                  picked={picks.looks}
                  limit={MAX_PALETTES}
                  onChange={(looks) =>
                    patch({
                      looks,
                    })
                  }
                />
              </>
            )}

            {kind === "sheet" && (
              <>
                <Row label="Columns">
                  <NumberField
                    value={picks.columns}
                    min={2}
                    max={10}
                    onChange={(columns) =>
                      patch({
                        columns,
                      })
                    }
                  />
                </Row>
                <Row label="Rows">
                  <NumberField
                    value={picks.rows}
                    min={2}
                    max={10}
                    onChange={(rows) =>
                      patch({
                        rows,
                      })
                    }
                  />
                </Row>
                <Row label="Frame to keep">
                  <NumberField
                    value={picks.keep}
                    min={1}
                    max={Math.max(1, picks.columns * picks.rows || 1)}
                    onChange={(keep) =>
                      patch({
                        keep,
                      })
                    }
                  />
                </Row>
              </>
            )}

            {kind === "panorama" && (
              <Row label="Slides across">
                <NumberField
                  value={picks.panels}
                  min={2}
                  max={MAX_PANELS}
                  onChange={(panels) =>
                    patch({
                      panels,
                    })
                  }
                />
              </Row>
            )}

            {kind === "family" && (
              <Row label="Family">
                <select
                  className={clsx(FIELD, "max-w-72")}
                  value={picks.series}
                  onChange={(event) =>
                    patch({
                      series: event.target.value,
                    })
                  }
                >
                  {families.map((family) => (
                    <option key={family.name} value={family.name}>
                      {`${seriesTitle(family.name)} (${family.sketches.length})`}
                    </option>
                  ))}
                </select>
              </Row>
            )}

            {kind === "month" && (
              <Row label="Month">
                <select
                  className={clsx(FIELD, "max-w-72")}
                  value={picks.month}
                  onChange={(event) =>
                    patch({
                      month: Number(event.target.value),
                    })
                  }
                >
                  {Array.from(
                    {
                      length: 12,
                    },
                    (_, month) => (
                      <option key={monthName(month)} value={month + 1}>
                        {monthName(month)}
                      </option>
                    ),
                  )}
                </select>
              </Row>
            )}

            {(kind === "month" || kind === "year") && (
              <Row label="Year">
                <NumberField
                  value={picks.year}
                  min={2025}
                  max={2035}
                  onChange={(year) =>
                    patch({
                      year,
                    })
                  }
                />
              </Row>
            )}

            <Row label={coverless ? "Cover title" : "Title"}>
              <input
                type="text"
                className={clsx(FIELD, "w-52")}
                value={picks.cover}
                placeholder={coverless ? "No cover" : names[0]}
                onChange={(event) =>
                  patch({
                    cover: event.target.value,
                  })
                }
              />
            </Row>
            <Row label="Last slide">
              <select
                className={clsx(FIELD, "max-w-72")}
                value={picks.end ? picks.ending : "none"}
                onChange={(event) =>
                  patch(
                    event.target.value === "none"
                      ? {
                          end: false,
                        }
                      : {
                          end: true,
                          ending: event.target.value as Ending,
                        },
                  )
                }
              >
                <option value="none">None</option>
                {ENDINGS.map((ending) => (
                  <option key={ending} value={ending} disabled={shut.includes(ending)}>
                    {ENDING_NAMES[ending]}
                  </option>
                ))}
              </select>
            </Row>
            {picks.end && (
              <Row label="QR code to the sketch">
                <select
                  className={clsx(FIELD, "max-w-72")}
                  value={picks.ending === "code" && picks.qr === "none" ? "top" : picks.qr}
                  onChange={(event) =>
                    patch({
                      qr: event.target.value as QrPlace,
                    })
                  }
                >
                  {QR_PLACES.filter((place) => place !== "none" || picks.ending !== "code").map((place) => (
                    <option key={place} value={place}>
                      {QR_NAMES[place]}
                    </option>
                  ))}
                </select>
              </Row>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-theme px-4 py-3">
          <p className="text-xs text-label" aria-live="polite">
            {result.ok ? names.join("  ·  ") : result.reason}
          </p>
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-label/70">
              {slideCount > 0
                ? `Replaces your ${slideCount} ${slideCount === 1 ? "slide" : "slides"}. Undo brings them back.`
                : ""}
            </span>
            <button
              type="button"
              disabled={!result.ok}
              onClick={() => {
                if (result.ok) {
                  onBuild(result.document);
                }
              }}
              className="flex shrink-0 items-center gap-1.5 rounded-lg bg-foreground px-3 py-1.5 text-xs font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {result.ok ? `Create ${names.length} slides` : "Create slides"}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
