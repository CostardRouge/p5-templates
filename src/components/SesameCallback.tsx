"use client";

import clsx from "clsx";
import {
  Check, Loader2, TriangleAlert
} from "lucide-react";
import Link from "next/link";
import {
  useRouter
} from "next/navigation";
import {
  useEffect, useRef, useState
} from "react";

import SesameButton from "@/components/SesameButton";
import {
  postizProblem
} from "@/lib/postiz/oauth";
import {
  openPublishing
} from "@/lib/postiz/usePostiz";
import {
  finishSignIn
} from "@/lib/stockage/afterSignIn";
import {
  completeSignIn, completeSignOut, signIn
} from "@/lib/stockage/session";
import type {
  PullProgress
} from "@/lib/stockage/sync";

/** Where the sign-in has got to; `leaving` is a sign-out's return, which shows no steps. */
type Stage = "signing-in" | "fetching" | "opening" | "leaving";

const HEADINGS: Record<Stage, string> = {
  "signing-in": "Signing you in…",
  fetching: "Fetching your work…",
  opening: "Opening your gallery…",
  leaving: "Signing out…"
};

/** One line of the page: waiting (dimmed), under way (spinning), done (ticked) or failed. */
function Step( {
  state, children
}: {
  state: "waiting" | "active" | "done" | "failed";
  children: React.ReactNode;
} ) {
  return (
    <li
      aria-current={ state === "active" ? "step" : undefined }
      className={ clsx(
        "flex min-h-8 items-center gap-3 text-sm tabular-nums",
        state === "waiting" ? "text-label" : "text-foreground"
      ) }
    >
      <span className="grid h-5 w-5 shrink-0 place-items-center" aria-hidden="true">
        {state === "done" && <Check className="h-4 w-4" />}
        {state === "failed" && <TriangleAlert className="h-4 w-4" />}
        {state === "active" && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
        {state === "waiting" && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      </span>
      {children}
    </li>
  );
}

function piecesLine( pull: PullProgress | null ): string {
  if ( !pull ) {
    return "Your gallery and settings";
  }
  if ( pull.total === 0 ) {
    return "Your gallery is up to date";
  }

  return `${ pull.done } of ${ pull.total } piece${ pull.total === 1 ? "" : "s" }`;
}

/**
 * Finishes a Sésame sign-in in this tab — the code exchanged for tokens by
 * the page itself — then brings what the sign-in opens (`afterSignIn.ts`):
 * the first sync, and the person's Postiz when another device connected one,
 * whose own page is the next stop. Then lands on the gallery, which is what
 * the sync filled. Also where Sésame's sign-out page sends the person back
 * (its after-sign-out address), told apart by the sign-out this tab started.
 * Runs once, even under StrictMode's double effect: a code is single use.
 */
export default function SesameCallback() {
  const router = useRouter();
  const started = useRef( false );
  const [
    problem,
    setProblem
  ] = useState<string | null>( null );
  const [
    stage,
    setStage
  ] = useState<Stage>( "signing-in" );
  const [
    pull,
    setPull
  ] = useState<PullProgress | null>( null );
  const [
    synced,
    setSynced
  ] = useState( true );
  const [
    postizHost,
    setPostizHost
  ] = useState<string | null>( null );

  useEffect(
    () => {
      if ( started.current ) {
        return;
      }
      started.current = true;

      const signedOut = completeSignOut();

      if ( signedOut ) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- which return this is, is only known from the tab's storage
        setStage( "leaving" );
        router.replace( signedOut );

        return;
      }
      completeSignIn( new URL( window.location.href ) ).then(
        async( back ) => {
          setStage( "fetching" );

          const landing = await finishSignIn(
            back,
            (
              step, wentThrough
            ) => {
              setSynced( wentThrough );
              setStage( "opening" );
              if ( step.kind === "postiz" ) {
                setPostizHost( step.host );
              }
            },
            setPull
          );

          if ( landing === "left" ) {
            return;
          }
          if ( landing === "reload" ) {
            // Settings arrived and every store holds a copy in memory: a fresh page reads them.
            window.location.replace( back );

            return;
          }
          router.replace( back );
          // The menu bar is already mounted: tell it a Postiz did not answer.
          if ( postizProblem() ) {
            openPublishing();
          }
        },
        ( error: unknown ) => setProblem( error instanceof Error ? error.message : String( error ) )
      );
    },
    [
      router
    ]
  );

  if ( problem ) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="max-w-md space-y-3 text-center">
          <h1 className="text-xl font-semibold text-foreground">The sign-in did not finish</h1>
          <p className="text-sm text-foreground/70">{problem}</p>
          {/* The house's button starts the round trip again. */}
          <SesameButton
            onClick={ () => void signIn() }
            size="lg"
            wide
          />
          <Link href="/" className="text-sm underline underline-offset-2">Back to Sketchbook</Link>
        </div>
      </main>
    );
  }

  const fetched = stage === "opening";

  return (
    <main className="flex min-h-[60vh] items-center justify-center p-6">
      {/* A fixed width: the lines change under the eye and must not move. */}
      <div className="w-full max-w-xs space-y-5">
        <h1 role="status" className="text-xl font-semibold text-foreground">{HEADINGS[ stage ]}</h1>
        {stage !== "leaving" && (
          <>
            <ol className="space-y-1">
              <Step state={ stage === "signing-in" ? "active" : "done" }>
                {stage === "signing-in" ? "Signing in with Sésame" : "Signed in with Sésame"}
              </Step>
              <Step state={ stage === "signing-in" ? "waiting" : !fetched ? "active" : synced ? "done" : "failed" }>
                {synced ? piecesLine( pull ) : "Not everything came: the menu’s Cloud line says why"}
              </Step>
              <Step state={ fetched ? "active" : "waiting" }>
                {postizHost ? `On to your Postiz, ${ postizHost }` : "Opening your gallery"}
              </Step>
            </ol>
            <div className="h-1 overflow-hidden rounded-full bg-foreground/10" aria-hidden="true">
              <div
                className="h-full origin-left rounded-full bg-foreground transition-transform duration-300 ease-out motion-reduce:transition-none"
                style={ {
                  transform: `scaleX(${ fetched ? 1 : pull && pull.total > 0 ? pull.done / pull.total : 0 })`
                } }
              />
            </div>
          </>
        )}
      </div>
    </main>
  );
}
