/**
 * A sketch's post, as the Export dialog's Post band and the `publish.*`
 * commands share it: which variant goes, as what, to which accounts, with
 * which caption (approved or not), and what this sketch already sent.
 *
 * Per sketch and in `localStorage`, beside the variant list
 * (`export/variantStore.ts`) and for the same reason: a post is a delivery,
 * not part of the document — it must never reach a saved job, an `/embed`
 * link or the options JSON. The WHEN is kept in memory only: a stored date
 * goes stale, the next free slot is recomputed every time.
 */

import type {
  PostKind, TikTokPrivacy, YouTubeVisibility
} from "./client";
import {
  sketchOfPostKey
} from "./postKey";

export type DeliverMode = "save" | "publish";

/**
 * The sound under a post's videos. `null` (the default, and every draft
 * before 2026-12-13) is the sketch's own, as an export always had it; a file
 * is one of «Your sounds» (`lib/sound/library.ts`), by id, from `start`
 * seconds — the window he dragged on its waveform.
 */
export type PostSound =
  | { source: "none" }
  | { source: "file";
    id: string;
    /** Kept to say which sound it was when the file is gone from this browser. */
    name: string;
    start: number };

export interface PostDraft {
  /** Save or Publish, the footer's switch — Save whenever the page opens; Publish is asked for, never remembered. */
  mode: DeliverMode;
  variantId: string | null;
  /** Instagram's kind; null follows the variant's first fitting one. */
  kind: PostKind | null;
  /** The accounts ticked; null follows the connection's defaults. */
  channelIds: string[] | null;
  /** The caption TEMPLATE; null is Sketchbook's own. */
  caption: string | null;
  /**
   * The SHORT caption template of 2026-11-11 (Threads, X, Bluesky), kept only
   * so what he wrote there is not lost: since the pills (2026-11-15) the short
   * networks read it as their OWN words until he takes the shared ones back.
   */
  shortCaption: string | null;
  /** An account's own words (a template, pills included), by account id; absent = the shared words, fitted. */
  own: Record<string, string>;
  /** The shared template when each account's own words were written: a change since is said («shared changed»). */
  ownBase: Record<string, string>;
  /** His line about this sketch — the «My note» pill. */
  note: string;
  /** The variant each account takes, by account id; an account absent follows its usual format. */
  variantFor: Record<string, string>;
  /** Instagram's kind per account; absent follows `kind`. */
  kindFor: Record<string, PostKind>;
  /** Instagram accounts that ALSO get the same file as a story. */
  storyToo: string[];
  /** The person read these words: pressing Schedule, or saying so to Claude. Changing them takes it back. */
  approved: boolean;
  trial: boolean;
  graduate: "auto" | "manual";
  /** Propose the connection's collaborator. */
  collab: boolean;
  /**
   * His OTHER Instagram accounts invited as collaborators on this post, by
   * account id — one post co-authored by both, instead of a post on each.
   * Never an account the post goes to.
   */
  collabAccounts: string[];
  tiktokPrivacy: TikTokPrivacy;
  /** null is the sketch's title. */
  youtubeTitle: string | null;
  youtubeVisibility: YouTubeVisibility;
  /** The videos' sound; null is the sketch's own. Changing it takes the approval back. */
  sound: PostSound | null;
}

export type When =
  | { kind: "next" }
  | { kind: "at";
    at: string;
    /** A time of the person's own (Another time…), not a slot of the rhythm. */
    custom?: boolean }
  | { kind: "now" }
  | { kind: "draft" };

/** One account's post of a send, as Postiz numbered it. */
export interface PublishedPost {
  postId: string;
  channelId: string;
  /** The story sent beside an Instagram post. */
  story: boolean;
}

export interface Publication {
  /** One per account, as Postiz made them. */
  postIds: string[];
  /** Which post is which account's (since 2026-11-12; older ones have none). */
  posts?: PublishedPost[];
  channelIds: string[];
  kind: PostKind;
  variantName: string;
  files: number;
  /** When it goes out, ISO; null for a draft. */
  at: string | null;
  target: "schedule" | "now" | "draft";
  sentAt: number;
  /**
   * The gallery piece this send left from — the entry its export run kept
   * (`keepPiece`), so the gallery's card knows its posts. Older sends have
   * none; the gallery falls back to the sketch and the date.
   */
  pieceId?: string;
}

export const DEFAULT_DRAFT: PostDraft = {
  mode: "save",
  variantId: null,
  kind: null,
  channelIds: null,
  caption: null,
  shortCaption: null,
  own: {},
  ownBase: {},
  note: "",
  variantFor: {},
  kindFor: {},
  storyToo: [],
  approved: false,
  trial: false,
  graduate: "auto",
  collab: true,
  collabAccounts: [],
  tiktokPrivacy: "PUBLIC_TO_EVERYONE",
  youtubeTitle: null,
  youtubeVisibility: "public",
  sound: null
};

const PREFIX = "sketchbook.publish.v1";
const MAX_PUBLICATIONS = 20;
const KINDS: PostKind[] = [
  "reel",
  "post",
  "carousel",
  "story"
];

interface Entry {
  draft: PostDraft;
  when: When;
  publications: Publication[];
}

const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();
const NEXT: When = {
  kind: "next"
};

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** A stored draft, whatever an older or a hand-edited copy holds. */
export function readDraft( raw: unknown ): PostDraft {
  const r = ( raw && typeof raw === "object" ? raw : {} ) as Record<string, unknown>;
  const pick = <T >( value: unknown, allowed: readonly T[], fallback: T ): T => allowed.includes( value as T ) ? value as T : fallback;

  return {
    mode: pick(
      r.mode,
      [
        "save",
        "publish"
      ] as const,
      DEFAULT_DRAFT.mode
    ),
    variantId: typeof r.variantId === "string" ? r.variantId : null,
    kind: KINDS.includes( r.kind as PostKind ) ? r.kind as PostKind : null,
    channelIds: Array.isArray( r.channelIds ) ? r.channelIds.filter( ( id ): id is string => typeof id === "string" ) : null,
    caption: typeof r.caption === "string" ? r.caption.slice(
      0,
      6000
    ) : null,
    shortCaption: typeof r.shortCaption === "string" ? r.shortCaption.slice(
      0,
      2000
    ) : null,
    own: Object.fromEntries( Object.entries( stringRecord( r.own ) ).map( ( [
      id,
      t
    ] ) => [
      id,
      t.slice(
        0,
        6000
      )
    ] ) ),
    ownBase: stringRecord( r.ownBase ),
    note: typeof r.note === "string" ? r.note.slice(
      0,
      1000
    ) : "",
    variantFor: stringRecord( r.variantFor ),
    kindFor: Object.fromEntries( Object.entries( stringRecord( r.kindFor ) ).filter( ( [
      , kind
    ] ) => KINDS.includes( kind as PostKind ) ) ) as Record<string, PostKind>,
    storyToo: Array.isArray( r.storyToo ) ? [
      ...new Set( r.storyToo.filter( ( id ): id is string => typeof id === "string" ) )
    ] : [],
    approved: r.approved === true,
    trial: r.trial === true,
    graduate: pick(
      r.graduate,
      [
        "auto",
        "manual"
      ] as const,
      "auto"
    ),
    collab: r.collab !== false,
    collabAccounts: Array.isArray( r.collabAccounts ) ? [
      ...new Set( r.collabAccounts.filter( ( id ): id is string => typeof id === "string" ) )
    ] : [],
    tiktokPrivacy: pick(
      r.tiktokPrivacy,
      [
        "PUBLIC_TO_EVERYONE",
        "MUTUAL_FOLLOW_FRIENDS",
        "FOLLOWER_OF_CREATOR",
        "SELF_ONLY"
      ] as const,
      "PUBLIC_TO_EVERYONE"
    ),
    youtubeTitle: typeof r.youtubeTitle === "string" ? r.youtubeTitle.slice(
      0,
      100
    ) : null,
    youtubeVisibility: pick(
      r.youtubeVisibility,
      [
        "public",
        "unlisted",
        "private"
      ] as const,
      "public"
    ),
    sound: readSound( r.sound )
  };
}

/** A stored sound choice, or null (the sketch's own) for anything unreadable. */
export function readSound( raw: unknown ): PostSound | null {
  const r = ( raw && typeof raw === "object" ? raw : {} ) as Record<string, unknown>;

  if ( r.source === "none" ) {
    return {
      source: "none"
    };
  }

  if ( r.source === "file" && typeof r.id === "string" && r.id ) {
    return {
      source: "file",
      id: r.id,
      name: typeof r.name === "string" ? r.name.slice(
        0,
        200
      ) : "",
      start: typeof r.start === "number" && Number.isFinite( r.start ) && r.start > 0 ? r.start : 0
    };
  }

  return null;
}

function stringRecord( raw: unknown ): Record<string, string> {
  const out: Record<string, string> = {};

  if ( raw && typeof raw === "object" && !Array.isArray( raw ) ) {
    for ( const [
      key,
      value
    ] of Object.entries( raw as Record<string, unknown> ) ) {
      if ( typeof value === "string" ) {
        out[ key ] = value;
      }
    }
  }

  return out;
}

/** A patch applied to a draft: new words take the approval back unless the patch sets it. */
export function patchedDraft(
  draft: PostDraft, patch: Partial<PostDraft>
): PostDraft {
  const next = {
    ...draft,
    ...patch
  };

  const newWords = ( "caption" in patch && patch.caption !== draft.caption ) || ( "shortCaption" in patch && patch.shortCaption !== draft.shortCaption ) || ( "own" in patch && JSON.stringify( patch.own ) !== JSON.stringify( draft.own ) ) || ( "note" in patch && patch.note !== draft.note ) || ( "sound" in patch && JSON.stringify( patch.sound ?? null ) !== JSON.stringify( draft.sound ?? null ) );

  if ( newWords && !( "approved" in patch ) ) {
    next.approved = false;
  }

  return next;
}

function load( key: string ): Entry {
  let draft = DEFAULT_DRAFT;
  let publications: Publication[] = [];

  try {
    const raw = JSON.parse( storage()?.getItem( `${ PREFIX }:${ key }` ) ?? "null" ) as { draft?: unknown;
      publications?: unknown } | null;

    // The words and the accounts are kept, the switch is not: Export opens on
    // Save, whatever this sketch last did (drafts stored before 2026-12-22 all
    // say "publish", which was then the default and not a choice).
    draft = {
      ...readDraft( raw?.draft ),
      mode: DEFAULT_DRAFT.mode
    };
    publications = Array.isArray( raw?.publications ) ? ( raw.publications as Publication[] ).filter( ( p ) => p && Array.isArray( p.postIds ) ) : [];
  } catch {
    // Unreadable: start over.
  }

  return {
    draft,
    when: NEXT,
    publications
  };
}

function entry( key: string ): Entry {
  let found = entries.get( key );

  if ( !found ) {
    found = load( key );
    entries.set(
      key,
      found
    );
  }

  return found;
}

function commit(
  key: string, next: Entry
): void {
  entries.set(
    key,
    next
  );

  try {
    storage()?.setItem(
      `${ PREFIX }:${ key }`,
      JSON.stringify( {
        draft: next.draft,
        publications: next.publications
      } )
    );
  } catch {
    // Private mode / quota: kept for this visit.
  }

  for ( const listener of listeners ) {
    listener();
  }
}

export function getDraft( key: string ): PostDraft {
  return entry( key ).draft;
}

export function patchDraft(
  key: string, patch: Partial<PostDraft>
): PostDraft {
  const current = entry( key );
  const draft = patchedDraft(
    current.draft,
    patch
  );

  commit(
    key,
    {
      ...current,
      draft
    }
  );

  return draft;
}

export function getWhen( key: string ): When {
  return entry( key ).when;
}

export function setWhen(
  key: string, when: When
): void {
  commit(
    key,
    {
      ...entry( key ),
      when
    }
  );
}

/*
 * What was SENT is kept by sketch: a reel's draft has a key of its own
 * (`postKey.ts`), but its sends are the host sketch's, where the gallery, the
 * counters and the plan look for them. Every function below takes either key.
 */
export function getPublications( postKey: string ): Publication[] {
  return entry( sketchOfPostKey( postKey ) ).publications;
}

export function addPublication(
  postKey: string, publication: Publication
): void {
  const key = sketchOfPostKey( postKey );
  const current = entry( key );

  commit(
    key,
    {
      ...current,
      publications: [
        ...current.publications,
        publication
      ].slice( -MAX_PUBLICATIONS )
    }
  );
}

/** A post taken back: forgotten here once Postiz deleted it. */
export function dropPublication(
  postKey: string, postId: string
): void {
  const key = sketchOfPostKey( postKey );
  const current = entry( key );

  commit(
    key,
    {
      ...current,
      publications: current.publications.filter( ( p ) => !p.postIds.includes( postId ) )
    }
  );
}

/**
 * Posts taken back one by one (the gallery's sheet deletes only what is not
 * out): those ids leave their publication, and a publication left with none
 * is forgotten.
 */
export function forgetPosts(
  postKey: string, postIds: readonly string[]
): void {
  const gone = new Set( postIds );
  const key = sketchOfPostKey( postKey );
  const current = entry( key );

  commit(
    key,
    {
      ...current,
      publications: current.publications.flatMap( ( p ) => {
        if ( !p.postIds.some( ( id ) => gone.has( id ) ) ) {
          return [
            p
          ];
        }

        const postIds = p.postIds.filter( ( id ) => !gone.has( id ) );

        return postIds.length ? [
          {
            ...p,
            postIds,
            // An older send's accounts are known by order only: write them down before the order breaks.
            posts: ( p.posts ?? p.postIds.map( (
              postId, i
            ) => ( {
              postId,
              channelId: p.channelIds[ i ] ?? "",
              story: false
            } ) ) ).filter( ( post ) => !gone.has( post.postId ) )
          }
        ] : [];
      } )
    }
  );
}

/**
 * Every post id a send from this browser kept, across every sketch — what
 * tells Sketchbook's posts from another app's when the `Sketchbook` tag is
 * missing (sent before it existed in his Postiz). Kept stores are read from
 * `localStorage`; one loaded in this tab wins over its stored copy.
 */
export function keptPostIds(): Set<string> {
  const ids = new Set<string>();
  const add = ( publications: readonly Publication[] ) => {
    for ( const p of publications ) {
      for ( const id of p.postIds ) {
        ids.add( id );
      }
    }
  };
  const store = storage();

  if ( store ) {
    for ( let i = 0; i < store.length; i++ ) {
      const name = store.key( i );

      if ( name?.startsWith( `${ PREFIX }:` ) && !entries.has( name.slice( PREFIX.length + 1 ) ) ) {
        add( load( name.slice( PREFIX.length + 1 ) ).publications );
      }
    }
  }

  for ( const entry of entries.values() ) {
    add( entry.publications );
  }

  return ids;
}

/**
 * Every sketch's sends kept by this browser, keyed as the Export dialog keys
 * them (`<engine>/<name>`) — what the gallery lays out by piece and by day.
 * Kept stores are read from `localStorage`; one loaded in this tab wins.
 */
export function allPublications(): { key: string;
  publication: Publication }[] {
  const keys = new Set( entries.keys() );
  const store = storage();

  if ( store ) {
    for ( let i = 0; i < store.length; i++ ) {
      const name = store.key( i );

      if ( name?.startsWith( `${ PREFIX }:` ) ) {
        keys.add( name.slice( PREFIX.length + 1 ) );
      }
    }
  }

  return [
    ...keys
  ].flatMap( ( key ) => ( entries.get( key ) ?? load( key ) ).publications.map( ( publication ) => ( {
    key,
    publication
  } ) ) );
}

/**
 * Another tab wrote a post (an agent rewording a caption in the studio's tab
 * while the gallery's Plan shows it): the copy held here is stale. Its draft
 * and sends are read again; the WHEN, which is this tab's alone, stays.
 */
function onStorage( event: StorageEvent ): void {
  if ( event.key === null ) {
    entries.clear();
  } else if ( event.key.startsWith( `${ PREFIX }:` ) ) {
    const key = event.key.slice( PREFIX.length + 1 );
    const held = entries.get( key );

    if ( held ) {
      entries.set(
        key,
        {
          ...load( key ),
          when: held.when
        }
      );
    }
  } else {
    return;
  }

  for ( const listener of listeners ) {
    listener();
  }
}

export function subscribePublish( listener: () => void ): () => void {
  if ( listeners.size === 0 && typeof window !== "undefined" ) {
    window.addEventListener(
      "storage",
      onStorage
    );
  }
  listeners.add( listener );

  return () => {
    listeners.delete( listener );
    if ( listeners.size === 0 && typeof window !== "undefined" ) {
      window.removeEventListener(
        "storage",
        onStorage
      );
    }
  };
}

/** For specs, which swap `localStorage` underneath. */
export function resetPublishStore(): void {
  entries.clear();
}
