// ── Pad LED messages, pure ──────────────────────────────────────────────────
// Turning the editor's wish list ("pad.3 orange, pad.4 dim") into the note-on
// messages a controller wants, and only the ones that CHANGED since the last
// flush. Pure so it is tested without Web MIDI; midi.js owns the output port
// and sends what this returns.
//
// A pad LED is addressed by the same note the pad sends, with the palette index
// as velocity, on the channel its port profile names.

import {
  padNoteFor, portProfile
} from "./controllerMap.js";

const NOTE_ON = 0x90;

function paletteIndex( color ) {
  return Number.isFinite( color )
    ? Math.max(
      0,
      Math.min(
        127,
        Math.round( color )
      )
    )
    : 0;
}

// `[{ control, color }]` on a port → `{ [note]: { status, color } }`. A control
// the port does not carry, or a port whose LEDs were never measured, lights
// nothing: a wish the hardware cannot show is not an error.
export function desiredPadLeds(
  entries, portName
) {
  const desired = {};
  const channel = portProfile( portName )?.ledChannel;

  if ( !channel || !Array.isArray( entries ) ) {
    return desired;
  }

  for ( const entry of entries ) {
    const note = padNoteFor(
      portName,
      entry?.control
    );

    if ( note !== null ) {
      desired[ note ] = {
        status: NOTE_ON | ( channel - 1 ),
        color: paletteIndex( entry.color )
      };
    }
  }

  return desired;
}

// What to send to move the pads from `previous` to `desired`, and the state to
// remember for next time. A pad that left the wish list is switched off.
export function padLedDiff(
  previous, desired
) {
  const messages = [];

  for ( const [
    note,
    {
      status, color
    }
  ] of Object.entries( desired ) ) {
    if ( previous[ note ]?.color !== color ) {
      messages.push( [
        status,
        Number( note ),
        color
      ] );
    }
  }

  for ( const [
    note,
    {
      status
    }
  ] of Object.entries( previous ) ) {
    if ( !( note in desired ) ) {
      messages.push( [
        status,
        Number( note ),
        0
      ] );
    }
  }

  return {
    messages,
    next: desired
  };
}

// Every "off" for the pads currently lit: what a teardown sends before it
// disarms, so the keyboard is not left glowing.
export function padLedsOff( previous ) {
  return padLedDiff(
    previous,
    {}
  ).messages;
}
