import {
  useCallback, useEffect, useRef
} from "react";

import {
  fingerprintDocument
} from "@/lib/gallery/canonical";
import {
  pieceDocument
} from "@/lib/gallery/keep";
import {
  getGalleryStore
} from "@/lib/gallery/store";
import {
  blobToDataUrl, dataUrlToBlob
} from "@/lib/gallery/thumbnail";

/** Miniatures come in bursts (a switch captures two): one write for them all. */
const WRITE_DELAY_MS = 800;

type UseGalleryPieceProps = {
  enabled: boolean;
  /** `engine/category/name`, as the gallery files its pieces. */
  sketch: string;
  name: string;
  /** The live document, as the form holds it. */
  getDocument: () => unknown;
  slideFields: Array<{ id: string }>;
  /** The filmstrip's miniatures by field id, as data URLs. */
  thumbnails: Record<string, string>;
  restoreThumbnails: ( thumbnails: Array<string | null> ) => void;
};

/**
 * Ties the open document to the piece of the gallery it is, both ways: a piece
 * reopened gives the filmstrip its miniatures back (`adopt`), and the
 * miniatures captured while the document plays are stored in its piece.
 *
 * «Is» means the same document, by fingerprint: just kept, or reopened and not
 * edited since. An edited document is no longer the piece — its pictures would
 * show a look the piece does not hold — and writes nothing until it is kept.
 */
export function useGalleryPiece( props: UseGalleryPieceProps ): {
  /** Call right after a document was put in the form, with the document as it was handed over. */
  adopt: ( handedOver: unknown ) => void;
} {
  const {
    enabled, sketch, slideFields, thumbnails
  } = props;
  const latest = useRef( props );
  // The piece reopened, and what the form made of its document: the parse adds
  // defaults, so the form's fingerprint is not always the piece's own.
  const reopened = useRef<{ id: string;
    fingerprint: string } | null>( null );
  // What the piece already holds, so a miniature is written once.
  const written = useRef<{ id: string;
    urls: Array<string | null> } | null>( null );
  // The last document found in no entry: not looked for again until the gallery changes.
  const stranger = useRef<string | null>( null );
  const timer = useRef<ReturnType<typeof setTimeout> | null>( null );

  useEffect( () => {
    latest.current = props;
  } );

  const liveFingerprint = useCallback(
    () => fingerprintDocument( pieceDocument(
      latest.current.getDocument(),
      latest.current.name
    ) ),
    []
  );

  const write = useCallback(
    async() => {
      const {
        enabled: active, sketch: path, slideFields: fields, thumbnails: current
      } = latest.current;
      const urls = fields.map( ( field ) => current[ field.id ] ?? null );

      if ( !active || !urls.some( Boolean ) ) {
        return;
      }

      const store = getGalleryStore();
      const fingerprint = liveFingerprint();
      let id = reopened.current?.fingerprint === fingerprint ? reopened.current.id : undefined;

      if ( !id && stranger.current !== fingerprint ) {
        const entries = await store.entries( {
          sketch: path
        } );

        id = entries.find( ( entry ) => entry.fingerprint === fingerprint )?.id;
        stranger.current = id ? null : fingerprint;
      }
      if ( !id ) {
        return;
      }

      const before = written.current?.id === id ? written.current.urls : [];
      const fresh = urls.map( (
        url, index
      ) => url !== before[ index ] ? url : null );

      if ( !fresh.some( Boolean ) ) {
        return;
      }

      written.current = {
        id,
        urls: urls.map( (
          url, index
        ) => url ?? before[ index ] ?? null )
      };
      await store.setSlideThumbnails(
        id,
        fresh.map( ( url ) => url ? dataUrlToBlob( url ) : null )
      );
    },
    [
      liveFingerprint
    ]
  );

  const flush = useCallback(
    () => {
      timer.current = null;
      write().catch( ( error ) => {
        console.warn(
          "[gallery] the slides' miniatures were not stored:",
          error
        );
      } );
    },
    [
      write
    ]
  );

  const schedule = useCallback(
    () => {
      if ( timer.current !== null ) {
        clearTimeout( timer.current );
      }
      timer.current = setTimeout(
        flush,
        WRITE_DELAY_MS
      );
    },
    [
      flush
    ]
  );

  useEffect(
    () => {
      if ( enabled ) {
        schedule();
      }
    },
    [
      enabled,
      sketch,
      slideFields,
      thumbnails,
      schedule
    ]
  );

  // A keep — the button, an export, an agent — makes the document a piece.
  useEffect(
    () => {
      const unsubscribe = getGalleryStore().subscribe( () => {
        stranger.current = null;
        schedule();
      } );

      return () => {
        unsubscribe();
        // Leaving the page: what was about to be written still is.
        if ( timer.current !== null ) {
          clearTimeout( timer.current );
          flush();
        }
      };
    },
    [
      flush,
      schedule
    ]
  );

  const adopt = useCallback(
    ( handedOver: unknown ) => {
      const {
        sketch: path, name, enabled: active
      } = latest.current;

      reopened.current = null;
      if ( !active ) {
        return;
      }

      const original = fingerprintDocument( pieceDocument(
        handedOver,
        name
      ) );
      const fingerprint = liveFingerprint();

      void getGalleryStore()
        .entries( {
          sketch: path
        } )
        .then( async( entries ) => {
          const piece = entries.find( ( entry ) => entry.fingerprint === original );

          if ( !piece ) {
            return;
          }

          reopened.current = {
            id: piece.id,
            fingerprint
          };

          const urls = await Promise.all( ( piece.slideThumbnails ?? [] ).map( ( blob ) => blob ? blobToDataUrl( blob ) : null ) );

          written.current = {
            id: piece.id,
            urls
          };
          if ( urls.some( Boolean ) ) {
            latest.current.restoreThumbnails( urls );
          }
          // Captured before the piece was found: due now.
          schedule();
        } )
        .catch( ( error ) => {
          console.warn(
            "[gallery] the piece's miniatures were not read:",
            error
          );
        } );
    },
    [
      liveFingerprint,
      schedule
    ]
  );

  return {
    adopt
  };
}
