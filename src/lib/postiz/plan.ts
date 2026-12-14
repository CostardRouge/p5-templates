/**
 * A post resolved from what is kept — for EACH account ticked, the variant
 * it takes, as what, with which words — plus the instant and why it cannot go
 * yet. One reading for the Export dialog's Post band and footer AND the
 * `publish.*` commands, so a person and an agent always see the same post.
 *
 * Since 2026-11-11 (his ask: «les réels et les stories sur Instagram, et sur
 * Threads et Twitter des images plutôt carrées») a send is a set of ROUTES:
 * one account, one variant. The same send may carry the 9:16 Reel to
 * Instagram and the square picture to Threads, X and Bluesky; each variant is
 * rendered once and uploaded once.
 *
 * Pure: the connection, the sketch's post, its variants, the planned posts and
 * a clock in; a plan out.
 */

import {
  OTHER_PROVIDER,
  PROVIDER_LABEL,
  SHORT_PROVIDERS,
  providerOf,
  type PostChoices,
  type PostKind,
  type PostizChannel,
  type Provider
} from "./client";
import {
  DEFAULT_CAPTION
} from "./caption";
import {
  composeCaption, type PillContext, type PillFacts
} from "./pills";
import {
  fitKind, postShape, providerFits, variantFormat, type PostShape
} from "./postShape";
import type {
  PostDraft, When
} from "./publishStore";
import {
  steerAt
} from "./slotSteer";
import {
  nextFreeSlot, rhythmWarnings, slotLabel
} from "./rhythm";
import {
  handleOf, type PostizConnection
} from "./store";
import type {
  ExportSize, ExportVariant
} from "../export/variants";

/**
 * The instants Postiz's live posts go out at, ONE per post: a post sent to
 * several accounts is listed once per account, and counting each would fill
 * the rhythm's week with a single post (seen headless: one post to Instagram
 * and TikTok made the week's three). Drafts and failures hold no slot.
 */
export function plannedInstants( posts: readonly { publishDate: string;
  state: string }[] ): Date[] {
  const seen = new Set<number>();

  for ( const post of posts ) {
    const at = Date.parse( post.publishDate );

    if ( post.state !== "error" && post.state !== "draft" && Number.isFinite( at ) ) {
      seen.add( at );
    }
  }

  return [
    ...seen
  ].sort( (
    a, b
  ) => a - b )
    .map( ( at ) => new Date( at ) );
}

/** Variants, the slides each covers and the size it renders at, as the panel resolves them. */
export interface VariantSpan {
  variant: ExportVariant;
  slideSpan: number;
  /** The size it renders at (the sketch's own when the variant follows it). */
  size: ExportSize;
}

/** One account's part of the send. */
export interface PostRoute {
  channel: PostizChannel;
  provider: Provider;
  variant: ExportVariant;
  shape: PostShape;
  /** `video 9:16` — what the account is remembered to take after this send. */
  format: string;
  /** Why this variant: picked for this account, what its slot asks for, its usual format, or the first that fits. */
  source: "picked" | "slot" | "usual" | "first";
  /**
   * What the rhythm's slot asks of this account (lab 10, iteration 2): the
   * variant format it wants, whether the chosen variant is it, and whether
   * it is a carousel he asked to choose himself. Null off the rhythm, or
   * for an account the slot does not name.
   */
  slot: { want: string;
    met: boolean;
    ask: boolean } | null;
  /** Instagram's kind; null elsewhere. */
  kind: PostKind | null;
  /** Instagram: the same file also goes out as a story. */
  story: boolean;
  /** Minutes after the post that story goes out (lab 11: five after its Reel); absent = the same instant. */
  storyAfter?: number;
  /** A LINE (lab 11): words alone — the route carries no file, its variant is not rendered for it. */
  text?: boolean;
  /** The words this account receives. */
  words: RouteWords;
  choices: PostChoices;
}

/**
 * An account's words: the shared ones fitted to its network (`follows` when
 * nothing had to change, `adapted` when something did), or its own (`own`,
 * `stale` when the shared words changed since they were written), `over`
 * when they are still too long — the only state that blocks the send.
 */
export interface RouteWords {
  template: string;
  own: boolean;
  text: string;
  notes: string[];
  length: number;
  limit: number;
  state: "follows" | "adapted" | "own" | "stale" | "over";
}

/** An account as the band lists it: ticked or not, what it can take, its route. */
export interface PlanAccount {
  channel: PostizChannel;
  provider: Provider;
  ticked: boolean;
  /** Why it cannot be posted to at all (disabled, a network Sketchbook does not fill, no variant it takes). */
  reason: string | null;
  /** Every variant, with why this account cannot take it (null when it can). */
  options: { variant: ExportVariant;
    /** `video 9:16`. */
    format: string;
    reason: string | null }[];
  /** The format it usually takes, when one is remembered. */
  usual: string | null;
  route: PostRoute | null;
}

export interface PostPlan {
  accounts: PlanAccount[];
  /** Where it goes: one route per ticked account that can take a variant. */
  routes: PostRoute[];
  /** The variants the routes use, each once, in the table's order — what is rendered. */
  variants: ExportVariant[];
  /** The accounts of the routes. */
  targets: PostizChannel[];
  /**
   * His OTHER Instagram accounts, as collaborators the Instagram post may
   * invite (one post co-authored, instead of a post on each): offered only
   * when the post goes to an Instagram account, never one it goes to.
   */
  partners: { channel: PostizChannel;
    handle: string | null;
    invited: boolean }[];
  /** The Instagram usernames invited, the typed collaborator included. */
  collaborators: string[];
  /** An Instagram account is among the routes: its kinds and options matter. */
  instagram: boolean;
  /** The instant, `now`, `draft`, or null when a custom time is missing. */
  at: Date | "now" | "draft" | null;
  /** The next free slot of the rhythm, null when none in sight. */
  free: Date | null;
  /** `Sun 15 Nov · 10:00`, `now`, `a draft in Postiz`. */
  whenWords: string;
  /** The footer's verb: `Schedule · Sun 15 Nov · 10:00`, `Publish now…`, `Send as a draft`. */
  verb: string;
  warnings: string[];
  /** The shared words: the template and how it reads for no network in particular. */
  caption: { template: string;
    text: string;
    /** Pills with nothing for this sketch: their lines fold away. */
    used: boolean };
  /** Accounts whose words Sketchbook adapted or that have their own — what is worth a look before sending. */
  toRead: number;
  /** Files sent in all (each variant's once). */
  files: number;
  /** Why it cannot be sent as it stands, or null. */
  blocked: string | null;
}

export function planPost( {
  conn, draft, when, variants, facts, planned, now = new Date()
}: {
  conn: PostizConnection;
  draft: PostDraft;
  when: When;
  variants: readonly VariantSpan[];
  facts: PillFacts;
  /** Postiz's live posts' instants (not drafts nor failures). */
  planned: readonly Date[];
  now?: Date;
} ): PostPlan {
  const shaped = variants.map( ( v ) => {
    const shape = postShape(
      v.variant,
      v.slideSpan
    );

    return {
      ...v,
      shape,
      format: variantFormat(
        shape,
        v.size
      )
    };
  } );
  const tz = conn.rhythm.timeZone;
  const free = nextFreeSlot(
    conn.rhythm,
    planned,
    now
  );
  let at: PostPlan[ "at" ];

  if ( when.kind === "now" || when.kind === "draft" ) {
    at = when.kind;
  } else if ( when.kind === "at" ) {
    const parsed = new Date( when.at );

    at = Number.isNaN( parsed.getTime() ) ? null : parsed;
  } else {
    at = free ?? "draft";
  }
  // On a send of the rhythm, the slot decides — unless he ticked accounts himself.
  const steer = at instanceof Date ? steerAt(
    conn,
    at
  ) : null;
  const tickedIds = new Set( draft.channelIds ?? steer?.accounts ?? conn.defaultChannelIds );
  // An account invited as a collaborator is not one the post goes to.
  const invitedIds = new Set( draft.collabAccounts );

  const accounts: PlanAccount[] = conn.channels.map( ( channel ) => {
    const provider = providerOf( channel.identifier );
    const options = shaped.map( ( v ) => ( {
      variant: v.variant,
      format: v.format,
      reason: providerFits(
        provider,
        v.shape
      )
    } ) );
    const fitting = shaped.filter( ( v ) => !providerFits(
      provider,
      v.shape
    ) );
    const usual = conn.usual[ channel.id ] ?? null;
    let reason: string | null = null;

    if ( channel.disabled ) {
      reason = "Disabled in your Postiz";
    } else if ( provider === "other" ) {
      reason = OTHER_PROVIDER;
    } else if ( !fitting.length ) {
      reason = shaped.length ? `No variant fits ${ PROVIDER_LABEL[ provider ] } — ${ options[ 0 ]?.reason ?? "" }`.replace(
        / — $/,
        ""
      ) : "Add a variant to post.";
    }

    const ticked = tickedIds.has( channel.id ) && !invitedIds.has( channel.id );
    let route: PostRoute | null = null;

    if ( ticked && !reason ) {
      const picked = fitting.find( ( v ) => v.variant.id === draft.variantFor[ channel.id ] );
      const want = steer?.want[ channel.id ] ?? null;
      const bySlot = want ? fitting.find( ( v ) => v.format === want ) : undefined;
      const byUsual = usual ? fitting.find( ( v ) => v.format === usual ) : undefined;
      const byMain = fitting.find( ( v ) => v.variant.id === draft.variantId );
      // With nothing picked nor usual, the short networks take a picture and
      // the others a video — his rule («sur Threads et Twitter, des images»);
      // the first send of 2026-11-11 gave X, Threads and Bluesky the mp4.
      const short = SHORT_PROVIDERS.has( provider );
      const byNetwork = fitting.find( ( v ) => v.shape.media === ( short ? "image" : "video" ) );
      // A default variant (`PostDraft.variantId`, kept from the one-variant
      // days or set by an agent) yields to that rule on the short networks.
      const chosen = picked ?? bySlot ?? byUsual ?? ( short ? byNetwork : undefined ) ?? byMain ?? byNetwork ?? fitting[ 0 ];
      const source: PostRoute[ "source" ] = picked ? "picked" : bySlot ? "slot" : byUsual ? "usual" : "first";
      const instagram = provider === "instagram";
      const kind = instagram ? fitKind(
        draft.kindFor[ channel.id ] ?? steer?.kind[ channel.id ] ?? draft.kind,
        chosen.shape
      ) : null;
      const storyAllowed = instagram && kind !== "story" && chosen.shape.files === 1;
      const text = Boolean( steer?.text.includes( channel.id ) ) && !picked;
      const steeredStory = Boolean( steer?.story.includes( channel.id ) );

      route = {
        channel,
        provider,
        variant: chosen.variant,
        shape: chosen.shape,
        format: chosen.format,
        source,
        kind,
        story: storyAllowed && ( draft.storyToo.includes( channel.id ) || steeredStory ),
        ...( storyAllowed && steeredStory && steer?.storyAfter[ channel.id ] ? {
          storyAfter: steer.storyAfter[ channel.id ]
        } : {} ),
        ...( text ? {
          text: true
        } : {} ),
        slot: want ? {
          want,
          met: text || chosen.format === want,
          ask: steer?.from[ channel.id ] === "ask"
        } : null,
        // Filled once the instant is known (the date pills read it).
        words: {
          template: "",
          own: false,
          text: "",
          notes: [],
          length: 0,
          limit: 0,
          state: "follows"
        },
        // The rest of the choices are filled once the collaborators are known.
        choices: {
          kind: kind ?? chosen.shape.kinds[ 0 ] ?? "post"
        }
      };
    }

    return {
      channel,
      provider,
      ticked,
      reason,
      options,
      usual,
      route
    };
  } );

  const routes = accounts.flatMap( ( a ) => a.route ? [
    a.route
  ] : [] );
  const targets = routes.map( ( r ) => r.channel );
  const instagram = routes.some( ( r ) => r.provider === "instagram" );
  const targetIds = new Set( targets.map( ( c ) => c.id ) );
  const partners = instagram
    ? conn.channels
      .filter( ( c ) => !c.disabled && !targetIds.has( c.id ) && providerOf( c.identifier ) === "instagram" )
      .map( ( channel ) => {
        const handle = handleOf(
          conn,
          channel
        );

        return {
          channel,
          handle,
          invited: Boolean( handle ) && draft.collabAccounts.includes( channel.id )
        };
      } )
    : [];
  const collaborators = [
    ...new Set( [
      ...partners.filter( ( p ) => p.invited ).map( ( p ) => p.handle as string ),
      ...( draft.collab && conn.collaborator ? [
        conn.collaborator
      ] : [] )
    ] )
  ];

  for ( const route of routes ) {
    route.choices = {
      kind: route.choices.kind,
      trial: route.kind === "reel" && draft.trial,
      graduate: draft.graduate,
      collaborators: route.provider === "instagram" && route.kind !== "story" ? collaborators : [],
      tiktokPrivacy: draft.tiktokPrivacy,
      youtubeTitle: draft.youtubeTitle ?? facts.title,
      youtubeVisibility: draft.youtubeVisibility
    };
  }

  // A line carries no file: its variant is rendered only if another route takes it.
  const used = new Set( routes.filter( ( r ) => !r.text ).map( ( r ) => r.variant.id ) );
  const renderList = variants.map( ( v ) => v.variant ).filter( ( v ) => used.has( v.id ) );
  const files = shaped.filter( ( v ) => used.has( v.variant.id ) ).reduce(
    (
      n, v
    ) => n + ( v.shape.files ?? 0 ),
    0
  );

  const whenWords = at === "now" ? "now" : at === "draft" ? "a draft in Postiz" : at ? slotLabel(
    at,
    tz
  ) : "a time to choose";
  const verb = at === "now" ? "Publish now…" : at === "draft" ? "Send as a draft" : at ? `Schedule · ${ slotLabel(
    at,
    tz
  ) }` : "Schedule";
  const warnings = at instanceof Date ? rhythmWarnings(
    conn.rhythm,
    planned,
    at
  ) : [];

  const shared = draft.caption ?? DEFAULT_CAPTION;
  const ctx: PillContext = {
    facts,
    at: at instanceof Date ? at : at === "now" ? now : null,
    timeZone: tz,
    dayStart: conn.dayStart,
    phrases: conn.phrases
  };

  for ( const route of routes ) {
    const id = route.channel.id;
    // The short caption of 2026-11-11 stays the short networks' own words until taken back.
    const legacy = route.provider && SHORT_PROVIDERS.has( route.provider ) && draft.shortCaption !== null ? draft.shortCaption : undefined;
    const ownTemplate = draft.own[ id ] ?? legacy;
    const template = ownTemplate ?? shared;
    // Own words are fitted the same way (lab 5): his pills stay live, and only
    // what cannot be fitted (a word longer than the room) blocks.
    const fitted = composeCaption(
      template,
      ctx,
      route.provider
    );
    const stale = ownTemplate !== undefined && draft.ownBase[ id ] !== undefined && draft.ownBase[ id ] !== shared;

    route.words = {
      template,
      own: ownTemplate !== undefined,
      text: fitted.text,
      notes: fitted.notes,
      length: fitted.length,
      limit: fitted.limit,
      state: fitted.over ? "over" : ownTemplate !== undefined ? stale ? "stale" : "own" : fitted.notes.length ? "adapted" : "follows"
    };
  }

  const caption = {
    template: shared,
    text: composeCaption(
      shared,
      ctx,
      null
    ).text,
    used: routes.some( ( r ) => !r.words.own )
  };
  const tooLong = routes.find( ( r ) => r.words.state === "over" );

  const youtube = routes.some( ( r ) => r.provider === "youtube" );
  let blocked: string | null = null;

  if ( !shaped.some( ( v ) => v.shape.files !== null ) ) {
    blocked = shaped.length ? "No variant can be posted: export an mp4, or png stills." : "Add a variant to post.";
  } else if ( !routes.length ) {
    blocked = accounts.some( ( a ) => a.ticked ) ? "None of the accounts ticked takes these variants — tick another, or add a variant." : "Tick an account in To.";
  } else if ( at instanceof Date && at.getTime() <= now.getTime() ) {
    blocked = "That time is past — choose another, or Now.";
  } else if ( at === null ) {
    blocked = "Choose when it goes out.";
  } else if ( tooLong ) {
    blocked = `${ PROVIDER_LABEL[ tooLong.provider ] }’s words are ${ tooLong.words.length.toLocaleString( "en-GB" ) } characters — ${ tooLong.words.limit.toLocaleString( "en-GB" ) } at most. Shorten them in its row.`;
  } else if ( instagram && collaborators.length > 3 ) {
    blocked = `Instagram invites 3 collaborators at most — ${ collaborators.length } are ticked.`;
  } else if ( youtube && ( draft.youtubeTitle ?? facts.title ).trim().length < 2 ) {
    blocked = "YouTube needs a title.";
  }

  return {
    accounts,
    routes,
    variants: renderList,
    targets,
    partners,
    collaborators: routes.some( ( r ) => r.provider === "instagram" && r.kind !== "story" ) ? collaborators : [],
    instagram,
    at,
    free,
    whenWords,
    verb,
    warnings,
    caption,
    toRead: routes.filter( ( r ) => r.words.state !== "follows" ).length,
    files,
    blocked
  };
}

/** `Reel · mp4`, `Picture · jpg`, `Carousel · 4 jpg` — what a route sends, said short. */
export function routeWords( route: PostRoute ): string {
  if ( route.text ) {
    return "Line · words only";
  }
  const what = route.kind ? {
    reel: "Reel",
    post: "Post",
    carousel: "Carousel",
    story: "Story"
  }[ route.kind ] : route.shape.media === "video" ? "Video" : ( route.shape.files ?? 1 ) > 1 ? "Pictures" : "Picture";
  const files = route.shape.files ?? 0;
  const ext = route.shape.media === "video" ? "mp4" : "jpg";

  return `${ what }${ route.story ? route.storyAfter ? ` + Story ${ route.storyAfter } min later` : " + Story" : "" } · ${ files > 1 ? `${ files } ${ ext }` : ext }`;
}
