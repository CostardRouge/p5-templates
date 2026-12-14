/**
 * «Your sounds»: the sound files he drops once and picks from for every Reel,
 * kept in THIS browser's IndexedDB — never uploaded, never in a document, a
 * job or an `/embed` link (the gallery's rule for what is his, `gallery.md`).
 *
 * Every sound has a visible state, because the lack of one is what made the
 * first music picker (Atelier's) unusable: a file being read, a file being
 * decoded, a file that failed and why, each said on its own row. A file is
 * decoded once when it arrives — to refuse what this browser cannot play and
 * to keep its length and its waveform beside it — and again only when it is
 * played or rendered, so a list of twenty sounds never holds twenty decoded
 * buffers.
 */

import {
  peaksOf
} from "./fit";

export interface SoundMeta {
  /** SHA-256 of the bytes: the same file dropped twice is one sound. */
  id: string;
  name: string;
  type: string;
  size: number;
  seconds: number;
  channels: number;
  /** The waveform, `PEAK_COUNT` values in [0, 1]. */
  peaks: number[];
  addedAt: number;
}

export type SoundState =
  | { state: "waiting" }
  | { state: "loading";
    /** Bytes read so far over the file's size; null when the browser does not say. */
    progress: number | null }
  | { state: "decoding" }
  | { state: "ready" }
  | { state: "failed";
    reason: string };

/** A file being added: it has no id until its bytes are read. */
export interface PendingSound {
  key: string;
  name: string;
  size: number;
  status: SoundState;
}

export type ListState =
  | { state: "loading" }
  | { state: "ready" }
  | { state: "failed";
    reason: string };

export const SOUND_SAMPLE_RATE = 48_000;
export const PEAK_COUNT = 240;
/** Above this a file is refused before it is read: a Reel's sound is minutes, not an album. */
export const MAX_SOUND_BYTES = 60 * 1024 * 1024;

const DB_NAME = "sketchbook-sounds";
const STORE = "sounds";
const DB_VERSION = 1;
/** Decoded buffers kept for replay; the oldest is dropped past this. */
const DECODED_KEEP = 3;

interface StoredSound extends SoundMeta {
  blob: Blob;
}

interface LibraryState {
  list: ListState;
  sounds: SoundMeta[];
  /** A stored sound's transient state (loading for a play, decoding, failed); absent = ready. */
  status: Record<string, SoundState>;
  pending: PendingSound[];
}

let state: LibraryState = {
  list: {
    state: "loading"
  },
  sounds: [],
  status: {},
  pending: []
};
let started = false;
const listeners = new Set<() => void>();
const decoded = new Map<string, AudioBuffer>();
const decoding = new Map<string, Promise<AudioBuffer>>();

function set( patch: Partial<LibraryState> ) {
  state = {
    ...state,
    ...patch
  };
  listeners.forEach( ( l ) => l() );
}

function setStatus(
  id: string, status: SoundState | null
) {
  const next = {
    ...state.status
  };

  if ( status ) {
    next[ id ] = status;
  } else {
    delete next[ id ];
  }
  set( {
    status: next
  } );
}

function setPending(
  key: string, patch: Partial<PendingSound> | null
) {
  set( {
    pending: patch
      ? state.pending.map( ( p ) => p.key === key ? {
        ...p,
        ...patch
      } : p )
      : state.pending.filter( ( p ) => p.key !== key )
  } );
}

export function subscribeSounds( listener: () => void ): () => void {
  listeners.add( listener );

  if ( !started ) {
    started = true;
    void refresh();
  }

  return () => {
    listeners.delete( listener );
  };
}

export function soundsSnapshot(): LibraryState {
  return state;
}

/* ---- IndexedDB ------------------------------------------------------ */

function request<T>( req: IDBRequest<T> ): Promise<T> {
  return new Promise( (
    resolve, reject
  ) => {
    req.onsuccess = () => resolve( req.result );
    req.onerror = () => reject( req.error ?? new Error( "IndexedDB request failed" ) );
  } );
}

let opening: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  if ( typeof indexedDB === "undefined" ) {
    return Promise.reject( new Error( "This browser keeps no files for this site (no IndexedDB)." ) );
  }

  opening ??= new Promise<IDBDatabase>( (
    resolve, reject
  ) => {
    const req = indexedDB.open(
      DB_NAME,
      DB_VERSION
    );

    req.onupgradeneeded = () => {
      if ( !req.result.objectStoreNames.contains( STORE ) ) {
        req.result.createObjectStore(
          STORE,
          {
            keyPath: "id"
          }
        );
      }
    };
    req.onsuccess = () => resolve( req.result );
    req.onerror = () => reject( req.error ?? new Error( "The sound library could not be opened." ) );
    req.onblocked = () => reject( new Error( "Another tab holds the sound library open; close it and try again." ) );
  } ).catch( ( error ) => {
    opening = null;
    throw error;
  } );

  return opening;
}

async function store( mode: IDBTransactionMode ): Promise<IDBObjectStore> {
  return ( await db() ).transaction(
    STORE,
    mode
  ).objectStore( STORE );
}

function metaOf( s: StoredSound ): SoundMeta {
  return {
    id: s.id,
    name: s.name,
    type: s.type,
    size: s.size,
    seconds: s.seconds,
    channels: s.channels,
    peaks: s.peaks,
    addedAt: s.addedAt
  };
}

/** Re-read the list from IndexedDB; the list says «loading» and then what it found, or why it found nothing. */
export async function refresh(): Promise<void> {
  if ( state.list.state !== "ready" ) {
    set( {
      list: {
        state: "loading"
      }
    } );
  }

  try {
    const all = await request( ( await store( "readonly" ) ).getAll() ) as StoredSound[];

    set( {
      list: {
        state: "ready"
      },
      sounds: all.map( metaOf ).sort( (
        a, b
      ) => b.addedAt - a.addedAt )
    } );
  } catch( error ) {
    set( {
      list: {
        state: "failed",
        reason: error instanceof Error ? error.message : String( error )
      }
    } );
  }
}

/* ---- reading and decoding ------------------------------------------- */

function readBytes(
  file: Blob, onProgress: ( progress: number | null ) => void
): Promise<ArrayBuffer> {
  return new Promise( (
    resolve, reject
  ) => {
    const reader = new FileReader();

    reader.onprogress = ( e ) => onProgress( e.lengthComputable && e.total ? e.loaded / e.total : null );
    reader.onload = () => resolve( reader.result as ArrayBuffer );
    reader.onerror = () => reject( reader.error ?? new Error( "The file could not be read." ) );
    reader.readAsArrayBuffer( file );
  } );
}

/** Decoded at 48 kHz whatever the file's rate, the rate the recorder encodes at. */
export async function decodeBytes( bytes: ArrayBuffer ): Promise<AudioBuffer> {
  const Offline = typeof OfflineAudioContext === "undefined" ? null : OfflineAudioContext;

  if ( !Offline ) {
    throw new Error( "This browser cannot decode sound." );
  }

  const ctx = new Offline(
    2,
    1,
    SOUND_SAMPLE_RATE
  );

  try {
    return await ctx.decodeAudioData( bytes );
  } catch {
    throw new Error( "This browser cannot play this file’s format." );
  }
}

export function channelsOf( buffer: AudioBuffer ): Float32Array[] {
  return Array.from(
    {
      length: buffer.numberOfChannels
    },
    (
      _, i
    ) => buffer.getChannelData( i )
  );
}

async function sha256( bytes: ArrayBuffer ): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    bytes
  );

  return Array.from(
    new Uint8Array( digest ),
    ( b ) => b.toString( 16 ).padStart(
      2,
      "0"
    )
  ).join( "" );
}

function keep(
  id: string, buffer: AudioBuffer
) {
  decoded.delete( id );
  decoded.set(
    id,
    buffer
  );

  while ( decoded.size > DECODED_KEEP ) {
    decoded.delete( decoded.keys().next().value as string );
  }
}

/**
 * Add files to the library, one after another: each shows «waiting», then
 * the share of its bytes read, then «decoding», then joins the list — or
 * stays on its row with the reason it was refused until dismissed.
 */
export async function importSounds( files: readonly File[] ): Promise<SoundMeta[]> {
  const queued = files.map( (
    file, i
  ) => ( {
    file,
    key: `${ Date.now() }-${ i }-${ file.name }`
  } ) );
  const added: SoundMeta[] = [];

  set( {
    pending: [
      ...state.pending,
      ...queued.map( ( {
        file, key
      } ) => ( {
        key,
        name: file.name,
        size: file.size,
        status: {
          state: "waiting"
        } as SoundState
      } ) )
    ]
  } );

  for ( const {
    file, key
  } of queued ) {
    const fail = ( reason: string ) => setPending(
      key,
      {
        status: {
          state: "failed",
          reason
        }
      }
    );

    if ( file.size > MAX_SOUND_BYTES ) {
      fail( `${ Math.round( file.size / 1048576 ) } MB — ${ MAX_SOUND_BYTES / 1048576 } MB at most.` );
      continue;
    }

    if ( file.type && !file.type.startsWith( "audio/" ) && !file.type.startsWith( "video/" ) ) {
      fail( "Not a sound file." );
      continue;
    }

    try {
      setPending(
        key,
        {
          status: {
            state: "loading",
            progress: 0
          }
        }
      );

      const bytes = await readBytes(
        file,
        ( progress ) => setPending(
          key,
          {
            status: {
              state: "loading",
              progress
            }
          }
        )
      );
      const id = await sha256( bytes );

      setPending(
        key,
        {
          status: {
            state: "decoding"
          }
        }
      );

      // decodeAudioData detaches its input: hash first, decode a copy.
      const buffer = await decodeBytes( bytes.slice( 0 ) );

      if ( buffer.duration < 0.5 ) {
        throw new Error( "Shorter than half a second." );
      }

      const meta: SoundMeta = {
        id,
        name: file.name.replace(
          /\.[a-z0-9]+$/i,
          ""
        ),
        type: file.type || "audio/*",
        size: file.size,
        seconds: buffer.duration,
        channels: buffer.numberOfChannels,
        peaks: peaksOf(
          channelsOf( buffer ),
          PEAK_COUNT
        ),
        addedAt: Date.now()
      };
      const tx = ( await db() ).transaction(
        STORE,
        "readwrite"
      );

      await request( tx.objectStore( STORE ).put( {
        ...meta,
        blob: new Blob(
          [
            bytes
          ],
          {
            type: meta.type
          }
        )
      } satisfies StoredSound ) );

      keep(
        id,
        buffer
      );
      setPending(
        key,
        null
      );
      set( {
        sounds: [
          meta,
          ...state.sounds.filter( ( s ) => s.id !== id )
        ]
      } );
      added.push( meta );
    } catch( error ) {
      fail( error instanceof Error ? error.message : String( error ) );
    }
  }

  return added;
}

/** Forget a refused file's row. */
export function dismissPending( key: string ) {
  setPending(
    key,
    null
  );
}

export async function removeSound( id: string ): Promise<void> {
  await request( ( await store( "readwrite" ) ).delete( id ) );
  decoded.delete( id );
  setStatus(
    id,
    null
  );
  set( {
    sounds: state.sounds.filter( ( s ) => s.id !== id )
  } );
}

/**
 * A stored sound, decoded — from memory when it was played lately, else read
 * from IndexedDB (its row says «loading») and decoded («decoding»). A failure
 * stays on the row with its reason, and the promise rejects with it.
 */
export function loadSound( id: string ): Promise<AudioBuffer> {
  const hit = decoded.get( id );

  if ( hit ) {
    keep(
      id,
      hit
    );

    return Promise.resolve( hit );
  }

  const inFlight = decoding.get( id );

  if ( inFlight ) {
    return inFlight;
  }

  const job = ( async() => {
    try {
      setStatus(
        id,
        {
          state: "loading",
          progress: null
        }
      );

      const found = await request( ( await store( "readonly" ) ).get( id ) ) as StoredSound | undefined;

      if ( !found ) {
        throw new Error( "No longer in this browser’s sounds." );
      }

      const bytes = await readBytes(
        found.blob,
        ( progress ) => setStatus(
          id,
          {
            state: "loading",
            progress
          }
        )
      );

      setStatus(
        id,
        {
          state: "decoding"
        }
      );

      const buffer = await decodeBytes( bytes );

      keep(
        id,
        buffer
      );
      setStatus(
        id,
        null
      );

      return buffer;
    } catch( error ) {
      const reason = error instanceof Error ? error.message : String( error );

      setStatus(
        id,
        {
          state: "failed",
          reason
        }
      );
      throw new Error( reason );
    } finally {
      decoding.delete( id );
    }
  } )();

  decoding.set(
    id,
    job
  );

  return job;
}

/** The state a stored sound's row shows: its transient one, else ready. */
export function statusOf( id: string ): SoundState {
  return state.status[ id ] ?? {
    state: "ready"
  };
}
