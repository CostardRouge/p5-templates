import {
  notePostizProblem, postizOffer, startPostizSignIn
} from "@/lib/postiz/oauth";
import {
  getPostiz
} from "@/lib/postiz/store";
import {
  type CarriedPostiz, pendingPostiz
} from "@/lib/workspace/carry";

import type {
  PullProgress
} from "./sync";
import {
  runSync
} from "./useStockage";

/**
 * What a Sésame sign-in brings before the person is back on their page: one
 * sign-in for everything (Atelier's rule, where a Sésame sign-in connects the
 * person's Winnow by itself).
 *
 * 1. The sync runs NOW. The menu bar's opening sync ran when this tab had no
 *    session yet, so without this nothing would arrive before a gallery
 *    change, a hidden tab or the five-minute tick.
 * 2. A Postiz connected on another device came with it — its address and
 *    choices, never what opens it. With none open here, the sign-in goes on
 *    to that Postiz: its own page signs the person in (through Sésame on
 *    his, already open) and asks to authorise this browser, then
 *    `/auth/postiz` keeps the connection and lands on `back`.
 *
 * Only ever on the sign-in gesture: a tab that is already signed in is
 * offered the same step as a line of the menu (`PublishingMenuItems`), never
 * sent away by itself.
 */

export type AfterSignIn =
  /** Leave for this Postiz's sign-in. */
  | { kind: "postiz";
    home: string;
    host: string }
  /** Settings arrived: every store holds a copy in memory, so `back` is loaded afresh. */
  | { kind: "reload" }
  | { kind: "stay" };

/** The step a sign-in takes next. Pure. */
export function afterSignInStep( {
  connected, pending, wroteSettings
}: {
  /** A Postiz is already open in this browser. */
  connected: boolean;
  pending: Pick<CarriedPostiz, "apiBase"> | null;
  wroteSettings: boolean;
} ): AfterSignIn {
  const offer = postizOffer(
    connected,
    pending
  );

  if ( offer ) {
    return {
      kind: "postiz",
      ...offer
    };
  }

  return wroteSettings
    ? {
      kind: "reload"
    }
    : {
      kind: "stay"
    };
}

function local(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * On `/auth/sesame`, once the session is kept: sync, then go on to Postiz
 * when one is known and closed here. Answers how to land on `back` — `left`
 * means the page is already leaving for Postiz. Never throws: a store or a
 * Postiz that does not answer must not undo the sign-in.
 */
export async function finishSignIn(
  back: string,
  /** The step taken, and whether the sync before it went through. */
  onStep: ( step: AfterSignIn, synced: boolean ) => void = () => {},
  onPull?: ( progress: PullProgress ) => void
): Promise<"left" | "reload" | "stay"> {
  // Its failure shows on the menu's Cloud line, like any sync's.
  const result = await runSync(
    false,
    onPull
  );
  const wroteSettings = Boolean( result?.reload );
  const step = afterSignInStep( {
    connected: Boolean( getPostiz() ),
    pending: pendingPostiz( local() ),
    wroteSettings
  } );

  onStep(
    step,
    result !== null
  );
  if ( step.kind === "postiz" ) {
    try {
      await startPostizSignIn(
        step.home,
        back
      );

      return "left";
    } catch( error ) {
      // Publishing opens on `back` and says why (`MenuBar`).
      notePostizProblem( error );
    }
  }

  return wroteSettings ? "reload" : "stay";
}
