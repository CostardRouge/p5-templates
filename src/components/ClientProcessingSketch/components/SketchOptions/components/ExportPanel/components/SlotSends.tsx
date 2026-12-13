"use client";

import clsx from "clsx";

import {
  PROVIDER_GLYPH
} from "@/components/ChannelChip";
import {
  FormatDot
} from "@/components/RhythmDots";
import SlotAsks from "@/components/SlotAsks";
import {
  bySlot, CAROUSEL_FROM_LABEL, fitFormat, FORMAT_LABEL, type AccountRhythms, type CarouselFrom
} from "@/lib/postiz/accountRhythm";
import {
  providerOf
} from "@/lib/postiz/client";
import type {
  PostPlan
} from "@/lib/postiz/plan";
import type {
  PostDraft
} from "@/lib/postiz/publishStore";
import {
  wallClock
} from "@/lib/postiz/rhythm";
import {
  connAccounts, sendAt
} from "@/lib/postiz/slotAsks";
import {
  steerAt
} from "@/lib/postiz/slotSteer";
import {
  updatePostiz, type PostizConnection
} from "@/lib/postiz/store";
import {
  withAccounts
} from "@/lib/postiz/accountRhythm";

const LEGEND = "font-mono text-[10px] uppercase tracking-[0.14em] text-label";
const SMALL = "rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors";

/** `video 9:16` as a slot reads it: `Reel 9:16`, `Carousel 4:5`, `Picture 4:5`. */
function wantWords(
  want: string, format: string | undefined
): string {
  const ratio = want.split( " " )[ 1 ] ?? "";
  const label = format ? FORMAT_LABEL[ format as keyof typeof FORMAT_LABEL ] : want.split( " " )[ 0 ];

  return `${ label } ${ ratio }`.trim();
}

/**
 * Who the post goes to when it goes out on a send of the rhythm, and whether
 * each account has what its slot asks for (lab 10, iteration 2, E): a ✓ with
 * the variant that answers, a «!» with the gesture that fixes it (add the
 * missing variant — a carousel of six frames across the loop by default —
 * or choose a carousel's slides), an account he added himself, and «Follow
 * the slot» once he has changed the accounts, a variant or a kind by hand.
 * With a rhythm never set account by account it only says what the slot
 * asks (`SlotAsks`), as before.
 */
export default function SlotSends( {
  conn, plan, draft, onPatch, onAddFormat, onEditRhythm
}: {
  conn: PostizConnection;
  plan: PostPlan;
  draft: PostDraft;
  onPatch: ( patch: Partial<PostDraft> ) => void;
  /** Add the export variant that gives `format` (`pictures 4:5` from `from`). */
  onAddFormat: ( format: string, from: CarouselFrom | undefined ) => void;
  onEditRhythm: () => void;
} ) {
  const at = plan.at instanceof Date ? plan.at : null;

  if ( !at || !sendAt(
    connAccounts( conn ),
    at,
    conn.rhythm.timeZone
  ) ) {
    return null;
  }
  const steer = steerAt(
    conn,
    at
  );
  const header = (
    <span className="flex items-center justify-between gap-2">
      <span className={ LEGEND }>{steer ? "Sends to · from the slot" : "This slot asks for"}</span>
      <button type="button" className="text-[11px] text-label underline underline-offset-2 hover:text-foreground" onClick={ onEditRhythm }>
        Edit rhythm
      </button>
    </span>
  );

  if ( !steer ) {
    return (
      <div className="flex flex-col gap-1.5 border-t border-theme px-3 py-2" data-when-asks>
        {header}
        <SlotAsks conn={ conn } at={ at } variant="list" />
      </div>
    );
  }
  const changedByHand = draft.channelIds !== null || Object.keys( draft.variantFor ).length > 0 || Object.keys( draft.kindFor ).length > 0;
  const routed = new Set( plan.routes.map( ( r ) => r.channel.id ) );
  const left = steer.accounts.filter( ( id ) => !routed.has( id ) );

  /** Put an account he ticked himself on this send of the rhythm, in the format its route takes. */
  const addToSlot = ( id: string ) => {
    const route = plan.routes.find( ( r ) => r.channel.id === id );
    const provider = route?.provider ?? "other";
    const format = fitFormat(
      provider,
      route?.shape.media === "video" ? "reel" : ( route?.shape.files ?? 1 ) > 1 ? "carousel" : "picture"
    );

    if ( !format || !conn.rhythm.accounts ) {
      return;
    }
    const w = wallClock(
      at,
      conn.rhythm.timeZone
    );
    const time = `${ String( w.h ).padStart(
      2,
      "0"
    ) }:${ String( w.mi ).padStart(
      2,
      "0"
    ) }`;
    const accounts: AccountRhythms = {
      ...conn.rhythm.accounts,
      [ id ]: {
        slots: [
          ...( conn.rhythm.accounts[ id ]?.slots ?? [] ),
          {
            day: w.wd,
            time,
            format
          }
        ].sort( bySlot )
      }
    };

    updatePostiz( {
      rhythm: withAccounts(
        conn.rhythm,
        accounts
      )
    } );
  };

  return (
    <div className="flex flex-col gap-1.5 border-t border-theme px-3 py-2" data-when-asks data-slot-sends>
      {header}
      <ul className="m-0 flex list-none flex-col p-0">
        {plan.routes.map( ( r ) => {
          const id = r.channel.id;
          const slot = r.slot;
          const from = steer.from[ id ];

          return (
            <li key={ id } className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2 border-t border-theme/60 py-1.5 first:border-t-0" data-slot-route={ id }>
              <span aria-hidden="true" className="grid h-6 w-6 place-items-center rounded-full bg-hover font-mono text-[9px] font-semibold">{PROVIDER_GLYPH[ r.provider ]}</span>
              <span className="flex min-w-0 flex-col gap-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium text-foreground">{r.channel.name}</span>
                  {slot && (
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-theme px-1.5 font-mono text-[11px] leading-5 text-foreground">
                      <FormatDot format={ steer.format[ id ] } />
                      {wantWords(
                        slot.want,
                        steer.format[ id ]
                      )}
                    </span>
                  )}
                </span>
                {!slot ? (
                  <span className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-label">
                    Added by you, not on this slot
                    <button type="button" className={ clsx(
                      SMALL,
                      "border-theme bg-background font-sans text-foreground hover:bg-hover"
                    ) } onClick={ () => addToSlot( id ) }
                    >
                      Add to this slot
                    </button>
                  </span>
                ) : slot.met ? (
                  <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">✓ your «{r.variant.name}»</span>
                ) : (
                  <span className="flex flex-col gap-1">
                    <span className="font-mono text-[11px] text-amber-700 dark:text-amber-400">
                      {slot.ask ? "! You asked to choose this carousel" : `! No ${ wantWords(
                        slot.want,
                        steer.format[ id ]
                      ) } among your variants — «${ r.variant.name }» goes instead`}
                    </span>
                    <span className="flex flex-wrap gap-1.5">
                      {slot.want.startsWith( "pictures " )
                        ? ( [
                          "loop",
                          "slides"
                        ] as const ).map( ( f ) => (
                          <button
                            key={ f }
                            type="button"
                            className={ clsx(
                              SMALL,
                              f === ( from === "slides" ? "slides" : "loop" ) ? "border-foreground bg-foreground text-background" : "border-theme bg-background text-foreground hover:bg-hover"
                            ) }
                            onClick={ () => onAddFormat(
                              slot.want,
                              f
                            ) }
                          >
                            Add {CAROUSEL_FROM_LABEL[ f ].charAt( 0 ).toLowerCase() + CAROUSEL_FROM_LABEL[ f ].slice( 1 )}
                          </button>
                        ) )
                        : (
                          <button type="button" className={ clsx(
                            SMALL,
                            "border-foreground bg-foreground text-background"
                          ) } onClick={ () => onAddFormat(
                            slot.want,
                            undefined
                          ) }
                          >
                            Add a {wantWords(
                              slot.want,
                              steer.format[ id ]
                            )} variant
                          </button>
                        )}
                    </span>
                  </span>
                )}
              </span>
            </li>
          );
        } )}
        {left.map( ( id ) => {
          const account = plan.accounts.find( ( a ) => a.channel.id === id );

          return account ? (
            <li key={ id } className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2 border-t border-theme/60 py-1.5 opacity-60">
              <span aria-hidden="true" className="grid h-6 w-6 place-items-center rounded-full bg-hover font-mono text-[9px] font-semibold">{PROVIDER_GLYPH[ providerOf( account.channel.identifier ) ]}</span>
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-xs text-foreground">{account.channel.name}</span>
                <span className="font-mono text-[11px] text-label">{account.reason ?? "On this slot, unticked by you"}</span>
              </span>
            </li>
          ) : null;
        } )}
      </ul>
      {changedByHand && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-amber-600/60 bg-amber-500/5 px-2 py-1.5 text-[11px] text-foreground">
          <span className="min-w-0 flex-1">You changed this post by hand: the slot no longer decides for every account.</span>
          <button
            type="button"
            className={ clsx(
              SMALL,
              "border-theme bg-background text-foreground hover:bg-hover"
            ) }
            onClick={ () => onPatch( {
              channelIds: null,
              variantFor: {},
              kindFor: {}
            } ) }
          >
            Follow the slot
          </button>
        </div>
      )}
    </div>
  );
}
