"use client";

import {
  MenuItem
} from "@headlessui/react";
import clsx from "clsx";
import {
  LogIn, Send
} from "lucide-react";
import {
  useState
} from "react";

import {
  notePostizProblem, startPostizSignIn
} from "@/lib/postiz/oauth";
import {
  usePostiz
} from "@/lib/postiz/usePostiz";
import {
  usePostizOffer
} from "@/lib/postiz/usePostizOffer";

/**
 * Menu › Connections › Publishing: the person's own Postiz. Its row opens the
 * Publishing dialog and says where the connection stands — `N accounts`, or
 * `connect Postiz`, or `sign in` when a Postiz connected on another device
 * came through the cloud sync. In that last case a second row signs in to it
 * in ONE click: the address is known, only this browser's access is missing
 * (Atelier's «Connected on another device — sign in to use it here»).
 *
 * Rendered inside the menu, so it mounts each time the menu opens and reads
 * what the last sync wrote.
 */
export default function PublishingMenuItems( {
  itemClass, mounted, onOpen
}: {
  itemClass: string;
  mounted: boolean;
  /** Open the Publishing dialog. */
  onOpen: () => void;
} ) {
  const postiz = usePostiz();
  const offer = usePostizOffer();
  const [
    opening,
    setOpening
  ] = useState( false );

  return (
    <>
      <MenuItem>
        {( {
          focus
        } ) => (
          <button
            type="button"
            onClick={ onOpen }
            className={ clsx(
              itemClass,
              focus && "bg-hover"
            ) }
          >
            <Send className="h-4 w-4 text-foreground/70" />
            <span className="flex-1 text-left">Publishing</span>
            <span className="flex items-center gap-1.5 font-mono text-[10px] text-label">
              {mounted && postiz ? (
                <>
                  <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {postiz.channels.length} account{postiz.channels.length === 1 ? "" : "s"}
                </>
              ) : mounted && offer ? "sign in" : "connect Postiz"}
            </span>
          </button>
        )}
      </MenuItem>
      {mounted && offer && (
        <MenuItem>
          {( {
            focus, close
          } ) => (
            <button
              type="button"
              disabled={ opening }
              onClick={ ( event ) => {
                // The menu stays open while Postiz is asked: the row says so until the page leaves.
                event.preventDefault();
                setOpening( true );
                startPostizSignIn( offer.home ).catch( ( error: unknown ) => {
                  // Publishing says why, and still takes an API key.
                  notePostizProblem( error );
                  setOpening( false );
                  close();
                  onOpen();
                } );
              } }
              className={ clsx(
                itemClass,
                focus && "bg-hover"
              ) }
              title={ `Connected on another device: ${ offer.host } asks you to authorise this browser, then brings you back with your accounts, rhythm and phrases.` }
              data-postiz-offer={ offer.host }
            >
              <LogIn className="h-4 w-4 shrink-0 text-foreground/70" />
              <span className="flex min-w-0 flex-1 flex-col text-left">
                <span>{opening ? "Opening Postiz…" : "Sign in to Postiz"}</span>
                <span className="truncate font-mono text-[10px] text-label">{offer.host}</span>
              </span>
            </button>
          )}
        </MenuItem>
      )}
    </>
  );
}
