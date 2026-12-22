"use client";

import React, {
  useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore
} from "react";
import clsx from "clsx";
import {
  Pause, Play, Plus, X
} from "lucide-react";
import {
  HIDDEN_FILE_INPUT_CLASS
} from "@/components/hiddenFileInput";
import {
  getAnimationBridge
} from "@/lib/animationBridge";
import type {
  PostRoute
} from "@/lib/postiz/plan";
import type {
  PostSound
} from "@/lib/postiz/publishStore";
import {
  SOUND_FADE_SECONDS, clampStart, clock, fitWindow, maxStart, repeatsFor
} from "@/lib/sound/fit";
import {
  channelsOf, dismissPending, importSounds, loadSound, removeSound, soundsSnapshot, statusOf, subscribeSounds,
  type SoundMeta, type SoundState
} from "@/lib/sound/library";

const LEGEND = "font-mono text-[10px] uppercase tracking-[0.14em] text-label";
/** Arrow keys on the waveform move the window by this many seconds (ten times with Shift). */
const KEY_STEP = 0.5;

type Source = "sketch" | "mine" | "none";

function sourceOf( sound: PostSound | null ): Source {
  return !sound ? "sketch" : sound.source === "none" ? "none" : "mine";
}

/** A row's state in words — never a silent row (Atelier's picker had none). */
function StateText( {
  status
}: { status: SoundState } ) {
  switch ( status.state ) {
    case "waiting":
      return <span className="text-label">waiting</span>;
    case "loading":
      return <span className="text-foreground">{status.progress === null ? "reading…" : `reading ${ Math.round( status.progress * 100 ) }%`}</span>;
    case "decoding":
      return <span className="text-foreground">decoding…</span>;
    case "ready":
      return <span className="text-label">ready</span>;
    case "failed":
      return <span className="text-foreground underline decoration-dotted" title={ status.reason }>failed · {status.reason}</span>;
  }
}

function Meter( {
  status
}: { status: SoundState } ) {
  if ( status.state !== "loading" && status.state !== "decoding" ) {
    return null;
  }

  const known = status.state === "loading" && status.progress !== null;

  return (
    <span className="mt-1 block h-0.5 overflow-hidden rounded bg-theme" aria-hidden="true">
      <span
        className={ clsx(
          "block h-full bg-foreground",
          !known && "w-1/3 animate-pulse"
        ) }
        style={ known ? {
          width: `${ Math.round( ( status.progress ?? 0 ) * 100 ) }%`
        } : undefined }
      />
    </span>
  );
}

/* ---- preview ---------------------------------------------------------- */

let previewCtx: AudioContext | null = null;
let previewNode: AudioBufferSourceNode | null = null;

function stopPreview() {
  try {
    previewNode?.stop();
  } catch {
    // Already stopped.
  }
  previewNode = null;
}

/**
 * Play exactly what the export will lay under the loop — the fitted window,
 * fades included — looping, from the loop's first frame: the sketch is sent
 * back to its start at the same instant so the two run together.
 */
async function startPreview(
  buffer: AudioBuffer, start: number, loopSeconds: number
) {
  stopPreview();

  previewCtx ??= new AudioContext();
  await previewCtx.resume();

  const samples = fitWindow( {
    channels: channelsOf( buffer ).slice(
      0,
      2
    ),
    sampleRate: buffer.sampleRate,
    start,
    seconds: loopSeconds
  } );
  const loop = previewCtx.createBuffer(
    samples.length,
    Math.max(
      1,
      samples[ 0 ]?.length ?? 1
    ),
    buffer.sampleRate
  );

  samples.forEach( (
    data, i
  ) => loop.copyToChannel(
    data as Float32Array<ArrayBuffer>,
    i
  ) );

  const node = previewCtx.createBufferSource();

  node.buffer = loop;
  node.loop = true;
  node.connect( previewCtx.destination );

  const bridge = getAnimationBridge();

  bridge?.setProgression( 0 );
  bridge?.resume();
  node.start();
  previewNode = node;
}

/* ---- the waveform ----------------------------------------------------- */

/**
 * The chosen sound's waveform with the loop's window on it. The window is
 * moved by dragging it — or by pressing anywhere on the strip, which centres
 * it there and keeps dragging — never by a slider below (his word,
 * 2026-12-13). Arrow keys move it for the keyboard.
 */
function Waveform( {
  meta, start, loopSeconds, head, onMove, onSettle
}: {
  meta: SoundMeta;
  start: number;
  loopSeconds: number;
  /** The playhead inside the loop, 0–1; null when nothing plays. */
  head: number | null;
  onMove: ( start: number ) => void;
  onSettle: ( start: number ) => void;
} ) {
  const stripRef = useRef<HTMLDivElement | null>( null );
  const drag = useRef<{ grab: number;
    last: number } | null>( null );
  const seconds = meta.seconds;
  const span = Math.min(
    1,
    loopSeconds / seconds
  );
  const repeats = repeatsFor(
    seconds,
    loopSeconds
  );
  const movable = maxStart(
    seconds,
    loopSeconds
  ) > 0;
  const left = movable ? start / seconds : 0;
  const bars = meta.peaks;

  const startAt = (
    clientX: number, grab: number
  ) => {
    const rect = stripRef.current?.getBoundingClientRect();

    if ( !rect || !rect.width ) {
      return start;
    }

    return clampStart(
      ( ( clientX - rect.left ) / rect.width ) * seconds - grab,
      seconds,
      loopSeconds
    );
  };

  const headLeft = head === null ? null : repeats > 1
    ? ( ( head * loopSeconds ) % seconds ) / seconds
    : left + head * span;

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div
        ref={ stripRef }
        role="slider"
        tabIndex={ movable ? 0 : -1 }
        aria-label={ `Where the ${ clock( loopSeconds ) } loop starts in ${ meta.name }` }
        aria-valuemin={ 0 }
        aria-valuemax={ Math.round( maxStart(
          seconds,
          loopSeconds
        ) * 10 ) / 10 }
        aria-valuenow={ Math.round( start * 10 ) / 10 }
        aria-valuetext={ `${ clock( start ) } to ${ clock( start + loopSeconds ) }` }
        className={ clsx(
          "relative h-14 touch-none select-none overflow-hidden rounded-md border border-theme bg-background outline-none focus-visible:ring-2 focus-visible:ring-foreground",
          movable && "cursor-grab active:cursor-grabbing"
        ) }
        onPointerDown={ ( e ) => {
          if ( !movable ) {
            return;
          }

          const rect = e.currentTarget.getBoundingClientRect();
          const at = ( ( e.clientX - rect.left ) / rect.width ) * seconds;
          const inside = at >= start && at <= start + loopSeconds;
          const grab = inside ? at - start : loopSeconds / 2;

          e.currentTarget.setPointerCapture( e.pointerId );
          drag.current = {
            grab,
            last: startAt(
              e.clientX,
              grab
            )
          };
          onMove( drag.current.last );
        } }
        onPointerMove={ ( e ) => {
          if ( !drag.current ) {
            return;
          }

          drag.current.last = startAt(
            e.clientX,
            drag.current.grab
          );
          onMove( drag.current.last );
        } }
        onPointerUp={ () => {
          if ( drag.current ) {
            onSettle( drag.current.last );
            drag.current = null;
          }
        } }
        onPointerCancel={ () => {
          if ( drag.current ) {
            onSettle( drag.current.last );
            drag.current = null;
          }
        } }
        onKeyDown={ ( e ) => {
          const step = ( e.shiftKey ? 10 : 1 ) * KEY_STEP;
          const next = e.key === "ArrowLeft" ? start - step
            : e.key === "ArrowRight" ? start + step
              : e.key === "Home" ? 0
                : e.key === "End" ? seconds
                  : null;

          if ( next === null ) {
            return;
          }

          e.preventDefault();
          onSettle( clampStart(
            next,
            seconds,
            loopSeconds
          ) );
        } }
      >
        <svg viewBox={ `0 0 ${ Math.max(
          1,
          bars.length
        ) } 40` } preserveAspectRatio="none" className="absolute inset-0 h-full w-full text-label" aria-hidden="true">
          <path
            d={ bars.map( (
              p, i
            ) => `M${ i + 0.5 } ${ 20 - Math.max(
              0.4,
              p * 19
            ) }V${ 20 + Math.max(
              0.4,
              p * 19
            ) }` ).join( "" ) }
            stroke="currentColor"
            strokeWidth={ 0.6 }
          />
        </svg>
        <div
          className="pointer-events-none absolute inset-y-0 rounded-md border-2 border-foreground bg-foreground/10"
          style={ {
            left: `${ left * 100 }%`,
            width: `${ ( repeats > 1 ? 1 : span ) * 100 }%`
          } }
        />
        {headLeft !== null && (
          <div
            className="pointer-events-none absolute inset-y-0 w-0.5 bg-foreground"
            style={ {
              left: `${ headLeft * 100 }%`
            } }
          />
        )}
      </div>
      <div className="flex flex-wrap justify-between gap-x-3 font-mono text-[11px] text-label">
        <span>
          {repeats > 1
            ? `${ clock( seconds ) } repeated ×${ repeats } to fill the ${ clock( loopSeconds ) } loop`
            : `${ clock( start ) } – ${ clock( start + loopSeconds ) } of ${ clock( seconds ) }`}
        </span>
        <span>{movable ? "drag the window · " : ""}fades {SOUND_FADE_SECONDS} s</span>
      </div>
    </div>
  );
}

/* ---- the section ------------------------------------------------------ */

/**
 * Export › Publish's Sound (his variant A, 2026-12-13): what the post's
 * videos carry — the sketch's own sound, one of «Your sounds» laid under the
 * loop, or nothing. His sounds live in this browser; each row says where it
 * stands (waiting, reading, decoding, ready, failed and why); the chosen one
 * shows its waveform with the loop's window to drag, and plays over the loop
 * exactly as it will be rendered. Below, what each ticked account hears.
 */
export default function SoundSection( {
  sound, loopSeconds, sketchMakesSound, routes, onChange
}: {
  sound: PostSound | null;
  loopSeconds: number;
  sketchMakesSound: boolean;
  routes: readonly PostRoute[];
  onChange: ( next: PostSound | null ) => void;
} ) {
  const library = useSyncExternalStore(
    subscribeSounds,
    soundsSnapshot,
    soundsSnapshot
  );
  const inputRef = useRef<HTMLInputElement | null>( null );
  const [
    tab,
    setTab
  ] = useState<Source>( sourceOf( sound ) );
  const [
    playing,
    setPlaying
  ] = useState<string | null>( null );
  const [
    head,
    setHead
  ] = useState<number | null>( null );
  const [
    dragStart,
    setDragStart
  ] = useState<number | null>( null );
  const [
    error,
    setError
  ] = useState<string | null>( null );
  const chosen = sound?.source === "file" ? sound : null;
  const chosenMeta = chosen ? library.sounds.find( ( s ) => s.id === chosen.id ) ?? null : null;
  const start = dragStart ?? ( chosen && chosenMeta ? clampStart(
    chosen.start,
    chosenMeta.seconds,
    loopSeconds
  ) : 0 );

  useEffect(
    () => () => {
      stopPreview();
    },
    []
  );

  // The playhead follows the sketch's own loop clock while a sound plays.
  useEffect(
    () => {
      if ( !playing ) {
        return;
      }

      const bridge = getAnimationBridge();

      return bridge?.subscribe( ( p ) => setHead( p ) );
    },
    [
      playing
    ]
  );

  const stop = useCallback(
    () => {
      stopPreview();
      setPlaying( null );
    },
    []
  );

  const play = useCallback(
    async(
      meta: SoundMeta, at: number
    ) => {
      setError( null );

      try {
        const buffer = await loadSound( meta.id );

        await startPreview(
          buffer,
          at,
          loopSeconds
        );
        setPlaying( meta.id );
      } catch( caught ) {
        setPlaying( null );
        setError( caught instanceof Error ? caught.message : String( caught ) );
      }
    },
    [
      loopSeconds
    ]
  );

  const choose = ( meta: SoundMeta ) => {
    const at = chosen?.id === meta.id ? chosen.start : 0;

    onChange( {
      source: "file",
      id: meta.id,
      name: meta.name,
      start: clampStart(
        at,
        meta.seconds,
        loopSeconds
      )
    } );

    if ( playing && playing !== meta.id ) {
      void play(
        meta,
        at
      );
    }
  };

  const pickSource = ( next: Source ) => {
    setTab( next );

    if ( next === "sketch" ) {
      stop();
      onChange( null );
    } else if ( next === "none" ) {
      stop();
      onChange( {
        source: "none"
      } );
    } else if ( !chosen && library.sounds[ 0 ] ) {
      choose( library.sounds[ 0 ] );
    }
  };

  const videoRoutes = routes.filter( ( r ) => r.variant.kind === "video" && r.variant.format !== "gif" );
  const heard = sound?.source === "none"
    ? "silence"
    : chosen
      ? `«${ chosenMeta?.name ?? chosen.name }»`
      : sketchMakesSound ? "the sketch’s own sound" : "silence (the sketch makes none)";
  const summary = sound?.source === "none"
    ? "No sound"
    : chosen
      ? `${ chosenMeta?.name ?? chosen.name } · ${ clock( start ) } – ${ clock( start + loopSeconds ) }`
      : sketchMakesSound ? "The sketch’s own" : "The sketch’s own · it makes none";
  const missing = chosen && library.list.state === "ready" && !chosenMeta;

  const sources = useMemo(
    () => [
      [
        "sketch",
        "Sketch’s own"
      ],
      [
        "mine",
        "Your sounds"
      ],
      [
        "none",
        "None"
      ]
    ] as [Source, string][],
    []
  );

  return (
    <div className="flex min-w-0 flex-col gap-2" aria-label="Sound" role="group">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className={ LEGEND }>Sound</span>
        <span className="min-w-0 truncate font-mono text-[11px] text-label">{summary}</span>
      </div>

      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Where the sound comes from">
        {sources.map( ( [
          key,
          label
        ] ) => (
          <button
            key={ key }
            type="button"
            role="radio"
            aria-checked={ tab === key }
            onClick={ () => pickSource( key ) }
            className={ clsx(
              "rounded-md border px-2 py-1 text-xs transition-colors pointer-coarse:min-h-11",
              tab === key ? "border-foreground bg-foreground text-background" : "border-theme text-label hover:border-foreground hover:text-foreground"
            ) }
          >
            {label}
          </button>
        ) )}
      </div>

      {tab === "sketch" && (
        <p className="m-0 text-xs text-label">
          {sketchMakesSound
            ? "The sound this sketch makes as it plays, rendered frame by frame with the video."
            : "This sketch makes no sound: the video is silent. Pick one of your sounds to lay one under it."}
        </p>
      )}

      {tab === "none" && <p className="m-0 text-xs text-label">The video carries no sound track.</p>}

      {tab === "mine" && (
        <div className="flex min-w-0 flex-col gap-1.5">
          <input
            ref={ inputRef }
            type="file"
            accept="audio/*"
            multiple
            className={ HIDDEN_FILE_INPUT_CLASS }
            tabIndex={ -1 }
            onChange={ async( e ) => {
              const files = Array.from( e.target.files ?? [] );

              e.target.value = "";

              const added = await importSounds( files );

              if ( added[ 0 ] && !chosen ) {
                choose( added[ 0 ] );
              }
            } }
          />

          {library.list.state === "loading" && <p className="m-0 text-xs text-label">Opening your sounds…</p>}
          {library.list.state === "failed" && <p className="m-0 text-xs text-foreground">Your sounds could not be opened: {library.list.reason}</p>}
          {library.list.state === "ready" && !library.sounds.length && !library.pending.length && (
            <p className="m-0 text-xs text-label">No sound yet. Add a file — it stays in this browser and is never uploaded except inside the videos you post.</p>
          )}

          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {library.pending.map( ( p ) => (
              <li key={ p.key } className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md border border-dashed border-theme px-2 py-1.5">
                <span className="min-w-0">
                  <span className="block truncate text-xs text-foreground">{p.name}</span>
                  <span className="block font-mono text-[11px]"><StateText status={ p.status } /></span>
                  <Meter status={ p.status } />
                </span>
                {p.status.state === "failed" && (
                  <button type="button" aria-label={ `Dismiss ${ p.name }` } onClick={ () => dismissPending( p.key ) } className="rounded p-1 text-label hover:text-foreground pointer-coarse:min-h-11 pointer-coarse:min-w-11">
                    <X className="size-3.5" />
                  </button>
                )}
              </li>
            ) )}
            {library.sounds.map( ( s ) => {
              const status = statusOf( s.id );
              const busy = status.state === "loading" || status.state === "decoding";
              const isChosen = chosen?.id === s.id;
              const isPlaying = playing === s.id;

              return (
                <li
                  key={ s.id }
                  className={ clsx(
                    "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-md border px-1.5 py-1",
                    isChosen ? "border-foreground" : "border-theme"
                  ) }
                >
                  <button
                    type="button"
                    disabled={ busy }
                    aria-label={ isPlaying ? `Stop ${ s.name }` : `Play ${ s.name } over the loop` }
                    onClick={ () => {
                      if ( isPlaying ) {
                        stop();

                        return;
                      }
                      if ( !isChosen ) {
                        choose( s );
                      }
                      void play(
                        s,
                        isChosen ? start : 0
                      );
                    } }
                    className="grid size-8 place-items-center rounded-full border border-theme text-foreground disabled:opacity-40 pointer-coarse:size-11"
                  >
                    {isPlaying ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                  </button>
                  <button type="button" onClick={ () => choose( s ) } aria-pressed={ isChosen } className="min-w-0 text-left">
                    <span className="block truncate text-xs text-foreground">{s.name}</span>
                    <span className="block font-mono text-[11px] text-label">
                      {clock( s.seconds )} · {s.channels > 1 ? "stereo" : "mono"} · <StateText status={ status } />
                    </span>
                    <Meter status={ status } />
                  </button>
                  <button
                    type="button"
                    aria-label={ `Remove ${ s.name } from your sounds` }
                    onClick={ () => {
                      if ( isPlaying ) {
                        stop();
                      }
                      if ( isChosen ) {
                        onChange( null );
                        setTab( "sketch" );
                      }
                      void removeSound( s.id );
                    } }
                    className="rounded p-1 text-label hover:text-foreground pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                  >
                    <X className="size-3.5" />
                  </button>
                </li>
              );
            } )}
          </ul>

          <button
            type="button"
            onClick={ () => inputRef.current?.click() }
            className="inline-flex items-center gap-1.5 self-start rounded-md border border-theme px-2 py-1 text-xs text-label hover:border-foreground hover:text-foreground pointer-coarse:min-h-11"
          >
            <Plus className="size-3.5" />
            Add sounds…
          </button>

          {missing && (
            <p className="m-0 text-xs text-foreground">«{chosen.name}» is no longer in this browser’s sounds — add it again or pick another.</p>
          )}

          {chosen && chosenMeta && (
            <Waveform
              meta={ chosenMeta }
              start={ start }
              loopSeconds={ loopSeconds }
              head={ playing === chosenMeta.id ? head : null }
              onMove={ ( at ) => setDragStart( at ) }
              onSettle={ ( at ) => {
                setDragStart( null );
                onChange( {
                  ...chosen,
                  start: at
                } );

                if ( playing === chosenMeta.id ) {
                  void play(
                    chosenMeta,
                    at
                  );
                }
              } }
            />
          )}

          {error && <p className="m-0 text-xs text-foreground">{error}</p>}
        </div>
      )}

      {videoRoutes.length > 0 && (
        <ul className="m-0 flex list-none flex-col p-0 text-[11px]">
          {routes.map( ( r ) => {
            const video = r.variant.kind === "video" && r.variant.format !== "gif";

            return (
              <li key={ r.channel.id } className="flex justify-between gap-3 border-t border-dashed border-theme py-1">
                <span className="min-w-0 truncate text-label">{r.channel.name}{r.story ? " · + story" : ""}</span>
                <span className="shrink-0 text-foreground">{video ? heard : "a picture, no sound"}</span>
              </li>
            );
          } )}
        </ul>
      )}
    </div>
  );
}
