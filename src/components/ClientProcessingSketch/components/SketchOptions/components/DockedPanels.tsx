"use client";

import clsx from "clsx";
import dynamic from "next/dynamic";
import {
  useEffect, useRef, type KeyboardEvent, type PointerEvent
} from "react";

import {
  commitDockedPanelSizes,
  resetDockedPanelSize,
  setDockedPanelSize,
  useFittedDockedPanelSizes
} from "@/hooks/useDockedPanelSizes";
import {
  DOCKED_PANEL_LIMITS,
  DOCKED_VERTICAL_CHROME,
  filmstripThumbnailHeight,
  MIN_VIEWPORT_HEIGHT,
  MIN_VIEWPORT_WIDTH,
  type DockedPanel
} from "@/lib/studioLayout/dockedPanelSizes";

import {
  LEFT_RAIL_WIDTH,
  RIGHT_RAIL_WIDTH,
  STUDIO_FILMSTRIP_HEIGHT_VAR,
  STUDIO_LEFT_RAIL_WIDTH_VAR,
  STUDIO_RIGHT_RAIL_WIDTH_VAR,
  STUDIO_TRANSPORT_HEIGHT_VAR
} from "../constants/drawer-events";

import type SlideFilmstripComponent from "./SlideFilmstrip";

// Lazy, as in SketchOptions: the filmstrip drags dnd-kit in.
const SlideFilmstrip = dynamic( () => import( "./SlideFilmstrip" ) );

type SlideFilmstripProps = Parameters<typeof SlideFilmstripComponent>[ 0 ];

/** The empty deck's invite: a 32px slot plus the strip's 16px of padding. */
const EMPTY_FILMSTRIP_HEIGHT = "3rem";

/**
 * Publishes the docked layout's sizes as root CSS variables — the two rail
 * widths and the filmstrip band's height — so every box that frames the
 * canvas (the rails, the band, the transport bar, the viewport in
 * SketchPage) reads one value and a drag re-lays them out without a React
 * render above this null component. Outside the docked layout the band is 0
 * and the rail variables are removed, so their readers fall back to the
 * defaults.
 */
export function DockedPanelSizesPublisher( {
  docked,
  hasSlides
}: {
  docked: boolean;
  hasSlides: boolean;
} ) {
  const {
    left,
    right,
    filmstrip
  } = useFittedDockedPanelSizes();

  useEffect(
    () => {
      const style = document.documentElement.style;

      style.setProperty(
        STUDIO_FILMSTRIP_HEIGHT_VAR,
        docked ? ( hasSlides ? `${ filmstrip }px` : EMPTY_FILMSTRIP_HEIGHT ) : "0px"
      );

      if ( docked ) {
        style.setProperty(
          STUDIO_LEFT_RAIL_WIDTH_VAR,
          `${ left }px`
        );
        style.setProperty(
          STUDIO_RIGHT_RAIL_WIDTH_VAR,
          `${ right }px`
        );
      } else {
        style.removeProperty( STUDIO_LEFT_RAIL_WIDTH_VAR );
        style.removeProperty( STUDIO_RIGHT_RAIL_WIDTH_VAR );
      }
    },
    [
      docked,
      hasSlides,
      left,
      right,
      filmstrip
    ]
  );

  useEffect(
    () => () => {
      const style = document.documentElement.style;

      style.removeProperty( STUDIO_FILMSTRIP_HEIGHT_VAR );
      style.removeProperty( STUDIO_LEFT_RAIL_WIDTH_VAR );
      style.removeProperty( STUDIO_RIGHT_RAIL_WIDTH_VAR );
    },
    []
  );

  return null;
}

/** The docked filmstrip, its tiles as tall as the band the person set. */
export function DockedFilmstrip( props: Omit<SlideFilmstripProps, "thumbnailHeight"> ) {
  const {
    filmstrip
  } = useFittedDockedPanelSizes();

  return (
    <SlideFilmstrip
      { ...props }
      thumbnailHeight={ filmstripThumbnailHeight( filmstrip ) }
    />
  );
}

const LABELS: Record<DockedPanel, string> = {
  left: "Resize the inspector",
  right: "Resize the content rail",
  filmstrip: "Resize the slide filmstrip"
};

const KEY_STEP = 16;
const KEY_STEP_LARGE = 64;

/** How far a drag may take a panel in this window, the others as they are. */
function maxFor(
  panel: DockedPanel, others: { left: number;
    right: number }
): number {
  const [
    , max
  ] = DOCKED_PANEL_LIMITS[ panel ];

  if ( panel === "filmstrip" ) {
    return Math.min(
      max,
      window.innerHeight - DOCKED_VERTICAL_CHROME - MIN_VIEWPORT_HEIGHT
    );
  }

  const other = panel === "left" ? others.right : others.left;

  return Math.min(
    max,
    window.innerWidth - MIN_VIEWPORT_WIDTH - other
  );
}

/**
 * One draggable edge of the docked layout: the inspector's right edge, the
 * content rail's left edge, or the filmstrip band's top edge. An 8px grab
 * zone straddling the edge, a hairline that shows on hover, focus and drag.
 * Drag to resize, double-click to give the panel its original size back,
 * arrows (Shift for a bigger step) when focused, Home to reset. The size
 * lives in memory while it moves and is written to this browser's storage
 * once, when the gesture ends.
 */
export function PanelResizeHandle( {
  panel
}: {
  panel: DockedPanel;
} ) {
  const sizes = useFittedDockedPanelSizes();
  const value = sizes[ panel ];
  const [
    min
  ] = DOCKED_PANEL_LIMITS[ panel ];
  const drag = useRef<{
    pointerId: number;
    start: number;
    from: number;
    max: number;
    frame: number;
    next: number;
  } | null>( null );
  const vertical = panel !== "filmstrip";

  // A drag that outlives the handle (a layout switch mid-gesture) must not
  // leave the page in resize mode.
  useEffect(
    () => () => {
      if ( drag.current ) {
        cancelAnimationFrame( drag.current.frame );
        delete document.documentElement.dataset.studioResizing;
      }
    },
    []
  );

  const onPointerDown = ( event: PointerEvent<HTMLDivElement> ) => {
    if ( event.button !== 0 ) {
      return;
    }

    event.preventDefault();
    event.currentTarget.setPointerCapture( event.pointerId );
    drag.current = {
      pointerId: event.pointerId,
      start: vertical ? event.clientX : event.clientY,
      from: value,
      max: maxFor(
        panel,
        sizes
      ),
      frame: 0,
      next: value
    };
    document.documentElement.dataset.studioResizing = vertical ? "col" : "row";
  };

  const onPointerMove = ( event: PointerEvent<HTMLDivElement> ) => {
    const current = drag.current;

    if ( !current || current.pointerId !== event.pointerId ) {
      return;
    }

    const delta = ( vertical ? event.clientX : event.clientY ) - current.start;
    // The left rail grows rightwards; the right rail leftwards; the band up.
    const raw = panel === "left" ? current.from + delta : current.from - delta;

    current.next = Math.min(
      current.max,
      raw
    );

    // One store write per display frame, however fast the pointer reports.
    if ( !current.frame ) {
      current.frame = requestAnimationFrame( () => {
        if ( drag.current ) {
          drag.current.frame = 0;
          setDockedPanelSize(
            panel,
            drag.current.next
          );
        }
      } );
    }
  };

  const endDrag = ( event: PointerEvent<HTMLDivElement> ) => {
    const current = drag.current;

    if ( !current || current.pointerId !== event.pointerId ) {
      return;
    }

    cancelAnimationFrame( current.frame );
    setDockedPanelSize(
      panel,
      current.next
    );
    drag.current = null;
    delete document.documentElement.dataset.studioResizing;
    commitDockedPanelSizes();
  };

  const onKeyDown = ( event: KeyboardEvent<HTMLDivElement> ) => {
    if ( event.key === "Home" ) {
      event.preventDefault();
      resetDockedPanelSize( panel );

      return;
    }

    const step = event.shiftKey ? KEY_STEP_LARGE : KEY_STEP;
    const growKey = panel === "left" ? "ArrowRight" : panel === "right" ? "ArrowLeft" : "ArrowUp";
    const shrinkKey = panel === "left" ? "ArrowLeft" : panel === "right" ? "ArrowRight" : "ArrowDown";
    const direction = event.key === growKey ? 1 : event.key === shrinkKey ? -1 : 0;

    if ( !direction ) {
      return;
    }

    event.preventDefault();
    setDockedPanelSize(
      panel,
      Math.min(
        maxFor(
          panel,
          sizes
        ),
        value + direction * step
      )
    );
    commitDockedPanelSizes();
  };

  const style = panel === "left"
    ? {
      left: `calc(${ LEFT_RAIL_WIDTH } - 4px)`
    }
    : panel === "right"
      ? {
        right: `calc(${ RIGHT_RAIL_WIDTH } - 4px)`
      }
      : {
        left: LEFT_RAIL_WIDTH,
        right: RIGHT_RAIL_WIDTH,
        bottom: `calc(var(${ STUDIO_TRANSPORT_HEIGHT_VAR }, 0px) + var(${ STUDIO_FILMSTRIP_HEIGHT_VAR }, 0px) - 4px)`
      };

  return (
    <div
      role="separator"
      tabIndex={ 0 }
      aria-label={ LABELS[ panel ] }
      aria-orientation={ vertical ? "vertical" : "horizontal" }
      aria-valuenow={ value }
      aria-valuemin={ min }
      aria-valuemax={ DOCKED_PANEL_LIMITS[ panel ][ 1 ] }
      title={ `${ LABELS[ panel ] } · double-click to reset` }
      data-panel-resize={ panel }
      onPointerDown={ onPointerDown }
      onPointerMove={ onPointerMove }
      onPointerUp={ endDrag }
      onPointerCancel={ endDrag }
      onDoubleClick={ () => resetDockedPanelSize( panel ) }
      onKeyDown={ onKeyDown }
      className={ clsx(
        "group absolute z-[45] touch-none outline-none",
        vertical
          ? "top-12 bottom-0 w-2 cursor-col-resize"
          : "h-2 cursor-row-resize"
      ) }
      style={ style }
    >
      <span
        aria-hidden="true"
        className={ clsx(
          "pointer-events-none absolute bg-foreground/70 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 group-active:opacity-100 motion-reduce:transition-none",
          vertical
            ? "inset-y-0 left-[3px] w-0.5"
            : "inset-x-0 top-[3px] h-0.5"
        ) }
      />
    </div>
  );
}
