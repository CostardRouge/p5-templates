import {
  SESAME_CLIENT_ID
} from "../config";
import {
  endSessionUrl, readSession, safeReturn, signOutLanding
} from "../session";

describe(
  "the Sésame session",
  () => {
    it(
      "reads a stored session back, and refuses what is not one",
      () => {
        expect( readSession( {
          sub: "s",
          accessToken: "t",
          expiresAt: 1
        } ) ).toMatchObject( {
          sub: "s",
          refreshToken: null,
          name: null
        } );
        expect( readSession( {
          sub: "",
          accessToken: "t",
          expiresAt: 1
        } ) ).toBeNull();
        expect( readSession( "nope" ) ).toBeNull();
      }
    );

    it(
      "returns only to a path of this site",
      () => {
        expect( safeReturn( "/gallery?view=week" ) ).toBe( "/gallery?view=week" );
        expect( safeReturn( "//elsewhere.example/x" ) ).toBe( "/" );
        expect( safeReturn( "https://elsewhere.example" ) ).toBe( "/" );
        expect( safeReturn( undefined ) ).toBe( "/" );
      }
    );

    it(
      "sends the sign-out to Sésame with the app, the way back and its state",
      () => {
        const url = new URL( endSessionUrl(
          "https://auth.example/session/end",
          "https://p5.example/auth/sesame",
          "signout.x"
        ) );

        expect( url.origin + url.pathname ).toBe( "https://auth.example/session/end" );
        expect( url.searchParams.get( "client_id" ) ).toBe( SESAME_CLIENT_ID );
        expect( url.searchParams.get( "post_logout_redirect_uri" ) ).toBe( "https://p5.example/auth/sesame" );
        expect( url.searchParams.get( "state" ) ).toBe( "signout.x" );
      }
    );

    it(
      "lands back where the sign-out started, only when the load is its return",
      () => {
        const leaving = JSON.stringify( {
          state: "signout.x",
          returnTo: "/gallery"
        } );

        expect( signOutLanding(
          "?state=signout.x",
          leaving
        ) ).toBe( "/gallery" );
        expect( signOutLanding(
          "",
          leaving
        ) ).toBe( "/gallery" );
        expect( signOutLanding(
          "?state=other",
          leaving
        ) ).toBeNull();
        expect( signOutLanding(
          "?code=c&state=signout.x",
          leaving
        ) ).toBeNull();
        expect( signOutLanding(
          "?state=signout.x",
          null
        ) ).toBeNull();
        expect( signOutLanding(
          "",
          "not json"
        ) ).toBeNull();
        expect( signOutLanding(
          "",
          JSON.stringify( {
            state: "s",
            returnTo: "https://elsewhere.example"
          } )
        ) ).toBe( "/" );
      }
    );
  }
);
