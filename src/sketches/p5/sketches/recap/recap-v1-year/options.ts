export const formValues = {
  view: "wall",
  year: 2026,
  scope: "made",
  favoritesOnly: false,
  motion: "build",
  words: {
    title: "",
    caption: ""
  },
  layout: {
    columns: 0,
    gap: 0.004,
    margin: 0.06
  },
  inkColor: [
    255,
    255,
    255
  ],
  backgroundColor: [
    0,
    0,
    0
  ]
};

export const formConfiguration: Record<string, any> = {
  view: {
    component: "select",
    label: "View",
    options: [
      {
        value: "wall",
        label: "The wall — every sketch, in order"
      },
      {
        value: "months",
        label: "One a month"
      },
      {
        value: "numbers",
        label: "The numbers"
      }
    ]
  },
  year: {
    component: "slider",
    label: "Year",
    min: 2025,
    max: 2035,
    step: 1
  },
  scope: {
    component: "select",
    label: "Which sketches",
    options: [
      {
        value: "made",
        label: "Made that year (migration days left out)"
      },
      {
        value: "dated",
        label: "Dated that year (migration days included)"
      },
      {
        value: "all",
        label: "Everything up to that year"
      }
    ]
  },
  favoritesOnly: {
    component: "checkbox",
    label: "Favourites only"
  },
  motion: {
    component: "select",
    label: "Motion",
    options: [
      {
        value: "build",
        label: "Builds up, holds, clears (video)"
      },
      {
        value: "still",
        label: "Complete on every frame (image)"
      }
    ]
  },
  words: {
    component: "nested-object",
    label: "Words",
    fields: {
      title: {
        component: "text",
        label: "Title (empty: the year)"
      },
      caption: {
        component: "text",
        label: "Caption (empty: the count)"
      }
    }
  },
  layout: {
    component: "nested-object",
    label: "Layout",
    fields: {
      columns: {
        component: "slider",
        label: "Wall columns (0: fitted)",
        min: 0,
        max: 40,
        step: 1
      },
      gap: {
        component: "slider",
        label: "Gap (fraction of the width)",
        min: 0,
        max: 0.02,
        step: 0.001
      },
      margin: {
        component: "slider",
        label: "Margin (fraction of the width)",
        min: 0.02,
        max: 0.12,
        step: 0.005
      }
    }
  },
  inkColor: {
    component: "color",
    label: "Ink"
  },
  backgroundColor: {
    component: "background",
    label: "Background color"
  }
};
