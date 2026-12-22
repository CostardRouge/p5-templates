"use client";

import React, { useEffect, useRef } from "react";
import clsx from "clsx";
import { X } from "lucide-react";

/**
 * The gallery's side sheet: a right-hand panel over a page blurred as the
 * Export dialog blurs its own, the whole screen on a phone. Escape, the cross
 * and a click beside it close it.
 */
export default function SideSheet({
  label,
  onClose,
  header,
  children,
  wide = false,
  ...data
}: {
  label: string;
  onClose: () => void;
  header: React.ReactNode;
  children: React.ReactNode;
  /** Room for a list in columns (the day's). */
  wide?: boolean;
  "data-sketch-sheet"?: string;
  "data-day-sheet"?: string;
}) {
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    closeRef.current?.focus();
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("keydown", onKey);
      // The page stays where it was: focus alone goes back.
      previous?.focus?.({
        preventScroll: true,
      });
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[80] flex justify-end">
      {/* Not drawn on a phone: the panel covers the screen, and a blur nobody sees is still paid for. */}
      <div
        data-sheet-backdrop
        className="absolute inset-0 hidden bg-background/60 backdrop-blur-xs sm:block"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={label}
        {...data}
        className={clsx(
          "relative flex h-full w-full flex-col overflow-hidden border-l border-border bg-background shadow-2xl motion-safe:animate-sheet-in",
          wide ? "sm:w-[680px]" : "sm:w-[460px]",
        )}
      >
        <div className="flex items-center gap-3 border-b border-border p-3.5 pt-[max(0.875rem,env(safe-area-inset-top))]">
          {header}
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="ml-auto grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border bg-background text-foreground hover:bg-hover"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-4 overflow-y-auto overscroll-contain *:shrink-0 p-3.5 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {children}
        </div>
      </aside>
    </div>
  );
}
