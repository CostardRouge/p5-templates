"use client";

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

/**
 * Finishes a Sésame sign-in in this tab — the code exchanged for tokens by
 * the page itself — then brings what the sign-in opens (`afterSignIn.ts`):
 * the first sync, and the person's Postiz when another device connected one,
 * whose own page is the next stop. Then returns to where it started. Also
 * where Sésame's sign-out page sends the person back (its after-sign-out
 * address), told apart by the sign-out this tab started. Runs once, even
 * under StrictMode's double effect: a code is single use.
 */
export default function SesameCallback() {
  const router = useRouter();
  const started = useRef( false );
  const [
    problem,
    setProblem
  ] = useState<string | null>( null );
  // What the page is doing, said as it goes: the sync and Postiz each take a moment.
  const [
    doing,
    setDoing
  ] = useState( "Signing in with Sésame…" );

  useEffect(
    () => {
      if ( started.current ) {
        return;
      }
      started.current = true;

      const signedOut = completeSignOut();

      if ( signedOut ) {
        router.replace( signedOut );

        return;
      }
      completeSignIn( new URL( window.location.href ) ).then(
        async( back ) => {
          setDoing( "Signed in — fetching your work…" );

          const landing = await finishSignIn(
            back,
            ( step ) => {
              if ( step.kind === "postiz" ) {
                setDoing( `Signed in — on to your Postiz, ${ step.host }…` );
              }
            }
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

  return (
    <main className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="max-w-md space-y-3 text-center">
        <h1 className="text-xl font-semibold text-foreground">{problem ? "The sign-in did not finish" : doing}</h1>
        {problem && (
          <>
            <p className="text-sm text-foreground/70">{problem}</p>
            {/* The house's button starts the round trip again, back to the studio's home. */}
            <SesameButton
              onClick={ () => void signIn( "/" ) }
              size="lg"
              wide
            />
            <Link href="/" className="text-sm underline underline-offset-2">Back to Sketchbook</Link>
          </>
        )}
      </div>
    </main>
  );
}
