/**
 * @jest-environment jsdom
 */

/** The life of a MIDI port, against a fake `MIDIAccess`. */
import {
  publishPadLeds, resetPadLeds
} from "@/lib/padLedBridge";
import {
  DAW_PORT, FakeAccess, MIDI_PORT
} from "./helpers/fakeMidi";
import {
  claimMidi, getMidiControls, getMidiDeviceName, getMidiLastControl, heldMidiNotes, releaseMidi,
  sampleMidiNoteLevels, settleMidi
} from "../midi.js";

const ARM = [
  0x9f,
  0x0c,
  0x7f
];
const DISARM = [
  0x9f,
  0x0c,
  0x00
];
const led = (
  note: number, color: number
) => [
  0x90,
  note,
  color
];

const flush = async() => {
  await Promise.resolve();
  await Promise.resolve();
};

let access: FakeAccess;
let request: jest.Mock;
let hidden = false;

const frame = (
  deviceId?: string, layer?: object
) => {
  if ( deviceId !== undefined ) {
    claimMidi(
      {
        deviceId
      },
      layer ?? null
    );
  }

  settleMidi();
};

const show = ( visible: boolean ) => {
  hidden = !visible;
  document.dispatchEvent( new Event( "visibilitychange" ) );
};

beforeEach( () => {
  hidden = false;
  access = new FakeAccess();
  request = jest.fn( async() => access );
  Object.defineProperty(
    navigator,
    "requestMIDIAccess",
    {
      configurable: true,
      value: request
    }
  );
  Object.defineProperty(
    document,
    "hidden",
    {
      configurable: true,
      get: () => hidden
    }
  );
} );

afterEach( () => {
  releaseMidi();
  resetPadLeds();
} );

describe(
  "opening",
  () => {
    it(
      "arms the picked port once, however many state changes wiring causes",
      async() => {
        const {
          input, output
        } = access.plug( DAW_PORT );

        frame( DAW_PORT );
        await flush();
        frame( DAW_PORT );
        access.changed();

        expect( request ).toHaveBeenCalledTimes( 1 );
        expect( getMidiDeviceName() ).toBe( DAW_PORT );
        expect( output.take() ).toEqual( [
          ARM
        ] );
        expect( input.assigned ).toBe( 1 );
      }
    );

    it(
      "asks once when permission is refused, and publishes nothing",
      async() => {
        request.mockRejectedValue( new Error( "SecurityError" ) );
        frame( DAW_PORT );
        await flush();
        frame( DAW_PORT );
        frame( DAW_PORT );

        expect( request ).toHaveBeenCalledTimes( 1 );
        expect( sampleMidiNoteLevels().size ).toBe( 0 );
        expect( getMidiControls().size ).toBe( 0 );
        expect( getMidiDeviceName() ).toBe( "" );
      }
    );

    it(
      "wires nothing when the prompt is answered after the sketch is gone",
      async() => {
        const {
          input, output
        } = access.plug( DAW_PORT );

        frame( DAW_PORT );
        releaseMidi();
        await flush();

        expect( input.onmidimessage ).toBeNull();
        expect( output.take() ).toEqual( [] );
        expect( access.onstatechange ).toBeNull();
      }
    );

    it(
      "hears every port but names none when none is picked",
      async() => {
        const daw = access.plug( DAW_PORT );
        const midi = access.plug( MIDI_PORT );

        frame( "" );
        await flush();
        daw.input.emit(
          0x90,
          96,
          100
        );
        midi.input.emit(
          0x99,
          40,
          90
        );

        expect( getMidiDeviceName() ).toBe( "" );
        expect( daw.output.take() ).toEqual( [] );
        expect( heldMidiNotes() ).toEqual( [
          [
            96,
            100
          ],
          [
            40,
            90
          ]
        ] );
      }
    );

    it(
      "pairs each of two identical keyboards with its own output",
      async() => {
        const first = access.plug(
          DAW_PORT,
          "a"
        );
        const second = access.plug(
          DAW_PORT,
          "b"
        );

        frame( "b" );
        await flush();

        expect( first.output.take() ).toEqual( [] );
        expect( second.output.take() ).toEqual( [
          ARM
        ] );
      }
    );
  }
);

describe(
  "held values",
  () => {
    it(
      "keeps a tap struck and released between two frames as one press",
      async() => {
        const {
          input
        } = access.plug( DAW_PORT );

        frame( DAW_PORT );
        await flush();
        input.emit(
          0x90,
          96,
          100
        );
        input.emit(
          0x80,
          96,
          0
        );

        expect( sampleMidiNoteLevels().get( 96 ) ).toBe( 100 );
        expect( sampleMidiNoteLevels().get( 96 ) ).toBe( 0 );
        expect( heldMidiNotes() ).toEqual( [] );
      }
    );

    it(
      "forgets a tap made too long before the next frame",
      async() => {
        const {
          input
        } = access.plug( DAW_PORT );

        frame( DAW_PORT );
        await flush();

        const now = jest.spyOn(
          performance,
          "now"
        );

        now.mockReturnValue( 1000 );
        input.emit(
          0x90,
          96,
          100
        );
        input.emit(
          0x90,
          96,
          0
        );
        now.mockReturnValue( 5000 );

        expect( sampleMidiNoteLevels().get( 96 ) ).toBe( 0 );
        now.mockRestore();
      }
    );

    it(
      "drops what an unplugged port held, and only that",
      async() => {
        const daw = access.plug( DAW_PORT );
        const midi = access.plug( MIDI_PORT );

        frame( "" );
        await flush();
        daw.input.emit(
          0x90,
          96,
          100
        );
        daw.input.emit(
          0xbf,
          21,
          64
        );
        midi.input.emit(
          0xb0,
          29,
          30
        );
        daw.input.emit(
          0xbf,
          22,
          64
        );
        access.unplug( daw );

        expect( sampleMidiNoteLevels().size ).toBe( 0 );
        expect( [
          ...getMidiControls()
        ] ).toEqual( [
          [
            29,
            30
          ]
        ] );
        expect( getMidiLastControl() ).toBe( -1 );
      }
    );
  }
);

describe(
  "letting go",
  () => {
    const lit = async() => {
      const port = access.plug( DAW_PORT );

      publishPadLeds(
        "test",
        [
          {
            control: "pad.1",
            color: 9
          },
          {
            control: "pad.2",
            color: 1
          }
        ]
      );
      frame( DAW_PORT );
      await flush();
      frame( DAW_PORT );

      return port;
    };

    it(
      "lights the pads once and stays quiet while nothing changes",
      async() => {
        const {
          output
        } = await lit();

        expect( output.take() ).toEqual( [
          ARM,
          led(
            96,
            9
          ),
          led(
            97,
            1
          )
        ] );

        for ( let i = 0; i < 200; i++ ) {
          frame( DAW_PORT );
        }

        expect( output.take() ).toEqual( [] );
      }
    );

    it(
      "switches everything off, disarms and closes on release",
      async() => {
        const {
          input, output
        } = await lit();

        output.take();
        releaseMidi();

        expect( output.take() ).toEqual( [
          led(
            96,
            0
          ),
          led(
            97,
            0
          ),
          DISARM
        ] );
        expect( input.onmidimessage ).toBeNull();
        expect( input.closed && output.closed ).toBe( true );
        expect( access.onstatechange ).toBeNull();

        // No listener is left behind to talk to the closed port.
        window.dispatchEvent( new Event( "pagehide" ) );
        show( false );
        show( true );
        expect( output.take() ).toEqual( [] );
      }
    );

    it(
      "releases a port no sketch claims any more, and opens it again on demand",
      async() => {
        const {
          output
        } = await lit();

        output.take();

        for ( let i = 0; i < 59; i++ ) {
          frame();
        }

        expect( output.take() ).toEqual( [] );
        frame();
        frame();
        expect( output.take() ).toContainEqual( DISARM );

        frame( DAW_PORT );
        await flush();
        expect( request ).toHaveBeenCalledTimes( 2 );
        expect( output.take() ).toEqual( [
          ARM
        ] );
      }
    );

    it(
      "gives the keyboard back while the tab is hidden, and takes it again",
      async() => {
        const {
          input, output
        } = await lit();

        input.emit(
          0x90,
          96,
          100
        );
        input.emit(
          0xbf,
          21,
          64
        );
        output.take();
        show( false );

        expect( output.take().at( -1 ) ).toEqual( DISARM );
        // A pad held across the switch is let go; a knob did not move.
        expect( sampleMidiNoteLevels().get( 96 ) ).toBe( 0 );
        expect( getMidiControls().get( 21 ) ).toBe( 64 );

        // A state change while hidden must not arm it again.
        access.changed();
        frame( DAW_PORT );
        expect( output.take() ).toEqual( [] );

        show( true );
        frame( DAW_PORT );
        expect( output.take() ).toEqual( [
          ARM,
          led(
            96,
            9
          ),
          led(
            97,
            1
          )
        ] );
      }
    );

    it(
      "survives an unplug and lights the pads again on a replug",
      async() => {
        const port = await lit();

        port.input.emit(
          0x90,
          96,
          100
        );
        expect( () => access.unplug( port ) ).not.toThrow();
        expect( getMidiDeviceName() ).toBe( "" );
        frame( DAW_PORT );

        const back = access.plug( DAW_PORT );

        frame( DAW_PORT );
        expect( getMidiDeviceName() ).toBe( DAW_PORT );
        expect( back.output.take() ).toEqual( [
          ARM,
          led(
            96,
            9
          ),
          led(
            97,
            1
          )
        ] );
        expect( sampleMidiNoteLevels().size ).toBe( 0 );
      }
    );

    it(
      "leaves the old port clean when another is picked",
      async() => {
        const daw = await lit();
        const midi = access.plug( MIDI_PORT );

        daw.input.emit(
          0xbf,
          21,
          64
        );
        daw.output.take();
        frame( MIDI_PORT );

        expect( daw.output.take().at( -1 ) ).toEqual( DISARM );
        expect( daw.input.onmidimessage ).toBeNull();
        expect( getMidiControls().size ).toBe( 0 );
        expect( getMidiDeviceName() ).toBe( MIDI_PORT );
        // Its LEDs were never measured, so it is told nothing.
        expect( midi.output.take() ).toEqual( [] );
      }
    );
  }
);

describe(
  "a page and its sketch layers",
  () => {
    it(
      "keeps the page's port when a layer names another, frame after frame",
      async() => {
        const daw = access.plug( DAW_PORT );

        access.plug( MIDI_PORT );

        const layer = {};

        frame( DAW_PORT );
        await flush();

        for ( let i = 0; i < 100; i++ ) {
          frame( DAW_PORT );
          claimMidi(
            {
              deviceId: MIDI_PORT
            },
            layer
          );
        }

        expect( daw.output.take() ).toEqual( [
          ARM
        ] );
        expect( getMidiDeviceName() ).toBe( DAW_PORT );
      }
    );

    it(
      "lets the first of two layers decide when the page wants no MIDI",
      async() => {
        const daw = access.plug( DAW_PORT );

        access.plug( MIDI_PORT );

        const first = {};
        const second = {};

        claimMidi(
          {
            deviceId: DAW_PORT
          },
          first
        );
        await flush();

        for ( let i = 0; i < 100; i++ ) {
          claimMidi(
            {
              deviceId: MIDI_PORT
            },
            second
          );
          frame(
            DAW_PORT,
            first
          );
        }

        expect( daw.output.take() ).toEqual( [
          ARM
        ] );
      }
    );
  }
);
