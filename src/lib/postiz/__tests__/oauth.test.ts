import type {
  PostizChannel
} from "../client";
import {
  connectionFrom, postizHomeOf, postizOffer, postizServer, safePath, signedIn
} from "../oauth";
import {
  DEFAULT_RHYTHM
} from "../rhythm";
import type {
  PostizConnection
} from "../store";

const channel = (
  id: string, identifier = "instagram-standalone"
): PostizChannel => ( {
  id,
  name: id,
  identifier,
  picture: null,
  disabled: false,
  handle: null
} );

const kept: PostizConnection = {
  apiBase: "https://postiz.example/api/public/v1",
  apiKey: "old-key",
  channels: [
    channel( "ig" ),
    channel( "gone" )
  ],
  defaultChannelIds: [
    "ig",
    "gone"
  ],
  collaborator: "friend",
  handles: {
    ig: "steeve.motion"
  },
  usual: {
    ig: "video 9:16"
  },
  rhythm: {
    ...DEFAULT_RHYTHM,
    perWeek: 5
  },
  phrases: [
    {
      id: "sig",
      name: "Signature",
      text: "— S."
    }
  ],
  dayStart: "2026-01-01",
  connectedAt: 1
};

describe(
  "signing in to a Postiz",
  () => {
    it(
      "finds the Postiz from its page or from its API's address",
      () => {
        expect( postizHomeOf( "https://postiz.example/" ) ).toBe( "https://postiz.example" );
        expect( postizHomeOf( " https://postiz.example/api/public/v1 " ) ).toBe( "https://postiz.example" );
        expect( postizHomeOf( "https://example.org/postiz/public/v1" ) ).toBe( "https://example.org/postiz" );
        expect( postizHomeOf( "http://localhost:5000" ) ).toBe( "http://localhost:5000" );
      }
    );

    it(
      "refuses an address it cannot read, or one in clear outside this machine",
      () => {
        expect( () => postizHomeOf( "postiz.example" ) ).toThrow( /https/ );
        expect( () => postizHomeOf( "http://postiz.example" ) ).toThrow( /https/ );
        // The setup shows this site's address to copy: pasted into the Postiz field, it is refused.
        expect( () => postizHomeOf(
          "https://p5.steeve.website/",
          "https://p5.steeve.website"
        ) ).toThrow( /Sketchbook’s own address/ );
        expect( postizHomeOf(
          "https://postiz.example",
          "https://p5.steeve.website"
        ) ).toBe( "https://postiz.example" );
      }
    );

    it(
      "names where Postiz registers, asks and answers — it publishes no discovery document",
      () => {
        expect( postizServer( "https://postiz.example" ) ).toEqual( {
          issuer: "https://postiz.example",
          registration_endpoint: "https://postiz.example/api/oauth/register",
          authorization_endpoint: "https://postiz.example/oauth/authorize",
          token_endpoint: "https://postiz.example/api/oauth/token"
        } );
      }
    );

    it(
      "returns only to a path of this site",
      () => {
        expect( safePath( "/sketches/p5/x?y=1" ) ).toBe( "/sketches/p5/x?y=1" );
        expect( safePath( "//elsewhere.example" ) ).toBe( "/" );
        expect( safePath( "https://elsewhere.example" ) ).toBe( "/" );
        expect( safePath( null ) ).toBe( "/" );
      }
    );

    it(
      "tells a sign-in token from a pasted key",
      () => {
        expect( signedIn( "pos_abc" ) ).toBe( true );
        expect( signedIn( "a1b2c3" ) ).toBe( false );
      }
    );
  }
);

describe(
  "keeping a connection",
  () => {
    it(
      "keeps what was chosen for the same Postiz, dropping accounts it no longer lists",
      () => {
        const next = connectionFrom(
          kept.apiBase,
          "pos_new",
          [
            channel( "ig" ),
            channel(
              "x1",
              "x"
            )
          ],
          kept,
          9
        );

        expect( next ).toMatchObject( {
          apiKey: "pos_new",
          defaultChannelIds: [
            "ig"
          ],
          collaborator: "friend",
          handles: kept.handles,
          usual: kept.usual,
          rhythm: kept.rhythm,
          phrases: kept.phrases,
          dayStart: "2026-01-01",
          connectedAt: 9
        } );
      }
    );

    it(
      "takes settings carried from another browser as chosen, though they hold no key",
      () => {
        const {
          apiKey: _drop, ...carried
        } = kept;
        const next = connectionFrom(
          kept.apiBase,
          "pos_new",
          [
            channel( "ig" )
          ],
          carried,
          9
        );

        expect( next.rhythm ).toEqual( kept.rhythm );
        expect( next.collaborator ).toBe( "friend" );
      }
    );

    it(
      "starts over with another Postiz, keeping only his own words",
      () => {
        const next = connectionFrom(
          "https://other.example/api/public/v1",
          "pos_new",
          [
            channel( "ig" )
          ],
          kept,
          9
        );

        expect( next ).toMatchObject( {
          defaultChannelIds: [
            "ig"
          ],
          collaborator: "",
          handles: {},
          usual: {},
          rhythm: DEFAULT_RHYTHM,
          phrases: kept.phrases,
          dayStart: "2026-01-01"
        } );
      }
    );
  }
);

describe(
  "a Postiz known from another device",
  () => {
    it(
      "is offered by its own address when none is open here",
      () => {
        expect( postizOffer(
          false,
          {
            apiBase: "https://postiz.example/api/public/v1"
          }
        ) ).toEqual( {
          home: "https://postiz.example",
          host: "postiz.example"
        } );
      }
    );

    it(
      "is not offered once a Postiz is open here, nor when nothing came",
      () => {
        expect( postizOffer(
          true,
          {
            apiBase: "https://postiz.example/api/public/v1"
          }
        ) ).toBeNull();
        expect( postizOffer(
          false,
          null
        ) ).toBeNull();
      }
    );

    it(
      "is not offered at an address a sign-in could not start from",
      () => {
        expect( postizOffer(
          false,
          {
            apiBase: "http://postiz.example/api/public/v1"
          }
        ) ).toBeNull();
      }
    );
  }
);
