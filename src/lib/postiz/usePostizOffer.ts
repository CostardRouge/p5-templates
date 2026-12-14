import {
  useMemo, useSyncExternalStore
} from "react";

import {
  PENDING_POSTIZ_KEY, pendingPostiz
} from "@/lib/workspace/carry";

import {
  type PostizOffer, postizOffer
} from "./oauth";
import {
  usePostiz
} from "./usePostiz";

// Another tab's sync or sign-in; this tab's own writes are read at the next render.
function subscribe( listener: () => void ): () => void {
  window.addEventListener(
    "storage",
    listener
  );

  return () => window.removeEventListener(
    "storage",
    listener
  );
}

function stored(): string | null {
  try {
    return window.localStorage.getItem( PENDING_POSTIZ_KEY );
  } catch {
    return null;
  }
}

/**
 * The Postiz to offer a sign-in to, live: one connected on another device
 * whose settings the cloud sync brought here, while none is open in this
 * browser. Read from storage, not from the sync that wrote it — the page
 * reloads after a first sync, and the offer must still stand.
 */
export function usePostizOffer(): PostizOffer | null {
  const conn = usePostiz();
  const raw = useSyncExternalStore(
    subscribe,
    stored,
    () => null
  );

  return useMemo(
    () => {
      if ( raw === null ) {
        return null;
      }

      let storage: Storage | null = null;

      try {
        storage = window.localStorage;
      } catch {
        storage = null;
      }

      return postizOffer(
        Boolean( conn ),
        pendingPostiz( storage )
      );
    },
    [
      conn,
      raw
    ]
  );
}
