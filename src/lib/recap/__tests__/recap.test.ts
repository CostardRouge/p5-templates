import metadata from "@/sketches/metadata.json";

import { LINEAGE } from "@/lib/timeline/timeline";

import {
  arrivalDays,
  buildRecap,
  parseCovers,
  parseList,
  parseRecapKey,
  recapKey,
  recapSeries,
  recapInput,
  recapSlices,
  seriesLineage,
  seriesTitle,
  sketchLabel,
  wallColumns,
  type RecapSketch,
} from "../recap";

function sketch(name: string, createdAt: string, more: Partial<RecapSketch> = {}): RecapSketch {
  return {
    name,
    engine: "p5",
    category: null,
    createdAt,
    hasThumbnail: true,
    ...more,
  };
}

const moved = Array.from(
  {
    length: 15,
  },
  (_, index) => sketch(`old-${index}`, "2026-05-27"),
);

const catalogue: RecapSketch[] = [
  sketch("rings-v2-letters", "2026-07-11", {
    category: "rings",
  }),
  sketch("rings-v1-flythrough", "2026-07-11", {
    category: "rings",
    favorite: true,
  }),
  sketch("smoke", "2026-11-11"),
  sketch("flame", "2026-11-10", {
    favorite: true,
  }),
  sketch("before", "2025-12-30"),
  sketch("hidden", "2026-03-01", {
    hiddenFromGallery: true,
  }),
  sketch("no-thumbnail", "2026-03-02", {
    hasThumbnail: false,
  }),
  ...moved,
];

describe("buildRecap", () => {
  it("leaves arrival days out of a year made, and keeps them in a year dated", () => {
    expect([...arrivalDays(catalogue)]).toEqual(["2026-05-27"]);
    expect(
      buildRecap(catalogue, {
        year: 2026,
      }).sketches.map((s) => s.name),
    ).toEqual(["rings-v1-flythrough", "rings-v2-letters", "flame", "smoke"]);
    expect(
      buildRecap(catalogue, {
        year: 2026,
        scope: "dated",
      }).stats.sketches,
    ).toBe(19);
    expect(
      buildRecap(catalogue, {
        year: 2026,
        scope: "all",
      }).sketches[0].name,
    ).toBe("before");
  });

  it("never shows a hidden sketch, one without a thumbnail, nor an excluded one", () => {
    const names = buildRecap(catalogue, {
      year: 2026,
      scope: "all",
      exclude: ["smoke"],
    }).sketches.map((s) => s.name);

    expect(names).not.toContain("hidden");
    expect(names).not.toContain("no-thumbnail");
    expect(names).not.toContain("smoke");
  });

  it("picks a month's favourite, else its last sketch, and leaves an empty month empty", () => {
    const recap = buildRecap(catalogue, {
      year: 2026,
    });

    expect(recap.months[6]?.name).toBe("rings-v1-flythrough");
    expect(recap.months[10]?.name).toBe("flame");
    expect(recap.months[2]).toBeNull();
    expect(recap.perMonth[6]).toBe(2);
    expect(
      buildRecap([sketch("a", "2026-02-01"), sketch("b", "2026-02-09")], {
        year: 2026,
      }).months[1]?.name,
    ).toBe("b");
  });

  it("counts series, the ones born in the year, favourites and the busiest month", () => {
    const { stats } = buildRecap(catalogue, {
      year: 2026,
    });

    expect(stats).toEqual({
      sketches: 4,
      series: 3,
      newSeries: 3,
      favorites: 2,
      activeMonths: 2,
      busiestMonth: 6,
      busiestCount: 2,
    });
    expect(
      buildRecap(catalogue, {
        year: 2026,
        favoritesOnly: true,
      }).stats.sketches,
    ).toBe(2);
    expect(
      buildRecap(catalogue, {
        year: 2031,
      }).stats.busiestMonth,
    ).toBeNull();
  });

  it("reads the real catalogue: twelve months, every sketch once, oldest first", () => {
    const recap = buildRecap(metadata as RecapSketch[], {
      year: 2026,
      scope: "dated",
    });
    const days = recap.sketches.map((s) => s.createdAt);

    expect(recap.months).toHaveLength(12);
    expect(recap.stats.sketches).toBeGreaterThan(0);
    expect(new Set(recap.sketches.map((s) => `${s.engine}/${s.name}`)).size).toBe(recap.sketches.length);
    expect([...days].sort()).toEqual(days);
    expect(recap.perMonth.reduce((a, b) => a + b, 0)).toBe(recap.stats.sketches);
  });
});

describe("wallColumns", () => {
  it("fills the area with the largest tiles that still fit", () => {
    expect(wallColumns(12, 400, 300, 1, 0)).toBe(4);
    expect(wallColumns(1, 400, 300, 0.8, 4)).toBe(1);
    expect(wallColumns(0, 400, 300, 0.8, 4)).toBe(1);

    const columns = wallColumns(158, 950, 1000, 0.8, 4);
    const rows = Math.ceil(158 / columns);
    const tile = Math.min((950 - 4 * (columns - 1)) / columns, ((1000 - 4 * (rows - 1)) / rows) * 0.8);

    expect(columns * tile + 4 * (columns - 1)).toBeLessThanOrEqual(950 + 1e-6);

    expect(rows * (tile / 0.8) + 4 * (rows - 1)).toBeLessThanOrEqual(1000 + 1e-6);
  });
});

describe("recapSeries", () => {
  const recap = buildRecap(
    [
      sketch("rings-v10-flyby", "2026-07-20", {
        category: "rings",
      }),
      sketch("rings-v2-letters", "2026-07-11", {
        category: "rings",
        favorite: true,
      }),
      sketch("rings-v1-flythrough", "2026-07-11", {
        category: "rings",
        favorite: true,
      }),
      sketch("peaks-cone", "2026-04-12", {
        category: "peaks",
      }),
      sketch("smoke", "2026-11-11"),
    ],
    {
      year: 2026,
    },
  );

  it("groups by series oldest first, each by version, with a favourite as its cover", () => {
    const series = recapSeries(recap);

    expect(series.map((s) => s.name)).toEqual(["peaks", "rings", "smoke"]);
    expect(series[1].sketches.map((s) => s.name)).toEqual([
      "rings-v1-flythrough",
      "rings-v2-letters",
      "rings-v10-flyby",
    ]);
    expect(series[1].cover.name).toBe("rings-v2-letters");
    expect(series[1].first).toBe("2026-07-11");
    expect(series[1].last).toBe("2026-07-20");
    expect(series[0].cover.name).toBe("peaks-cone");
  });

  it("keeps the order asked, skips a name it does not hold, and takes a cover chosen by hand", () => {
    const series = recapSeries(recap, {
      list: ["smoke", "nope", "rings", "smoke"],
      covers: {
        rings: "rings-v10-flyby",
        smoke: "not-a-sketch",
      },
    });

    expect(series.map((s) => s.name)).toEqual(["smoke", "rings"]);
    expect(series[1].cover.name).toBe("rings-v10-flyby");
    expect(series[0].cover.name).toBe("smoke");
  });

  it("leaves small series out of the default list only", () => {
    expect(
      recapSeries(recap, {
        min: 2,
      }).map((s) => s.name),
    ).toEqual(["rings"]);
    expect(
      recapSeries(recap, {
        min: 2,
        list: ["smoke"],
      }),
    ).toHaveLength(1);
  });

  it("says a series and a sketch in words", () => {
    expect(seriesTitle("animated-text-points")).toBe("Animated text points");
    expect(
      sketchLabel(
        {
          name: "rings-v3-letter-orbit",
          category: "rings",
        },
        "rings",
      ),
    ).toBe("v3 · letter orbit");
    expect(
      sketchLabel(
        {
          name: "torsade-v0",
          category: "torsade",
        },
        "torsade",
      ),
    ).toBe("v0");
    expect(
      sketchLabel(
        {
          name: "peaks-cone",
          category: "peaks",
        },
        "peaks",
      ),
    ).toBe("cone");
  });

  it("reads a lineage by the timeline's rule, on the real catalogue", () => {
    const names = recapSeries(
      buildRecap(metadata as RecapSketch[], {
        year: 2026,
        scope: "all",
      }),
    ).map((s) => s.name);

    expect(seriesLineage("materials", names, LINEAGE).before).toEqual(["peaks", "peaks-shaders", "iridescent"]);
    expect(seriesLineage("peaks", names, LINEAGE).after).toContain("peaks-shaders");
    expect(seriesLineage("rings", names, LINEAGE)).toEqual({
      before: [],
      after: [],
    });
  });

  it("parses the form's lists", () => {
    expect(parseList(" rings, flip ,,sculpt ")).toEqual(["rings", "flip", "sculpt"]);
    expect(parseList(undefined)).toEqual([]);
    expect(parseCovers("rings=rings-v5-constellation, flip = flip-v2-grid-cascade, broken")).toEqual({
      rings: "rings-v5-constellation",
      flip: "flip-v2-grid-cascade",
    });
  });
});

describe("recapSlices", () => {
  const names = (input: Parameters<typeof recapSlices>[1]) =>
    recapSlices(catalogue, input).sketches.map((entry) => entry.name);

  it("holds a quarter as it was made, and the favorites of a year newest first", () => {
    expect(names({ view: "quarter", year: 2026, quarter: 3 })).toEqual(["rings-v1-flythrough", "rings-v2-letters"]);
    expect(names({ view: "quarter", year: 2026, quarter: 1 })).toEqual([]);
    expect(names({ view: "favorites", year: 2026 })).toEqual(["flame", "rings-v1-flythrough"]);
    expect(recapSlices(catalogue, { view: "quarter", year: 2026, quarter: 4 }).title).toBe("October to December");
  });

  it("reads a form's values, whatever they hold", () => {
    expect(recapInput({ view: "quarter", quarter: "2", series: " Rings " })).toMatchObject({
      view: "quarter",
      year: 2026,
      quarter: 2,
      series: "rings",
      picks: [],
    });
    expect(recapInput(undefined).view).toBe("year");
  });

  it("follows the view's rule while nothing is picked", () => {
    expect(
      names({
        view: "family",
        year: 2026,
        series: "rings",
      }),
    ).toEqual(["rings-v1-flythrough", "rings-v2-letters"]);
    expect(
      names({
        view: "month",
        year: 2026,
        month: 11,
      }),
    ).toEqual(["flame", "smoke"]);
    expect(
      recapSlices(catalogue, {
        view: "wall",
        year: 2026,
      }).own,
    ).toBe(false);
  });

  it("shows the latest for one sketch and for a few", () => {
    expect(
      names({
        view: "one",
        year: 2026,
      }),
    ).toEqual(["smoke"]);
    expect(
      names({
        view: "few",
        year: 2026,
      }),
    ).toEqual(["smoke", "flame", "rings-v2-letters"]);
  });

  it("shows the picks alone, in their order, whatever the view", () => {
    const picks = ["flame", " rings-v2-letters ", "flame", "nobody", "hidden", ""];

    for (const view of ["family", "month", "year", "wall", "one", "few"] as const) {
      const sheet = recapSlices(catalogue, {
        view,
        year: 2026,
        series: "rings",
        picks,
      });

      expect(sheet.sketches.map((entry) => entry.name)).toEqual(["flame", "rings-v2-letters"]);
      expect(sheet.own).toBe(true);
      expect(sheet.label).toBe("2 sketches");
    }
  });

  it("tells two engines' sketches of one name apart", () => {
    const twins = [
      ...catalogue,
      sketch("smoke", "2026-11-12", {
        engine: "threejs",
      }),
    ];
    const shown = (picks: string[]) =>
      recapSlices(twins, {
        view: "few",
        year: 2026,
        picks,
      }).sketches.map((entry) => `${entry.engine}/${entry.name}`);

    expect(recapKey(twins[twins.length - 1])).toBe("threejs:smoke");
    expect(parseRecapKey("threejs:smoke")).toEqual({
      engine: "threejs",
      name: "smoke",
    });
    expect(parseRecapKey("smoke").engine).toBe("p5");
    expect(shown(["threejs:smoke", "smoke"])).toEqual(["threejs/smoke", "p5/smoke"]);
    expect(
      recapSlices(twins, {
        view: "few",
        year: 2026,
      }).sketches.map(recapKey),
    ).toEqual(["threejs:smoke", "smoke", "flame"]);
  });

  it("leaves the catalogue as it was", () => {
    const before = catalogue.map((entry) => entry.name);

    names({
      view: "wall",
      year: 2026,
    });
    expect(catalogue.map((entry) => entry.name)).toEqual(before);
  });
});
