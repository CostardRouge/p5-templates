import metadata from "@/sketches/metadata.json";
import { buildRecap, monthName, quarterName, recapSeries, seriesTitle, type RecapSketch } from "@/lib/recap/recap";
import { buildGrid, cameraAt, MOVES, movesOf, PRESETS } from "../_grid.js";

export const formValues = {
  videos: {
    play: "always",
    switches: "leave",
    starts: "start",
    still: "frame",
    speed: 1,
    turns: 1,
  },
  camera: MOVES.camera,
  timing: MOVES.timing,
  grid: {
    ...MOVES.grid,
    background: [0, 0, 0],
  },
  sketches: {
    view: "favorites",
    picks: [] as string[],
    series: "iridescent",
    month: 11,
    quarter: 4,
    year: 2026,
    missing: "repeat",
  },
};

/** The camera of a preset's drawing, at even steps of its loop. */
const DRAWN = 40;
const round = (value: number) => Math.round(value * 1000) / 1000;

const presets = PRESETS.map((preset) => {
  const moves = movesOf(preset);
  const plan = buildGrid(moves, 9 / 16);

  return {
    label: preset.label,
    short: preset.name,
    duration: preset.duration,
    set: Object.fromEntries(
      Object.entries(moves).flatMap(([group, values]) =>
        Object.entries(values).map(([key, value]) => [`${group}.${key}`, value]),
      ),
    ),
    picture: {
      cells: plan.cells.map(({ x, y, w, h }, index) => ({
        x: round(x),
        y: round(y),
        w: round(w),
        h: round(h),
        lit: plan.path.includes(index),
      })),
      camera: Array.from({ length: DRAWN + 1 }, (_, step) => {
        const { x, y, w } = cameraAt(plan, step / DRAWN);

        return [x, y, w].map(round);
      }),
    },
  };
});

const families = recapSeries(buildRecap(metadata as RecapSketch[], { year: 9999, scope: "all" }), { min: 2 })
  .map((family) => ({
    value: family.name,
    label: `${seriesTitle(family.name)} · ${family.sketches.length}`,
  }))
  .sort((a, b) => a.label.localeCompare(b.label));

const followsThePeriod = {
  field: "picks",
  equals: "",
  note: "Your own list of sketches is shown. Give it back to the period to use this again.",
};

const TOUR = { field: "animation", in: ["tour"] };
const SOMETIMES = { field: "play", in: ["tile", "grid", "seen"] };

export const formConfiguration: Record<string, any> = {
  preset: {
    component: "presets",
    label: "Preset",
    options: presets,
  },
  videos: {
    component: "nested-object",
    label: "Videos",
    fields: {
      play: {
        component: "select",
        display: "tiles",
        label: "Play",
        options: [
          { value: "always", label: "Every video, all along", short: "Always", picture: "play-always" },
          { value: "tile", label: "Only the tile the camera is on", short: "Tile", picture: "play-tile" },
          { value: "grid", label: "Only once the grid is whole", short: "Grid", picture: "play-grid" },
          { value: "seen", label: "Each from when the camera gets there", short: "Seen", picture: "play-seen" },
          { value: "never", label: "None, stills only", short: "Never", picture: "play-never" },
        ],
      },
      switches: {
        component: "select",
        display: "buttons",
        label: "Switches",
        options: [
          { value: "leave", label: "Leaving" },
          { value: "half", label: "Halfway" },
          { value: "arrive", label: "Arriving" },
        ],
        visibleWhen: SOMETIMES,
      },
      starts: {
        component: "select",
        display: "buttons",
        label: "Starts from",
        options: [
          { value: "start", label: "Beginning" },
          { value: "resume", label: "Where it was" },
        ],
        visibleWhen: SOMETIMES,
      },
      still: {
        component: "select",
        display: "buttons",
        label: "When still",
        options: [
          { value: "frame", label: "Frozen frame" },
          { value: "cover", label: "Cover" },
        ],
        visibleWhen: { field: "play", in: ["tile", "grid", "seen", "never"] },
      },
      speed: {
        component: "slider",
        label: "Speed",
        min: 0.25,
        max: 4,
        step: 0.05,
        visibleWhen: SOMETIMES,
      },
      turns: {
        component: "slider",
        label: "Tile loops",
        min: 1,
        max: 6,
        step: 1,
        visibleWhen: { field: "play", in: ["always"] },
      },
    },
  },
  camera: {
    component: "nested-object",
    label: "Camera",
    fields: {
      animation: {
        component: "select",
        display: "buttons",
        label: "Animation",
        options: [
          { value: "reveal", label: "Reveal" },
          { value: "tour", label: "Tour" },
        ],
      },
      direction: {
        component: "select",
        display: "buttons",
        label: "Direction",
        options: [
          { value: "out", label: "Tile → grid" },
          { value: "in", label: "Grid → tile" },
        ],
      },
      stops: {
        component: "select",
        display: "buttons",
        label: "Stops",
        options: [
          { value: "picked", label: "Picked" },
          { value: "few", label: "A few" },
          { value: "all", label: "All" },
        ],
        visibleWhen: TOUR,
      },
      count: {
        component: "slider",
        label: "How many",
        min: 1,
        max: 20,
        step: 1,
        visibleWhen: [TOUR, { field: "stops", in: ["few"] }],
      },
      order: {
        component: "select",
        label: "Order",
        options: [
          { value: "rows", label: "Row by row" },
          { value: "snake", label: "Snake" },
          { value: "spiral", label: "Spiral from the first tile" },
          { value: "shuffle", label: "Shuffled" },
        ],
        visibleWhen: [TOUR, { field: "stops", in: ["few", "all"] }],
      },
      tiles: {
        component: "cell-picker",
        label: "Tile",
        columns: "../grid/columns",
        rows: "../grid/rows",
        sketches: "../sketches",
        many: [TOUR, { field: "stops", in: ["picked"] }],
      },
      between: {
        component: "select",
        display: "buttons",
        label: "Between",
        options: [
          { value: "glide", label: "Glide" },
          { value: "grid", label: "Grid" },
          { value: "cut", label: "Cut" },
        ],
        visibleWhen: TOUR,
      },
      arc: {
        component: "slider",
        label: "Pull back",
        min: 0,
        max: 1,
        step: 0.05,
        visibleWhen: [TOUR, { field: "between", in: ["glide"] }],
      },
      zoom: {
        component: "slider",
        label: "Zoom (0: grid, 1: tile)",
        min: 0,
        max: 1,
        step: 0.01,
      },
      closest: {
        component: "select",
        display: "buttons",
        label: "Closest view",
        options: [
          { value: "whole", label: "Whole tile" },
          { value: "fill", label: "Fill" },
        ],
      },
      easeZoom: {
        component: "easing",
        label: "Zoom easing",
      },
      easeMove: {
        component: "easing",
        label: "Move easing",
        visibleWhen: [TOUR, { field: "between", in: ["glide"] }],
      },
      end: {
        component: "select",
        display: "buttons",
        label: "Loop end",
        options: [
          { value: "cut", label: "Cut" },
          { value: "back", label: "Travel back" },
        ],
      },
    },
  },
  timing: {
    component: "nested-object",
    label: "Timing, in shares of the loop",
    fields: {
      tile: {
        component: "slider",
        label: "Tile hold",
        min: 0,
        max: 10,
        step: 0.1,
      },
      move: {
        component: "slider",
        label: "Move",
        min: 0,
        max: 10,
        step: 0.1,
      },
      grid: {
        component: "slider",
        label: "Grid hold",
        min: 0,
        max: 10,
        step: 0.1,
      },
    },
  },
  grid: {
    component: "nested-object",
    label: "Grid",
    fields: {
      columns: {
        component: "slider",
        label: "Columns",
        min: 1,
        max: 10,
        step: 1,
      },
      rows: {
        component: "slider",
        label: "Rows",
        min: 1,
        max: 10,
        step: 1,
      },
      gap: {
        component: "slider",
        label: "Gap",
        min: 0,
        max: 0.05,
        step: 0.002,
      },
      cells: {
        component: "select",
        display: "buttons",
        label: "Cells",
        options: [
          { value: "fill", label: "Fill" },
          { value: "keep", label: "Keep 4:5" },
        ],
      },
      background: {
        component: "background",
        label: "Background",
      },
    },
  },
  sketches: {
    component: "nested-object",
    label: "Sketches",
    fields: {
      view: {
        component: "select",
        label: "Period",
        options: [
          { value: "month", label: "A month" },
          { value: "quarter", label: "A quarter" },
          { value: "year", label: "A year" },
          { value: "favorites", label: "Favorites of a year" },
          { value: "wall", label: "The latest" },
          { value: "family", label: "A family" },
        ],
        inactiveUnless: followsThePeriod,
      },
      month: {
        component: "select",
        label: "Month",
        asNumber: true,
        options: Array.from({ length: 12 }, (_, index) => ({ value: index + 1, label: monthName(index) })),
        visibleWhen: { field: "view", in: ["month"] },
        inactiveUnless: followsThePeriod,
      },
      quarter: {
        component: "select",
        label: "Quarter",
        asNumber: true,
        options: Array.from({ length: 4 }, (_, index) => ({ value: index + 1, label: quarterName(index) })),
        visibleWhen: { field: "view", in: ["quarter"] },
        inactiveUnless: followsThePeriod,
      },
      year: {
        component: "slider",
        label: "Year",
        min: 2025,
        max: 2035,
        step: 1,
        visibleWhen: { field: "view", in: ["month", "quarter", "year", "favorites"] },
        inactiveUnless: followsThePeriod,
      },
      series: {
        component: "select",
        label: "Family",
        options: families,
        visibleWhen: { field: "view", in: ["family"] },
        inactiveUnless: followsThePeriod,
      },
      picks: {
        component: "sketch-list",
        label: "Sketches",
        rule: "recap",
        limit: 100,
      },
      missing: {
        component: "select",
        display: "buttons",
        label: "Empty cells",
        options: [
          { value: "repeat", label: "Repeat" },
          { value: "empty", label: "Leave empty" },
        ],
      },
    },
  },
};
