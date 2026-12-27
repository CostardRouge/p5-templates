export const formValues = {
  view: "family",
  year: 2026,
  month: 11,
  series: "iridescent",
  sketch: "",
  motion: "still",
  wall: {
    columns: 5,
    skip: 0,
    shift: true,
  },
};

export const formConfiguration: Record<string, any> = {
  view: {
    component: "select",
    label: "View",
    options: [
      {
        value: "family",
        label: "A family, side by side",
      },
      {
        value: "month",
        label: "A month, one band each",
      },
      {
        value: "year",
        label: "A year in colors",
      },
      {
        value: "wall",
        label: "The latest, on a wall",
      },
      {
        value: "one",
        label: "One sketch",
      },
      {
        value: "few",
        label: "A few sketches, side by side",
      },
    ],
  },
  series: {
    component: "text",
    label: "Family",
  },
  month: {
    component: "slider",
    label: "Month",
    min: 1,
    max: 12,
    step: 1,
  },
  year: {
    component: "slider",
    label: "Year",
    min: 2025,
    max: 2035,
    step: 1,
  },
  sketch: {
    component: "text",
    label: "Sketch, or a few with commas between",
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
      },
      shift: {
        component: "checkbox",
        label: "Every other row moved by half a tile",
      },
    },
  },
};
