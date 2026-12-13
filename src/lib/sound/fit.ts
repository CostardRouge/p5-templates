/**
 * Laying a sound file under a loop — pure arithmetic on sample arrays, so it
 * is tested without an AudioContext and shared by the preview, the waveform
 * and the export.
 *
 * A sound longer than the loop plays a WINDOW of it, as long as the loop,
 * starting where the person dropped it on the waveform; a shorter one is
 * repeated until the loop is full. Both ends fade so the cut is never a
 * click, and the loop's seam on a network that replays the Reel is a breath,
 * not a jump.
 */

/** The fade at each end of the window, in seconds. */
export const SOUND_FADE_SECONDS = 0.3;

/** The latest start that still leaves a whole loop of sound after it. */
export function maxStart(
  soundSeconds: number, loopSeconds: number
): number {
  return Math.max(
    0,
    soundSeconds - loopSeconds
  );
}

/** A start the sound can actually honour: inside the file, never past `maxStart`, never negative. */
export function clampStart(
  start: number, soundSeconds: number, loopSeconds: number
): number {
  if ( !Number.isFinite( start ) ) {
    return 0;
  }

  return Math.min(
    Math.max(
      0,
      start
    ),
    maxStart(
      soundSeconds,
      loopSeconds
    )
  );
}

/** How many times a sound shorter than the loop is played to fill it (1 when it is long enough). */
export function repeatsFor(
  soundSeconds: number, loopSeconds: number
): number {
  if ( soundSeconds <= 0 ) {
    return 0;
  }

  return soundSeconds >= loopSeconds ? 1 : Math.ceil( loopSeconds / soundSeconds );
}

/**
 * The samples of one loop of sound: `seconds` long, read from `channels` at
 * `start`, repeated from the file's beginning when the file runs out, with a
 * linear fade of `fade` seconds at each end. Every channel of the result has
 * the same length; an empty source gives silence.
 */
export function fitWindow( {
  channels, sampleRate, start, seconds, fade = SOUND_FADE_SECONDS
}: {
  channels: readonly Float32Array[];
  sampleRate: number;
  start: number;
  seconds: number;
  fade?: number;
} ): Float32Array[] {
  const length = Math.max(
    0,
    Math.round( seconds * sampleRate )
  );
  const sourceLength = channels[ 0 ]?.length ?? 0;
  const from = Math.round( clampStart(
    start,
    sourceLength / sampleRate,
    seconds
  ) * sampleRate );
  const fadeLength = Math.min(
    Math.round( fade * sampleRate ),
    Math.floor( length / 2 )
  );

  return channels.map( ( source ) => {
    const out = new Float32Array( length );

    if ( !sourceLength ) {
      return out;
    }

    for ( let i = 0; i < length; i++ ) {
      const at = from + i;

      out[ i ] = source[ at < sourceLength ? at : ( at - sourceLength ) % sourceLength ];
    }

    for ( let i = 0; i < fadeLength; i++ ) {
      const gain = i / fadeLength;

      out[ i ] *= gain;
      out[ length - 1 - i ] *= gain;
    }

    return out;
  } );
}

/**
 * The waveform as `count` peaks in [0, 1] (the loudest absolute sample of
 * each slice, over every channel) — what the strip draws and what the
 * library keeps beside the file, so a list of sounds never decodes them all.
 */
export function peaksOf(
  channels: readonly Float32Array[], count: number
): number[] {
  const length = channels[ 0 ]?.length ?? 0;

  if ( !length || count <= 0 ) {
    return [];
  }

  const peaks: number[] = [];

  for ( let p = 0; p < count; p++ ) {
    const a = Math.floor( p * length / count );
    const b = Math.max(
      a + 1,
      Math.floor( ( p + 1 ) * length / count )
    );
    let peak = 0;

    for ( const channel of channels ) {
      for ( let i = a; i < b && i < length; i++ ) {
        const v = Math.abs( channel[ i ] );

        if ( v > peak ) {
          peak = v;
        }
      }
    }

    peaks.push( Math.round( Math.min(
      1,
      peak
    ) * 1000 ) / 1000 );
  }

  return peaks;
}

/** Seconds as the strip says them: `0:07.5`, `1:12.0`. */
export function clock( seconds: number ): string {
  const s = Math.max(
    0,
    seconds
  );
  const m = Math.floor( s / 60 );
  const rest = s - m * 60;

  return `${ m }:${ rest < 10 ? "0" : "" }${ rest.toFixed( 1 ) }`;
}
