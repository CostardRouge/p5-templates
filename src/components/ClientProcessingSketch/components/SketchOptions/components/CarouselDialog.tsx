"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Eye, Square, X } from "lucide-react";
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
  COVER_SECONDS,
  type BandPlace,
  type BandWords,
  type CarouselInput,
  type CarouselKind,
  type CarouselLook,
  type CarouselPicks,
  type Ending,
  type QrPlace,
  type SheetArea,
} from "@/lib/carousel/carousel";
import { needsLayers, playsSteps, REEL_TRANSITION_NAMES, type Opening, type OpensOn } from "@/lib/carousel/openings";
import { buildRecap, monthName, recapSeries, seriesTitle } from "@/lib/recap/recap";
import LookSwatch from "./ContentItems/components/ControlledPalettePicker/LookSwatch";

/** Draws the slides of a carousel that is not made yet, and hands each over as a small picture. */
export type CarouselPreviewer = (
  document: Record<string, unknown>,
  onSlide: (index: number, dataUrl: string | null) => void,
  signal: AbortSignal,
) => Promise<void>;

type CarouselDialogProps = {
  /** What the sketch is now, read once: the page behind does not change while this is open. */
  input: CarouselInput;
  slideCount: number;
  onBuild: (document: Record<string, unknown>) => void;
  /** Absent where the slides cannot be drawn ahead: the dialog then only names them. */
  onPreview?: CarouselPreviewer;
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

const PLACE_NAMES: Record<BandPlace, string> = {
  bottom: "Bottom",
  top: "Top",
};

const AREA_NAMES: Record<SheetArea, string> = {
  under: "Under it",
  fill: "Beside it, full cells",
  whole: "Beside it, whole frames",
};

/** The covers of a step by step, set out by what they show. */
const OPENING_GROUPS: { name: string; openings: Partial<Record<Opening, string>> }[] = [
  {
    name: "The steps, one after the other",
    openings: {
      rush: "Faster and faster",
      ...REEL_TRANSITION_NAMES,
      window: "In a window, on their blur",
    },
  },
  {
    name: "The steps, all at once",
    openings: {
      strips: "Side by side",
      grid: "On a grid",
      thumbs: "Small, beside the result",
    },
  },
  {
    name: "Before and after",
    openings: {
      split: "One wiped over the other",
      grow: "Growing from one to the other",
      result: "The result alone",
    },
  },
];

const OPENS_ON_NAMES: Record<OpensOn, string> = {
  result: "The result",
  start: "The start",
};

const WORDS_NAMES: Record<BandWords, string> = {
  steps: "Follow the steps",
  fixed: "The cover title",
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

type Tick<T> = {
  value: T;
  label: string;
  /** Ticks of one group stand together, under its name. */
  group?: string;
  /** A palette is shown by its colors, before its name. */
  look?: CarouselLook;
};

/**
 * Tick what goes on a slide; the numbers say in which order. Ticks that come
 * from several groups of the form are set out group by group, each under the
 * name the inspector gives it, so a control is found where it is known to be.
 */
function TickList<T>({
  items,
  picked,
  limit,
  onChange,
}: {
  items: Tick<T>[];
  picked: T[];
  limit: number;
  onChange: (picked: T[]) => void;
}) {
  const groups = new Map<string, Tick<T>[]>();

  for (const item of items) {
    const key = item.group ?? "";

    groups.set(key, [...(groups.get(key) ?? []), item]);
  }

  const grouped = groups.size > 1;
  const tick = (item: Tick<T>) => {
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
          "focus:outline-hidden focus-visible:ring-1 focus-visible:ring-focus disabled:opacity-40",
          on ? "border-focus text-foreground" : "border-theme text-label hover:text-foreground",
        )}
      >
        {on && <span className="tabular-nums text-label">{rank + 1}</span>}
        {item.look && <LookSwatch look={item.look} className="h-4 w-9 shrink-0 rounded-[5px] p-[1.5px]" />}
        {item.label}
      </button>
    );
  };

  // The padding is the room a focus ring needs: a ring is drawn outside its
  // button, and a box that scrolls cuts whatever passes its edge.
  return (
    <div className="-m-1 max-h-[42vh] overflow-y-auto p-1">
      {grouped ? (
        <div className="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-[9.5rem_1fr]">
          {[...groups].map(([group, list]) => (
            <Fragment key={group}>
              <span className="pt-1.5 text-xs leading-tight text-label sm:text-right">{group || "General"}</span>
              <div className="flex flex-wrap content-start gap-1.5">{list.map(tick)}</div>
            </Fragment>
          ))}
        </div>
      ) : (
        <div className="flex flex-wrap content-start gap-1.5">{items.map(tick)}</div>
      )}
    </div>
  );
}

/**
 * Turns the open sketch into a carousel: pick a kind, a few options, and the
 * slides are written in the document. The slides it will make are named at the
 * foot before anything changes (`src/lib/carousel/carousel.ts` builds them).
 */
export default function CarouselDialog({ input, slideCount, onBuild, onPreview, onClose }: CarouselDialogProps) {
  const choices = useMemo(() => carouselChoices(input.configuration, input.values), [input]);
  const kinds = kindsOf(input.document.name);
  const [kind, setKind] = useState<CarouselKind>(kinds[0]);
  const [picksOf, setPicksOf] = useState<Partial<Record<CarouselKind, CarouselPicks>>>({});
  // One for every kind: where the band stands is his taste, not the kind's.
  const [place, setPlace] = useState<BandPlace | null>(null);
  // Held: the picks are what the carousel is built from, and a carousel built
  // again at every render would be a new one each time to whatever keeps it.
  const picks = useMemo(() => {
    const own = picksOf[kind] ?? defaultPicks(kind, choices, input);

    return place
      ? {
          ...own,
          place,
        }
      : own;
  }, [picksOf, kind, choices, input, place]);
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

  // The slides drawn ahead, asked for with a button and never on their own:
  // eight slides of a heavy sketch at every tick would freeze the window in
  // which one is still choosing. They belong to the carousel they were drawn
  // from, and each carousel keeps its own for as long as the dialog is open:
  // another kind or another pick hides them, coming back shows them again.
  // Keyed by what was built, so picks that change no slide lose nothing.
  const [shots, setShots] = useState<Record<string, (string | null)[]>>({});
  const drawn = useMemo(() => (result.ok ? JSON.stringify(result.document) : ""), [result]);
  const [previewing, setPreviewing] = useState(false);
  const run = useRef<AbortController | null>(null);
  const pictures = shots[drawn];
  const size = input.document.size as { width?: number; height?: number } | undefined;
  const shape = size?.width && size?.height ? size.width / size.height : 4 / 5;
  // A new carousel stops the drawing of the old one, which keeps the slides it has.
  useEffect(() => () => run.current?.abort(), [drawn]);

  const preview = () => {
    if (!onPreview || !result.ok) {
      return;
    }

    const controller = new AbortController();

    run.current?.abort();
    run.current = controller;
    setShots((held) => ({
      ...held,
      [drawn]: held[drawn] ?? [],
    }));
    setPreviewing(true);
    onPreview(
      result.document,
      (index, dataUrl) =>
        setShots((held) => {
          const next = [...(held[drawn] ?? [])];

          next[index] = dataUrl;

          return {
            ...held,
            [drawn]: next,
          };
        }),
      controller.signal,
    ).finally(() => {
      if (run.current === controller) {
        run.current = null;
        setPreviewing(false);
      }
    });
  };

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
                  group: step.group,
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
                <Row label="Sheet and band">
                  <select
                    className={clsx(FIELD, "max-w-72")}
                    value={picks.area}
                    onChange={(event) =>
                      patch({
                        area: event.target.value as SheetArea,
                      })
                    }
                  >
                    {(Object.keys(AREA_NAMES) as SheetArea[]).map((area) => (
                      <option key={area} value={area}>
                        {AREA_NAMES[area]}
                      </option>
                    ))}
                  </select>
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

            <Row label="Band">
              <select
                className={clsx(FIELD, "max-w-72")}
                value={picks.place}
                onChange={(event) => setPlace(event.target.value as BandPlace)}
              >
                {(Object.keys(PLACE_NAMES) as BandPlace[]).map((entry) => (
                  <option key={entry} value={entry}>
                    {PLACE_NAMES[entry]}
                  </option>
                ))}
              </select>
            </Row>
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
            {kind === "steps" && picks.cover.trim() && (
              <>
                <Row label="Cover">
                  <select
                    className={clsx(FIELD, "max-w-72")}
                    value={picks.opening}
                    onChange={(event) =>
                      patch({
                        opening: event.target.value as Opening,
                      })
                    }
                  >
                    {OPENING_GROUPS.map((group) => (
                      <optgroup key={group.name} label={group.name}>
                        {(Object.keys(group.openings) as Opening[]).map((opening) => (
                          <option key={opening} value={opening} disabled={!input.canRepeat && needsLayers(opening)}>
                            {group.openings[opening]}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </Row>
                {playsSteps(picks.opening) && (
                  <>
                    <Row label="First image">
                      <select
                        className={clsx(FIELD, "max-w-72")}
                        value={picks.opensOn}
                        onChange={(event) =>
                          patch({
                            opensOn: event.target.value as OpensOn,
                          })
                        }
                      >
                        {(Object.keys(OPENS_ON_NAMES) as OpensOn[]).map((entry) => (
                          <option key={entry} value={entry}>
                            {OPENS_ON_NAMES[entry]}
                          </option>
                        ))}
                      </select>
                    </Row>
                    <Row label="Cover words">
                      <select
                        className={clsx(FIELD, "max-w-72")}
                        value={picks.words}
                        onChange={(event) =>
                          patch({
                            words: event.target.value as BandWords,
                          })
                        }
                      >
                        {(Object.keys(WORDS_NAMES) as BandWords[]).map((entry) => (
                          <option key={entry} value={entry}>
                            {WORDS_NAMES[entry]}
                          </option>
                        ))}
                      </select>
                    </Row>
                  </>
                )}
                <Row label="Cover duration (s)">
                  <NumberField
                    value={picks.seconds}
                    min={COVER_SECONDS.min}
                    max={COVER_SECONDS.max}
                    step={0.5}
                    onChange={(seconds) =>
                      patch({
                        seconds,
                      })
                    }
                  />
                </Row>
              </>
            )}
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
          {pictures && result.ok ? (
            <ol className="-m-1 flex gap-2 overflow-x-auto p-1" aria-label="The slides, drawn ahead">
              {names.map((name, index) => (
                <li key={index} className="flex w-24 shrink-0 flex-col gap-1">
                  <span
                    className={clsx(
                      "block w-full overflow-hidden rounded-md border border-theme bg-hover/40",
                      pictures[index] === undefined && previewing && "animate-pulse",
                    )}
                    style={{
                      aspectRatio: shape,
                    }}
                  >
                    {pictures[index] && <img src={pictures[index]} alt="" className="h-full w-full object-cover" />}
                  </span>
                  <span className="truncate text-[11px] text-label" title={name}>
                    {index + 1}. {name}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-xs text-label" aria-live="polite">
              {result.ok ? names.join("  ·  ") : result.reason}
            </p>
          )}
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-label/70">
              {slideCount > 0
                ? `Replaces your ${slideCount} ${slideCount === 1 ? "slide" : "slides"}. Undo brings them back.`
                : ""}
            </span>
            {onPreview && (
              <button
                type="button"
                disabled={!result.ok}
                onClick={previewing ? () => run.current?.abort() : preview}
                className="ml-auto flex shrink-0 items-center gap-1.5 rounded-lg border border-theme px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-hover disabled:opacity-40"
              >
                {previewing ? <Square className="h-3 w-3" /> : <Eye className="h-3.5 w-3.5" />}
                {previewing ? "Stop" : "Preview"}
              </button>
            )}
            <button
              type="button"
              disabled={!result.ok || previewing}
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
