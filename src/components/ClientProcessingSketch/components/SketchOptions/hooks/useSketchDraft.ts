import {
  useCallback, useEffect, useRef, useState
} from "react";
import type {
  UseFormReturn
} from "react-hook-form";

import {
  fingerprintDocument
} from "@/lib/gallery/canonical";
import {
  pieceDocument
} from "@/lib/gallery/keep";
import {
  getGalleryStore
} from "@/lib/gallery/store";
import {
  getRun, ownsRun
} from "@/lib/planner/runStore";
import {
  isCanvasStretched
} from "@/lib/presentation/presentationMode";
import {
  clearTabDraft, readSketchDraft, readTabDraft, removeSketchDraft, writeSketchDraft, writeTabDraft, type SketchDraft
} from "@/lib/sketchDraft";
import {
  isReactSketchOptionsSyncSuspended
} from "@/lib/syncSketchOptions";
import type {
  SketchOptionInput
} from "@/types/sketch.types";

/** At most one write per this long while the document changes. */
const SAVE_EVERY_MS = 500;

type UseSketchDraftProps = {
  enabled: boolean;
  /** `engine/category/name`, as the gallery files its pieces. */
  sketch: string;
  name: string;
  form: Pick<UseFormReturn<SketchOptionInput>, "getValues" | "watch">;
  slideFields: Array<{ id: string }>;
  /** The filmstrip's miniatures by field id, as data URLs. */
  thumbnails: Record<string, string>;
  restoreThumbnails: ( thumbnails: Array<string | null> ) => void;
  /** Put a draft in the form; false when it was refused. */
  apply: ( options: Record<string, unknown> ) => boolean;
  /** The draft this tab was showing is back on the page. */
  onRestored: ( draft: SketchDraft ) => void;
  /** The sketch opened on its defaults, and an earlier draft of it is there to resume. */
  onOffer: ( draft: SketchDraft ) => void;
};

/** A Plan's «Render & schedule» drives this tab: what it puts on the page is not a person's work. */
function drivenByPlan(): boolean {
  const run = getRun();

  return run?.state === "running" && ownsRun( run );
}

/**
 * Keeps the document being edited as this sketch's draft (`sketchDraft.ts`),
 * and gives it back: by itself after a refresh, on request when the sketch is
 * opened again. A document equal to the sketch's defaults is no draft.
 */
export function useSketchDraft( props: UseSketchDraftProps ): {
  /** The sketch's own document, before anything was put in the form. */
  defaults: Record<string, unknown>;
  /** Call once on mount, saying whether another page handed this one a document. */
  open: ( handedOver: boolean ) => void;
  /** Put an offered draft on the page. */
  resume: ( draft: SketchDraft ) => boolean;
} {
  const {
    enabled, form: {
      watch
    }, thumbnails, slideFields
  } = props;
  const latest = useRef( props );
  const [
    defaults
  ] = useState( () => pieceDocument(
    props.form.getValues(),
    props.name
  ) );
  const [
    defaultPrint
  ] = useState( () => fingerprintDocument( defaults ) );
  const opened = useRef( false );
  // This page shows work that is not the sketch's defaults: it is the draft.
  const live = useRef( false );
  const savedPrint = useRef<string | null>( null );
  const timer = useRef<ReturnType<typeof setTimeout> | null>( null );

  useEffect( () => {
    latest.current = props;
  } );

  const markTab = useCallback(
    () => {
      const {
        sketch, slideFields: fields, thumbnails: current
      } = latest.current;

      writeTabDraft( {
        sketch,
        thumbnails: fields.map( ( field ) => current[ field.id ] ?? null )
      } );
    },
    []
  );

  const save = useCallback(
    () => {
      const {
        enabled: active, sketch, name, form
      } = latest.current;

      // An export or a stretched presentation has written its own size in the
      // form; it writes the person's back when it ends, which saves again.
      if ( !active || drivenByPlan() || isReactSketchOptionsSyncSuspended() || isCanvasStretched() ) {
        return;
      }

      const document = pieceDocument(
        form.getValues(),
        name
      );
      const print = fingerprintDocument( document );

      if ( print === defaultPrint ) {
        if ( live.current ) {
          live.current = false;
          savedPrint.current = null;
          removeSketchDraft( sketch );
          clearTabDraft();
        }

        return;
      }

      if ( print !== savedPrint.current ) {
        if ( !writeSketchDraft(
          sketch,
          document
        ) ) {
          return;
        }
        savedPrint.current = print;
      }
      live.current = true;
      markTab();
    },
    [
      defaultPrint,
      markTab
    ]
  );

  const flush = useCallback(
    () => {
      if ( timer.current !== null ) {
        clearTimeout( timer.current );
        timer.current = null;
        save();
      }
    },
    [
      save
    ]
  );

  const schedule = useCallback(
    () => {
      timer.current ??= setTimeout(
        flush,
        SAVE_EVERY_MS
      );
    },
    [
      flush
    ]
  );

  useEffect(
    () => {
      if ( !enabled ) {
        return;
      }

      // StrictMode's second mount: the first one's cleanup took the mark away.
      if ( live.current ) {
        markTab();
      }

      const subscription = watch( schedule );
      const onHidden = () => {
        if ( document.visibilityState === "hidden" ) {
          flush();
        }
      };

      window.addEventListener(
        "pagehide",
        flush
      );
      document.addEventListener(
        "visibilitychange",
        onHidden
      );

      return () => {
        subscription.unsubscribe();
        window.removeEventListener(
          "pagehide",
          flush
        );
        document.removeEventListener(
          "visibilitychange",
          onHidden
        );
        flush();
        // Left for another page of the app: opened again, the sketch shows its
        // defaults. A refresh never runs this, which is the difference.
        if ( live.current ) {
          clearTabDraft();
        }
      };
    },
    [
      enabled,
      watch,
      schedule,
      flush,
      markTab
    ]
  );

  // A new miniature changes nothing in the document.
  useEffect(
    () => {
      if ( live.current ) {
        schedule();
      }
    },
    [
      thumbnails,
      slideFields,
      schedule
    ]
  );

  const resume = useCallback(
    ( draft: SketchDraft ) => {
      const tab = readTabDraft();

      if ( !latest.current.apply( draft.options ) ) {
        return false;
      }
      if ( tab?.sketch === latest.current.sketch && tab.thumbnails.some( Boolean ) ) {
        latest.current.restoreThumbnails( tab.thumbnails );
      }
      live.current = true;

      return true;
    },
    []
  );

  const open = useCallback(
    ( handedOver: boolean ) => {
      const {
        enabled: active, sketch, name, onRestored, onOffer
      } = latest.current;

      if ( opened.current || !active ) {
        return;
      }
      opened.current = true;

      const wasHere = readTabDraft()?.sketch === sketch;

      if ( handedOver || drivenByPlan() ) {
        clearTabDraft();

        return;
      }

      const draft = readSketchDraft( sketch );
      const print = draft ? fingerprintDocument( pieceDocument(
        draft.options,
        name
      ) ) : null;

      // Nothing, or what the sketch now opens on (its defaults were saved from it).
      if ( !draft || print === defaultPrint ) {
        removeSketchDraft( sketch );
        clearTabDraft();

        return;
      }

      if ( wasHere ) {
        if ( resume( draft ) ) {
          onRestored( draft );
        } else {
          clearTabDraft();
        }

        return;
      }

      // Another sketch's mark: this tab does not show that draft any more.
      clearTabDraft();
      // Work kept in the gallery is not lost work: no need to offer it here.
      getGalleryStore()
        .entries( {
          sketch
        } )
        .catch( () => [] )
        .then( ( entries ) => {
          if ( !entries.some( ( entry ) => entry.fingerprint === print ) ) {
            onOffer( draft );
          }
        } );
    },
    [
      defaultPrint,
      resume
    ]
  );

  return {
    defaults,
    open,
    resume
  };
}
