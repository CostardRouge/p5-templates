"use client";

import Link from "next/link";
import {
  useRouter
} from "next/navigation";
import {
  useEffect, useRef, useState
} from "react";

import {
  completePostizSignIn
} from "@/lib/postiz/oauth";
import {
  openPublishing
} from "@/lib/postiz/usePostiz";

/**
 * Finishes a sign-in to the person's Postiz in this tab — the code exchanged
 * for a token by the page itself, the accounts read and the connection kept —
 * then returns to where it started with Publishing open on it. Runs once,
 * even under StrictMode's double effect: a code is single use.
 */
export default function PostizCallback() {
  const router = useRouter();
  const started = useRef( false );
  const [
    problem,
    setProblem
  ] = useState<string | null>( null );

  useEffect(
    () => {
      if ( started.current ) {
        return;
      }
      started.current = true;
      completePostizSignIn( new URL( window.location.href ) ).then(
        ( back ) => {
          router.replace( back );
          // The menu bar lives in the root layout, so its listener outlives this page.
          openPublishing();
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
        <h1 className="text-xl font-semibold text-foreground">{problem ? "Postiz was not connected" : "Connecting your Postiz…"}</h1>
        {problem && (
          <>
            <p className="text-sm text-foreground/70">{problem}</p>
            <p className="flex justify-center gap-4 text-sm">
              <button type="button" className="underline underline-offset-2" onClick={ () => openPublishing() }>Open Publishing</button>
              <Link href="/" className="underline underline-offset-2">Back to Sketchbook</Link>
            </p>
          </>
        )}
      </div>
    </main>
  );
}
