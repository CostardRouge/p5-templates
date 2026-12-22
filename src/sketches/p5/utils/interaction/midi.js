// ── The MIDI port owner ─────────────────────────────────────────────────────
// One Web MIDI access per page: which input is heard, the values it holds, and
// everything the page owes the hardware on the way out. Kept out of index.js so
// it carries no MediaPipe and runs under Jest against a fake `MIDIAccess`.
//
// Who may use the port is a CLAIM, renewed by the collector on every frame it
// runs (`claimMidi`), and judged once per sampled frame (`settleMidi`). That is
// what covers every way of losing interest without a hook for each: MIDI
// switched off in the form, a slide or a sketch that has none, a sketch layer
// removed. A page whose loop is paused neither claims nor settles, so a pause
// releases nothing.
//
// The page's own claim wins over a sketch LAYER's. They share one keyboard, and
// two claims naming different ports used to take turns every frame: arm,
// disarm, relight, sixty times a second.

import {
  getPadLeds
} from "@/lib/padLedBridge";
import {
  portProfile
} from "./controllerMap.js";
import {
  desiredPadLeds, padLedDiff, padLedsOff
} from "./padLeds.js";

const NOTE_OFF = 0x80;
const NOTE_ON = 0x90;
const CONTROL_CHANGE = 0xb0;

// Sampled frames a claim survives unrenewed. Long enough for a sketch that
// reads its pointers every other frame, short enough to read as "at once".
const CLAIM_FRAMES = 60;

// A note struck and released between two frames is still a press: its velocity
// is kept for the next sample. Not for longer than this — a pad hit while the
// sketch was paused must not go off when it resumes.
const TAP_MEMORY_MS = 500;

// ── Claims ──────────────────────────────────────────────────────────────────

let _frame = 0;
let _pageClaim = null;
let _layerClaim = null;

// ── The open access ─────────────────────────────────────────────────────────

let _opened = false;
// Bumped by every open and release: a permission prompt answered after the
// sketch that raised it is gone must not wire anything.
let _generation = 0;
let _access = null;
let _deviceId = "";
// The NAME of the one input listened to, which is what a controller map is
// keyed on. Empty while every input is heard: two ports of one keyboard do not
// agree on their numbers, so there is no single name to answer.
let _portName = "";
const _wired = new Map(); // port id → the input object carrying our handler
// The tab is hidden or going away: the hardware is given back until it returns.
let _asleep = false;

let _output = null;
let _arming = null;
let _ledSent = {}; // note → colour, as last sent
let _ledSeen = null; // the wish list that state was computed from

// ── Held values ─────────────────────────────────────────────────────────────

const _notes = new Map(); // note → { level, portId }, 0 once released
const _taps = new Map(); // note → { level, portId, at }, not sampled yet
const _controls = new Map(); // cc → 0..127
const _controlPorts = new Map(); // cc → port id
let _lastControl = -1;

function forgetValues() {
  _notes.clear();
  _taps.clear();
  _controls.clear();
  _controlPorts.clear();
  _lastControl = -1;
}

// A port that is gone takes what it held with it: it will never send the
// note-off, and an absent device publishes nothing rather than its last value.
function forgetPort( portId ) {
  for ( const held of [
    _notes,
    _taps
  ] ) {
    held.forEach( (
      entry, note
    ) => {
      if ( entry.portId === portId ) {
        held.delete( note );
      }
    } );
  }

  _controlPorts.forEach( (
    from, cc
  ) => {
    if ( from !== portId ) {
      return;
    }

    _controlPorts.delete( cc );
    _controls.delete( cc );

    if ( _lastControl === cc ) {
      _lastControl = -1;
    }
  } );
}

function onMessage(
  portId, message
) {
  const data = message.data;

  if ( !data || data.length < 3 ) {
    return;
  }

  const [
    status,
    number,
    value
  ] = data;
  const command = status & 0xf0;

  if ( command === NOTE_ON && value > 0 ) {
    // Re-inserted, so the map runs from the oldest press to the newest.
    _notes.delete( number );
    _notes.set(
      number,
      {
        level: value,
        portId
      }
    );
    _taps.set(
      number,
      {
        level: value,
        portId,
        at: performance.now()
      }
    );
  } else if ( command === NOTE_ON || command === NOTE_OFF ) {
    _notes.set(
      number,
      {
        level: 0,
        portId
      }
    );
  } else if ( command === CONTROL_CHANGE ) {
    // A knob is HELD: there is no "off", so it stays until its port goes.
    _controls.set(
      number,
      value
    );
    _controlPorts.set(
      number,
      portId
    );
    _lastControl = number;
  }
}

// ── Output: arming and pad LEDs ─────────────────────────────────────────────

function send( bytes ) {
  try {
    _output?.send( bytes );
  } catch {
    // The port vanished between its state change and this send.
  }
}

// Undo everything the output was told: lit pads off, then the port disarmed. A
// keyboard left in DAW mode by a closed tab stays there until a power cycle.
function releaseOutput() {
  if ( _output ) {
    padLedsOff( _ledSent ).forEach( send );

    if ( _arming ) {
      send( _arming.off );
    }
  }

  _output = null;
  _arming = null;
  _ledSent = {};
  _ledSeen = null;
}

function adoptOutput( output ) {
  if ( output === _output ) {
    return;
  }

  releaseOutput();
  _output = output;

  if ( output ) {
    _arming = portProfile( _portName )?.arming ?? null;

    if ( _arming ) {
      send( _arming.on );
    }
  }
}

function flushPadLeds() {
  const wishes = getPadLeds();

  // The bridge hands back the same array until an editor changes its mind, so
  // an ordinary frame stops here.
  if ( !_output || wishes === _ledSeen ) {
    return;
  }

  _ledSeen = wishes;

  const {
    messages, next
  } = padLedDiff(
    _ledSent,
    desiredPadLeds(
      wishes,
      _portName
    )
  );

  messages.forEach( send );
  _ledSent = next;
}

// ── Wiring ──────────────────────────────────────────────────────────────────

function connected( ports ) {
  return Array.from( ports.values() ).filter( ( port ) => port.state !== "disconnected" );
}

// A controller names its input and its output alike ("… DAW Port" in, "… DAW
// Port" out). Two identical keyboards share that name too, so the n-th input of
// a name is paired with the n-th output of it.
function outputFor( input ) {
  const sameName = ( port ) => port.name === input.name;
  const rank = connected( _access.inputs ).filter( sameName )
    .indexOf( input );

  return connected( _access.outputs ).filter( sameName )[ rank ] ?? null;
}

// Bring handlers and output in line with the ports that are there. Runs on
// every `statechange`, and wiring a port is itself a state change, so it only
// ever touches what differs.
function wire() {
  if ( !_access ) {
    return;
  }

  const inputs = connected( _access.inputs )
    .filter( ( input ) => !_deviceId || input.id === _deviceId );

  _wired.forEach( (
    input, id
  ) => {
    if ( !inputs.includes( input ) ) {
      input.onmidimessage = null;
      _wired.delete( id );
      forgetPort( id );
    }
  } );

  for ( const input of inputs ) {
    if ( !_wired.has( input.id ) ) {
      _wired.set(
        input.id,
        input
      );
      input.onmidimessage = ( message ) => onMessage(
        input.id,
        message
      );
    }
  }

  const picked = _deviceId ? inputs[ 0 ] : null;

  _portName = picked?.name || "";
  adoptOutput( picked && !_asleep ? outputFor( picked ) : null );
}

// The tab is hidden, frozen or closing. No frame will run to notice a release,
// and a disarmed port does not even send it, so held notes are let go here.
// Knobs keep their position: nothing moved them.
function sleep() {
  _asleep = true;
  _taps.clear();
  _notes.forEach( ( entry ) => {
    entry.level = 0;
  } );
  releaseOutput();
}

function wake() {
  // A page restored in a background tab is shown without being seen.
  _asleep = document.hidden;
  wire();
}

function onVisibilityChange() {
  if ( document.hidden ) {
    sleep();
  } else {
    wake();
  }
}

function watchTab( method ) {
  window[ method ](
    "pagehide",
    sleep
  );
  window[ method ](
    "pageshow",
    wake
  );
  document[ method ](
    "visibilitychange",
    onVisibilityChange
  );
}

async function open( deviceId ) {
  const generation = ++_generation;

  // Set before the prompt and kept after a refusal, so a refused permission is
  // asked once, not once a frame. Switching MIDI off and on asks again.
  _opened = true;
  _deviceId = deviceId;

  if ( typeof navigator === "undefined" || typeof navigator.requestMIDIAccess !== "function" ) {
    return;
  }

  let access;

  try {
    access = await navigator.requestMIDIAccess();
  } catch {
    return;
  }

  if ( generation !== _generation ) {
    return;
  }

  _access = access;
  _asleep = document.hidden;
  access.onstatechange = wire;
  watchTab( "addEventListener" );
  wire();
}

// ── Claims ──────────────────────────────────────────────────────────────────

function isFresh( claim ) {
  return claim !== null && _frame - claim.frame <= CLAIM_FRAMES;
}

function applyClaim() {
  const claim = isFresh( _pageClaim ) ? _pageClaim : _layerClaim;

  if ( !isFresh( claim ) ) {
    releaseMidi();
  } else if ( !_opened ) {
    open( claim.deviceId );
  } else if ( claim.deviceId !== _deviceId ) {
    // Another input: what the previous one held is stale either way.
    _deviceId = claim.deviceId;
    forgetValues();
    wire();
  }
}

/**
 * Say that a sketch wants MIDI this frame. Opens the port on the first claim,
 * follows the picked device afterwards.
 *
 * @param {{ deviceId?: string }} midi - the `interaction.midi` options block
 * @param {object | null} [layer] - the surface of the sketch layer asking, or
 *   null for the page's own sketch
 */
export function claimMidi(
  midi, layer = null
) {
  const claim = {
    deviceId: midi?.deviceId || "",
    frame: _frame,
    layer
  };

  if ( !layer ) {
    _pageClaim = claim;
  } else if ( !isFresh( _layerClaim ) || _layerClaim.layer === layer ) {
    _layerClaim = claim;
  }

  applyClaim();
}

/** Once per sampled frame: let go of a port nobody claims, refresh the pads. */
export function settleMidi() {
  _frame += 1;
  applyClaim();
  flushPadLeds();
}

/**
 * Give everything back: pads off, port disarmed and closed, handlers and
 * listeners removed, held values forgotten.
 */
export function releaseMidi() {
  _pageClaim = null;
  _layerClaim = null;

  if ( !_opened ) {
    return;
  }

  _generation += 1;
  _opened = false;

  if ( _access ) {
    const output = _output;

    _access.onstatechange = null;
    watchTab( "removeEventListener" );
    releaseOutput();
    // Closing sends what was just queued first (Web MIDI, MIDIPort.close).
    output?.close?.();
    _wired.forEach( ( input ) => {
      input.onmidimessage = null;
      input.close?.();
    } );
  }

  _access = null;
  _wired.clear();
  _deviceId = "";
  _portName = "";
  forgetValues();
}

/** Forget what is held without giving up the port: a fresh sketch starts clean. */
export function forgetHeldMidi() {
  forgetValues();
}

// ── Reads ───────────────────────────────────────────────────────────────────

/**
 * The notes down right now, oldest press first.
 *
 * @returns {Array<[ number, number ]>} [ noteNumber, velocity 1–127 ]
 */
export function heldMidiNotes() {
  const held = [];

  _notes.forEach( (
    {
      level
    }, note
  ) => {
    if ( level > 0 ) {
      held.push( [
        note,
        level
      ] );
    }
  } );

  return held;
}

/**
 * The level of every note received: velocity while the pad is held, 0 after
 * release — the falling edge a trigger re-arms on. A note never sent has no
 * entry, which keeps a binding on it a no-op. Backs the `midi.note<n>` channels.
 *
 * Read it ONCE per frame: a pad struck and released since the last read answers
 * its velocity this time and 0 the next, so a fast tap is still a press.
 *
 * @returns {Map<number, number>} noteNumber → level (0–127)
 */
export function sampleMidiNoteLevels() {
  const levels = new Map();
  const oldest = performance.now() - TAP_MEMORY_MS;

  _notes.forEach( (
    {
      level
    }, note
  ) => {
    const tap = _taps.get( note );

    levels.set(
      note,
      level === 0 && tap && tap.at >= oldest ? tap.level : level
    );
  } );
  _taps.clear();

  return levels;
}

/**
 * Held control-change state: only the CC numbers actually received, with the
 * raw value last sent. An untouched knob has no entry, which is what keeps a
 * binding on it a no-op. Backs the `midi.cc<n>` channels.
 *
 * @returns {Map<number, number>} ccNumber → value (0–127)
 */
export function getMidiControls() {
  return _controls;
}

/** The CC number that moved last, or -1. Backs the `midi.ccLast` channel. */
export function getMidiLastControl() {
  return _lastControl;
}

/**
 * The name of the one MIDI input listened to, or "" when none is picked or the
 * picked one is not there. Callers read "" as "no known controller".
 */
export function getMidiDeviceName() {
  return _portName;
}
