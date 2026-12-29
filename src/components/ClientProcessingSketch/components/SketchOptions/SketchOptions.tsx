import dynamic from "next/dynamic";
import clsx from "clsx";
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FormProvider, useFieldArray, useWatch } from "react-hook-form";
import parseImportedOptions from "@/utils/parseImportedOptions";
import { withUiSoundSuppressed } from "@/lib/uiSound";
import useRecordingStatusStream from "@/hooks/useRecordingStatusStream";
import type { JobModel } from "@/types/recording.types";
import type { SketchOption, SlideOption } from "@/types/sketch.types";
import useSketch from "../SketchProvider/hooks/useSketch";
import type { CaptureActionsRef } from "./components/CaptureActions";
import useBrowserRecordingSupported from "./components/CaptureActions/hooks/useBrowserRecordingSupported";
import useDeclaredBindings from "./hooks/useDeclaredBindings";
import OptionsPanel from "./components/OptionsPanel";
import PadDriver from "./components/PadDriver";
import StudioCommands from "./components/StudioCommands";
import CanvasItemMenu from "./components/CanvasItemMenu";
import { FormUndoRedo } from "./components/FormUndoRedo";
import RecordingLockBanner from "./components/RecordingLockBanner";
import ImportSuccessBanner, { type ImportBannerState } from "./components/ImportSuccessBanner";
import SketchSettings from "./components/SketchSettings/SketchSettings";
import CaptureDialog from "./components/CaptureDialog";
import { patchDraft, setWhen, getDraft } from "@/lib/postiz/publishStore";
import { takePlanned, takeSendAgain } from "@/lib/postiz/reopen";
import { activePostKey, mountReel } from "@/lib/postiz/postKey";
import { takeStage, withBreakdown } from "@/lib/planner/beatStage";
import makeDefaultItem from "./components/ContentItems/components/AddItemControls/utils/makeDefaultItem";
import PausedSlidePoster from "./components/PausedSlidePoster";
import TransportBar from "./components/TransportBar";
import UndoRedo from "./components/UndoRedo";
import OptionsImportExport from "./components/CaptureActions/components/OptionsImportExport";
import InteractiveBand from "./components/InteractivePanel/InteractiveBand";
import InteractivePanel from "./components/InteractivePanel/InteractivePanel";
import ProbesPanel from "./components/ProbesPanel/ProbesPanel";
import SketchAssetsProvider from "./components/SketchAssetsProvider/SketchAssetsProvider";
import useMediaQuery from "@/hooks/useMediaQuery";
import useGlobalHotkey from "@/hooks/useGlobalHotkey";
import { useFormState } from "./hooks/useFormState";
import { useRecordingLifecycle } from "./hooks/useRecordingLifecycle";
import { useSlideManagement } from "./hooks/useSlideManagement";
import { useThumbnails } from "./hooks/useThumbnails";
import { useGalleryPiece } from "./hooks/useGalleryPiece";
import { useSketchDraft } from "./hooks/useSketchDraft";
import { settleSlideFrame, usePendingSlide } from "@/lib/slideFrame";
import { readCarouselInput } from "@/lib/carousel/readInput";
import { previewCarousel } from "@/lib/carousel/preview";
import type { CarouselPreviewer } from "./components/CarouselDialog";
import { documentHasAssets } from "@/lib/gallery/canonical";
import { sketchPath } from "@/lib/gallery/keep";
import { useCollapsibleStates, CollapsibleProvider } from "./hooks/useCollapsibleStates";
import { BreakdownExclusionProvider } from "./hooks/useBreakdownExclusion";
import { ContentSelectionProvider, ContentSelectionListener } from "./hooks/useContentItemSelection";
import { usePanelDock } from "@/hooks/usePanelDock";
import usePresentationMode from "@/hooks/usePresentationMode";
import { PREVIEW_ORIGIN, subscribeSketchOptions } from "@/lib/syncSketchOptions";
import {
  LEFT_RAIL_WIDTH,
  RIGHT_RAIL_WIDTH,
  STUDIO_INTERACTIVE_HEIGHT_VAR,
  STUDIO_FILMSTRIP_HEIGHT_VAR,
  STUDIO_TRANSPORT_HEIGHT_VAR,
} from "./constants/drawer-events";
import { DockedFilmstrip, DockedPanelSizesPublisher, PanelResizeHandle } from "./components/DockedPanels";
import { readAndClearPendingImport } from "@/lib/pendingImportOptions";

// The recording subtree (useBrowserRecorder -> @/engines/recording, the
// mediabunny + gif.js encoders, VideoPreviewModal) is reached through
// CaptureDialog / MobileStudioDrawer, both code-split below, so it never lands
// in the sketch page's initial compile. Only the ref type is imported here.
//
// MobileStudioDrawer is a full mobile-only duplicate of the panel/settings/
// capture UI (its own CaptureActions, GenericObjectForm, asset providers). It
// renders only on the mobile media-query branch, so desktop should never
// compile it — and the desktop panels are never compiled for mobile. Code-split
// it so each layout's initial compile only covers what it actually shows.
const MobileStudioDrawer = dynamic(() => import("./components/MobileStudioDrawer"));

// The filmstrip drags dnd-kit in; slideless sketches still pay nothing until
// the strip actually renders thumbnails.
const SlideFilmstrip = dynamic(() => import("./components/SlideFilmstrip"));

type SketchOptionsProps = {
  name: string;
  options: SketchOption;
  persistedJob?: JobModel;
  onOptionsChange: (
    nextOptions: SketchOption | ((existingOptions: SketchOption) => void),
    changedPaths?: string[],
  ) => void;
  onActiveSlideChange?: (index: number | undefined) => void;
  enableThumbnails?: boolean;
  /** Scrub lifecycle, forwarded to the transport bar so the viewport's
   *  performance label can still report "seeking" now that the scrubber lives
   *  outside the viewport. */
  onSeekStart?: () => void;
  onSeekEnd?: () => void;
  /** Docked top bar cell (owned by SketchPage) that undo/redo and the Export
   *  menu portal into — they need this form context, the bar doesn't have it. */
  topBarActionsContainer?: HTMLElement | null;
  /** The layer over the canvas (owned by EngineSketchRenderer, inside the
   *  scaled viewport) a paused slide's miniature portals into. */
  canvasOverlayContainer?: HTMLElement | null;
};

export default function SketchOptions({
  name,
  persistedJob,
  onOptionsChange,
  onActiveSlideChange,
  options: initialOptions,
  enableThumbnails = true, // Enable by default now
  onSeekStart,
  onSeekEnd,
  topBarActionsContainer,
  canvasOverlayContainer,
}: SketchOptionsProps) {
  const browserRecordingSupported = useBrowserRecordingSupported();
  const captureActionsRef = useRef<CaptureActionsRef>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Live recording status stream — lifted here so both the banner and
  // CaptureActions observe the same updates.
  const { subscribeToRecordingStatus, recordingProgress } = useRecordingStatusStream();

  // Single source of truth for the recording lifecycle. Derived from the
  // persisted job (server snapshot) and the live status stream.
  const lifecycle = useRecordingLifecycle({
    persistedJob,
    recordingProgress,
    jobId: persistedJob?.id,
  });

  // Loading state for the banner's clone CTA. Kept here (not in CaptureActions)
  // because the banner is the consumer that needs to reflect it.
  const [bannerCloning, setBannerCloning] = useState(false);

  // Banner shown above the options panel after an import — applied, or
  // refused — covering both the manual Import button and the
  // sketches-listing handoff, since both funnel through handleImportOptions.
  const [importBanner, setImportBanner] = useState<ImportBannerState | null>(null);

  // The capture dialog: opened by the transport bar's record dot and, in the
  // docked layout, by the top bar's Export button. One dialog, one mounted
  // CaptureActions — the two are triggers, not copies.
  const [captureOpen, setCaptureOpen] = useState(false);

  // "E" opens the same dialog as the transport bar's record dot / the docked
  // top bar's Export button — one more trigger for the one dialog, not a copy.
  const openCapture = useCallback(() => setCaptureOpen(true), []);

  useGlobalHotkey({
    code: "KeyE",
    onTrigger: openCapture,
  });

  const handleBannerClone = async () => {
    if (!captureActionsRef.current) {
      return;
    }
    setBannerCloning(true);
    try {
      await captureActionsRef.current.cloneAsDraft();
    } finally {
      setBannerCloning(false);
    }
  };

  // Form state management
  const { methods } = useFormState({
    initialOptions,
    canAutoSave: lifecycle.canAutoSave,
    onOptionsChange,
    captureActionsRef: captureActionsRef as React.RefObject<CaptureActionsRef>,
  });

  const { control, getValues, setValue, reset } = methods;

  // Sync form with sketch-driven option changes (e.g., clicking the canvas to set a point).
  // Only fires for non-"react" origins to avoid feedback loops with the form's own watch().
  useEffect(() => {
    function syncLeafValues(newObj: unknown, currentObj: unknown, path: string) {
      if (newObj === null || newObj === undefined || typeof newObj !== "object" || Array.isArray(newObj)) {
        if (JSON.stringify(newObj) !== JSON.stringify(currentObj)) {
          setValue(path as any, newObj, {
            shouldDirty: false,
            shouldValidate: false,
          });
        }
        return;
      }

      for (const key of Object.keys(newObj as Record<string, unknown>)) {
        const childPath = path ? `${path}.${key}` : key;

        syncLeafValues(
          (newObj as Record<string, unknown>)[key],
          (currentObj as Record<string, unknown>)?.[key],
          childPath,
        );
      }
    }

    return subscribeSketchOptions((opts, origin) => {
      if (origin === "react" || origin === PREVIEW_ORIGIN) {
        return;
      }
      // Programmatic sync — the sketch pushed these values, not the user.
      // Suppress UI-sound clicks so opening/loading a sketch stays silent.
      withUiSoundSuppressed(() => syncLeafValues(opts, getValues(), ""));
    });
  }, [getValues, setValue]);

  const {
    fields: slideFields,
    append: appendSlide,
    insert: insertSlide,
    move: moveSlide,
    remove: removeSlide,
  } = useFieldArray({
    control,
    name: "slides",
  });

  const slides = useWatch({
    control,
    name: "slides",
  }) as SlideOption[] | undefined;
  const jobId = useWatch({
    control,
    name: "id",
  }) as string | undefined;

  const [
    {
      backendRecording,
      sketchFormValues,
      engine,
      browserRecording,
      looping,
      engineId,
      category,
      sketchFormConfiguration,
    },
  ] = useSketch();

  // The gallery's *Send again* (lab 3 Q4): this sketch opens on Export ›
  // Publish with only the accounts that failed ticked. Taken once, on mount.
  useEffect(() => {
    const sketchKey = `${engineId}/${name}`;
    // The host of a reel learns which reel it shows: its words have their own key.
    const leaveReel = mountReel(sketchKey);
    const key = activePostKey(sketchKey);
    const channelIds = takeSendAgain(sketchKey);

    if (channelIds) {
      patchDraft(key, {
        mode: "publish",
        channelIds,
      });
      // biome-ignore lint/nursery/useReactCompiler: a one-time handoff from another page, read on mount
      setCaptureOpen(true);
    }

    // The gallery's Plan (lab 7): the same crossing with a WHEN — this
    // sketch opens on Export › Publish, on the slot the plan proposed.
    const planned = takePlanned(sketchKey);

    if (planned) {
      // A reel (a series, a recap) comes with the words it starts from:
      // new words, so never approved (`patchedDraft`).
      patchDraft(key, {
        mode: "publish",
        // …unless this reel already has words (written or approved in the Plan).
        ...(planned.caption && getDraft(key).caption === null
          ? {
              caption: planned.caption,
            }
          : {}),
      });
      setWhen(key, {
        kind: "at",
        at: planned.slot,
      });
      setCaptureOpen(true);
    }

    // A campaign's «How it's made» (lab 9): the sketch plays with its
    // breakdown — every parameter group settling in turn. Asked of THIS
    // page because only it holds the sketch's defaults; added through the
    // form like a layer picked in the rail, and only when none plays yet.
    if (takeStage(sketchKey)?.kind === "process") {
      const content = withBreakdown(
        getValues("content"),
        (seed) => makeDefaultItem("breakdown", seed) as unknown as Record<string, unknown>,
      );

      if (content) {
        setValue("content", content as SketchOption["content"], {
          shouldDirty: true,
          shouldTouch: true,
          shouldValidate: true,
        });
      }
    }

    return leaveReel;
  }, [engineId, name, getValues, setValue]);

  // Identifies the PAGE, not the document: the same `<engineId>:<name>` pair
  // `resolveSketchPath` resolves a sketch with, so coming back to a sketch
  // finds the panel as it was left and no other sketch's.
  const panelStorageKey = `${engineId}:${name}`;

  // Thumbnail management (only when enabled)
  const {
    thumbnails,
    captureThumbnail,
    captureCurrentSlide,
    copyThumbnail,
    restoreThumbnails,
    pendingThumbnailCaptureRef,
  } = useThumbnails({
    enabled: enableThumbnails,
    persistedJob,
    slideFields,
    engine,
    recording: browserRecording,
  });

  // The gallery's piece this document is, when it is one: a reopened piece
  // gives its miniatures back, and the strip's are stored in it as they come.
  const { adopt: adoptGalleryPiece } = useGalleryPiece({
    enabled: enableThumbnails && !persistedJob,
    sketch: sketchPath(engineId, category, name),
    name,
    getDocument: getValues,
    slideFields,
    thumbnails,
    restoreThumbnails,
  });

  // Slide management
  const {
    activeSlideIndex,
    isAdding,
    handleSlideSelect,
    handleAddSlide,
    handleDuplicateSlide,
    handleDeleteSlide,
    handleReorderSlides,
    handleRenameSlide,
  } = useSlideManagement({
    slideFields,
    appendSlide,
    insertSlide,
    moveSlide,
    removeSlide,
    getValues,
    setValue,
    sketchFormValues,
    onActiveSlideChange,
    captureThumbnail: enableThumbnails ? captureThumbnail : undefined,
    copyThumbnail: enableThumbnails ? copyThumbnail : undefined,
    enableThumbnails,
    paused: !looping,
    pendingThumbnailCaptureRef,
  });

  // A sketch can declare which physical control drives a field
  // (`binding: { control: "knob.1" }`). Published for the engine to resolve
  // against the connected controller; never written to the document.
  useDeclaredBindings(
    sketchFormConfiguration,
    methods,
    activeSlideIndex !== undefined ? `slides.${activeSlideIndex}.sketch` : "sketch",
  );

  // Stable identity of the active slide. The sketch settings form edits a
  // positional path (`slides.N.sketch`), so when a structural change — e.g.
  // duplicating an earlier slide — swaps which slide sits at the active index
  // without changing the index itself, the path stays the same and the form
  // would keep each field's stale "saved value" baseline from the previously
  // shown slide. Keying the form by the slide id remounts it on identity
  // changes so the baseline always reflects the slide on screen.
  const activeSlideId = activeSlideIndex !== undefined ? slideFields[activeSlideIndex]?.id : undefined;

  // ≥ md: separate floating panels (inspector left, content rail right).
  // Below: a single bottom drawer with Sketch / Content tabs, under the
  // transport bar. The form context above is shared either way — only the
  // layout changes. Declared here because the initial collapsible states
  // depend on it; `useMediaQuery`'s client snapshot reads matchMedia directly,
  // so the very first client render already knows the real viewport.
  const isDesktop = useMediaQuery("(min-width: 768px)");

  // Collapsible section states. The drawer scrolls inside `max-h-[50svh]`, so
  // opening it with canvas & animation *and* the sketch's options unfolded put
  // the option count several screens down; on mobile the first section starts
  // closed. Desktop rails are full height and keep the defaults.
  const {
    states: collapsibleStates,
    toggleSection,
    setSection,
  } = useCollapsibleStates(
    isDesktop
      ? undefined
      : {
          rootSettings: false,
        },
    panelStorageKey,
  );

  // Debounce thumbnail capture: refresh the active slide's thumbnail 1 second
  // after the user stops changing form values (e.g., releasing a slider).
  useEffect(() => {
    if (!enableThumbnails) {
      return;
    }

    const subscription = methods.watch(() => {
      if (activeSlideIndex === undefined) {
        return;
      }

      const slideId = slideFields[activeSlideIndex]?.id;

      if (!slideId) {
        return;
      }

      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        void captureCurrentSlide(slideId, activeSlideIndex);
      }, 1000);
    });

    return () => {
      subscription.unsubscribe();

      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [enableThumbnails, methods, activeSlideIndex, slideFields, captureCurrentSlide]);

  // Lazy-capture a thumbnail when visiting a slide that lacks one
  useEffect(() => {
    if (!enableThumbnails || activeSlideIndex === undefined) {
      return;
    }

    const slideId = slideFields[activeSlideIndex]?.id;

    // Skip if a pending add/duplicate capture is already scheduled
    if (!slideId || thumbnails[slideId] || pendingThumbnailCaptureRef.current !== null) {
      return;
    }

    const timeoutId = setTimeout(() => {
      captureCurrentSlide(slideId, activeSlideIndex);
    }, 150);

    return () => clearTimeout(timeoutId);
  }, [enableThumbnails, activeSlideIndex, slideFields, thumbnails, captureCurrentSlide, pendingThumbnailCaptureRef]);

  // Paused, a slide switched to stays off the canvas until a frame is drawn
  // (`slideFrame.ts`): its miniature stands in for it (`PausedSlidePoster`).
  // With none to show, the paused frame is drawn at once instead.
  const pendingSlide = usePendingSlide();
  const pendingSlideId = pendingSlide !== null ? slideFields[pendingSlide]?.id : undefined;
  const posterUrl = enableThumbnails && pendingSlideId ? thumbnails[pendingSlideId] : undefined;

  useEffect(() => {
    if (pendingSlide !== null && !posterUrl) {
      engine?.redraw();
    }
  }, [pendingSlide, posterUrl, engine]);

  useEffect(() => settleSlideFrame, []);

  // Refresh the active slide's miniature when its first frame has come, and
  // when playback stops: the tile then shows the frame it stopped on.
  const lastPlayback = useRef({
    pendingSlide,
    looping,
  });

  useEffect(() => {
    const before = lastPlayback.current;

    lastPlayback.current = {
      pendingSlide,
      looping,
    };

    const drawn = before.pendingSlide !== null && pendingSlide === null;
    const stopped = before.looping && !looping && pendingSlide === null;

    if ((drawn || stopped) && activeSlideId) {
      void captureCurrentSlide(activeSlideId, activeSlideIndex);
    }
  }, [pendingSlide, looping, activeSlideId, activeSlideIndex, captureCurrentSlide]);

  // Capture thumbnail for newly added slides
  useEffect(() => {
    if (!enableThumbnails || pendingThumbnailCaptureRef.current === null) {
      return;
    }

    const slideIndex = pendingThumbnailCaptureRef.current;
    const slideId = slideFields[slideIndex]?.id;

    if (!slideId) {
      pendingThumbnailCaptureRef.current = null;
      return;
    }

    // Give the sketch enough time to initialise slide mode before capturing.
    // Use captureCurrentSlide (no slideIndex) to avoid waitForSlideRendered
    // racing against a freshly created slide that hasn't set data-slide yet.
    const timeoutId = setTimeout(() => {
      captureCurrentSlide(slideId);
      pendingThumbnailCaptureRef.current = null;
    }, 600);

    return () => clearTimeout(timeoutId);
  }, [slideFields, captureCurrentSlide, enableThumbnails, pendingThumbnailCaptureRef]);

  /** Put a whole document in the form. Answers why not, or null once it is there. */
  const applyDocument = (document: unknown): string | null => {
    // Strict, not initOptions: a file that does not parse used to reset the
    // whole document to blank defaults and still report success.
    const parsed = parseImportedOptions(document);

    if (!parsed.ok) {
      return parsed.reason;
    }

    reset(parsed.options);
    adoptGalleryPiece(document);

    return null;
  };

  // The document being edited, kept in this browser as it changes: a refresh
  // finds it again, and the sketch opened another day offers it.
  const {
    defaults: defaultDocument,
    open: openDraft,
    resume: resumeDraft,
  } = useSketchDraft({
    enabled: !persistedJob,
    sketch: sketchPath(engineId, category, name),
    name,
    form: methods,
    slideFields,
    thumbnails,
    restoreThumbnails,
    apply: (document) => {
      const refused = applyDocument(document);

      if (refused) {
        setImportBanner({
          tone: "error",
          message: `Your draft could not be read back — ${refused}`,
        });
      }

      return refused === null;
    },
    onRestored: (draft) =>
      setImportBanner({
        tone: "draft",
        message: `Your draft is back${documentHasAssets(draft.options) ? ", without its uploaded files: add them again" : ""}`,
        action: {
          label: "Start from the defaults",
          run: () => {
            applyDocument(defaultDocument);
            setImportBanner(null);
          },
        },
      }),
    onOffer: (draft) =>
      setImportBanner(
        (shown) =>
          shown ?? {
            tone: "draft",
            message: `You left changes here on ${new Date(draft.at).toLocaleString("en-GB", {
              day: "numeric",
              month: "long",
              hour: "2-digit",
              minute: "2-digit",
            })}`,
            sticky: true,
            action: {
              label: "Resume",
              run: () => {
                if (resumeDraft(draft)) {
                  setImportBanner(null);
                }
              },
            },
          },
      ),
  });

  const handleImportOptions = (importedOptions: SketchOption) => {
    const refused = applyDocument(importedOptions);

    if (refused) {
      setImportBanner({
        tone: "error",
        message: `Import refused, nothing was changed — ${refused}`,
      });
      return;
    }

    setImportBanner({
      tone: "success",
      message: "Options imported successfully",
    });
  };

  // One-shot handoff from the sketches listing page's "Import .json"
  // button: it stashes the parsed options in sessionStorage right before a
  // hard navigation to this sketch, since the listing page and this page
  // are separate mounted trees with no shared React state. Only applies to
  // a fresh (non-persisted) load — a persisted job already has its own
  // import path (ImportOptionsButton -> /api/options/import/:jobId).
  // biome-ignore lint/correctness/useExhaustiveDependencies: left out on purpose, before the reason had to be written down
  useEffect(
    () => {
      if (persistedJob) {
        return;
      }

      const pending = readAndClearPendingImport();
      const handedOver =
        Boolean(pending) &&
        typeof pending === "object" &&
        (
          pending as {
            name?: unknown;
          }
        ).name === name;

      if (handedOver) {
        handleImportOptions(pending as SketchOption);
      }
      openDraft(handedOver);
    },
    // Mount-only: this is a one-shot consume (readAndClearPendingImport
    // removes the key on first read), not a reactive sync.
    [],
  );

  // The docked workspace layout (edge-to-edge rails) vs the floating layout
  // (rounded islands in the bottom corners). Desktop-only; a global toggle.
  const { docked } = usePanelDock();
  // A presentation hides every panel below; the form and the capture dialog
  // stay mounted regardless. See src/lib/presentation/presentationMode.ts.
  const { hideInterface } = usePresentationMode();
  const dockedDesktop = isDesktop && docked;

  const hasSlides = slideFields.length > 0;

  // The bottom stack, from the viewport edge up: the transport bar (the
  // floor of every layout — full width, except docked where it runs between
  // the rails), then the filmstrip band, then the floating islands. Each
  // offset is derived from the one below it so adding or removing a layer
  // never leaves two of them overlapping — and the bar's height is stated
  // once, in the CSS variable the rails and the sketch viewport read back.
  const transportHeight = `var(${STUDIO_TRANSPORT_HEIGHT_VAR}, 0px)`;
  const filmstripHeight = dockedDesktop ? `var(${STUDIO_FILMSTRIP_HEIGHT_VAR}, 0px)` : "0px";
  // Docked, the rails reach the bottom edge: the transport bar sits between
  // them, under the filmstrip, so the inspector and the layers get its 3rem.
  const railBottom = dockedDesktop ? "0px" : transportHeight;
  const filmstripBottom = transportHeight;
  const islandBottom = `calc(${transportHeight} + ${filmstripHeight} + 1rem)`;

  // The transport bar is 3rem tall and always mounted with the studio, so it
  // publishes a constant. It is a variable rather than a literal because five
  // other boxes (both rails, the filmstrip band, the mobile stack, the sketch
  // viewport) are positioned off it and must never drift apart.
  useEffect(() => {
    document.documentElement.style.setProperty(STUDIO_TRANSPORT_HEIGHT_VAR, "3rem");

    return () => {
      document.documentElement.style.removeProperty(STUDIO_TRANSPORT_HEIGHT_VAR);
    };
  }, []);

  const bodyProps = {
    activeSlideIndex,
    collapsibleStates,
    onCollapsibleToggle: toggleSection,
    storageKey: panelStorageKey,
  };

  const handleBuildCarousel = (document: Record<string, unknown>) => {
    const refused = applyDocument(document);

    if (!refused) {
      handleSlideSelect(0);
    }
    setImportBanner(
      refused
        ? {
            tone: "error",
            message: `The carousel could not be made — ${refused}`,
          }
        : {
            tone: "success",
            message: `Carousel ready: ${(document.slides as unknown[]).length} slides`,
          },
    );
  };

  // The slides a carousel would make, drawn by the engine without the form knowing.
  const handlePreviewCarousel = useCallback<CarouselPreviewer>(
    async (document, onSlide, signal) => {
      // Read the way the form reads it: the builder leaves to the schema what a
      // layer is by default, and a band without its height draws nothing.
      const parsed = parseImportedOptions(document);

      if (parsed.ok) {
        await previewCarousel(engine, parsed.options as unknown as Record<string, unknown>, onSlide, signal);
      }
    },
    [engine],
  );

  const filmstripProps = {
    slideFields,
    slides,
    thumbnails: enableThumbnails ? thumbnails : {},
    activeIndex: activeSlideIndex,
    isAdding,
    onAdd: handleAddSlide,
    onSelect: handleSlideSelect,
    onReorder: handleReorderSlides,
    onDuplicate: handleDuplicateSlide,
    onDelete: handleDeleteSlide,
    onRename: handleRenameSlide,
    readCarouselInput:
      engineId === "p5"
        ? () =>
            readCarouselInput(
              engineId,
              name,
              getValues() as unknown as Record<string, unknown>,
              sketchFormConfiguration,
              activeSlideIndex,
            )
        : null,
    onBuildCarousel: handleBuildCarousel,
    onPreviewCarousel: handlePreviewCarousel,
  };

  const studioSlideHandlers = useMemo(
    () => ({
      select: (index: number) => handleSlideSelect(index),
      add: () => handleAddSlide(),
      duplicate: (index: number) => handleDuplicateSlide(index),
      remove: (index: number) => handleDeleteSlide(index),
      move: (from: number, to: number) => handleReorderSlides(from, to),
      rename: (index: number, name: string) => handleRenameSlide(index, name),
    }),
    [
      handleSlideSelect,
      handleAddSlide,
      handleDuplicateSlide,
      handleDeleteSlide,
      handleReorderSlides,
      handleRenameSlide,
    ],
  );

  const captureProps = {
    name,
    options: methods.watch(),
    persistedJob,
    backendRecording,
    browserRecordingSupported,
    thumbnails: enableThumbnails ? thumbnails : {},
    lifecycle,
    recordingProgress,
    subscribeToRecordingStatus,
  };

  const recordingSupported = Boolean(backendRecording || browserRecordingSupported);

  // The sketch-settings scope the Interactive mixer manages — the active slide's
  // overrides when a slide is selected, otherwise the global sketch settings.
  const sketchBasePath = activeSlideIndex !== undefined ? `slides.${activeSlideIndex}.sketch` : "sketch";

  return (
    <FormProvider {...methods}>
      {/* Undo/redo history over the whole options form. Auto-captures a
          snapshot 400ms after the user stops editing (form fields as well as
          sketch-driven changes like canvas drags, which sync into the form),
          and wires Cmd/Ctrl+Z / Shift+Z hotkeys. Undo/redo replay through
          reset(), which propagates to the sketch like an options import. */}
      <FormUndoRedo autoCapture="debounced">
        <CollapsibleProvider storageKey={panelStorageKey}>
          <BreakdownExclusionProvider>
            <ContentSelectionProvider>
              <ContentSelectionListener
                setSection={setSection}
                onSelectSlide={handleSlideSelect}
                activeSlideIndex={activeSlideIndex}
              />
              <PadDriver basePath={sketchBasePath} locked={browserRecording || lifecycle.isLocked} />
              {/* The agent commands (MCP level 1): registered while this form
                is mounted, wired to the same handlers as the controls. */}
              <StudioCommands
                activeSlideIndex={activeSlideIndex}
                slides={studioSlideHandlers}
                name={name}
                exportSupported={browserRecordingSupported}
                onDocumentImported={adoptGalleryPiece}
              />
              {pendingSlide !== null &&
                posterUrl &&
                canvasOverlayContainer &&
                createPortal(
                  <PausedSlidePoster src={posterUrl} name={slides?.[pendingSlide]?.name ?? "Slide"} />,
                  canvasOverlayContainer,
                )}
              {/* Right-click on a canvas item that has a menu (the Vector 3D
                element's views): answered here, written through the form. */}
              <CanvasItemMenu />
              {/* The docked layout's sizes as CSS variables, whatever the
                chrome: the viewport reads the band's height in every mode. */}
              <DockedPanelSizesPublisher docked={dockedDesktop} hasSlides={hasSlides} />
              {/* Everything from here down is studio chrome: the rails, the
                bands, the mobile drawer, the transport bar. A
                presentation hides the lot — but the form itself, and
                `CaptureDialog` below it, stay mounted whatever happens: the
                dialog holds `captureActionsRef` (the autosave handle) and a
                running recording has to survive. */}
              {!hideInterface && (
                <>
                  {isDesktop ? (
                    <>
                      {/* Content rail (right): the elements that enrich the sketch.
                    Docked: a flat, full-height rail flush to the right edge.
                    Floating: a card anchored in the bottom-right corner, which
                    also keeps the capture card below it (docked moves capture
                    into the top bar's Export menu). */}
                      <div
                        className={clsx(
                          "absolute",
                          // Docked: no padding of its own — the sections inside are
                          // full-bleed bands and must reach the rail's edges, exactly
                          // as they do in the inspector. Anything that is not a
                          // section (the banner below) pads itself.
                          dockedDesktop
                            ? "right-0 top-12 z-40 flex flex-col glass border-l border-theme overflow-y-auto"
                            : "right-4 w-64 space-y-2",
                        )}
                        style={
                          dockedDesktop
                            ? {
                                bottom: railBottom,
                                width: RIGHT_RAIL_WIDTH,
                              }
                            : {
                                bottom: islandBottom,
                                maxWidth: "calc(50% - 0.75rem)",
                              }
                        }
                      >
                        {lifecycle.isLocked && (
                          <div className={clsx("flex flex-col gap-1", dockedDesktop && "p-2")}>
                            <RecordingLockBanner
                              state={lifecycle.state}
                              onClone={handleBannerClone}
                              cloning={bannerCloning}
                            />
                          </div>
                        )}

                        <OptionsPanel
                          methods={methods}
                          name={name}
                          persistedJob={persistedJob}
                          jobStatus={lifecycle.currentStatus}
                          onImportOptions={handleImportOptions}
                          docked={dockedDesktop}
                          {...bodyProps}
                        />

                        {/* Floating: the deck is a panel of the right column, under
                      the content card and the same width — it belongs with the
                      document's other objects rather than floating over the
                      canvas. Docked keeps it as a band between the rails. */}
                        {!dockedDesktop && (
                          <div className="glass border border-theme rounded-2xl shadow-lg overflow-hidden">
                            <SlideFilmstrip {...filmstripProps} thumbnailHeight={104} />
                          </div>
                        )}
                      </div>

                      {/* Inspector (left): canvas & animation + the sketch's own
                    parameters, one panel. Floating: the Interactive mixer
                    stacks directly above it in one bottom-anchored column
                    (mirrors the right rail's banner+OptionsPanel+filmstrip
                    stack below) — plain flow, so it clears Controls' actual
                    rendered height with no measurement code, however tall
                    Controls' expanded sections make it on a given sketch.
                    The column never outgrows the window: past its height the
                    two cards give way in proportion and scroll inside, so
                    both headers stay in reach.
                    Docked: Controls is a full-height rail with no room to
                    stack above, so the mixer is a band of its own at the top
                    (`InteractiveBand`, below). */}
                      {dockedDesktop ? (
                        <SketchAssetsProvider scope="global" assetsName="assets" jobId={jobId}>
                          <SketchSettings
                            activeSlideIndex={activeSlideIndex}
                            activeSlideId={activeSlideId}
                            docked={dockedDesktop}
                            rootSettingsExpanded={collapsibleStates.rootSettings}
                            onRootSettingsToggle={(expanded) => setSection("rootSettings", expanded)}
                            sketchSectionExpanded={collapsibleStates.sketchSection}
                            onSketchSectionToggle={(expanded) => setSection("sketchSection", expanded)}
                          />
                        </SketchAssetsProvider>
                      ) : (
                        <div
                          className="absolute z-50 left-4 flex w-80 max-w-[calc(100vw-1rem)] flex-col gap-2"
                          style={{
                            bottom: `calc(${transportHeight} + 1rem)`,
                            maxHeight: `calc(100svh - ${transportHeight} - 5rem)`,
                          }}
                        >
                          <ProbesPanel />

                          <InteractivePanel basePath={sketchBasePath} />

                          <SketchAssetsProvider scope="global" assetsName="assets" jobId={jobId}>
                            <SketchSettings
                              activeSlideIndex={activeSlideIndex}
                              activeSlideId={activeSlideId}
                              docked={dockedDesktop}
                              rootSettingsExpanded={collapsibleStates.rootSettings}
                              onRootSettingsToggle={(expanded) => setSection("rootSettings", expanded)}
                              sketchSectionExpanded={collapsibleStates.sketchSection}
                              onSketchSectionToggle={(expanded) => setSection("sketchSection", expanded)}
                            />
                          </SketchAssetsProvider>
                        </div>
                      )}

                      {/* Slide filmstrip: the deck in the page body. Docked: a band
                    between the rails, on the transport bar (the height comes
                    from the shared CSS variable, which the person drags).
                    Floating: an island bottom-center. */}
                      {dockedDesktop && (
                        <div
                          className="absolute z-40 glass border-t border-theme overflow-hidden transition-[height] duration-200 ease-out motion-reduce:transition-none"
                          style={{
                            left: LEFT_RAIL_WIDTH,
                            right: RIGHT_RAIL_WIDTH,
                            bottom: filmstripBottom,
                            height: `var(${STUDIO_FILMSTRIP_HEIGHT_VAR}, 0px)`,
                          }}
                        >
                          {/* The band steps between 3rem (empty invite) and the
                        size the person set (thumbnail row, 8rem by default) —
                        see `DockedPanelSizesPublisher` — on the same 200ms
                        duration as SlideFilmstrip's own internal
                        CollapsibleItem transition, so the two move together.
                        A drag switches every transition off (globals.css). */}
                          <DockedFilmstrip {...filmstripProps} />
                        </div>
                      )}

                      {/* The Interactive mixer, docked: the filmstrip's counterpart
                    across the top, between the rails. It owns its height, and
                    is not there at all when nothing is bound. */}
                      {dockedDesktop && <InteractiveBand basePath={sketchBasePath} />}

                      {/* The Probes inspector, docked: a float over the canvas, in the
                    corner between the inspector and the filmstrip. Floating: it
                    heads the inspector's column, above. */}
                      {dockedDesktop && (
                        <div
                          className="absolute z-40 flex w-72 flex-col"
                          style={{
                            left: `calc(${LEFT_RAIL_WIDTH} + 1rem)`,
                            bottom: islandBottom,
                            maxHeight: `calc(100svh - ${islandBottom} - 8rem)`,
                          }}
                        >
                          <ProbesPanel />
                        </div>
                      )}

                      {/* The three edges the person drags: the inspector's, the
                    content rail's and, once there is a deck, the band's. */}
                      {dockedDesktop && (
                        <>
                          <PanelResizeHandle panel="left" />
                          <PanelResizeHandle panel="right" />
                          {hasSlides && <PanelResizeHandle panel="filmstrip" />}
                        </>
                      )}

                      {/* Docked top bar actions — rendered through a portal because
                    the bar belongs to SketchPage while these need this form
                    context: undo/redo and the document's JSON, the same group
                    that heads the floating content card. The picture and video
                    export stays in the transport bar only. */}
                      {dockedDesktop &&
                        topBarActionsContainer &&
                        createPortal(
                          <div className="flex h-full items-stretch">
                            <div className="flex items-center gap-1 px-2">
                              <UndoRedo />

                              <OptionsImportExport
                                options={captureProps.options}
                                name={name}
                                persistedJobId={persistedJob?.id}
                                jobStatus={lifecycle.currentStatus}
                                onImportInMemory={(importedOptions) =>
                                  handleImportOptions(importedOptions as SketchOption)
                                }
                              />
                            </div>
                          </div>,
                          topBarActionsContainer,
                        )}
                    </>
                  ) : (
                    <MobileStudioDrawer
                      expanded={collapsibleStates.sketchSettings}
                      onToggle={(expanded) => setSection("sketchSettings", expanded)}
                      activeSlideIndex={activeSlideIndex}
                      activeSlideId={activeSlideId}
                      jobId={jobId}
                      body={bodyProps}
                      rootSettingsExpanded={collapsibleStates.rootSettings}
                      onRootSettingsToggle={(expanded) => setSection("rootSettings", expanded)}
                      sketchSectionExpanded={collapsibleStates.sketchSection}
                      onSketchSectionToggle={(expanded) => setSection("sketchSection", expanded)}
                      deck={
                        <div className="glass border border-theme rounded-2xl shadow-lg overflow-hidden">
                          <SlideFilmstrip {...filmstripProps} thumbnailHeight={88} />
                        </div>
                      }
                      lifecycle={lifecycle}
                      bannerCloning={bannerCloning}
                      onBannerClone={handleBannerClone}
                    />
                  )}

                  {/* An import's or a draft's word: over the top of the canvas,
                in no panel, so nothing moves when it comes or goes. Docked:
                between the rails, under the top bar and the Interactive band.
                Floating: on the top islands' line, between them. Phone: under
                them. */}
                  {importBanner && (
                    <div
                      className={clsx(
                        "pointer-events-none absolute z-60 flex justify-center",
                        !dockedDesktop && (isDesktop ? "inset-x-52 top-2.5" : "inset-x-2 top-13"),
                      )}
                      style={
                        dockedDesktop
                          ? {
                              top: `calc(3.5rem + var(${STUDIO_INTERACTIVE_HEIGHT_VAR}, 0px))`,
                              left: `calc(${LEFT_RAIL_WIDTH} + 0.5rem)`,
                              right: `calc(${RIGHT_RAIL_WIDTH} + 0.5rem)`,
                            }
                          : undefined
                      }
                    >
                      <ImportSuccessBanner
                        key={importBanner.message}
                        {...importBanner}
                        onDismiss={() => setImportBanner(null)}
                      />
                    </div>
                  )}

                  {/* The transport bar: a bar along the bottom edge. Floating and
                mobile: the whole width. Docked: between the rails, under the
                filmstrip, so both rails reach the bottom edge. Everything else
                — the filmstrip band, the floating islands, the mobile stack —
                is positioned off its height, published as a CSS variable
                above. It was a floating pill until the floating layout had
                three islands competing for the bottom of the screen; as a bar
                it is also wide enough to carry the frame counter and the
                percentage again. */}
                  <div
                    className="absolute bottom-0 z-40"
                    style={
                      dockedDesktop
                        ? {
                            left: LEFT_RAIL_WIDTH,
                            right: RIGHT_RAIL_WIDTH,
                          }
                        : {
                            left: 0,
                            right: 0,
                          }
                    }
                  >
                    <TransportBar
                      onOpenCapture={openCapture}
                      recording={browserRecording || lifecycle.isRecording}
                      onSeekStart={onSeekStart}
                      onSeekEnd={onSeekEnd}
                    />
                  </div>
                </>
              )}

              {/* Recording and export, for all three layouts: a centred dialog on
                desktop, the whole screen on mobile — where it replaces the
                Export drawer tab. Rendered last so its z-70 surface really is
                on top, and unconditionally so `captureActionsRef` (the autosave
                handle) exists whatever the viewport. */}
              <CaptureDialog
                open={captureOpen}
                onClose={() => setCaptureOpen(false)}
                activeSlideIndex={activeSlideIndex}
                capture={captureProps}
                captureActionsRef={captureActionsRef}
                recordingSupported={recordingSupported}
                browserExportSupported={browserRecordingSupported}
                fullScreen={!isDesktop}
              />
            </ContentSelectionProvider>
          </BreakdownExclusionProvider>
        </CollapsibleProvider>
      </FormUndoRedo>
    </FormProvider>
  );
}
