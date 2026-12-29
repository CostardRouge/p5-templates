import metadata from "@/sketches/metadata.json";
import { buildRecap, monthName, recapSeries, seriesTitle, type RecapSketch } from "@/lib/recap/recap";

export const formValues = {
  view: "family",
  picks: [] as string[],
  series: "iridescent",
  month: 11,
  year: 2026,
  motion: "still",
  wall: {
    columns: 5,
    skip: 0,
    shift: true,
  },
};

// The families a sheet can show: every one of two sketches or more, by name.
const families = recapSeries(
  buildRecap(metadata as RecapSketch[], {
    year: 9999,
    scope: "all",
  }),
  {
    min: 2,
  },
)
  .map((family) => ({
    value: family.name,
    label: `${seriesTitle(family.name)} · ${family.sketches.length}`,
  }))
  .sort((a, b) => a.label.localeCompare(b.label));

// What his own list switches off: the rule it replaces.
const followsTheView = (field: string) => ({
  field,
  equals: "",
  note: "Your own list of sketches is shown. Give it back to the view to use this again.",
});

export const formConfiguration: Record<string, any> = {
  view: {
    component: "select",
    display: "tiles",
    label: "View",
    options: [
      {
        value: "family",
        label: "A family, side by side",
        short: "Family",
        picture: "strips",
      },
      {
        value: "month",
        label: "A month, one band each",
        short: "Month",
        picture: "bands",
      },
      {
        value: "year",
        label: "A year in colors",
        short: "Year",
        picture: "lines",
      },
      {
        value: "wall",
        label: "The latest, on a wall",
        short: "Wall",
        picture: "wall",
      },
      {
        value: "one",
        label: "One sketch",
        short: "One",
        picture: "cover",
      },
      {
        value: "few",
        label: "A few sketches, side by side",
        short: "A few",
        picture: "few",
      },
    ],
  },
  picks: {
    component: "sketch-list",
    label: "Sketches",
    rule: "recap",
    limit: 120,
  },
  series: {
    component: "select",
    label: "Family",
    options: families,
    visibleWhen: {
      field: "view",
      in: ["family"],
    },
    inactiveUnless: followsTheView("picks"),
  },
  month: {
    component: "select",
    label: "Month",
    asNumber: true,
    options: Array.from(
      {
        length: 12,
      },
      (_, index) => ({
        value: index + 1,
        label: monthName(index),
      }),
    ),
    visibleWhen: {
      field: "view",
      in: ["month"],
    },
    inactiveUnless: followsTheView("picks"),
  },
  year: {
    component: "slider",
    label: "Year",
    min: 2025,
    max: 2035,
    step: 1,
    visibleWhen: {
      field: "view",
      in: ["month", "year"],
    },
    inactiveUnless: followsTheView("picks"),
  },
  motion: {
    component: "select",
    label: "Motion",
    options: [
      {
        value: "still",
        label: "Complete on every frame (image)",
      },
      {
        value: "build",
        label: "Slides in, holds, slides out (video)",
      },
      {
        value: "scroll",
        label: "The wall travels right to left (video)",
      },
      {
        value: "fill",
        label: "The wall fills tile by tile (video)",
      },
    ],
  },
  wall: {
    component: "nested-object",
    label: "Wall",
    visibleWhen: {
      field: "view",
      in: ["wall"],
    },
    fields: {
      columns: {
        component: "slider",
        label: "Columns",
        min: 2,
        max: 10,
        step: 1,
      },
      skip: {
        component: "slider",
        label: "Skip the latest",
        min: 0,
        max: 40,
        step: 1,
        inactiveUnless: followsTheView("../picks"),
      },
      shift: {
        component: "checkbox",
        label: "Every other row moved by half a tile",
      },
    },
  },
};
