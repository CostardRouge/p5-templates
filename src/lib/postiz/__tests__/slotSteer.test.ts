/**
 * The slot decides the send (lab 10, iteration 2): a post on a send of a
 * rhythm set account by account goes to that send's accounts, each in the
 * format its slot asks for; his own gestures win; off the rhythm, or with
 * the old one-for-all rhythm, nothing changes.
 */

import {
  withAccounts
} from "../accountRhythm";
import {
  DEFAULT_PHRASES
} from "../pills";
import {
  planPost, type VariantSpan
} from "../plan";
import {
  DEFAULT_DRAFT
} from "../publishStore";
import {
  DEFAULT_RHYTHM
} from "../rhythm";
import {
  steerAt, wantedFormat
} from "../slotSteer";
import type {
  PostizConnection
} from "../store";
import type {
  ExportVariant
} from "../../export/variants";
import {
  VARIANT_PRESETS
} from "../../export/variants";
import {
  wantedVariants
} from "../../planner/usualVariants";
import {
  tickedAccounts
} from "../../planner/approval";

const channel = (
  id: string, identifier: string, name = id
) => ( {
  id,
  name,
  identifier,
  picture: null,
  disabled: false,
  handle: null
} );
// Friday 11 December 2026, 19:00 in Paris; Wednesday 9 December, 12:30.
const FRIDAY = "2026-12-11T18:00:00.000Z";
const WEDNESDAY = "2026-12-09T11:30:00.000Z";
const rhythm = withAccounts(
  DEFAULT_RHYTHM,
  {
    ig: {
      slots: [
        {
          day: 5,
          time: "19:00",
          format: "carousel"
        },
        {
          day: 2,
          time: "09:00",
          format: "reel"
        },
        {
          day: 2,
          time: "09:00",
          format: "story"
        }
      ]
    },
    ph: {
      slots: [
        {
          day: 3,
          time: "12:30",
          format: "carousel",
          from: "ask"
        }
      ]
    },
    x: {
      slots: [
        {
          day: 5,
          time: "19:00",
          format: "picture"
        }
      ]
    }
  }
);
const conn: PostizConnection = {
  apiBase: "https://p/api/public/v1",
  apiKey: "K",
  channels: [
    channel(
      "ig",
      "instagram",
      "Steeve Pommier"
    ),
    channel(
      "ph",
      "instagram-standalone",
      "Steeve taking photos"
    ),
    channel(
      "x",
      "x",
      "Steeve on X"
    ),
    channel(
      "th",
      "threads"
    )
  ],
  defaultChannelIds: [
    "ig",
    "x",
    "th"
  ],
  collaborator: "",
  handles: {},
  usual: {
    x: "picture 1:1"
  },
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
const reel: VariantSpan = {
  variant: variant( "reel" ),
  slideSpan: 1,
  size: {
    width: 1080,
    height: 1920
  }
};
const square: VariantSpan = {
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
};
const carousel: VariantSpan = {
  variant: variant(
    "carousel",
    {
      kind: "frames",
      frameCount: 6
    }
  ),
  slideSpan: 1,
  size: {
    width: 1080,
    height: 1350
  }
};
const facts = {
  title: "Sculpt · Letter relief",
  sketch: "sculpt-v2-letter-relief",
  description: "A sheet of tubes lifted by a letter.",
  tags: "#3d",
  engine: "p5.js",
  seconds: "12",
  link: "p5.steeve.website/sketches/p5/sculpt/sculpt-v2-letter-relief"
};
const plan = (
  at: string, variants: VariantSpan[], draft = DEFAULT_DRAFT
) => planPost( {
  conn,
  draft,
  when: {
    kind: "at",
    at
  },
  variants,
  facts,
  planned: [],
  now: new Date( "2026-12-07T12:00:00Z" )
} );

describe(
  "the slot decides the send",
  () => {
    it(
      "reads what each account of a send asks for",
      () => {
        expect( wantedFormat(
          "picture",
          "picture 1:1"
        ) ).toBe( "picture 1:1" );
        expect( wantedFormat(
          "picture",
          "video 9:16"
        ) ).toBe( "picture 4:5" );
        expect( wantedFormat(
          "carousel",
          undefined
        ) ).toBe( "pictures 4:5" );
        expect( steerAt(
          conn,
          FRIDAY
        ) ).toEqual( {
          accounts: [
            "ig",
            "x"
          ],
          want: {
            ig: "pictures 4:5",
            x: "picture 1:1"
          },
          format: {
            ig: "carousel",
            x: "picture"
          },
          kind: {
            ig: "carousel"
          },
          story: [],
          storyAfter: {},
          text: [],
          from: {
            ig: "loop"
          }
        } );
        expect( steerAt(
          conn,
          "2026-12-08T08:00:00.000Z"
        )?.story ).toEqual( [
          "ig"
        ] );
        // Off the rhythm, and with the old one-for-all rhythm, nothing steers.
        expect( steerAt(
          conn,
          "2026-12-11T19:00:00.000Z"
        ) ).toBeNull();
        expect( steerAt(
          {
            ...conn,
            rhythm: DEFAULT_RHYTHM
          },
          "2026-11-24T08:00:00.000Z"
        ) ).toBeNull();
      }
    );

    it(
      "sends to the slot's accounts in the slot's formats",
      () => {
        const p = plan(
          FRIDAY,
          [
            reel,
            square,
            carousel
          ]
        );

        expect( p.routes.map( ( r ) => [
          r.channel.id,
          r.variant.id,
          r.kind,
          r.source,
          r.slot?.met
        ] ) ).toEqual( [
          [
            "ig",
            "carousel",
            "carousel",
            "slot",
            true
          ],
          [
            "x",
            "square",
            null,
            "slot",
            true
          ]
        ] );
        expect( tickedAccounts(
          DEFAULT_DRAFT,
          conn,
          FRIDAY
        ) ).toEqual( [
          "ig",
          "x"
        ] );
      }
    );

    it(
      "says what is missing, and keeps his own gestures first",
      () => {
        const missing = plan(
          FRIDAY,
          [
            reel,
            square
          ]
        );

        expect( missing.routes[ 0 ].slot ).toEqual( {
          want: "pictures 4:5",
          met: false,
          ask: false
        } );
        const his = plan(
          FRIDAY,
          [
            reel,
            square,
            carousel
          ],
          {
            ...DEFAULT_DRAFT,
            channelIds: [
              "ig",
              "th"
            ],
            variantFor: {
              ig: "reel"
            }
          }
        );

        expect( his.routes.map( ( r ) => [
          r.channel.id,
          r.variant.id,
          r.source,
          r.slot ? r.slot.met : null
        ] ) ).toEqual( [
          [
            "ig",
            "reel",
            "picked",
            false
          ],
          [
            "th",
            "square",
            "first",
            null
          ]
        ] );
      }
    );

    it(
      "renders what a slot asks on the way: six frames for a carousel, nothing for an «ask me» one",
      () => {
        const friday = steerAt(
          conn,
          FRIDAY
        );

        expect( wantedVariants(
          conn.usual,
          [
            "ig",
            "x"
          ],
          [
            "video 9:16"
          ],
          VARIANT_PRESETS,
          friday
        ) ).toEqual( [
          {
            format: "pictures 4:5",
            preset: "post",
            patch: {
              kind: "frames",
              frameCount: 6,
              name: "Carousel 4:5"
            }
          },
          {
            format: "picture 1:1",
            preset: "still",
            patch: {
              size: {
                width: 1080,
                height: 1080
              },
              name: "Still 1:1"
            }
          }
        ] );
        expect( wantedVariants(
          conn.usual,
          [
            "ph"
          ],
          [],
          VARIANT_PRESETS,
          steerAt(
            conn,
            WEDNESDAY
          )
        ) ).toEqual( [] );
        expect( plan(
          WEDNESDAY,
          [
            reel
          ]
        ).routes[ 0 ].slot ).toEqual( {
          want: "pictures 4:5",
          met: false,
          ask: true
        } );
      }
    );
  }
);
