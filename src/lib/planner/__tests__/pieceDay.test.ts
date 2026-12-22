/**
 * Publishing in volume (lab 11, 2026-12-13): a rhythm set account by account
 * may hold several sends a day, and the Plan gives ONE sketch per day,
 * unrolled over that day's sends. The one-for-all rhythm keeps its old rules.
 */

import {
  withAccounts
} from "../../postiz/accountRhythm";
import {
  daySends, DEFAULT_RHYTHM, nextFreeSlot, rhythmWarnings
} from "../../postiz/rhythm";
import {
  DEFAULT_PHRASES
} from "../../postiz/pills";
import {
  DEFAULT_DRAFT
} from "../../postiz/publishStore";
import type {
  PostizConnection
} from "../../postiz/store";
import {
  sendDraft, tickedAccounts, wordsStamp
} from "../approval";
import {
  sendProblem, sendsToGo
} from "../runner";
import {
  freeSlots
} from "../../gallery/calendar";
import {
  pieceSends, planFreeSlots
} from "../slots";

// Paris is UTC+1 in December. Tuesday 15 December 2026.
const at = ( iso: string ) => new Date( iso );
const NOW = at( "2026-12-14T08:00:00.000Z" );
// Threads 9:10 and 11:40, Instagram 12:30, TikTok 18:00 — on Tuesdays and Fridays.
const volume = withAccounts(
  DEFAULT_RHYTHM,
  {
    th: {
      slots: [
        2,
        5
      ].flatMap( ( day ) => [
        {
          day,
          time: "09:10",
          format: "picture" as const
        },
        {
          day,
          time: "11:40",
          format: "picture" as const
        }
      ] )
    },
    ig: {
      slots: [
        2,
        5
      ].map( ( day ) => ( {
        day,
        time: "12:30",
        format: "reel" as const
      } ) )
    },
    tt: {
      slots: [
        2,
        5
      ].map( ( day ) => ( {
        day,
        time: "18:00",
        format: "video" as const
      } ) )
    }
  }
);
const TUE = {
  t0910: "2026-12-15T08:10:00.000Z",
  t1140: "2026-12-15T10:40:00.000Z",
  t1230: "2026-12-15T11:30:00.000Z",
  t1800: "2026-12-15T17:00:00.000Z"
};
const post = ( publishDate: string ) => ( {
  publishDate,
  state: "QUEUE"
} );

describe(
  "several sends a day on a rhythm set account by account",
  () => {
    it(
      "keeps every send of a day free, where the one-for-all rhythm kept only the first",
      () => {
        const week = freeSlots(
          volume,
          [],
          "2026-12-14",
          NOW
        );

        expect( week.get( "2026-12-15" )?.map( ( d ) => d.toISOString() ) ).toEqual( Object.values( TUE ) );
      }
    );

    it(
      "lets a post take only its nearest send, so sends 50 minutes apart do not take each other",
      () => {
        const week = freeSlots(
          volume,
          [
            post( TUE.t1140 )
          ],
          "2026-12-14",
          NOW
        );

        expect( week.get( "2026-12-15" )?.map( ( d ) => d.toISOString() ) ).toEqual( [
          TUE.t0910,
          TUE.t1230,
          TUE.t1800
        ] );
      }
    );

    it(
      "proposes the next send in Export even when the day already has a post",
      () => {
        expect( nextFreeSlot(
          volume,
          [
            at( TUE.t0910 )
          ],
          NOW
        )?.toISOString() ).toBe( TUE.t1140 );
      }
    );

    it(
      "warns about a post within 90 minutes, not about the day",
      () => {
        expect( rhythmWarnings(
          volume,
          [
            at( TUE.t0910 )
          ],
          at( TUE.t1800 )
        ) ).toEqual( [] );
        expect( rhythmWarnings(
          volume,
          [
            at( TUE.t1140 )
          ],
          at( TUE.t1230 )
        ) ).toEqual( [
          "Another post already goes out within 90 minutes."
        ] );
      }
    );

    it(
      "keeps the one-for-all rhythm's day rule untouched",
      () => {
        // Tuesday 9:00 Paris = 08:00Z; a post at 15:00 that day closes it.
        expect( rhythmWarnings(
          DEFAULT_RHYTHM,
          [
            at( "2026-12-15T14:00:00.000Z" )
          ],
          at( "2026-12-15T08:00:00.000Z" )
        ) ).toEqual( [
          "Another post already goes out that day."
        ] );
        expect( nextFreeSlot(
          DEFAULT_RHYTHM,
          [
            at( "2026-12-15T14:00:00.000Z" )
          ],
          NOW
        )?.toISOString() ).toBe( "2026-12-18T18:00:00.000Z" );
      }
    );
  }
);

describe(
  "the Plan by piece",
  () => {
    it(
      "gives one line per day, on its first send",
      () => {
        const slots = planFreeSlots(
          volume,
          [],
          NOW,
          1
        ).map( ( d ) => d.toISOString() );

        expect( slots ).toEqual( [
          TUE.t0910,
          "2026-12-18T08:10:00.000Z"
        ] );
      }
    );

    it(
      "unrolls a line over its day's sends",
      () => {
        expect( pieceSends(
          volume,
          [],
          TUE.t0910,
          NOW
        ).map( ( d ) => d.toISOString() ) ).toEqual( Object.values( TUE ) );
      }
    );

    it(
      "leaves out a send another post holds, keeps the slot first, and lets no post hold a send it is not nearest to",
      () => {
        expect( pieceSends(
          volume,
          [
            at( TUE.t0910 ),
            at( TUE.t1230 )
          ],
          TUE.t0910,
          NOW
        ).map( ( d ) => d.toISOString() ) ).toEqual( [
          TUE.t0910,
          TUE.t1140,
          TUE.t1800
        ] );
      }
    );

    it(
      "gives no line on a day a post already holds",
      () => {
        expect( planFreeSlots(
          volume,
          [
            post( TUE.t1230 )
          ],
          NOW,
          1
        ).map( ( d ) => d.toISOString() ) ).toEqual( [
          "2026-12-18T08:10:00.000Z"
        ] );
      }
    );

    it(
      "keeps a day whose only post sits far from every send",
      () => {
        expect( planFreeSlots(
          volume,
          [
            post( "2026-12-15T21:30:00.000Z" )
          ],
          NOW,
          1
        )[ 0 ].toISOString() ).toBe( TUE.t0910 );
      }
    );

    it(
      "is the slot alone on the one-for-all rhythm",
      () => {
        expect( pieceSends(
          DEFAULT_RHYTHM,
          [],
          "2026-12-15T08:00:00.000Z",
          NOW
        ).map( ( d ) => d.toISOString() ) ).toEqual( [
          "2026-12-15T08:00:00.000Z"
        ] );
      }
    );
  }
);

describe(
  "approving and sending a piece's day",
  () => {
    const channel = (
      id: string, identifier: string
    ) => ( {
      id,
      name: id,
      identifier,
      picture: null,
      disabled: false,
      handle: null
    } );
    const conn: PostizConnection = {
      apiBase: "https://p/api/public/v1",
      apiKey: "K",
      channels: [
        channel(
          "th",
          "threads"
        ),
        channel(
          "ig",
          "instagram"
        ),
        channel(
          "tt",
          "tiktok"
        )
      ],
      defaultChannelIds: [
        "ig"
      ],
      collaborator: "",
      handles: {},
      usual: {},
      rhythm: volume,
      phrases: DEFAULT_PHRASES,
      dayStart: null,
      connectedAt: 0
    };
    const day = daySends(
      volume,
      TUE.t0910
    ).map( ( d ) => d.toISOString() );

    it(
      "reads the day from the rhythm alone",
      () => {
        expect( day ).toEqual( Object.values( TUE ) );
      }
    );

    it(
      "covers every account of the day in one approval, and stays the old stamp for one send",
      () => {
        expect( tickedAccounts(
          DEFAULT_DRAFT,
          conn,
          day
        ) ).toEqual( [
          "ig",
          "th",
          "tt"
        ] );
        expect( wordsStamp(
          DEFAULT_DRAFT,
          conn,
          [
            TUE.t0910
          ]
        ) ).toBe( wordsStamp(
          DEFAULT_DRAFT,
          conn,
          TUE.t0910
        ) );
        expect( wordsStamp(
          DEFAULT_DRAFT,
          conn,
          day
        ) ).not.toBe( wordsStamp(
          DEFAULT_DRAFT,
          conn,
          TUE.t0910
        ) );
      }
    );

    it(
      "keeps his own ticks to the accounts each send names",
      () => {
        const mine = {
          ...DEFAULT_DRAFT,
          channelIds: [
            "th",
            "ig"
          ]
        };

        expect( sendDraft(
          mine,
          conn,
          TUE.t1230,
          day.length
        ).channelIds ).toEqual( [
          "ig"
        ] );
        expect( sendDraft(
          mine,
          conn,
          TUE.t1230,
          1
        ) ).toBe( mine );
        expect( tickedAccounts(
          mine,
          conn,
          day
        ) ).toEqual( [
          "ig",
          "th"
        ] );
      }
    );

    it(
      "sends what is left: not done, ahead, and on no other post",
      () => {
        const now = at( "2026-12-15T09:00:00.000Z" );

        // 9:10 went by; 11:40 is free; 12:30 another app took; 18:00 free.
        expect( sendsToGo(
          conn,
          [
            post( "2026-12-15T11:35:00.000Z" )
          ],
          day,
          new Set(),
          now
        ) ).toEqual( [
          TUE.t1140,
          TUE.t1800
        ] );
        // Its own 11:40 post, once made, holds nothing against the rest.
        expect( sendsToGo(
          conn,
          [
            post( TUE.t1140 )
          ],
          day,
          new Set( [
            TUE.t1140
          ] ),
          now
        ) ).toEqual( [
          TUE.t1230,
          TUE.t1800
        ] );
        expect( sendProblem(
          conn,
          [
            post( "2026-12-15T11:35:00.000Z" )
          ],
          day,
          TUE.t1230,
          new Set(),
          now
        ) ).toMatch( /^Another post took/ );
      }
    );
  }
);
