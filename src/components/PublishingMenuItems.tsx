"use client";

import { MenuItem } from "@headlessui/react";
import clsx from "clsx";
import { Send } from "lucide-react";
import { useState } from "react";

import { notePostizProblem, startPostizSignIn } from "@/lib/postiz/oauth";
import { usePostiz } from "@/lib/postiz/usePostiz";
import { usePostizOffer } from "@/lib/postiz/usePostizOffer";

/**
 * Menu › Connections › Publishing: the person's own Postiz, in ONE row that
 * says where the connection stands — `N accounts`, `connect Postiz`, or
 * `sign in` when a Postiz connected on another device came through the cloud
 * sync. In that last case the row signs in to it straight away (the address is
 * known, only this browser's access is missing); otherwise it opens the
 * Publishing dialog. A second row for the offer was built and dropped: the
 * same click, one line more.
 *
 * Rendered inside the menu, so it mounts each time the menu opens and reads
 * what the last sync wrote.
 */
export default function PublishingMenuItems({
  itemClass,
  mounted,
  onOpen,
}: {
  itemClass: string;
  mounted: boolean;
  /** Open the Publishing dialog. */
  onOpen: () => void;
}) {
  const postiz = usePostiz();
  const offer = usePostizOffer();
  const [opening, setOpening] = useState(false);
  const waiting = mounted && !postiz ? offer : null;

  return (
    <MenuItem>
      {({ focus, close }) => (
        <button
          type="button"
          disabled={opening}
          onClick={(event) => {
            if (!waiting) {
              onOpen();
              return;
            }

            // The menu stays open while Postiz is asked: the row says so until the page leaves.
            event.preventDefault();
            setOpening(true);
            startPostizSignIn(waiting.home).catch((error: unknown) => {
              // Publishing says why, and still takes an API key.
              notePostizProblem(error);
              setOpening(false);
              close();
              onOpen();
            });
          }}
          className={clsx(itemClass, focus && "bg-hover")}
          title={
            waiting
              ? `Connected on another device: ${waiting.host} asks you to authorise this browser, then brings you back with your accounts, rhythm and phrases.`
              : undefined
          }
          data-postiz-offer={waiting?.host}
        >
          <Send className="h-4 w-4 text-foreground/70" />
          <span className="flex-1 text-left">Publishing</span>
          <span className="flex items-center gap-1.5 font-mono text-[10px] text-label">
            {mounted && postiz ? (
              <>
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {postiz.channels.length} account{postiz.channels.length === 1 ? "" : "s"}
              </>
            ) : opening ? (
              "opening…"
            ) : waiting ? (
              "sign in"
            ) : (
              "connect Postiz"
            )}
          </span>
        </button>
      )}
    </MenuItem>
  );
}
