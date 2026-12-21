"use client";

import React, {
  useEffect, useState
} from "react";
import clsx from "clsx";

type View = "journal" | "series";

/**
 * The two readings of the timeline and the favourites filter. Both views are
 * rendered on the server and stay in the page; this only flips two data
 * attributes, and the markup hides what does not belong (`group-data-[…]/tl`),
 * so switching never refetches nor reflows the other view.
 *
 * A link to `#s-<series>` opens the series view (the journal's series names
 * point there), a link to a month or a day the journal.
 */
export default function TimelineShell( {
  journal, series
}: {
  journal: React.ReactNode;
  series: React.ReactNode;
} ) {
  const [
    view,
    setView
  ] = useState<View>( "journal" );
  const [
    favourites,
    setFavourites
  ] = useState( false );

  useEffect(
    () => {
      const follow = () => {
        const hash = window.location.hash;

        if ( !hash ) {
          return;
        }

        const next: View | null = hash.startsWith( "#s-" ) ? "series" : /^#[md]-/.test( hash ) ? "journal" : null;

        if ( !next ) {
          return;
        }

        setView( next );
        // The target was hidden when the browser tried to scroll to it.
        requestAnimationFrame( () => document.getElementById( decodeURIComponent( hash.slice( 1 ) ) )?.scrollIntoView( {
          block: "start"
        } ) );
      };

      follow();
      window.addEventListener(
        "hashchange",
        follow
      );
      return () => window.removeEventListener(
        "hashchange",
        follow
      );
    },
    []
  );

  const tab = (
    id: View, label: string
  ) => (
    <button
      type="button"
      role="tab"
      aria-selected={ view === id }
      onClick={ () => setView( id ) }
      className={ clsx(
        "rounded-full px-3 py-1 text-xs font-medium transition-colors pointer-coarse:min-h-10 pointer-coarse:px-4",
        view === id ? "bg-foreground text-background" : "text-label hover:text-foreground"
      ) }
    >
      { label }
    </button>
  );

  return (
    <div
      data-view={ view }
      data-fav={ favourites ? "on" : "off" }
      className="group/tl flex flex-col gap-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Reading" className="flex gap-1 rounded-full border border-border p-0.5">
          { tab(
            "journal",
            "Journal"
          ) }
          { tab(
            "series",
            "Series"
          ) }
        </div>
        <button
          type="button"
          aria-pressed={ favourites }
          onClick={ () => setFavourites( ( f ) => !f ) }
          className={ clsx(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors pointer-coarse:min-h-10",
            favourites ? "border-foreground bg-foreground text-background" : "border-border text-label hover:text-foreground"
          ) }
        >
          <svg viewBox="0 0 24 24" aria-hidden className="size-3 fill-current">
            <path d="M12 2.5l2.94 6.1 6.56.86-4.8 4.6 1.2 6.54L12 17.4l-5.9 3.2 1.2-6.54-4.8-4.6 6.56-.86z" />
          </svg>
          Favourites only
        </button>
      </div>
      <div role="tabpanel" aria-label="Journal" className="group-data-[view=series]/tl:hidden">
        { journal }
      </div>
      <div role="tabpanel" aria-label="Series" className="group-data-[view=journal]/tl:hidden">
        { series }
      </div>
    </div>
  );
}
