/**
 * Formats and links of publishing in volume (lab 11, 2026-12-13): a detail
 * (a square picture), a line (words alone on Threads), a story riding five
 * minutes after its Reel, TikTok that follows Instagram only on a Reel day.
 */

import {
  countedSlots, fitFormat, formatsFor, readAccountRhythms, riderBase, sendsOf, weekSends, withAccounts, type AccountRhythms
} from "../accountRhythm";
import {
  PostizClient
} from "../client";
import {
  DEFAULT_PHRASES
} from "../pills";
import {
  planPost, routeWords, type VariantSpan
} from "../plan";
import {
  DEFAULT_DRAFT
} from "../publishStore";
import {
  DEFAULT_RHYTHM
} from "../rhythm";
import {
  sendRoutes
} from "../send";
import {
  steerAt, TEXT_FORMAT, wantedFormat
} from "../slotSteer";
import type {
  PostizConnection
} from "../store";
import type {
  ExportVariant
} from "../../export/variants";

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
// Tuesday 15 December 2026 in Paris (UTC+1).
const TUE_1230 = "2026-12-15T11:30:00.000Z";
const TUE_1140 = "2026-12-15T10:40:00.000Z";
const TUE_1800 = "2026-12-15T17:00:00.000Z";
const FRI_1800 = "2026-12-18T17:00:00.000Z";
const accounts: AccountRhythms = {
  ig: {
    slots: [
      {
        day: 2,
        time: "12:30",
        format: "reel"
      },
      {
        day: 2,
        time: "12:35",
        format: "story"
      },
      {
        day: 5,
        time: "12:30",
        format: "carousel"
      }
    ]
  },
  th: {
    slots: [
      {
        day: 2,
        time: "11:40",
        format: "line"
      },
      {
        day: 2,
        time: "12:30",
        format: "detail"
      }
    ]
  },
  tt: {
    slots: [
      {
        day: 2,
        time: "18:00",
        format: "video",
        follows: "instagram"
      },
      {
        day: 5,
        time: "18:00",
        format: "video",
        follows: "instagram"
      }
    ]
  }
};
const rhythm = withAccounts(
  DEFAULT_RHYTHM,
  accounts
);
const conn: PostizConnection = {
  apiBase: "https://p/api/public/v1",
  apiKey: "K",
  channels: [
    channel(
      "ig",
      "instagram"
    ),
    channel(
      "th",
      "threads"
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
  rhythm,
  phrases: DEFAULT_PHRASES,
  dayStart: null,
  connectedAt: 0
};
const variant = (
  id: string, patch: Partial<ExportVariant> = {}
): ExportVariant => ( {
  id,
  name: id,
  kind: "video",
  size: null,
  framerate: null,
  format: "mp4",
  frameCount: 10,
  slides: "current",
  delivery: "separate",
  sizeStrategy: "smallest",
  ...patch
} );
const spans: VariantSpan[] = [
  {
    variant: variant( "reel" ),
    slideSpan: 1,
    size: {
      width: 1080,
      height: 1920
    }
  },
  {
    variant: variant(
      "square",
      {
        kind: "image"
      }
    ),
    slideSpan: 1,
    size: {
      width: 1080,
      height: 1080
    }
  }
];

describe(
  "the model",
  () => {
    it(
      "offers a detail and a line where the network takes them",
      () => {
        expect( formatsFor( "threads" ) ).toEqual( expect.arrayContaining( [
          "detail",
          "line"
        ] ) );
        expect( formatsFor( "instagram" ) ).toContain( "detail" );
        expect( formatsFor( "instagram" ) ).not.toContain( "line" );
        expect( fitFormat(
          "instagram",
          "line"
        ) ).toBeNull();
        expect( wantedFormat(
          "detail",
          undefined
        ) ).toBe( "picture 1:1" );
        expect( wantedFormat(
          "line",
          undefined
        ) ).toBe( TEXT_FORMAT );
      }
    );

    it(
      "lets a story five minutes after its Reel ride on it — not counted, not a send of its own",
      () => {
        const ig = accounts.ig;

        expect( riderBase(
          ig.slots,
          ig.slots[ 1 ]
        ) ).toBe( ig.slots[ 0 ] );
        expect( countedSlots( ig ) ).toHaveLength( 2 );
        expect( sendsOf( accounts ).map( ( s ) => `${ s.day } ${ s.time }` ) ).toEqual( [
          "2 11:40",
          "2 12:30",
          "2 18:00",
          // Friday's TikTok follows Instagram, whose Friday is a carousel: no send.
          "5 12:30"
        ] );
        expect( weekSends( accounts ).find( ( s ) => s.day === 2 && s.time === "12:30" )?.routes ).toEqual( [
          {
            formats: [
              "reel",
              "story"
            ],
            ids: [
              "ig"
            ]
          },
          {
            formats: [
              "detail"
            ],
            ids: [
              "th"
            ]
          }
        ] );
      }
    );

    it(
      "keeps a story further away standing alone",
      () => {
        const slots = [
          {
            day: 2,
            time: "12:30",
            format: "reel" as const
          },
          {
            day: 2,
            time: "12:40",
            format: "story" as const
          }
        ];

        expect( riderBase(
          slots,
          slots[ 1 ]
        ) ).toBeNull();
      }
    );

    it(
      "keeps «follows Instagram» on a TikTok video slot only",
      () => {
        expect( readAccountRhythms( {
          tt: {
            slots: [
              {
                day: 2,
                time: "18:00",
                format: "video",
                follows: "instagram"
              },
              {
                day: 3,
                time: "18:00",
                format: "picture",
                follows: "instagram"
              }
            ]
          }
        } )?.tt.slots ).toEqual( [
          {
            day: 2,
            time: "18:00",
            format: "video",
            follows: "instagram"
          },
          {
            day: 3,
            time: "18:00",
            format: "picture"
          }
        ] );
      }
    );
  }
);

describe(
  "the slot's steer",
  () => {
    it(
      "carries the story five minutes later, and the detail as a square picture",
      () => {
        const steer = steerAt(
          conn,
          TUE_1230
        );

        expect( steer?.accounts ).toEqual( [
          "ig",
          "th"
        ] );
        expect( steer?.story ).toEqual( [
          "ig"
        ] );
        expect( steer?.storyAfter ).toEqual( {
          ig: 5
        } );
        expect( steer?.want.th ).toBe( "picture 1:1" );
      }
    );

    it(
      "says a line is words alone",
      () => {
        expect( steerAt(
          conn,
          TUE_1140
        ) ).toMatchObject( {
          accounts: [
            "th"
          ],
          text: [
            "th"
          ]
        } );
      }
    );

    it(
      "sends TikTok on a day Instagram posts a Reel, and not on its carousel day",
      () => {
        expect( steerAt(
          conn,
          TUE_1800
        )?.accounts ).toEqual( [
          "tt"
        ] );
        expect( steerAt(
          conn,
          FRI_1800
        ) ).toBeNull();
      }
    );
  }
);

describe(
  "the post",
  () => {
    const plan = ( at: string ) => planPost( {
      conn,
      draft: DEFAULT_DRAFT,
      when: {
        kind: "at",
        at
      },
      variants: spans,
      facts: {
        title: "Materials · Lava",
        sketch: "materials-v6-lava",
        description: "Plates on a melt.",
        tags: "#shader",
        engine: "p5.js",
        seconds: "12",
        link: "p5.steeve.website/sketches/p5/materials/materials-v6-lava"
      },
      planned: [],
      now: new Date( "2026-12-14T08:00:00.000Z" )
    } );

    it(
      "makes a line a route with no file, and renders nothing for it",
      () => {
        const line = plan( TUE_1140 );

        expect( line.routes ).toHaveLength( 1 );
        expect( line.routes[ 0 ] ).toMatchObject( {
          text: true,
          slot: {
            met: true
          }
        } );
        expect( routeWords( line.routes[ 0 ] ) ).toBe( "Line · words only" );
        expect( line.variants ).toEqual( [] );
      }
    );

    it(
      "picks the square for the detail and says the story comes five minutes later",
      () => {
        const noon = plan( TUE_1230 );
        const ig = noon.routes.find( ( r ) => r.channel.id === "ig" )!;
        const th = noon.routes.find( ( r ) => r.channel.id === "th" )!;

        expect( th.variant.id ).toBe( "square" );
        expect( ig ).toMatchObject( {
          story: true,
          storyAfter: 5
        } );
        expect( routeWords( ig ) ).toBe( "Reel + Story 5 min later · mp4" );
      }
    );

    it(
      "sends the line without uploading, and the story in its own request five minutes later",
      async() => {
        const seen: string[] = [];
        const bodies: { date: string;
          posts: { integration: { id: string };
            value: { image: unknown[] }[] }[] }[] = [];
        const client = new PostizClient(
          "https://p/api/public/v1",
          "KEY",
          async(
            url, init
          ) => {
            seen.push( url.replace(
              "https://p/api/public/v1",
              ""
            ) );
            if ( url.endsWith( "/upload" ) ) {
              return {
                ok: true,
                status: 200,
                text: async() => JSON.stringify( {
                  id: "m1",
                  path: "https://p/u/x"
                } )
              } as unknown as Response;
            }
            const body = JSON.parse( String( init?.body ) );

            bodies.push( body );

            return {
              ok: true,
              status: 200,
              text: async() => JSON.stringify( body.posts.map( (
                _: unknown, i: number
              ) => ( {
                postId: `p${ bodies.length }-${ i }`
              } ) ) )
            } as unknown as Response;
          }
        );
        const file = new File(
          [
            "x"
          ],
          "a.mp4",
          {
            type: "video/mp4"
          }
        );
        const line = plan( TUE_1140 );

        await sendRoutes( {
          client,
          routes: line.routes,
          files: new Map(),
          at: new Date( TUE_1140 )
        } );
        expect( seen ).toEqual( [
          "/posts"
        ] );
        expect( bodies[ 0 ].posts[ 0 ].value[ 0 ].image ).toEqual( [] );

        const noon = plan( TUE_1230 );
        const square = new File(
          [
            "y"
          ],
          "b.jpg",
          {
            type: "image/jpeg"
          }
        );

        await sendRoutes( {
          client,
          routes: noon.routes,
          files: new Map( [
            [
              "reel",
              [
                file
              ]
            ],
            [
              "square",
              [
                square
              ]
            ]
          ] ),
          at: new Date( TUE_1230 )
        } );
        expect( bodies.slice( 1 ).map( ( b ) => [
          b.date,
          b.posts.map( ( p ) => p.integration.id )
        ] ) ).toEqual( [
          [
            TUE_1230,
            [
              "ig",
              "th"
            ]
          ],
          [
            "2026-12-15T11:35:00.000Z",
            [
              "ig"
            ]
          ]
        ] );
      }
    );
  }
);
