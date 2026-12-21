import type {
  Metadata
} from "next";

import BreadcrumbJsonLd from "@/components/BreadcrumbJsonLd/BreadcrumbJsonLd";
import Journal from "@/components/TimelinePage/Journal";
import Pulse, {
  ARRIVED_HATCH
} from "@/components/TimelinePage/Pulse";
import SeriesChart from "@/components/TimelinePage/SeriesChart";
import TimelineShell from "@/components/TimelinePage/TimelineShell";
import {
  listIndexableSketches
} from "@/engines/metadata";
import {
  buildOgTitle, formatSketchTitle, getBaseUrl, SITE_NAME
} from "@/lib/seo";
import {
  buildTimeline, dayLabel, monthLabel
} from "@/lib/timeline/timeline";

const TITLE = "Timeline";
const DESCRIPTION =
  "Every sketch on the day it was made: series born, iterated, forked and ported, from the first sketch to the latest.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: "/timeline"
  },
  openGraph: {
    title: buildOgTitle( TITLE ),
    description: DESCRIPTION,
    url: "/timeline",
    siteName: SITE_NAME,
    type: "website"
  }
};

function Fact( {
  term, children, href
}: {
  term: string;
  children: React.ReactNode;
  href?: string;
} ) {
  return (
    <div className="flex min-w-0 flex-col gap-1 border-t border-border pt-3">
      <dt className="font-mono text-[10px] uppercase tracking-[0.2em] text-label">{ term }</dt>
      <dd className="text-sm text-foreground">
        { href ? (
          <a href={ href } className="underline-offset-2 hover:underline">{ children }</a>
        ) : children }
      </dd>
    </div>
  );
}

/**
 * The catalogue as a chronology (`src/lib/timeline/timeline.ts`): a pulse of
 * every month, then the journal (newest first) or the series as lines across
 * time. A server component over `metadata.json` — built once, no request at
 * run time, so it ships in the static front as it is. The same sketches as
 * the gallery and `/sitemap` (`listIndexableSketches`).
 */
export default function TimelinePage() {
  const timeline = buildTimeline( listIndexableSketches().map( ( s ) => ( {
    name: s.name,
    engine: s.engine,
    category: s.category,
    createdAt: s.createdAt ?? "",
    favorite: s.favorite,
    hasPreview: s.hasPreview,
    description: s.description
  } ) ) );
  const {
    stats
  } = timeline;
  const baseUrl = getBaseUrl();
  const arrivals = new Set( timeline.months.flatMap( ( m ) => m.days.filter( ( d ) => d.arrival ).map( ( d ) => d.day ) ) );
  const latest = timeline.months[ 0 ]?.days[ 0 ];
  const latestGroup = latest?.groups[ 0 ];
  const latestEntry = latestGroup?.entries[ latestGroup.entries.length - 1 ];

  return (
    <div className="p-3 sm:p-6">
      <BreadcrumbJsonLd items={ [
        {
          name: "Home",
          url: baseUrl
        },
        {
          name: TITLE,
          url: `${ baseUrl }/timeline`
        }
      ] }
      />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 pb-16 pt-14 sm:gap-12 sm:pt-10">
        <header className="flex flex-col gap-4">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-label">
            { SITE_NAME } · { stats.first.slice(
              0,
              4
            ) } — { stats.last.slice(
              0,
              4
            ) }
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-5xl">
            { TITLE }
          </h1>
          <p className="max-w-[62ch] text-sm leading-relaxed text-label sm:text-base">
            Every sketch on the day it was made —{ " " }
            <span className="font-mono tabular-nums text-foreground">{ stats.total }</span> sketches in{ " " }
            <span className="font-mono tabular-nums text-foreground">{ stats.series }</span> series,{ " " }
            <span className="font-mono tabular-nums text-foreground">{ stats.makingDays }</span> days of making since{ " " }
            { monthLabel( stats.first.slice(
              0,
              7
            ) ) }. A series is born, iterates through its versions, forks when one version
            takes two directions, and sometimes grows into a new series.
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
            { stats.busiestMonth && (
              <Fact term="Busiest month" href={ `#m-${ stats.busiestMonth.month }` }>
                { monthLabel( stats.busiestMonth.month ) }{ " " }
                <span className="font-mono text-label">{ stats.busiestMonth.count - stats.busiestMonth.arrived }</span>
              </Fact>
            ) }
            { stats.longest && (
              <Fact term="Longest series" href={ `#s-${ stats.longest.series }` }>
                { formatSketchTitle( stats.longest.series ) }{ " " }
                <span className="font-mono text-label">{ stats.longest.count }</span>
              </Fact>
            ) }
            { stats.mostForked && (
              <Fact term="Most forked" href={ `#s-${ stats.mostForked.series }` }>
                { formatSketchTitle( stats.mostForked.series ) }{ " " }
                <span className="font-mono text-label">{ stats.mostForked.forks } forks</span>
              </Fact>
            ) }
            { latest && latestEntry && (
              <Fact term="Latest" href={ `#d-${ latest.day }` }>
                { formatSketchTitle( latestEntry.series ) }
                { latestEntry.version !== null && ` v${ latestEntry.version }` }{ " " }
                <span className="font-mono text-label">{ dayLabel( latest.day ).date }</span>
              </Fact>
            ) }
          </dl>
        </header>

        <section aria-label="Pulse" className="flex flex-col gap-3">
          <Pulse pulse={ timeline.pulse } />
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px] text-label">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 rounded-[2px] bg-foreground" /> made
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className={ `size-2.5 rounded-[2px] border border-foreground/40 ${ ARRIVED_HATCH }` } /> moved in, dated by the move
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 rounded-full border-2 border-foreground" /> a series is born
            </span>
          </p>
        </section>

        <TimelineShell
          journal={ <Journal months={ timeline.months } /> }
          series={
            <SeriesChart
              series={ timeline.series }
              first={ stats.first }
              last={ stats.last }
              arrivals={ arrivals }
            />
          }
        />
      </div>
    </div>
  );
}
