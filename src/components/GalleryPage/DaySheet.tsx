"use client";

import clsx from "clsx";

import {
  dayLabel
} from "@/lib/gallery/calendar";
import {
  pieceFacts
} from "@/lib/gallery/facts";
import {
  sendLine, sendState, weekdayTime, type GallerySend
} from "@/lib/gallery/sends";
import {
  itemTitle, ItemVignette, ringOf
} from "./GalleryViews";
import {
  itemTarget, type CalendarItem
} from "./items";
import {
  KIND_WORD, SendMarks
} from "./marks";
import SideSheet from "./SideSheet";

const ORIGIN_WORD = {
  export: "Exported",
  keep: "Kept",
  agent: "Kept by an agent"
} as const;

/** One item of the day: what it is, when, how it was made, and where it was sent. */
function DayItem( {
  item, send, tz, now, onPick
}: {
  item: CalendarItem;
  /** The item's own send, or the newest one of the piece; null when it was never sent. */
  send: GallerySend | null;
  tz: string;
  now: number;
  onPick: ( item: CalendarItem ) => void;
} ) {
  const {
    entry
  } = item;
  const time = weekdayTime(
    item.at,
    tz
  ).split( " " )[ 1 ];

  return (
    <button
      type="button"
      onClick={ () => onPick( item ) }
      className="grid grid-cols-[56px_minmax(0,1fr)] items-start gap-3 rounded-lg border border-border p-2 text-left transition-colors hover:bg-hover focus:outline-hidden focus-visible:ring-2 focus-visible:ring-focus"
    >
      <span className="relative aspect-[4/5] w-14 overflow-hidden rounded-md bg-hover/60">
        <ItemVignette item={ item } />
        <span aria-hidden="true" className={ clsx(
          "absolute inset-0 rounded-md",
          ringOf( item )
        ) } />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{itemTitle( item )}</span>
          <span className="shrink-0 font-mono text-[11px] tabular-nums text-foreground">{time}</span>
        </span>
        <span className="truncate font-mono text-[10.5px] text-label">{itemTarget( item ).sketchKey}</span>
        {entry && (
          <span className="text-[11px] tabular-nums text-label">
            {[
              item.kind === "piece" ? ORIGIN_WORD[ entry.origin ] : null,
              ...pieceFacts( entry )
            ].filter( Boolean ).join( " · " )}
          </span>
        )}
        {send && (
          <span className="mt-0.5 flex min-w-0 items-center gap-2" data-day-send={ sendState( send ) }>
            <SendMarks send={ send } size="xs" />
            <span className={ clsx(
              "min-w-0 truncate text-[11px]",
              sendState( send ) === "failed" ? "text-red-600 dark:text-red-400" : "text-foreground/80"
            ) }>
              {[
                // A post from another device came without its export's name.
                send.foreign || send.variantName.toLowerCase().includes( send.kind ) ? null : KIND_WORD[ send.kind ],
                send.foreign ? null : send.variantName,
                sendLine(
                  send,
                  tz,
                  now
                )
              ].filter( Boolean ).join( " · " )}
            </span>
          </span>
        )}
      </span>
    </button>
  );
}

/** Everything one calendar day holds — what «+N» opens, since a cell shows only what fits in it. */
export default function DaySheet( {
  day, items, sendsByPiece, tz, now, loading, onPick, onClose
}: {
  day: string;
  items: readonly CalendarItem[];
  /** Each piece's sends, newest first. */
  sendsByPiece: ReadonlyMap<string, readonly GallerySend[]>;
  tz: string;
  now: number;
  loading: boolean;
  onPick: ( item: CalendarItem ) => void;
  onClose: () => void;
} ) {
  const label = dayLabel( day );

  return (
    <SideSheet
      label={ label }
      onClose={ onClose }
      data-day-sheet={ day }
      header={
        <span className="min-w-0">
          <b className="block truncate text-[15px] font-semibold text-foreground">{label}</b>
          <span className="block font-mono text-[11px] text-label">
            {loading ? "Loading…" : `${ items.length } ${ items.length === 1 ? "item" : "items" }`}
          </span>
        </span>
      }
    >
      <div className="flex flex-col gap-1.5">
        {items.map( ( item ) => (
          <DayItem
            key={ item.key }
            item={ item }
            send={ item.kind === "send" ? item.send : sendsByPiece.get( item.entry.id )?.[ 0 ] ?? null }
            tz={ tz }
            now={ now }
            onPick={ onPick }
          />
        ) )}
      </div>
    </SideSheet>
  );
}
