import type * as OAuth from "oauth4webapi";

import {
  CALLBACK_PATH, SCOPE, SESAME_CLIENT_ID, SESAME_ISSUER, STOCKAGE_URL
} from "./config";

/**
 * Signing in to Sésame from the TAB: Sketchbook is a static site with no
 * server of its own, so it is a PUBLIC client — authorization code + PKCE,
 * the code exchanged by the page itself (Sésame allows the token endpoint
 * from the origin of a public app's redirect address — its `clientBasedCORS`).
 * The protocol is `oauth4webapi`'s (panva, OpenID-certified), never written
 * here.
 *
 * The access token is for ONE resource, the store (RFC 8707): `resource` goes
 * on the authorization request AND on every token request — the code exchange
 * and each refresh — or Sésame hands back its opaque `/me` token instead.
 *
 * Kept in this browser's `localStorage` (`sketchbook.sesame.v1`), like the
 * Postiz key already is: the refresh token lasts Sésame's session (30 days)
 * and ROTATES on every use, so two tabs must never refresh at once — a reused
 * refresh token makes Sésame revoke the whole grant. Refreshing therefore
 * runs under a Web Lock and re-reads the stored tokens inside it.
 *
 * Atelier has the same session (CostardRouge/atelier,
 * `src/shared/sources/stockage/session.ts`): a fix to one belongs in the
 * other.
 */

const KEY = "sketchbook.sesame.v1";
const PENDING_KEY = "sketchbook.sesame.pending";
const LEAVING_KEY = "sketchbook.sesame.leaving";
const LOCK = "sketchbook-sesame-refresh";
/** Refresh a little before the hour is up, never in the last seconds of a request. */
const MARGIN_MS = 60_000;

export interface SesameSession {
  sub: string;
  name: string | null;
  accessToken: string;
  /** Epoch ms. */
  expiresAt: number;
  refreshToken: string | null;
  signedInAt: number;
}

interface Pending {
  verifier: string;
  state: string;
  returnTo: string;
}

const client: OAuth.Client = {
  client_id: SESAME_CLIENT_ID
};

/**
 * The protocol's library, fetched on the first sign-in, refresh or sign-out:
 * the menu imports this module on every page, and most visits never speak to
 * Sésame. Loaded lazily, it also leaves the pure helpers below importable by
 * the specs (the library is ESM only).
 */
let library: Promise<typeof OAuth> | null = null;

export function oauthLibrary(): Promise<typeof OAuth> {
  if ( !library ) {
    library = import( "oauth4webapi" ).catch( ( error: unknown ) => {
      // A chunk that did not come (offline, a deploy) is asked again next time.
      library = null;
      throw error;
    } );
  }

  return library;
}
const listeners = new Set<() => void>();
let server: Promise<OAuth.AuthorizationServer> | null = null;
let cache: SesameSession | null | undefined;

function storage( kind: "local" | "session" ): Storage | null {
  try {
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function notify(): void {
  for ( const listener of listeners ) {
    listener();
  }
}

/** A stored session read back, or null when it is not one. Pure. */
export function readSession( raw: unknown ): SesameSession | null {
  if ( !raw || typeof raw !== "object" ) {
    return null;
  }

  const r = raw as Record<string, unknown>;

  if ( typeof r.sub !== "string" || !r.sub || typeof r.accessToken !== "string" || typeof r.expiresAt !== "number" ) {
    return null;
  }

  return {
    sub: r.sub,
    name: typeof r.name === "string" ? r.name : null,
    accessToken: r.accessToken,
    expiresAt: r.expiresAt,
    refreshToken: typeof r.refreshToken === "string" ? r.refreshToken : null,
    signedInAt: typeof r.signedInAt === "number" ? r.signedInAt : 0
  };
}

function load(): SesameSession | null {
  try {
    return readSession( JSON.parse( storage( "local" )?.getItem( KEY ) ?? "null" ) );
  } catch {
    return null;
  }
}

function save( next: SesameSession | null ): void {
  cache = next;
  try {
    if ( next ) {
      storage( "local" )?.setItem(
        KEY,
        JSON.stringify( next )
      );
    } else {
      storage( "local" )?.removeItem( KEY );
    }
  } catch {
    // A private window keeps the session for this visit only.
  }
  notify();
}

export function getSession(): SesameSession | null {
  if ( cache === undefined ) {
    cache = load();
  }

  return cache;
}

export function subscribeSession( listener: () => void ): () => void {
  listeners.add( listener );

  // Another tab signing in or out.
  const onStorage = ( event: StorageEvent ) => {
    if ( event.key === KEY ) {
      cache = load();
      listener();
    }
  };

  window.addEventListener(
    "storage",
    onStorage
  );

  return () => {
    listeners.delete( listener );
    window.removeEventListener(
      "storage",
      onStorage
    );
  };
}

function authorizationServer(): Promise<OAuth.AuthorizationServer> {
  if ( !server ) {
    const issuer = new URL( SESAME_ISSUER );

    server = oauthLibrary().then( ( oauth ) => oauth.discoveryRequest(
      issuer,
      {
        algorithm: "oidc"
      }
    ).then( ( response ) => oauth.processDiscoveryResponse(
      issuer,
      response
    ) ) );
    // A failed discovery (Sésame down) must not stick for the page's life.
    server.catch( () => {
      server = null;
    } );
  }

  return server;
}

function redirectUri(): string {
  return `${ window.location.origin }${ CALLBACK_PATH }`;
}

/** Where to land afterwards: a path of this site, never another origin handed in a state. Pure. */
export function safeReturn( raw: unknown ): string {
  return typeof raw === "string" && raw.startsWith( "/" ) && !raw.startsWith( "//" ) ? raw : "/";
}

const resource = (): Record<string, string> => ( {
  resource: STOCKAGE_URL
} );

function sessionFrom(
  oauth: typeof OAuth, tokens: OAuth.TokenEndpointResponse, previous: SesameSession | null
): SesameSession {
  const claims = oauth.getValidatedIdTokenClaims( tokens );
  const sub = claims?.sub ?? previous?.sub;

  if ( !sub ) {
    throw new Error( "Sésame answered without saying who signed in" );
  }

  const name = typeof claims?.name === "string" ? claims.name : previous?.name ?? null;

  return {
    sub,
    name,
    accessToken: tokens.access_token,
    expiresAt: Date.now() + ( tokens.expires_in ?? 3600 ) * 1000,
    // A refresh that sends no new one keeps the old (rotation is Sésame's call).
    refreshToken: tokens.refresh_token ?? previous?.refreshToken ?? null,
    signedInAt: previous?.signedInAt ?? Date.now()
  };
}

/** Where a sign-in lands: on what it brought, the gallery, whatever page it started from. */
export const SIGNED_IN_PATH = "/gallery";

/** Leave for Sésame; it sends the person back to `CALLBACK_PATH`, then to `returnTo`. */
export async function signIn( returnTo: string = SIGNED_IN_PATH ): Promise<void> {
  const as = await authorizationServer();
  const oauth = await oauthLibrary();
  const verifier = oauth.generateRandomCodeVerifier();
  const state = oauth.generateRandomState();
  const endpoint = as.authorization_endpoint;

  if ( !endpoint ) {
    throw new Error( "Sésame does not say where to sign in" );
  }

  const pending: Pending = {
    verifier,
    state,
    returnTo
  };

  storage( "session" )?.setItem(
    PENDING_KEY,
    JSON.stringify( pending )
  );

  const url = new URL( endpoint );

  url.search = new URLSearchParams( {
    client_id: SESAME_CLIENT_ID,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: SCOPE,
    ...resource(),
    code_challenge: await oauth.calculatePKCECodeChallenge( verifier ),
    code_challenge_method: "S256",
    state,
    // Sésame grants offline_access (the refresh token) only when consent is asked.
    prompt: "consent"
  } ).toString();
  window.location.assign( url.toString() );
}

/** On the callback page: finish the sign-in, answer where to go back to. */
export async function completeSignIn( current: URL ): Promise<string> {
  let pending: Pending | null = null;

  try {
    pending = JSON.parse( storage( "session" )?.getItem( PENDING_KEY ) ?? "null" ) as Pending | null;
  } catch {
    pending = null;
  }
  storage( "session" )?.removeItem( PENDING_KEY );
  if ( !pending?.verifier || !pending.state ) {
    throw new Error( "This sign-in was not started from this tab — start it again from the menu" );
  }

  const as = await authorizationServer();
  const oauth = await oauthLibrary();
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
    {
      additionalParameters: resource()
    }
  );
  const tokens = await oauth.processAuthorizationCodeResponse(
    as,
    client,
    response
  );

  save( sessionFrom(
    oauth,
    tokens,
    null
  ) );

  return safeReturn( pending.returnTo );
}

async function refresh(): Promise<SesameSession | null> {
  // Re-read inside the lock: another tab may have refreshed while this one waited.
  const stored = load();

  if ( !stored ) {
    save( null );

    return null;
  }
  if ( stored.expiresAt - MARGIN_MS > Date.now() ) {
    cache = stored;

    return stored;
  }
  if ( !stored.refreshToken ) {
    save( null );

    return null;
  }

  const as = await authorizationServer();
  const oauth = await oauthLibrary();
  const response = await oauth.refreshTokenGrantRequest(
    as,
    client,
    oauth.None(),
    stored.refreshToken,
    {
      additionalParameters: resource()
    }
  );

  try {
    const next = sessionFrom(
      oauth,
      await oauth.processRefreshTokenResponse(
        as,
        client,
        response
      ),
      stored
    );

    save( next );

    return next;
  } catch( error ) {
    // Sésame refused the refresh (signed out there, membership removed, grant revoked): signed out here too.
    if ( error instanceof oauth.ResponseBodyError ) {
      save( null );

      return null;
    }
    throw error;
  }
}

let refreshing: Promise<SesameSession | null> | null = null;

/** A valid access token for the store, refreshed when needed; null when signed out. */
export async function accessToken(): Promise<string | null> {
  const current = getSession();

  if ( !current ) {
    return null;
  }
  if ( current.expiresAt - MARGIN_MS > Date.now() ) {
    return current.accessToken;
  }
  if ( !refreshing ) {
    const run = () => refresh();

    refreshing = ( typeof navigator !== "undefined" && navigator.locks
      ? navigator.locks.request(
        LOCK,
        run
      )
      : run() ).finally( () => {
      refreshing = null;
    } );
  }

  return ( await refreshing )?.accessToken ?? null;
}

interface Leaving {
  state: string;
  /** The path to land on when Sésame sends the person back. */
  returnTo: string;
}

/**
 * Sésame's page that closes its own sign-in, then sends the person back to
 * `postLogout` (registered on the app as an after-sign-out address, as the
 * redirect is) with `state`. No `id_token_hint`: none is kept, and Sésame takes
 * the app's `client_id` instead. Pure.
 */
export function endSessionUrl(
  endpoint: string, postLogout: string, state: string
): string {
  const url = new URL( endpoint );

  url.searchParams.set(
    "client_id",
    SESAME_CLIENT_ID
  );
  url.searchParams.set(
    "post_logout_redirect_uri",
    postLogout
  );
  url.searchParams.set(
    "state",
    state
  );

  return url.toString();
}

/**
 * Where to land on the load that follows a sign-out sent through Sésame: the
 * path it started from, when the query carries no code and either no state or
 * this one; null otherwise (a sign-in's return). Pure on its input.
 */
export function signOutLanding(
  search: string, leavingRaw: string | null
): string | null {
  if ( !leavingRaw ) {
    return null;
  }

  let leaving: Partial<Leaving> | null;

  try {
    leaving = JSON.parse( leavingRaw ) as Partial<Leaving> | null;
  } catch {
    return null;
  }

  const params = new URLSearchParams( search );

  if ( params.has( "code" ) || params.has( "error" ) ) {
    return null;
  }

  const state = params.get( "state" );

  if ( state !== null && state !== leaving?.state ) {
    return null;
  }

  return safeReturn( leaving?.returnTo );
}

/**
 * Sign out: forget the session here, revoke its refresh token, then leave for
 * Sésame so its own sign-in closes too — the next sign-in asks for the passkey
 * again. A Sésame that cannot be reached, or names no such page, leaves the
 * person signed out here only.
 */
export async function signOut( returnTo: string = window.location.pathname + window.location.search ): Promise<void> {
  const current = getSession();

  save( null );

  let as: OAuth.AuthorizationServer;

  try {
    as = await authorizationServer();
  } catch {
    // Signed out here all the same.
    return;
  }
  if ( current?.refreshToken ) {
    try {
      const oauth = await oauthLibrary();

      await oauth.processRevocationResponse( await oauth.revocationRequest(
        as,
        client,
        oauth.None(),
        current.refreshToken
      ) );
    } catch {
      // Signed out here all the same; the token dies with Sésame's session.
    }
  }
  if ( !as.end_session_endpoint ) {
    return;
  }

  const leaving: Leaving = {
    state: `signout.${ crypto.randomUUID() }`,
    returnTo: safeReturn( returnTo )
  };

  storage( "session" )?.setItem(
    LEAVING_KEY,
    JSON.stringify( leaving )
  );
  window.location.assign( endSessionUrl(
    as.end_session_endpoint,
    redirectUri(),
    leaving.state
  ) );
}

/**
 * On the callback page, before anything else: back from Sésame's sign-out
 * page, the path to return to; null on any other load (a sign-in's return).
 */
export function completeSignOut(): string | null {
  const leavingRaw = storage( "session" )?.getItem( LEAVING_KEY ) ?? null;

  if ( !leavingRaw ) {
    return null;
  }

  storage( "session" )?.removeItem( LEAVING_KEY );

  return signOutLanding(
    window.location.search,
    leavingRaw
  );
}
