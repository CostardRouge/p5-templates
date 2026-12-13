/**
 * The Postiz this browser has connected — ONE, kept in `localStorage` like
 * Atelier's (`src/shared/sources/postiz/store.ts`): the API's address, what
 * opens it in `apiKey` — the `pos_` token a sign-in to that Postiz handed back
 * (`oauth.ts`) or a key the person pasted; either is revoked in Postiz and
 * dropped here by Forget — the accounts it listed, the ones Export ticks by
 * default, the collaborator it proposes, and the person's rhythm.
 *
 * Never sent to Sketchbook's server: this module makes no request, and the
 * client talks to the Postiz straight from the tab (`client.ts`).
 */

import {
  withAccounts
} from "./accountRhythm";
import {
  readChannels, type PostizChannel
} from "./client";
import {
  DEFAULT_RHYTHM, readRhythm, type Rhythm
} from "./rhythm";
import {
  DEFAULT_PHRASES, type Phrase
} from "./pills";

export interface PostizConnection {
  /** The public API's base, as found on connect: `https://postiz.example/api/public/v1`. */
  apiBase: string;
  apiKey: string;
  channels: PostizChannel[];
  /** The accounts Export ticks for a new post. */
  defaultChannelIds: string[];
  /** An Instagram handle proposed as collaborator (without @), or ''. */
  collaborator: string;
  /**
   * The Instagram username of each of HIS accounts, by account id, as typed in
   * Publishing — Postiz lists an account by its display name and may not give
   * the username a collaborator invite needs. Wins over the channel's own.
   */
  handles: Record<string, string>;
  /**
   * The format each account usually takes (`video 9:16`, `picture 1:1`),
   * remembered when he picks a variant for it — so another sketch's export
   * gives Instagram its Reel and Threads its square picture by itself.
   */
  usual: Record<string, string>;
  rhythm: Rhythm;
  /** His phrases, written once for every caption (the «My words» pills). */
  phrases: Phrase[];
  /** Day 1 of the «Day N» pill, `YYYY-MM-DD`, or null. */
  dayStart: string | null;
  connectedAt: number;
}

/** His phrases as stored, whatever an older or a hand-edited copy holds; none kept → Sketchbook's own. */
export function readPhrases( raw: unknown ): Phrase[] {
  if ( !Array.isArray( raw ) ) {
    return DEFAULT_PHRASES.map( ( p ) => ( {
      ...p
    } ) );
  }

  const seen = new Set<string>();

  return raw.flatMap( ( x ) => {
    const r = ( x && typeof x === "object" ? x : {} ) as Record<string, unknown>;
    const id = typeof r.id === "string" ? r.id.replace(
      /[^\w-]/g,
      ""
    ).slice(
      0,
      32
    ) : "";

    if ( !id || seen.has( id ) ) {
      return [];
    }

    seen.add( id );

    return [
      {
        id,
        name: typeof r.name === "string" ? r.name.slice(
          0,
          40
        ) : id,
        text: typeof r.text === "string" ? r.text.slice(
          0,
          500
        ) : ""
      }
    ];
  } ).slice(
    0,
    24
  );
}

const KEY = "sketchbook.postiz.v1";
let cache: PostizConnection | null | undefined;
const listeners = new Set<() => void>();

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function readConnection( raw: unknown ): PostizConnection | null {
  if ( !raw || typeof raw !== "object" ) {
    return null;
  }

  const r = raw as Record<string, unknown>;

  if ( typeof r.apiBase !== "string" || typeof r.apiKey !== "string" || !r.apiBase || !r.apiKey ) {
    return null;
  }

  const channels = readChannels( r.channels );
  const ids = Array.isArray( r.defaultChannelIds ) ? r.defaultChannelIds.filter( ( id ): id is string => typeof id === "string" && channels.some( ( c ) => c.id === id ) ) : [];

  return {
    apiBase: r.apiBase,
    apiKey: r.apiKey,
    channels,
    defaultChannelIds: [
      ...new Set( ids )
    ],
    collaborator: typeof r.collaborator === "string" ? r.collaborator.trim().replace(
      /^@/,
      ""
    )
      .slice(
        0,
        60
      ) : "",
    handles: readHandles(
      r.handles,
      channels
    ),
    usual: readUsual(
      r.usual,
      channels
    ),
    rhythm: ownAccounts(
      readRhythm( r.rhythm ),
      channels
    ),
    phrases: readPhrases( r.phrases ),
    dayStart: typeof r.dayStart === "string" && /^\d{4}-\d{2}-\d{2}$/.test( r.dayStart ) ? r.dayStart : null,
    connectedAt: typeof r.connectedAt === "number" ? r.connectedAt : 0
  };
}

/** The rhythm with only the accounts this Postiz still lists: a removed account's slots stop making sends. */
function ownAccounts(
  rhythm: Rhythm, channels: readonly PostizChannel[]
): Rhythm {
  if ( !rhythm.accounts ) {
    return rhythm;
  }
  const kept = Object.fromEntries( Object.entries( rhythm.accounts ).filter( ( [
    id
  ] ) => channels.some( ( c ) => c.id === id ) ) );

  return withAccounts(
    rhythm,
    kept
  );
}

/** `@studio.loops ` → `studio.loops`; what Instagram's usernames allow, nothing else. Pure. */
export function cleanHandle( raw: string ): string {
  return raw.trim().replace(
    /^@/,
    ""
  )
    .replace(
      /[^A-Za-z0-9._]/g,
      ""
    )
    .slice(
      0,
      30
    );
}

function readHandles(
  raw: unknown, channels: readonly PostizChannel[]
): Record<string, string> {
  const out: Record<string, string> = {};

  if ( raw && typeof raw === "object" ) {
    for ( const [
      id,
      value
    ] of Object.entries( raw as Record<string, unknown> ) ) {
      const handle = typeof value === "string" ? cleanHandle( value ) : "";

      if ( handle && channels.some( ( c ) => c.id === id ) ) {
        out[ id ] = handle;
      }
    }
  }

  return out;
}

function readUsual(
  raw: unknown, channels: readonly PostizChannel[]
): Record<string, string> {
  const out: Record<string, string> = {};

  if ( raw && typeof raw === "object" ) {
    for ( const [
      id,
      value
    ] of Object.entries( raw as Record<string, unknown> ) ) {
      if ( typeof value === "string" && value.length <= 40 && channels.some( ( c ) => c.id === id ) ) {
        out[ id ] = value;
      }
    }
  }

  return out;
}

/** An account's Instagram username: the one he typed, else the one Postiz gave, else null. */
export function handleOf(
  conn: Pick<PostizConnection, "handles">, channel: PostizChannel
): string | null {
  return conn.handles[ channel.id ] || channel.handle || null;
}

export function getPostiz(): PostizConnection | null {
  if ( cache !== undefined ) {
    return cache;
  }

  try {
    cache = readConnection( JSON.parse( storage()?.getItem( KEY ) ?? "null" ) );
  } catch {
    cache = null;
  }

  return cache;
}

/** What the server renders: nothing is connected there. */
export function getServerPostiz(): PostizConnection | null {
  return null;
}

function write( next: PostizConnection | null ): void {
  cache = next;

  try {
    if ( next ) {
      storage()?.setItem(
        KEY,
        JSON.stringify( next )
      );
    } else {
      storage()?.removeItem( KEY );
    }
  } catch {
    // A private window keeps it for this visit only.
  }

  for ( const listener of listeners ) {
    listener();
  }
}

export function putPostiz( conn: PostizConnection ): void {
  write( readConnection( conn ) );
}

/** A change to the kept connection (accounts, rhythm, collaborator…); nothing when none is kept. */
export function updatePostiz( patch: Partial<Omit<PostizConnection, "apiBase" | "apiKey">> ): void {
  const current = getPostiz();

  if ( current ) {
    write( readConnection( {
      ...current,
      ...patch
    } ) );
  }
}

export function forgetPostiz(): void {
  write( null );
}

export function subscribePostiz( listener: () => void ): () => void {
  listeners.add( listener );

  return () => {
    listeners.delete( listener );
  };
}

/** Drop the cache — for specs, which swap `localStorage` underneath. */
export function resetPostizCache(): void {
  cache = undefined;
}

/** A first connection's defaults: every live Instagram account when there is one, else every live account. */
export function initialDefaults( channels: readonly PostizChannel[] ): string[] {
  const live = channels.filter( ( c ) => !c.disabled );
  const instagram = live.filter( ( c ) => /^instagram/.test( c.identifier ) );

  return ( instagram.length === 1 ? instagram : live.length === 1 ? live : [] ).map( ( c ) => c.id );
}

export {
  DEFAULT_RHYTHM
};
