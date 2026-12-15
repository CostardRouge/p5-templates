import type * as OAuth from "oauth4webapi";

import {
  type CarriedPostiz, clearPendingPostiz, pendingPostiz
} from "@/lib/workspace/carry";

import {
  PostizClient, PostizError, postizHome, refuseOwnAddress
} from "./client";
import {
  DEFAULT_PHRASES
} from "./pills";
import {
  DEFAULT_RHYTHM
} from "./rhythm";
import {
  type PostizConnection, getPostiz, initialDefaults, putPostiz
} from "./store";

/**
 * Connecting a Postiz by signing in to it, instead of pasting an API key
 * (2026-12-13, Atelier's `src/shared/sources/postiz/oauth.ts` ported — a fix
 * to one belongs in the other). Postiz is an OAuth server of its own (read in
 * its 2.25.3):
 *
 * - `POST <home>/api/oauth/register` — any site registers itself as a public
 *   client (RFC 7591), by its redirect address;
 * - `<home>/oauth/authorize` — Postiz's own page: the person signs in there
 *   (with Sésame on his), reads what is asked and says Authorize;
 * - `POST <home>/api/oauth/token` — the code against a token (PKCE S256). The
 *   token (`pos_…`) opens the same public API as a key, in the same header,
 *   and never expires: it is kept where the key is (`apiKey`), one per
 *   browser, and dies when the person revokes it in Postiz's Settings.
 *
 * The site registers on EVERY sign-in and keeps no client id: Postiz deletes,
 * after thirty days, a client nobody authorized, and a kept id would then
 * open an error page with no way out.
 *
 * Postiz allows other sites' pages on none of these itself, so a Postiz whose
 * proxy does not add them (CORS on `/api/oauth/`) refuses the first request:
 * `startPostizSignIn` says so and Publishing still takes a key.
 *
 * Postiz sends the person back to `/auth/postiz` (`PostizCallback`), a page of
 * its own: unlike Atelier, Sketchbook has real routes, so nothing has to tell
 * this return from Sésame's by its state.
 */

export const POSTIZ_CALLBACK_PATH = "/auth/postiz";

const PENDING_KEY = "sketchbook.postiz.signin";
const PROBLEM_KEY = "sketchbook.postiz.problem";

interface Pending {
  home: string;
  clientId: string;
  verifier: string;
  state: string;
  returnTo: string;
}

function session(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function local(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const isLoopback = ( url: URL ) => url.hostname === "localhost" || url.hostname === "127.0.0.1";

/** The Postiz itself from what the person typed: its page, or its API's address; never `here`, this page's origin. Pure. */
export function postizHomeOf(
  raw: string, here?: string
): string {
  let url: URL;

  try {
    url = new URL( raw.trim() );
  } catch {
    throw new PostizError( "Type the address of your Postiz, with https://." );
  }
  if ( url.protocol !== "https:" && !isLoopback( url ) ) {
    throw new PostizError( "A Postiz must be reached over https." );
  }
  refuseOwnAddress(
    raw,
    here
  );

  return postizHome( `${ url.origin }${ url.pathname }`.replace(
    /\/+$/,
    ""
  ) );
}

/** The OAuth server a Postiz is, from where its page is: it publishes no discovery document. Pure. */
export function postizServer( home: string ): OAuth.AuthorizationServer {
  return {
    issuer: home,
    registration_endpoint: `${ home }/api/oauth/register`,
    authorization_endpoint: `${ home }/oauth/authorize`,
    token_endpoint: `${ home }/api/oauth/token`
  };
}

/** Where to land afterwards: a path of this site, never another origin. Pure. */
export function safePath( raw: unknown ): string {
  return typeof raw === "string" && raw.startsWith( "/" ) && !raw.startsWith( "//" ) ? raw : "/";
}

function redirectUri(): string {
  return `${ window.location.origin }${ POSTIZ_CALLBACK_PATH }`;
}

/** A Postiz on this machine answers over http, which the library refuses unless told. */
const insecure = (
  oauth: typeof OAuth, home: string
) => isLoopback( new URL( home ) )
  ? {
    [ oauth.allowInsecureRequests ]: true
  }
  : {};

/** Leave for the person's Postiz; it sends them back to `/auth/postiz`, then to `returnTo`. */
export async function startPostizSignIn(
  address: string, returnTo: string = window.location.pathname + window.location.search
): Promise<void> {
  const home = postizHomeOf(
    address,
    window.location.origin
  );
  const oauth = await import( "oauth4webapi" );
  const as = postizServer( home );
  let registered: Response;

  try {
    registered = await oauth.dynamicClientRegistrationRequest(
      as,
      {
        client_name: "Sketchbook",
        redirect_uris: [
          redirectUri()
        ],
        token_endpoint_auth_method: "none",
        grant_types: [
          "authorization_code"
        ],
        response_types: [
          "code"
        ]
      },
      insecure(
        oauth,
        home
      )
    );
  } catch {
    throw new PostizError( "This Postiz did not answer a sign-in from here: it is down, or it does not allow this site (CORS on /api/oauth/). An API key works meanwhile." );
  }

  let clientId: string;

  try {
    clientId = ( await oauth.processDynamicClientRegistrationResponse( registered ) ).client_id;
  } catch {
    // 404 / 405: something answers there, but it takes no sign-in — a wrong address far more often than an old Postiz.
    throw new PostizError( registered.status === 404 || registered.status === 405
      ? `No Postiz sign-in at that address (${ registered.status }): check it is your Postiz’s — or it is too old for a sign-in, and an API key works.`
      : `This Postiz refused to let Sketchbook sign in (${ registered.status }). An API key works meanwhile.` );
  }

  const verifier = oauth.generateRandomCodeVerifier();
  const pending: Pending = {
    home,
    clientId,
    verifier,
    state: oauth.generateRandomState(),
    returnTo: safePath( returnTo )
  };

  session()?.setItem(
    PENDING_KEY,
    JSON.stringify( pending )
  );

  const url = new URL( as.authorization_endpoint ?? `${ home }/oauth/authorize` );

  url.search = new URLSearchParams( {
    client_id: clientId,
    redirect_uri: redirectUri(),
    response_type: "code",
    code_challenge: await oauth.calculatePKCECodeChallenge( verifier ),
    code_challenge_method: "S256",
    state: pending.state
  } ).toString();
  window.location.assign( url.toString() );
}

/**
 * On `/auth/postiz`: finish a sign-in this tab started — the code against a
 * token, then the connection kept as if a key had been pasted. Answers the
 * path to go back to; throws with a sentence for the page otherwise.
 */
export async function completePostizSignIn( current: URL ): Promise<string> {
  let pending: Pending | null = null;

  try {
    pending = JSON.parse( session()?.getItem( PENDING_KEY ) ?? "null" ) as Pending | null;
  } catch {
    pending = null;
  }
  session()?.removeItem( PENDING_KEY );
  if ( !pending?.verifier || !pending.clientId ) {
    throw new PostizError( "This sign-in was not started from this tab — start it again from Publishing." );
  }
  if ( current.searchParams.get( "error" ) === "access_denied" ) {
    throw new PostizError( "You said no in Postiz: nothing was connected." );
  }

  const oauth = await import( "oauth4webapi" );
  const as = postizServer( pending.home );
  const client: OAuth.Client = {
    client_id: pending.clientId
  };
  const params = oauth.validateAuthResponse(
    as,
    client,
    current,
    pending.state
  );
  const response = await oauth.authorizationCodeGrantRequest(
    as,
    client,
    oauth.None(),
    params,
    redirectUri(),
    pending.verifier,
    insecure(
      oauth,
      pending.home
    )
  );
  const {
    access_token: token
  } = await oauth.processAuthorizationCodeResponse(
    as,
    client,
    response
  );

  await keepPostiz(
    new PostizClient(
      `${ pending.home }/api/public/v1`,
      token
    ),
    token
  );

  return pending.returnTo;
}

/**
 * What a new connection keeps from the one before: a new key for the SAME
 * Postiz keeps what was chosen (the accounts Export ticks, the collaborator,
 * the usernames and formats, the rhythm); another Postiz starts over. His
 * phrases and day 1 are his words, whatever Postiz they go through. Settings
 * carried from another browser count as chosen here. Pure.
 */
export function connectionFrom(
  apiBase: string,
  key: string,
  channels: PostizConnection[ "channels" ],
  before: PostizConnection | CarriedPostiz | null,
  now: number
): PostizConnection {
  const same = before && before.apiBase === apiBase ? before : null;
  const live = new Set( channels.map( ( c ) => c.id ) );

  return {
    apiBase,
    apiKey: key,
    channels,
    defaultChannelIds: same ? same.defaultChannelIds.filter( ( id ) => live.has( id ) ) : initialDefaults( channels ),
    collaborator: same ? same.collaborator : "",
    handles: same ? same.handles : {},
    usual: same ? same.usual : {},
    rhythm: same ? same.rhythm : DEFAULT_RHYTHM,
    phrases: before?.phrases ?? DEFAULT_PHRASES.map( ( p ) => ( {
      ...p
    } ) ),
    dayStart: before?.dayStart ?? null,
    connectedAt: now
  };
}

/** Ask a Postiz its accounts, then keep it with the key (or sign-in token) that opened it. */
export async function keepPostiz(
  client: PostizClient, key: string
): Promise<void> {
  const channels = await client.channels();
  const before = getPostiz() ?? pendingPostiz( local() );

  putPostiz( connectionFrom(
    client.apiBase,
    key,
    channels,
    before,
    Date.now()
  ) );
  clearPendingPostiz( local() );
}

/**
 * A Postiz this browser knows without being able to open it: connected on
 * another device, its address and choices came through the cloud sync
 * (`carry.ts`), what opens it never does. One sign-in to it and it is live
 * here — the menu offers that, and a Sésame sign-in goes on to it by itself
 * (`src/lib/stockage/afterSignIn.ts`).
 */
export interface PostizOffer {
  /** The Postiz's own address, where its sign-in page is. */
  home: string;
  host: string;
}

/** What to offer, or null: nothing came, or a Postiz is already open here. Pure. */
export function postizOffer(
  connected: boolean, pending: Pick<CarriedPostiz, "apiBase"> | null
): PostizOffer | null {
  if ( connected || !pending ) {
    return null;
  }

  try {
    const home = postizHomeOf( pending.apiBase );

    return {
      home,
      host: new URL( home ).host
    };
  } catch {
    // An address a sign-in could not start from is not offered.
    return null;
  }
}

/**
 * Why a sign-in started outside Publishing did not leave for Postiz (the
 * menu's line, the step after a Sésame sign-in): kept for the tab, across a
 * reload, until Publishing opens and says it. Atelier's `postizProblem`.
 */
export function notePostizProblem( error: unknown ): void {
  session()?.setItem(
    PROBLEM_KEY,
    error instanceof Error ? error.message : String( error )
  );
}

export function postizProblem(): string | null {
  return session()?.getItem( PROBLEM_KEY ) || null;
}

/** Publishing has said it: it is not said twice. */
export function clearPostizProblem(): void {
  session()?.removeItem( PROBLEM_KEY );
}

/** A connection opened by signing in, rather than by a pasted key: Postiz's tokens say so. Pure. */
export function signedIn( key: string ): boolean {
  return key.startsWith( "pos_" );
}
