/**
 * A `MIDIAccess` that behaves the way the Web MIDI spec says the real one does
 * where it matters here: a disconnected port leaves the maps, sending to one
 * throws, wiring a handler opens the port and that is itself a state change.
 */
export const DAW_PORT = "Launchkey Mini MK3 DAW Port";
export const MIDI_PORT = "Launchkey Mini MK3 MIDI Port";

type Message = { data: number[] };

export class FakeAccess {
  inputs = new Map<string, FakeInput>();
  outputs = new Map<string, FakeOutput>();
  onstatechange: ( () => void ) | null = null;

  plug(
    name: string, id = name
  ): { input: FakeInput;
    output: FakeOutput } {
    const input = new FakeInput(
      this,
      id,
      name
    );
    const output = new FakeOutput(
      this,
      `${ id }-out`,
      name
    );

    this.inputs.set(
      input.id,
      input
    );
    this.changed();
    this.outputs.set(
      output.id,
      output
    );
    this.changed();

    return {
      input,
      output
    };
  }

  unplug( {
    input, output
  }: { input: FakeInput;
    output: FakeOutput } ): void {
    input.state = "disconnected";
    this.inputs.delete( input.id );
    this.changed();
    output.state = "disconnected";
    this.outputs.delete( output.id );
    this.changed();
  }

  changed(): void {
    this.onstatechange?.();
  }
}

class FakePort {
  state = "connected";
  closed = false;

  constructor(
    protected access: FakeAccess, readonly id: string, readonly name: string
  ) {}

  close(): void {
    this.closed = true;
    this.access.changed();
  }
}

export class FakeInput extends FakePort {
  /** How many times a handler was assigned: a rewire must not do it again. */
  assigned = 0;
  private handler: ( ( message: Message ) => void ) | null = null;

  get onmidimessage() {
    return this.handler;
  }

  set onmidimessage( handler ) {
    this.handler = handler;

    if ( handler ) {
      this.assigned += 1;
      this.access.changed();
    }
  }

  emit( ...data: number[] ): void {
    this.handler?.( {
      data
    } );
  }
}

export class FakeOutput extends FakePort {
  sent: number[][] = [];

  send( bytes: number[] ): void {
    if ( this.state === "disconnected" ) {
      throw new Error( "InvalidStateError" );
    }

    this.sent.push( [
      ...bytes
    ] );
  }

  /** What was sent since the last call. */
  take(): number[][] {
    return this.sent.splice( 0 );
  }
}
