"use client";

import clsx from "clsx";

import { dayLabel } from "@/lib/gallery/calendar";
import { pieceFacts } from "@/lib/gallery/facts";
import { formatPills, type FormatPill } from "@/lib/gallery/formatPills";
import { weekdayTime, type GallerySend } from "@/lib/gallery/sends";
import FormatPills from "./FormatPills";
import { itemTitle, ItemVignette, ringOf } from "./GalleryViews";
import { itemTarget, type CalendarItem } from "./items";
import SideSheet from "./SideSheet";

const ORIGIN_WORD = {
  export: "Exported",
  keep: "Kept",
  agent: "Kept by an agent",
} as const;

/** The sends a row speaks for: its own first, then the piece's others. */
function sendsOf(item: CalendarItem, sendsByPiece: ReadonlyMap<string, readonly GallerySend[]>): GallerySend[] {
  const own = item.kind === "send" ? [item.send] : [];
  const all = item.entry ? (sendsByPiece.get(item.entry.id) ?? []) : [];

  return [...own, ...all.filter((s) => s.key !== own[0]?.key)];
}

/** Past this many, a row counts the rest: the sketch's own sheet lists them. */
const MAX_PILLS = 4;

/** One item of the day: the piece, the formats it left in, and the hour. */
function DayItem({
  item,
  pills,
  tz,
  onPick,
}: {
  item: CalendarItem;
  pills: readonly FormatPill[];
  tz: string;
  onPick: (item: CalendarItem) => void;
}) {
  const { entry } = item;
  const facts = entry
    ? [pills.length || item.kind === "send" ? null : ORIGIN_WORD[entry.origin], ...pieceFacts(entry)].filter(Boolean)
    : [];

  return (
    <button
      type="button"
      onClick={() => onPick(item)}
      data-day-item={item.key}
      className="grid grid-cols-[56px_minmax(0,1fr)_36px] items-start gap-x-3.5 gap-y-2.5 rounded-lg border border-border p-2.5 text-left transition-colors hover:bg-hover focus:outline-hidden focus-visible:ring-2 focus-visible:ring-focus @[640px]:grid-cols-[56px_minmax(0,1fr)_250px_36px]"
    >
      <span className="relative aspect-[4/5] w-14 overflow-hidden rounded-md bg-hover/60">
        <ItemVignette item={item} />
        <span aria-hidden="true" className={clsx("absolute inset-0 rounded-md", ringOf(item))} />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-sm font-medium text-foreground">{itemTitle(item)}</span>
        <span className="truncate font-mono text-[10.5px] text-label">{itemTarget(item).sketchKey}</span>
        {facts.length > 0 && <span className="text-[11px] tabular-nums text-label">{facts.join(" · ")}</span>}
      </span>
      <FormatPills
        pills={pills}
        max={MAX_PILLS}
        className="col-span-full row-start-2 flex min-w-0 flex-wrap gap-1.5 @[640px]:col-span-1 @[640px]:col-start-3 @[640px]:row-start-1 @[640px]:flex-col @[640px]:items-start"
      />
      <span className="-col-start-2 row-start-1 text-right font-mono text-[11px] leading-5 tabular-nums text-foreground">
        {weekdayTime(item.at, tz).split(" ")[1]}
      </span>
    </button>
  );
}

/** Everything one calendar day holds — what «+N» opens, since a cell shows only what fits in it. */
export default function DaySheet({
  day,
  items,
  sendsByPiece,
  tz,
  loading,
  onPick,
  onClose,
}: {
  day: string;
  items: readonly CalendarItem[];
  /** Each piece's sends, newest first. */
  sendsByPiece: ReadonlyMap<string, readonly GallerySend[]>;
  tz: string;
  loading: boolean;
  onPick: (item: CalendarItem) => void;
  onClose: () => void;
}) {
  const label = dayLabel(day);

  return (
    <SideSheet
      label={label}
      onClose={onClose}
      data-day-sheet={day}
      wide
      header={
        <span className="min-w-0">
          <b className="block truncate text-[15px] font-semibold text-foreground">{label}</b>
          <span className="block font-mono text-[11px] text-label">
            {loading ? "Loading…" : `${items.length} ${items.length === 1 ? "item" : "items"}`}
          </span>
        </span>
      }
    >
      <div className="@container flex flex-col gap-1.5">
        {items.map((item) => (
          <DayItem
            key={item.key}
            item={item}
            pills={formatPills(item.entry, sendsOf(item, sendsByPiece), tz, day)}
            tz={tz}
            onPick={onPick}
          />
        ))}
      </div>
    </SideSheet>
  );
}
