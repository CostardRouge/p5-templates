"use client";

import React, {
  useEffect, useState
} from "react";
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      duration,
      sticky
    ]
  );

  if ( tone !== "success" ) {
    const Icon = tone === "error" ? AlertCircle : History;

    return (
      <div
        role={ tone === "error" ? "alert" : "status" }
        className={ `flex items-start gap-2 px-2 py-2 border border-foreground/40 bg-background/80 backdrop-blur-xl rounded-xl shadow-lg transition-all duration-300 ${
          isVisible ? "opacity-100" : "opacity-0"
        }` }
      >
        <Icon className="h-4 w-4 mt-0.5 shrink-0 text-foreground" />
        <div className="flex-1 text-xs font-semibold leading-tight text-foreground">
          {message}
          {action && (
            <button
              type="button"
              onClick={ action.run }
              className="mt-1.5 block rounded-md border border-theme px-2 py-1 hover:bg-hover focus-visible:outline-solid focus-visible:outline-1 focus-visible:outline-foreground"
            >
              {action.label}
            </button>
          )}
        </div>
        <button
          type="button"
          aria-label="Dismiss"
          onClick={ onDismiss }
          className="shrink-0 text-label hover:text-foreground focus-visible:outline-solid focus-visible:outline-1 focus-visible:outline-foreground rounded-sm"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div
      role="status"
      className={ `flex items-start gap-2 px-2 py-2 border border-green-500/40 bg-green-500/10 backdrop-blur-xl rounded-xl shadow-lg transition-all duration-300 ${
        isVisible ? "opacity-100" : "opacity-0"
      }` }
    >
      <CheckCircle className="h-4 w-4 mt-0.5 shrink-0 text-green-500" />
      <span className="text-xs font-semibold leading-tight text-foreground">
        {message}
      </span>
    </div>
  );
}
