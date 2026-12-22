import Link from "next/link";
import clsx from "clsx";

import AnimatedPreview from "@/components/AnimatedPreview";
import {
  getEngineLabel
} from "@/engines/engineCatalog";
import {
  buildCanonicalPath, formatSketchTitle
} from "@/lib/seo";
import {
  cardWords,
  dayLabel,
  monthLabel,
  type TimelineDay,
  type TimelineEntry,
  type TimelineGroup,
  type TimelineMilestone,
  type TimelineMonth
} from "@/lib/timeline/timeline";
import getSketchThumbnailURL from "@/utils/getSketchThumbnailURL";
import getSketchPreviewURL from "@/utils/getSketchPreviewURL";
import {
  ARRIVED_HATCH
} from "./Pulse";

/** Hidden while the favourites filter is on (`TimelineShell`). */
export const NOT_FAVOURITE = "group-data-[fav=on]/tl:hidden";

/** The page's own ground (the layout lays `bg-hover/50` over the background), for what sticks over it. */
export const PAGE_GROUND = "bg-[color-mix(in_oklab,var(--color-hover)_50%,var(--color-background))]";

export function hrefOf( entry: TimelineEntry ): string {
  return buildCanonicalPath(
    entry.sketch.engine,
    entry.sketch.name,
    entry.sketch.category
  );
}

function StarMark( {
  className
}: {
  className?: string;
} ) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-label="Favourite"
      role="img"
      className={ clsx(
        "size-3 shrink-0 fill-current",
        className
      ) }
    >
      <path d="M12 2.5l2.94 6.1 6.56.86-4.8 4.6 1.2 6.54L12 17.4l-5.9 3.2 1.2-6.54-4.8-4.6 6.56-.86z" />
    </svg>
  );
}

function kindLine( entry: TimelineEntry ): string | null {
  switch ( entry.kind ) {
    case "fork":
      return `fork of v${ entry.version }`;
    case "port":
      return `ported to ${ getEngineLabel( entry.sketch.engine ) }`;
    default:
      return null;
  }
}

function Card( {
  entry
}: {
  entry: TimelineEntry;
} ) {
  const {
    sketch
  } = entry;
  const words = cardWords( entry );
  const title = formatSketchTitle( sketch.name );
  const kind = kindLine( entry );
  const thumbnail = getSketchThumbnailURL(
    sketch.engine,
    sketch.name
  );

  return (
    <li
      className={ clsx(
        "w-28 shrink-0 sm:w-32",
        !sketch.favorite && NOT_FAVOURITE
      ) }
    >
      <Link
        href={ hrefOf( entry ) }
        prefetch={ false }
        title={ sketch.description ? `${ title } — ${ sketch.description }` : title }
        className="group/card block rounded-md focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground/40"
      >
        <span className="relative block aspect-[4/5] overflow-hidden rounded-md border border-border bg-hover/40 transition-colors group-hover/card:border-foreground/50">
          { sketch.hasPreview ? (
            <AnimatedPreview
              previewUrl={ getSketchPreviewURL(
                sketch.engine,
                sketch.name
              ) }
              thumbnailUrl={ thumbnail }
              name={ sketch.name }
              alt=""
              imgClassName="h-full w-full object-cover"
            />
          ) : (
            <img
              alt=""
              src={ thumbnail }
              srcSet={ `${ thumbnail } 1x, ${ thumbnail.replace(
                /\.webp$/,
                "-2x.webp"
              ) } 2x` }
              width={ 360 }
              height={ 450 }
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) }
          { entry.kind === "born" && (
            <span className="absolute left-1 top-1 rounded-sm bg-foreground px-1 font-mono text-[9px] uppercase tracking-wider text-background">
              first
            </span>
          ) }
        </span>
        <span className="mt-1.5 flex items-start gap-1">
          { entry.version !== null && (
            <span className="shrink-0 rounded-sm border border-border px-1 font-mono text-[10px] leading-4 tabular-nums text-foreground">
              v{ entry.version }
            </span>
          ) }
          <span className="line-clamp-2 min-w-0 flex-1 text-xs leading-4 text-foreground/85 group-hover/card:text-foreground">
            <span className="sr-only">{ title }</span>
            <span aria-hidden>{ words ? formatSketchTitle( words ) : "" }</span>
          </span>
          { sketch.favorite && <StarMark className="mt-0.5" /> }
        </span>
        { kind && (
          <span className="mt-0.5 block font-mono text-[10px] text-label">
            { kind }
          </span>
        ) }
      </Link>
    </li>
  );
}

function versionsOf( group: TimelineGroup ): string | null {
  const versions = group.entries.map( ( e ) => e.version ).filter( ( v ): v is number => v !== null );

  if ( !versions.length ) {
    return null;
  }

  const lo = Math.min( ...versions );
  const hi = Math.max( ...versions );

  return lo === hi ? `v${ lo }` : `v${ lo } → v${ hi }`;
}

function Group( {
  group
}: {
  group: TimelineGroup;
} ) {
  const versions = versionsOf( group );
  const forks = group.entries.filter( ( e ) => e.kind === "fork" ).length;

  return (
    <div className={ clsx(
      "flex min-w-0 max-w-full flex-col gap-2",
      !group.hasFavorite && NOT_FAVOURITE
    ) }
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <a
          href={ `#s-${ group.series }` }
          className="text-sm font-semibold tracking-tight text-foreground hover:underline underline-offset-2"
        >
          { formatSketchTitle( group.series ) }
        </a>
        { group.birth && (
          <span className="rounded-full bg-foreground px-2 py-px font-mono text-[10px] uppercase tracking-wider text-background">
            New series
          </span>
        ) }
        { group.parent && (
          <span className="text-xs text-label">
            grew out of{ " " }
            <a href={ `#s-${ group.parent }` } className="text-foreground underline-offset-2 hover:underline">
              { formatSketchTitle( group.parent ) }
            </a>
          </span>
        ) }
        { versions && (
          <span className="font-mono text-[11px] tabular-nums text-label">{ versions }</span>
        ) }
        { forks > 0 && (
          <span className="font-mono text-[11px] text-label">
            · { forks } { forks === 1 ? "fork" : "forks" }
          </span>
        ) }
      </div>
      <ul className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:thin] sm:flex-wrap sm:overflow-visible">
        { group.entries.map( ( entry ) => (
          <Card key={ `${ entry.sketch.engine }/${ entry.sketch.name }` } entry={ entry } />
        ) ) }
      </ul>
    </div>
  );
}

function Milestone( {
  milestone
}: {
  milestone: TimelineMilestone;
} ) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-foreground/60 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-foreground">
      <span aria-hidden>✦</span>
      { milestone.kind === "count"
        ? `Sketch № ${ milestone.count }`
        : `First ${ getEngineLabel( milestone.engine ) } sketch` }
    </span>
  );
}

function ArrivalDay( {
  day
}: {
  day: TimelineDay;
} ) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-dashed border-foreground/30 p-3 sm:p-4">
      <div className="flex items-start gap-3">
        <span aria-hidden className={ clsx(
          "mt-1 size-3 shrink-0 rounded-[2px] border border-foreground/40",
          ARRIVED_HATCH
        ) }
        />
        <div className="flex flex-col gap-1">
          <p className="text-sm text-foreground">
            <span className="font-semibold">{ day.count } sketches moved in</span>{ " " }
            from { day.groups.length } series.
          </p>
          <p className="max-w-[60ch] text-xs leading-relaxed text-label">
            Made before the catalogue kept its own dates: this is the day they arrived, not the day they were made.
          </p>
        </div>
      </div>
      <details className="group/arrival">
        <summary className="cursor-pointer list-none font-mono text-[11px] uppercase tracking-wider text-label hover:text-foreground">
          <span className="group-open/arrival:hidden">Show the { day.groups.length } series ▸</span>
          <span className="hidden group-open/arrival:inline">Hide ▾</span>
        </summary>
        <ul className="mt-3 flex flex-col gap-3">
          { day.groups.map( ( group ) => (
            <li
              key={ group.series }
              className={ clsx(
                "grid grid-cols-1 gap-1.5 sm:grid-cols-[10rem_1fr] sm:gap-3",
                !group.hasFavorite && NOT_FAVOURITE
              ) }
            >
              <a href={ `#s-${ group.series }` } className="truncate pt-0.5 text-xs font-semibold text-foreground hover:underline underline-offset-2">
                { formatSketchTitle( group.series ) }{ " " }
                <span className="font-mono font-normal text-label">{ group.entries.length }</span>
              </a>
              <ul className="flex flex-wrap gap-1.5">
                { group.entries.map( ( entry ) => {
                  const thumbnail = getSketchThumbnailURL(
                    entry.sketch.engine,
                    entry.sketch.name
                  );

                  return (
                    <li
                      key={ `${ entry.sketch.engine }/${ entry.sketch.name }` }
                      className={ clsx(
                        "relative",
                        !entry.sketch.favorite && NOT_FAVOURITE
                      ) }
                    >
                      <Link
                        href={ hrefOf( entry ) }
                        prefetch={ false }
                        title={ formatSketchTitle( entry.sketch.name ) }
                        className="block overflow-hidden rounded-sm border border-border hover:border-foreground/60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground/40"
                      >
                        <img
                          alt={ formatSketchTitle( entry.sketch.name ) }
                          src={ thumbnail }
                          width={ 40 }
                          height={ 50 }
                          loading="lazy"
                          decoding="async"
                          className="h-[50px] w-10 object-cover"
                        />
                      </Link>
                      { entry.sketch.favorite && (
                        <StarMark className="absolute right-0.5 top-0.5 size-2.5 text-background drop-shadow" />
                      ) }
                    </li>
                  );
                } ) }
              </ul>
            </li>
          ) ) }
        </ul>
      </details>
    </div>
  );
}

function Day( {
  day
}: {
  day: TimelineDay;
} ) {
  const {
    date, weekday
  } = dayLabel( day.day );
  const births = day.groups.some( ( g ) => g.birth );

  return (
    <li
      id={ `d-${ day.day }` }
      className={ clsx(
        "grid scroll-mt-20 grid-cols-[4.5rem_1fr] sm:grid-cols-[6.5rem_1fr]",
        !day.hasFavorite && NOT_FAVOURITE
      ) }
    >
      <div className="flex flex-col pr-3 pt-px text-right">
        <time dateTime={ day.day } className="whitespace-nowrap text-[13px] font-medium tabular-nums text-foreground sm:text-sm">
          { date }
        </time>
        <span className="font-mono text-[10px] text-label">
          <span className="sm:hidden">{ weekday.slice(
            0,
            3
          ) }</span>
          <span className="hidden sm:inline">{ weekday }</span>
        </span>
      </div>
      <div className="relative flex min-w-0 flex-col gap-4 border-l border-border pb-9 pl-4 sm:pl-6">
        <span
          aria-hidden
          className={ clsx(
            "absolute -left-[5px] top-1.5 size-[9px] rounded-full",
            day.arrival
              ? "border border-dashed border-foreground/60 bg-background"
              : births
                ? "border-2 border-foreground bg-background"
                : "bg-foreground"
          ) }
        />
        { day.milestones.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            { day.milestones.map( ( m ) => (
              <Milestone key={ m.kind === "count" ? `n${ m.count }` : `e${ m.engine }` } milestone={ m } />
            ) ) }
          </div>
        ) }
        { day.arrival ? (
          <ArrivalDay day={ day } />
        ) : (
          <div className="flex flex-wrap gap-x-10 gap-y-6">
            { day.groups.map( ( group ) => (
              <Group key={ group.series } group={ group } />
            ) ) }
          </div>
        ) }
      </div>
    </li>
  );
}

/**
 * The catalogue as a diary, newest first: a month, its days down a rail, and on
 * each day the series that moved — born, iterated, forked, ported — with every
 * sketch as a card that plays like the library's (the visitor's «Previews»
 * setting). A day of moving sketches in is drawn as what it is.
 */
export default function Journal( {
  months
}: {
  months: TimelineMonth[];
} ) {
  return (
    <div className="flex flex-col gap-8">
      { months.map( ( month ) => {
        const made = month.count - month.arrived;

        return (
          <section
            key={ month.month }
            id={ `m-${ month.month }` }
            aria-label={ monthLabel( month.month ) }
            className={ clsx(
              "scroll-mt-4",
              !month.hasFavorite && NOT_FAVOURITE
            ) }
          >
            {/* Clear of the menu button (`MenuBar`, fixed top-left) until the
                centred column leaves it room. */ }
            <header className={ `sticky top-0 z-10 -mx-3 mb-5 flex items-baseline justify-between gap-3 border-b border-border px-3 py-2.5 pl-14 sm:-mx-6 sm:px-6 sm:pl-16 xl:pl-6 ${ PAGE_GROUND }` }>
              <h2 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                { monthLabel( month.month ) }
              </h2>
              <span className="font-mono text-[11px] tabular-nums text-label">
                { made > 0 && `${ made } made` }
                { made > 0 && month.arrived > 0 && " · " }
                { month.arrived > 0 && `${ month.arrived } moved in` }
              </span>
            </header>
            <ol className="flex flex-col">
              { month.days.map( ( day ) => (
                <Day key={ day.day } day={ day } />
              ) ) }
            </ol>
          </section>
        );
      } ) }
    </div>
  );
}
