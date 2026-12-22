"use client";

import {
  dayLabel
} from "@/lib/gallery/calendar";
import {
  DayRow
} from "./GalleryViews";
import type {
  CalendarItem
} from "./items";
import SideSheet from "./SideSheet";

/** Everything one calendar day holds — what «+N» opens, since a cell shows only what fits in it. */
export default function DaySheet( {
  day, items, tz, loading, onPick, onClose
}: {
  day: string;
  items: readonly CalendarItem[];
  tz: string;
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
          <DayRow key={ item.key } item={ item } tz={ tz } onPick={ onPick } />
        ) )}
      </div>
    </SideSheet>
  );
}
