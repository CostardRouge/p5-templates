/**
 * Tests for the known-controller map. Pure data plus two lookups, so it needs
 * neither the interaction handler nor Web MIDI — the same discipline as
 * `channelsAdapter`.
 *
 * Every number here was MEASURED on a Launchkey Mini MK3, not read off the
 * manual, which documents only the DAW-mode set and gets the factory one wrong.
 */
import {
  CONTROLLER_MAPS,
  controlForChannel,
  controllerMapFor,
  padNoteFor,
  padRun,
  portProfile,
  resolveControl
} from "../controllerMap.js";

const MIDI_PORT = "Launchkey Mini MK3 MIDI Port";
const DAW_PORT = "Launchkey Mini MK3 DAW Port";

describe(
  "controllerMapFor",
  () => {
    it(
      "matches a port name exactly",
      () => {
        expect( controllerMapFor( MIDI_PORT ) ).toBe( CONTROLLER_MAPS[ MIDI_PORT ] );
        expect( controllerMapFor( DAW_PORT ) ).toBe( CONTROLLER_MAPS[ DAW_PORT ] );
      }
    );

    it(
      "matches case-insensitively, since Web MIDI capitalisation is not stable",
      () => {
        expect( controllerMapFor( DAW_PORT.toUpperCase() ) ).toBe( CONTROLLER_MAPS[ DAW_PORT ] );
      }
    );

    it(
      "never matches a prefix: an unmeasured model must not inherit these numbers",
      () => {
        expect( controllerMapFor( "Launchkey" ) ).toBeNull();
        expect( controllerMapFor( "Launchkey Mini MK4 DAW Port" ) ).toBeNull();
      }
    );

    it(
      "treats an empty or absent name as no controller",
      () => {
        expect( controllerMapFor( "" ) ).toBeNull();
        expect( controllerMapFor( undefined ) ).toBeNull();
        expect( controllerMapFor( null ) ).toBeNull();
      }
    );
  }
);

describe(
  "resolveControl",
  () => {
    it(
      "gives the two ports DIFFERENT channels for the same physical knob",
      () => {
        // The whole reason the map is keyed on the port: one device, one knob,
        // two answers depending on which port is being listened to.
        expect( resolveControl(
          MIDI_PORT,
          "knob.1"
        ) ).toBe( "midi.cc29" );
        expect( resolveControl(
          DAW_PORT,
          "knob.1"
        ) ).toBe( "midi.cc21" );
      }
    );

    it(
      "maps the factory bank in panel order, gaps and all",
      () => {
        const measured = [
          29,
          79,
          80,
          104,
          109,
          108,
          113,
          112
        ];

        measured.forEach( (
          cc, index
        ) => {
          expect( resolveControl(
            MIDI_PORT,
            `knob.${ index + 1 }`
          ) ).toBe( `midi.cc${ cc }` );
        } );
      }
    );

    it(
      "maps the DAW bank to the contiguous 21-28 range",
      () => {
        for ( let i = 1; i <= 8; i++ ) {
          expect( resolveControl(
            DAW_PORT,
            `knob.${ i }`
          ) ).toBe( `midi.cc${ 20 + i }` );
        }
      }
    );

    it(
      "numbers the pads by PANEL position, so pad.1 is the same pad on both ports",
      () => {
        // Top-left pad: note 40 in the drum layout, note 96 in the session one.
        expect( resolveControl(
          MIDI_PORT,
          "pad.1"
        ) ).toBe( "midi.note40" );
        expect( resolveControl(
          DAW_PORT,
          "pad.1"
        ) ).toBe( "midi.note96" );
        // Bottom row starts at pad.9 — 112, not 104, which is a round pad the
        // Mini does not have.
        expect( resolveControl(
          DAW_PORT,
          "pad.9"
        ) ).toBe( "midi.note112" );
        expect( resolveControl(
          DAW_PORT,
          "pad.16"
        ) ).toBe( "midi.note119" );
        expect( resolveControl(
          DAW_PORT,
          "pad.17"
        ) ).toBeNull();
      }
    );

    it(
      "returns null for an unknown port, an unknown control, or a bad argument",
      () => {
        expect( resolveControl(
          "Some Other Controller",
          "knob.1"
        ) ).toBeNull();
        expect( resolveControl(
          DAW_PORT,
          "knob.9"
        ) ).toBeNull();
        expect( resolveControl(
          DAW_PORT,
          "axis.left-x"
        ) ).toBeNull();
        expect( resolveControl(
          DAW_PORT,
          undefined
        ) ).toBeNull();
      }
    );
  }
);

describe(
  "controlForChannel",
  () => {
    it(
      "walks back from a channel to the abstract control, per port",
      () => {
        // What lets a LEARNED binding be stored portably: the same knob is cc80 on
        // one port and cc23 on the other, and only "knob.3" is true on both.
        expect( controlForChannel(
          MIDI_PORT,
          "midi.cc80"
        ) ).toBe( "knob.3" );
        expect( controlForChannel(
          DAW_PORT,
          "midi.cc23"
        ) ).toBe( "knob.3" );
      }
    );

    it(
      "round-trips with resolveControl",
      () => {
        for ( let i = 1; i <= 8; i++ ) {
          const control = `knob.${ i }`;

          expect( controlForChannel(
            MIDI_PORT,
            resolveControl(
              MIDI_PORT,
              control
            )
          ) ).toBe( control );
        }
      }
    );

    it(
      "returns null when the channel is not on that port",
      () => {
        // cc80 is a MIDI-port number; the DAW port knows nothing about it.
        expect( controlForChannel(
          DAW_PORT,
          "midi.cc80"
        ) ).toBeNull();
        expect( controlForChannel(
          "Some Other Controller",
          "midi.cc80"
        ) ).toBeNull();
        expect( controlForChannel(
          MIDI_PORT,
          "audio.bass"
        ) ).toBeNull();
      }
    );
  }
);

describe(
  "padRun",
  () => {
    it(
      "names consecutive pads from the first, in reading order",
      () => {
        expect( padRun(
          "pad.7",
          3
        ) ).toEqual( [
          "pad.7",
          "pad.8",
          "pad.9"
        ] );
      }
    );

    it(
      "is empty for a control that is not a pad",
      () => {
        expect( padRun(
          "knob.1",
          8
        ) ).toEqual( [] );
        expect( padRun(
          "pad",
          8
        ) ).toEqual( [] );
        expect( padRun(
          undefined as any,
          8
        ) ).toEqual( [] );
      }
    );
  }
);

describe(
  "padNoteFor",
  () => {
    it(
      "gives the note a pad answers to, which is also the note that lights it",
      () => {
        // The DAW rows are not contiguous: 104 is a round pad the Mini MK3 does
        // not have, so the second row starts at 112.
        expect( [
          "pad.1",
          "pad.8",
          "pad.9",
          "pad.16"
        ].map( ( pad ) => padNoteFor(
          DAW_PORT,
          pad
        ) ) ).toEqual( [
          96,
          103,
          112,
          119
        ] );
        expect( padNoteFor(
          MIDI_PORT,
          "pad.1"
        ) ).toBe( 40 );
      }
    );

    it(
      "returns null off the grid, for a knob, or on an unknown port",
      () => {
        expect( padNoteFor(
          DAW_PORT,
          "pad.17"
        ) ).toBeNull();
        expect( padNoteFor(
          DAW_PORT,
          "knob.1"
        ) ).toBeNull();
        expect( padNoteFor(
          "Some Other Controller",
          "pad.1"
        ) ).toBeNull();
      }
    );
  }
);

describe(
  "portProfile",
  () => {
    it(
      "arms and lights the DAW port only, where both were measured",
      () => {
        expect( portProfile( DAW_PORT )?.arming ).toEqual( {
          on: [
            0x9f,
            0x0c,
            0x7f
          ],
          off: [
            0x9f,
            0x0c,
            0x00
          ]
        } );
        expect( portProfile( DAW_PORT )?.ledChannel ).toBe( 1 );
        expect( ( portProfile( MIDI_PORT ) as any )?.arming ).toBeUndefined();
        expect( ( portProfile( MIDI_PORT ) as any )?.ledChannel ).toBeUndefined();
        expect( portProfile( "Some Other Controller" ) ).toBeNull();
      }
    );
  }
);
