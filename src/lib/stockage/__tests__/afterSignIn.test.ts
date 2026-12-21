import {
  afterSignInStep
} from "../afterSignIn";

const pending = {
  apiBase: "https://postiz.example/api/public/v1"
};

describe(
  "what a Sésame sign-in does next",
  () => {
    it(
      "goes on to the Postiz another device connected, when none is open here",
      () => {
        expect( afterSignInStep( {
          connected: false,
          pending,
          wroteSettings: true
        } ) ).toEqual( {
          kind: "postiz",
          home: "https://postiz.example",
          host: "postiz.example"
        } );
      }
    );

    it(
      "never leaves for Postiz when one is already open here",
      () => {
        expect( afterSignInStep( {
          connected: true,
          pending,
          wroteSettings: false
        } ) ).toEqual( {
          kind: "stay"
        } );
      }
    );

    it(
      "loads the page afresh when settings arrived, and stays put otherwise",
      () => {
        expect( afterSignInStep( {
          connected: false,
          pending: null,
          wroteSettings: true
        } ) ).toEqual( {
          kind: "reload"
        } );
        expect( afterSignInStep( {
          connected: false,
          pending: null,
          wroteSettings: false
        } ) ).toEqual( {
          kind: "stay"
        } );
      }
    );
  }
);
