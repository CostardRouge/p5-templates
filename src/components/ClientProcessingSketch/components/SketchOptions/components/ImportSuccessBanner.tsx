"use client";

import {
  useEffect, useState
} from "react";
import clsx from "clsx";
import {
  AlertCircle, CheckCircle, History, X
} from "lucide-react";

export type ImportBannerState = {
  message: string;
  // "draft" is the page's own draft, back or on offer: ink like an error, but
  // calm, and carrying the one gesture that goes the other way.
  tone: "success" | "error" | "draft";
  action?: {
    label: string;
    run: () => void;
  };
  /** Stays until dismissed or acted on. */
  sticky?: boolean;
};

const ICON = {
  success: CheckCircle,
  error: AlertCircle,
  draft: History
} as const;

type ImportSuccessBannerProps = {
  message: string;
  // "error" (an import that was refused) stays until dismissed and is
  // announced assertively; it is drawn in ink, not red — the studio keeps red
  // for recording-in-progress (docs/memory/studio-ui.md).
  tone?: ImportBannerState[ "tone" ];
  action?: ImportBannerState[ "action" ];
  sticky?: boolean;
  duration?: number;
  onDismiss: () => void;
};

/**
 * What an import or a draft did, said over the canvas. SketchOptions floats it
 * at the top of the canvas in every layout: in the layers' column it pushed the
 * list down as it came and let it jump back as it left.
 */
export default function ImportSuccessBanner( {
  message,
  tone = "success",
  action,
  sticky = tone === "error",
  duration = tone === "draft" ? 10_000 : 3000,
  onDismiss
}: ImportSuccessBannerProps ) {
  const [
    isVisible,
    setIsVisible
  ] = useState( false );

  // biome-ignore lint/correctness/useExhaustiveDependencies: left out on purpose, before the reason had to be written down
  useEffect(
    () => {
      setIsVisible( true );

      if ( sticky ) {
        return;
      }

      const timer = setTimeout(
        () => {
          setIsVisible( false );
          setTimeout(
            onDismiss,
            300
          ); // Wait for fade out animation
        },
        duration
      );

      return () => clearTimeout( timer );
    },
    [
      duration,
      sticky
    ]
  );

  const Icon = ICON[ tone ];

  return (
    <div
      role={ tone === "error" ? "alert" : "status" }
      data-import-banner={ tone }
      // Almost opaque rather than glass: it floats over a drawing sketch, where
      // a blur is a GPU pass on every frame and a tint alone is unreadable.
      className={ clsx(
        "pointer-events-auto flex max-w-lg items-center gap-2.5 rounded-xl border bg-background/95 px-3 py-1.5 shadow-lg",
        "transition duration-300 motion-reduce:transition-none",
        tone === "success" ? "border-green-500/50" : "border-foreground/40",
        isVisible ? "translate-y-0 opacity-100" : "-translate-y-2 opacity-0"
      ) }
    >
      <Icon className={ clsx(
        "h-4 w-4 shrink-0",
        tone === "success" ? "text-green-500" : "text-foreground"
      ) } />
      <span className="min-w-0 flex-1 break-words py-0.5 text-xs font-semibold leading-tight text-foreground">
        {message}
      </span>
      {action && (
        <button
          type="button"
          onClick={ action.run }
          className="shrink-0 rounded-md border border-theme px-2 py-1 text-xs font-semibold text-foreground hover:bg-hover focus-visible:outline-solid focus-visible:outline-1 focus-visible:outline-foreground pointer-coarse:min-h-9"
        >
          {action.label}
        </button>
      )}
      {tone !== "success" && (
        <button
          type="button"
          aria-label="Dismiss"
          onClick={ onDismiss }
          className="-mr-1 shrink-0 rounded-sm p-1 text-label hover:text-foreground focus-visible:outline-solid focus-visible:outline-1 focus-visible:outline-foreground pointer-coarse:p-2"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
