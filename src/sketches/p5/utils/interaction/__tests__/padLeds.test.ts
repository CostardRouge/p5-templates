/** Pad LED messages: pure, so no Web MIDI and no handler. */
import {
  desiredPadLeds, padLedDiff, padLedsOff
} from "../padLeds.js";

const DAW_PORT = "Launchkey Mini MK3 DAW Port";

const wishes = ( ...colors: number[] ) => colors.map( (
  color, index
) => ( {
  control: `pad.${ index + 1 }`,
  color
} ) );

describe(
  "desiredPadLeds",
  () => {
    it(
      "resolves each wish to the pad's note, clamped to the palette",
      () => {
        expect( desiredPadLeds(
          [
            ...wishes(
              9,
              400
            ),
            {
              control: "knob.1",
              color: 9
            },
            {
              control: "pad.17",
              color: 9
            }
          ],
          DAW_PORT
        ) ).toEqual( {
          96: {
            status: 0x90,
            color: 9
          },
          97: {
            status: 0x90,
            color: 127
          }
        } );
      }
    );

    it(
      "lights nothing on a port whose LEDs were never measured",
      () => {
        expect( desiredPadLeds(
          wishes( 9 ),
          "Launchkey Mini MK3 MIDI Port"
        ) ).toEqual( {} );
        expect( desiredPadLeds(
          wishes( 9 ),
          "Some Other Controller"
        ) ).toEqual( {} );
        expect( desiredPadLeds(
          null as any,
          DAW_PORT
        ) ).toEqual( {} );
      }
    );
  }
);

describe(
  "padLedDiff",
  () => {
    it(
      "sends only what changed, and switches off a pad nobody asks for",
      () => {
        const first = padLedDiff(
          {},
          desiredPadLeds(
            wishes(
              9,
              1,
              1
            ),
            DAW_PORT
          )
        );

        expect( first.messages ).toHaveLength( 3 );

        const second = padLedDiff(
          first.next,
          desiredPadLeds(
            wishes(
              1,
              1
            ),
            DAW_PORT
          )
        );

        expect( second.messages ).toEqual( [
          [
            0x90,
            96,
            1
          ],
          [
            0x90,
            98,
            0
          ]
        ] );
        expect( padLedDiff(
          second.next,
          second.next
        ).messages ).toEqual( [] );
        expect( padLedsOff( second.next ) ).toEqual( [
          [
            0x90,
            96,
            0
          ],
          [
            0x90,
            97,
            0
          ]
        ] );
      }
    );
  }
);
