/**
 * A post's sound choice turned into what the export runner takes: nothing
 * (the sketch's own), `"none"`, or a soundtrack that lays the chosen window
 * of one of «Your sounds» under the clip, at the clip's exact length.
 */

import type {
  RecordingSoundtrack
} from "@/engines/recording";
import type {
  PostSound
} from "@/lib/postiz/publishStore";
import {
  fitWindow
} from "./fit";
import {
  SOUND_SAMPLE_RATE, channelsOf, loadSound
} from "./library";

/** One loop of `buffer` from `start`, as a 48 kHz AudioBuffer of at most two channels. */
export function soundtrackOfBuffer(
  buffer: AudioBuffer, start: number
): RecordingSoundtrack {
  const channels = channelsOf( buffer ).slice(
    0,
    2
  );

  return {
    numberOfChannels: channels.length,
    render: async( duration ) => {
      const samples = fitWindow( {
        channels,
        sampleRate: buffer.sampleRate,
        start,
        seconds: duration
      } );
      const out = new AudioBuffer( {
        length: Math.max(
          1,
          samples[ 0 ]?.length ?? 1
        ),
        numberOfChannels: channels.length,
        sampleRate: buffer.sampleRate || SOUND_SAMPLE_RATE
      } );

      samples.forEach( (
        data, i
      ) => out.copyToChannel(
        data as Float32Array<ArrayBuffer>,
        i
      ) );

      return out;
    }
  };
}

/**
 * What a run renders under its videos for this choice. A file that cannot be
 * loaded fails the run with its reason — a post never goes out silently
 * without the sound he chose.
 */
export async function soundtrackFor( sound: PostSound | null | undefined ): Promise<RecordingSoundtrack | "none" | undefined> {
  if ( !sound ) {
    return undefined;
  }

  if ( sound.source === "none" ) {
    return "none";
  }

  try {
    return soundtrackOfBuffer(
      await loadSound( sound.id ),
      sound.start
    );
  } catch( error ) {
    throw new Error( `The sound «${ sound.name || "chosen" }» could not be loaded: ${ error instanceof Error ? error.message : String( error ) }` );
  }
}
