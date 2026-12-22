import Link from "next/link";
import clsx from "clsx";
import {
  GitFork
} from "lucide-react";

import {
  formatSketchTitle
} from "@/lib/seo";
import {
  dayLabel,
  type TimelineEntry,
  type TimelineSeries
} from "@/lib/timeline/timeline";
import {
  hrefOf, NOT_FAVOURITE, PAGE_GROUND
} from "./Journal";
import {
  ARRIVED_HATCH
} from "./Pulse";

const DAY_MS = 86_400_000;

function dayNumber( day: string ): number {
  return Date.parse( `${ day }T00:00:00Z` ) / DAY_MS;
}

/** A series' sketches bunched by day: one mark per day on its line. */
function byDay( entries: TimelineEntry[] ): {
  day: string;
  entries: TimelineEntry[];
}[] {
  const out: {
    day: string;
    entries: TimelineEntry[];
  }[] = [];

  for ( const entry of entries ) {
    const last = out[ out.length - 1 ];

    if ( last && last.day === entry.sketch.createdAt ) {
      last.entries.push( entry );
    } else {
      out.push( {
        day: entry.sketch.createdAt,
        entries: [
          entry
        ]
      } );
    }
  }

  return out;
}

/**
 * Every series as a line across the same span of time, oldest birth first:
 * where it began, every day it moved on (a mark grows with the sketches made
 * that day), where it stands now, and what it grew out of. A hollow mark is a
 * day of moving in — the sketch is older than its mark.
 */
export default function SeriesChart( {
  series, first, last, arrivals
}: {
  series: TimelineSeries[];
  first: string;
  last: string;
  /** The arrival days (`TimelineDay.arrival`). */
  arrivals: ReadonlySet<string>;
} ) {
  const start = dayNumber( first );
  const span = Math.max(
    1,
    dayNumber( last ) - start
  );
  const at = ( day: string ) => ( ( dayNumber( day ) - start ) / span ) * 100;
  const years: string[] = [];

  for ( let y = Number( first.slice(
    0,
    4
  ) ) + 1; y <= Number( last.slice(
      0,
      4
    ) ); y++ ) {
    years.push( `${ y }-01-01` );
  }

  const ROW = "grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 sm:grid-cols-[12rem_minmax(0,1fr)_7.5rem] sm:gap-x-4";

  return (
    <div className="flex flex-col">
      <div aria-hidden className={ clsx(
        ROW,
        "sticky top-0 z-10 border-b border-border py-2",
        PAGE_GROUND
      ) }
      >
        <span className="hidden font-mono text-[10px] uppercase tracking-[0.2em] text-label sm:block pl-12 sm:pl-14 xl:pl-0">Series</span>
        <div className="relative col-span-2 h-4 sm:col-span-1">
          <span className="absolute left-0 font-mono text-[10px] text-label">{ first.slice(
            0,
            7
          ) }</span>
          { years.map( ( y ) => (
            <span
              key={ y }
              className="absolute -translate-x-1/2 font-mono text-[10px] text-foreground"
              style={ {
                left: `${ at( y ) }%`
              } }
            >
              { y.slice(
                0,
                4
              ) }
            </span>
          ) ) }
          <span className="absolute right-0 font-mono text-[10px] text-label">{ last.slice(
            0,
            7
          ) }</span>
        </div>
        <span className="hidden sm:block" />
      </div>
      <ol className="flex flex-col">
        { series.map( ( s ) => {
          const marks = byDay( s.entries );
          const from = at( s.first );
          const to = at( s.last );
          const count = s.entries.length;

          return (
            <li
              key={ s.series }
              id={ `s-${ s.series }` }
              className={ clsx(
                ROW,
                "scroll-mt-12 items-center border-b border-border/60 py-2 target:bg-hover/50",
                !s.hasFavorite && NOT_FAVOURITE
              ) }
            >
              <div className="col-span-2 flex min-w-0 items-baseline gap-2 sm:col-span-1">
                <span className="truncate text-sm font-medium text-foreground">
                  { formatSketchTitle( s.series ) }
                </span>
                { s.parent && (
                  <a
                    href={ `#s-${ s.parent }` }
                    title={ `Grew out of ${ formatSketchTitle( s.parent ) }` }
                    className="shrink-0 truncate font-mono text-[10px] text-label hover:text-foreground"
                  >
                    ← { formatSketchTitle( s.parent ) }
                  </a>
                ) }
              </div>
              <div className="relative h-7 min-w-0">
                {/* The years, and the days sketches were moved in. */ }
                { years.map( ( y ) => (
                  <span
                    key={ y }
                    aria-hidden
                    className="absolute inset-y-0 w-px bg-border"
                    style={ {
                      left: `${ at( y ) }%`
                    } }
                  />
                ) ) }
                { [
                  ...arrivals
                ].map( ( day ) => (
                  <span
                    key={ day }
                    aria-hidden
                    className={ clsx(
                      "absolute inset-y-0 w-1.5 -translate-x-1/2 opacity-30",
                      ARRIVED_HATCH
                    ) }
                    style={ {
                      left: `${ at( day ) }%`
                    } }
                  />
                ) ) }
                {/* Its life, birth to latest. */ }
                <span
                  aria-hidden
                  className={ clsx(
                    "absolute top-1/2 h-px -translate-y-1/2",
                    s.arrivedOnly ? "border-t border-dashed border-foreground/40" : "bg-foreground/50"
                  ) }
                  style={ {
                    left: `${ from }%`,
                    width: `${ Math.max(
                      0,
                      to - from
                    ) }%`
                  } }
                />
                { marks.map( (
                  mark, i
                ) => {
                  const size = Math.min(
                    16,
                    7 + ( mark.entries.length - 1 ) * 1.5
                  );
                  const moved = arrivals.has( mark.day );
                  const birth = i === 0;
                  const favourite = mark.entries.some( ( e ) => e.sketch.favorite );
                  const names = mark.entries.map( ( e ) => formatSketchTitle( e.sketch.name ) );
                  const label = `${ dayLabel( mark.day ).date } ${ mark.day.slice(
                    0,
                    4
                  ) }${ moved ? " (moved in)" : "" }: ${ names.length > 4 ? `${ names.slice(
                    0,
                    4
                  ).join( ", " ) } and ${ names.length - 4 } more` : names.join( ", " ) }`;

                  return (
                    <Link
                      key={ mark.day }
                      href={ hrefOf( mark.entries[ 0 ] ) }
                      prefetch={ false }
                      title={ label }
                      aria-label={ label }
                      className={ clsx(
                        "absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform hover:scale-150 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground/40",
                        moved
                          ? "border border-dashed border-foreground/70 bg-background"
                          : birth
                            ? "border-2 border-foreground bg-background"
                            : "bg-foreground",
                        !favourite && "group-data-[fav=on]/tl:opacity-20"
                      ) }
                      style={ {
                        left: `${ at( mark.day ) }%`,
                        width: size,
                        height: size
                      } }
                    />
                  );
                } ) }
              </div>
              <span className="hidden items-center justify-end gap-1 font-mono text-[11px] tabular-nums text-label sm:flex">
                <span title={ `${ count } ${ count === 1 ? "sketch" : "sketches" }` }>{ count }</span>
                { s.latest !== null && <span title="Latest version">· v{ s.latest }</span> }
                { s.forks > 0 && (
                  <span title={ `${ s.forks } ${ s.forks === 1 ? "fork" : "forks" }` } className="inline-flex items-center gap-0.5">
                    · <GitFork aria-hidden className="size-3" />{ s.forks }
                  </span>
                ) }
              </span>
            </li>
          );
        } ) }
      </ol>
    </div>
  );
}
