import clsx from "clsx";

import {
  monthLabel, type PulseMonth
} from "@/lib/timeline/timeline";

/** The hatch of what was moved in rather than made (the legend repeats it). */
export const ARRIVED_HATCH =
  "bg-[repeating-linear-gradient(135deg,currentColor_0_1px,transparent_1px_4px)] text-foreground/55";

const INITIALS = "JFMAMJJASOND";

/**
 * Every month from the first sketch to the last as a bar: what was made,
 * solid, and what was moved in on an arrival day, hatched — so May 2026's
 * migration reads as a move, not as a month of 152 sketches. Heights follow
 * the square root, or one month would flatten all the others. Each bar jumps
 * to its month in the journal.
 */
export default function Pulse( {
  pulse
}: {
  pulse: PulseMonth[];
} ) {
  const max = Math.max(
    1,
    ...pulse.map( ( p ) => p.count )
  );
  const height = ( n: number ) => ( n > 0 ? Math.max(
    6,
    Math.sqrt( n / max ) * 100
  ) : 0 );

  return (
    <nav aria-label="Months" className="flex flex-col gap-2">
      <ol className="flex h-28 items-end gap-[3px] sm:h-32 sm:gap-1.5">
        { pulse.map( ( p ) => {
          const total = height( p.count );
          const arrived = p.count ? total * ( p.arrived / p.count ) : 0;
          const label = `${ monthLabel( p.month ) }: ${ p.count ? `${ p.count - p.arrived } made${ p.arrived ? `, ${ p.arrived } moved in` : "" }` : "nothing" }`;
          const bar = (
            <>
              <span className="mb-1 hidden font-mono text-[9px] tabular-nums text-label sm:block">
                { p.count || "" }
              </span>
              <span
                className="flex w-full flex-col justify-end"
                style={ {
                  height: `${ total }%`
                } }
              >
                <span
                  className="w-full rounded-t-[2px] bg-foreground transition-opacity group-hover:opacity-70"
                  style={ {
                    height: `${ 100 - ( total ? ( arrived / total ) * 100 : 0 ) }%`
                  } }
                />
                { arrived > 0 && (
                  <span
                    className={ clsx(
                      "w-full",
                      ARRIVED_HATCH
                    ) }
                    style={ {
                      height: `${ ( arrived / total ) * 100 }%`
                    } }
                  />
                ) }
              </span>
              <span className="mt-1 h-px w-full bg-border" />
            </>
          );

          return (
            <li key={ p.month } className="flex h-full min-w-0 flex-1">
              { p.count ? (
                <a
                  href={ `#m-${ p.month }` }
                  title={ label }
                  aria-label={ label }
                  className="group flex h-full w-full flex-col items-center justify-end rounded-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground/40"
                >
                  { bar }
                </a>
              ) : (
                <span title={ label } className="flex h-full w-full flex-col items-center justify-end">
                  { bar }
                </span>
              ) }
            </li>
          );
        } ) }
      </ol>
      <ol aria-hidden className="flex gap-[3px] sm:gap-1.5">
        { pulse.map( ( p ) => {
          const month = Number( p.month.slice( 5 ) );

          return (
            <li key={ p.month } className="flex min-w-0 flex-1 flex-col items-center font-mono text-[9px] leading-tight text-label">
              <span>{ INITIALS[ month - 1 ] }</span>
              <span className="h-3 text-foreground">
                { month === 1 || p === pulse[ 0 ] ? `’${ p.month.slice(
                  2,
                  4
                ) }` : "" }
              </span>
            </li>
          );
        } ) }
      </ol>
    </nav>
  );
}
