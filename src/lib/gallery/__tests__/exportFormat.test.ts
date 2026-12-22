import type { SketchOption } from "@/types/sketch.types";
import { VARIANT_PRESETS, makeVariant, type ExportVariant } from "../../export/variants";
import { exportFormat, formatDetails, formatWord, mergeExports, readExports } from "../exportFormat";
import { formatPills } from "../formatPills";
import { keepPiece } from "../keep";
import { memoryBackend } from "../memoryBackend";
import type { GallerySend, SendAccount } from "../sends";
import { GalleryStore } from "../store";

const document = {
  size: { width: 1080, height: 1350 },
  animation: { duration: 12, framerate: 60 },
  slides: [{}, { animation: { duration: 3, framerate: 60 } }],
} as unknown as SketchOption;

const variant = (key: string, patch: Partial<ExportVariant> = {}): ExportVariant => ({
  ...makeVariant(VARIANT_PRESETS.find((p) => p.key === key)!),
  ...patch,
});
const reel = exportFormat(variant("reel"), document, 0);
const square = exportFormat(variant("square", { kind: "image" }), document, 0);
const said = (f: typeof reel) => [formatWord(f), ...formatDetails(f)].join(" · ");

describe("exportFormat", () => {
  it("says the type, the size, the length and the file", () => {
    expect(said(reel)).toBe("Reel · 1080×1920 · 12 s · MP4");
    expect(said(square)).toBe("Square · 1080×1080 · PNG");
    expect(said(exportFormat(variant("still"), document, 0))).toBe("Image · 1080×1350 · PNG");
  });

  it("counts the slides joined, apart, and the frames of a sequence", () => {
    const all = { slides: "all" as const };

    expect(said(exportFormat(variant("reel", { ...all, delivery: "combined" }), document))).toContain("15 s · MP4");
    expect(said(exportFormat(variant("reel", { ...all, delivery: "separate" }), document))).toContain("2 MP4");
    expect(said(exportFormat(variant("post", { kind: "frames", frameCount: 6 }), document, 0))).toBe(
      "Post · 1080×1350 · 6 PNG",
    );
  });

  it("keeps a format once, at its latest date, and drops what does not read", () => {
    const merged = mergeExports(
      [{ ...reel, at: 1 }],
      [
        { ...reel, at: 5 },
        { ...square, at: 5 },
      ],
    );

    expect(merged.map((e) => [e.name, e.at])).toEqual([
      ["Instagram Reel", 5],
      ["Square", 5],
    ]);
    expect(readExports([...merged, null, { name: "x" }, { ...reel, at: "?" }])).toEqual(merged);
    expect(readExports("no")).toEqual([]);
  });

  it("adds to the piece already kept, and leaves a kept one without any", async () => {
    const store = new GalleryStore(memoryBackend());
    const keep = (exports?: (typeof reel & { at: number })[]) =>
      keepPiece(store, {
        engine: "p5",
        category: "a",
        name: "b",
        options: document,
        origin: "keep",
        thumbnail: null,
        exports,
      });

    expect((await keep()).entry.exports).toBeUndefined();
    await keep([{ ...reel, at: 1 }]);
    const { entry, kept } = await keep([{ ...square, at: 2 }]);

    expect(kept).toBe(false);
    expect((await store.get(entry.id))?.exports?.map((e) => e.name)).toEqual(["Instagram Reel", "Square"]);
  });
});

describe("formatPills", () => {
  const TZ = "Europe/Paris";
  const account = (patch: Partial<SendAccount>): SendAccount => ({
    postId: "1",
    channelId: "ig",
    name: "steeve",
    provider: "instagram",
    story: false,
    state: "published",
    error: null,
    url: null,
    format: reel,
    ...patch,
  });
  const send = (accounts: SendAccount[], patch: Partial<GallerySend> = {}): GallerySend => ({
    key: "k",
    sketchKey: "p5/b",
    pieceId: "e",
    at: Date.parse("2026-12-22T09:00:00Z"),
    target: "schedule",
    kind: "reel",
    variantName: "Instagram Reel",
    accounts,
    publication: null,
    ...patch,
  });
  const entry = { exports: [reel, square].map((f) => ({ ...f, at: 1 })) };
  const lines = (sends: GallerySend[], piece: typeof entry | null = entry) =>
    formatPills(piece, sends, TZ, "2026-12-22").map(
      (p) => `${p.provider ?? "exported"}/${p.state}: ${p.parts.join(" · ")}`,
    );

  it("replaces an export by its networks, one pill each", () => {
    expect(lines([])).toEqual([
      "exported/exported: Reel · 1080×1920 · 12 s · MP4",
      "exported/exported: Square · 1080×1080 · PNG",
    ]);
    expect(lines([send([account({}), account({ channelId: "tt", provider: "tiktok" })])])).toEqual([
      "instagram/published: Reel · 1080×1920 · 12 s · MP4",
      "tiktok/published: Reel · 1080×1920 · 12 s · MP4",
      "exported/exported: Square · 1080×1080 · PNG",
    ]);
  });

  it("dates another day, says a failure and a draft", () => {
    const later = { at: Date.parse("2026-12-24T09:00:00Z") };

    expect(lines([send([account({ state: "queue" })], later)], null)).toEqual([
      "instagram/queue: Reel · 1080×1920 · 12 s · MP4 · 24 Dec",
    ]);
    expect(lines([send([account({ state: "error" })], later)], null)).toEqual(["instagram/error: Reel · failed"]);
    expect(lines([send([account({ state: "draft" })], { target: "draft" })], null)[0]).toMatch(/MP4 · draft$/);
  });

  it("reads an older send by its variant's name, else by its kind alone", () => {
    const old = send([account({ format: undefined })]);

    expect(lines([old])[0]).toBe("instagram/published: Reel · 1080×1920 · 12 s · MP4");
    expect(lines([old], null)).toEqual(["instagram/published: Reel"]);
  });

  it("names a story, a carousel and words alone, and merges two accounts of one network", () => {
    const six = { ...square, files: 6 };

    expect(
      lines(
        [
          send([account({ story: true }), account({ provider: "threads", format: null })]),
          send([account({ format: six }), account({ channelId: "ig2", format: six })], { kind: "carousel" }),
        ],
        null,
      ),
    ).toEqual([
      "instagram/published: Story · 1080×1920 · 12 s · MP4",
      "threads/published: Text",
      "instagram/published: Carousel · 1080×1080 · 6 PNG",
    ]);
  });
});
