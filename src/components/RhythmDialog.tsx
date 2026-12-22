"use client";

import { Dialog, DialogPanel, DialogTitle } from "@headlessui/react";
import clsx from "clsx";
import { CalendarDays, X } from "lucide-react";
import type React from "react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { PROVIDER_GLYPH } from "@/components/ChannelChip";
import { FORMAT_GLYPH, FormatDot } from "@/components/RhythmDots";
import {
  accountWarnings,
  bySlot,
  DAILY_CAP_WORDS,
  RIDER_MINUTES,
  riderBase,
  slotLive,
  CAROUSEL_FROM,
  CAROUSEL_FROM_LABEL,
  countedSlots,
  fitFormat,
  FORMAT_LABEL,
  formatFromUsual,
  formatsFor,
  isRider,
  MAX_ACCOUNT_SLOTS,
  MAX_SENDS,
  seedAccounts,
  sendsOf,
  SLOT_FORMATS,
  weekSends,
  withAccounts,
  type AccountRhythms,
  type AccountSlot,
  type CarouselFrom,
  type SlotFormat,
} from "@/lib/postiz/accountRhythm";
import { PROVIDER_LABEL, providerOf, type PostizChannel, type Provider } from "@/lib/postiz/client";
import { DEFAULT_RHYTHM } from "@/lib/postiz/rhythm";
import { updatePostiz, type PostizConnection } from "@/lib/postiz/store";
import { usePostiz } from "@/lib/postiz/usePostiz";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const LETTER = ["S", "M", "T", "W", "T", "F", "S"];
const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0];
const ZONES = ["Europe/Paris", "Europe/London", "America/New_York", "America/Los_Angeles", "Australia/Sydney"];

const GHOST =
  "inline-flex items-center gap-1.5 rounded-lg border border-theme bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-hover disabled:opacity-40";
const INK =
  "inline-flex items-center gap-1.5 rounded-lg border border-transparent bg-foreground px-3 py-1.5 text-xs font-medium text-background transition-opacity hover:opacity-85 disabled:opacity-40";
const LEGEND = "m-0 font-mono text-[0.65rem] uppercase tracking-[0.14em] text-label";
const CONTROL =
  "rounded-lg border border-theme bg-background px-2 py-1.5 text-base text-foreground focus:border-foreground focus:outline-hidden sm:text-xs";

const time = (t: string) => {
  const [h, m] = t.split(":").map(Number);

  return `${h}:${String(m).padStart(2, "0")}`;
};

/** An account of the matrix: the Postiz channel and the network it is. */
interface Row {
  channel: PostizChannel;
  provider: Provider;
}

/** Which slot the editor holds: its account and the slot itself (value equality). */
interface Picked {
  id: string;
  slot: AccountSlot;
}

const same = (a: AccountSlot, b: AccountSlot) => a.day === b.day && a.time === b.time && a.format === b.format;

/** The story riding on an Instagram post: none, at its instant, or a few minutes after (`RIDER_MINUTES`). */
type StoryMode = "none" | "same" | "after";

/** `09:00` + 5 → `09:05`, kept within the day. */
function plusMinutes(time: string, minutes: number): string {
  const [h, mi] = time.split(":").map(Number);
  const total = Math.min(23 * 60 + 59, h * 60 + mi + minutes);

  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * The rhythm, account by account (lab 10, his choice: the matrix B, opened
 * from the gallery's Plan). One row per account, one column per day; a slot is
 * a chip (format + time); «+» adds one in the account's usual format; picking a
 * chip opens its editor under the grid (format, day, time, the other accounts
 * of the same send, remove). Saved as he goes: the Plan behind redraws.
 */
export default function RhythmDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const conn = usePostiz();

  return (
    <Dialog open={open} onClose={onClose} className="relative z-80">
      <div className="fixed inset-0 bg-background/60 backdrop-blur-xs" aria-hidden="true" />
      <div className="fixed inset-0 flex items-end justify-center sm:items-center sm:p-4">
        <DialogPanel
          data-rhythm-panel
          className="glass relative flex max-h-dvh w-full max-w-6xl flex-col overflow-hidden border border-theme shadow-lg sm:max-h-[92vh] sm:rounded-2xl"
        >
          {conn ? (
            <RhythmMatrix conn={conn} onClose={onClose} />
          ) : (
            <div className="flex flex-col gap-3 p-6">
              <DialogTitle className="m-0 text-sm font-medium text-foreground">Your rhythm</DialogTitle>
              <p className="m-0 text-sm text-label">
                Connect your Postiz first (menu › Publishing): the rhythm is set account by account.
              </p>
              <button type="button" className={clsx(GHOST, "self-start")} onClick={onClose}>
                Close
              </button>
            </div>
          )}
        </DialogPanel>
      </div>
    </Dialog>
  );
}

function RhythmMatrix({ conn, onClose }: { conn: PostizConnection; onClose: () => void }) {
  const rows: Row[] = useMemo(
    () =>
      conn.channels
        .filter((c) => !c.disabled)
        .map((channel) => ({
          channel,
          provider: providerOf(channel.identifier),
        }))
        .filter((r) => formatsFor(r.provider).length > 0),
    [conn.channels],
  );
  const seedFor = (rhythm: typeof conn.rhythm) =>
    seedAccounts(
      rhythm,
      rows.map((r) => ({
        id: r.channel.id,
        provider: r.provider,
      })),
      conn.defaultChannelIds,
      conn.usual,
    );
  // Seeded on every render (a few dozen slots): a rhythm with no accounts yet reads as the old one spread over them.
  const accounts = seedFor(conn.rhythm);
  const [picked, setPicked] = useState<Picked | null>(null);
  // A send of the week shown across the accounts (its time clicked above a day).
  const [focus, setFocus] = useState<{ day: number; time: string } | null>(null);
  // Moving a slot moves its whole send (every account at that instant) unless he unticks it.
  const [wholeSend, setWholeSend] = useState(true);
  // Where the editor opens: beside the chip it edits (from `sm` up).
  const [anchor, setAnchor] = useState<{
    left: number;
    top: number;
    maxHeight: number;
    /** The dialog panel the editor is portalled into. */
    panel: HTMLElement;
  } | null>(null);
  const areaRef = useRef<HTMLDivElement | null>(null);
  const [openDay, setOpenDay] = useState<number | null>(null);
  /**
   * Where the editor stands, beside `from` (its chip), in the coordinates of
   * the dialog panel it is portalled into — the panel does not scroll, so the
   * editor never rides under the footer with the table's content (it did,
   * 2026-12-08: placed inside the scrolling area, a scroll after the click
   * carried it 36 px below the footer). Kept within the part of the table on
   * screen; taller than that, it scrolls inside.
   */
  const place = (from: HTMLElement) => {
    const area = areaRef.current;
    const panel = area?.closest<HTMLElement>("[data-rhythm-panel]");

    if (!area || !panel) {
      return null;
    }
    const p = panel.getBoundingClientRect();
    const a = area.getBoundingClientRect();
    const r = from.getBoundingClientRect();
    // The visible part of the table: the area when it scrolls (from `lg`), else the column that scrolls it.
    const scroller = getComputedStyle(area).overflowY === "visible" ? (area.parentElement ?? area) : area;
    const v = scroller.getBoundingClientRect();
    const visTop = Math.max(v.top, a.top) + 8;
    const visBottom = Math.min(v.bottom, a.bottom) - 8;
    const width = 320;
    const top = Math.max(visTop, Math.min(r.top - 8, visBottom - 320));

    return {
      left: Math.round(
        r.right + 8 + width <= p.right - 8 ? r.right + 8 - p.left : Math.max(8, r.left - 8 - width - p.left),
      ),
      top: Math.round(top - p.top),
      maxHeight: Math.round(Math.max(160, visBottom - top)),
      panel,
    };
  };
  const pick = (next: Picked | null, from?: HTMLElement) => {
    setPicked(next);
    setAnchor(next && from ? place(from) : null);
  };
  // The table scrolled under an open editor: follow its chip, or let go when it left the screen.
  const follow = () => {
    if (!picked || !anchor) {
      return;
    }
    const chip = areaRef.current?.querySelector<HTMLElement>(
      `[data-rhythm-account="${CSS.escape(picked.id)}"] button[aria-pressed="true"]`,
    );

    setAnchor(chip ? place(chip) : null);
  };

  // After every render the chip may have moved (a slot changed day or time, the table re-laid out): the editor follows it.
  useLayoutEffect(() => {
    if (!picked || !anchor) {
      return;
    }
    const chip = areaRef.current?.querySelector<HTMLElement>(
      `[data-rhythm-account="${CSS.escape(picked.id)}"] button[aria-pressed="true"]`,
    );
    const next = chip ? place(chip) : null;

    if (!next || next.left !== anchor.left || next.top !== anchor.top || next.maxHeight !== anchor.maxHeight) {
      setAnchor(next);
    }
    // `place` reads the DOM, not React state: the rhythm changing is what moves a chip.
  }, [picked, anchor, conn.rhythm]);
  const rowOf = (id: string) => rows.find((r) => r.channel.id === id) ?? null;
  const nameOf = (id: string) => {
    const r = rowOf(id);

    return r ? `${r.channel.name} (${PROVIDER_GLYPH[r.provider]})` : id;
  };
  const shortOf = (id: string) => {
    const r = rowOf(id);

    if (!r) {
      return id;
    }
    // A network with one account reads by its network; two of one network read by their names.
    return rows.filter((x) => x.provider === r.provider).length > 1 ? r.channel.name : PROVIDER_LABEL[r.provider];
  };

  const save = (next: AccountRhythms) =>
    updatePostiz({
      rhythm: withAccounts(conn.rhythm, next),
    });
  /** `edit` gets a copy of every account's slots to change in place. */
  const change = (edit: (draft: AccountRhythms) => void) => {
    const draft: AccountRhythms = Object.fromEntries(
      Object.entries(accounts).map(([id, a]) => [
        id,
        {
          slots: a.slots.map((s) => ({
            ...s,
          })),
        },
      ]),
    );

    edit(draft);
    for (const a of Object.values(draft)) {
      const seen = new Set<string>();

      a.slots = a.slots
        .filter((s) => {
          const key = `${s.day}|${s.time}|${s.format}`;

          if (seen.has(key)) {
            return false;
          }
          seen.add(key);

          return true;
        })
        .sort(bySlot)
        .slice(0, MAX_ACCOUNT_SLOTS);
    }
    save(draft);
  };
  const sends = sendsOf(accounts);
  const isSend = (day: number, t: string) => sends.some((s) => s.day === day && s.time === t);

  const add = (id: string, day: number, at?: string, from?: HTMLElement) => {
    const row = rowOf(id);

    if (!row) {
      return;
    }
    const mine = accounts[id]?.slots ?? [];
    const sameDay = sends.find((s) => s.day === day)?.time;
    const t = at ?? sameDay ?? mine.at(-1)?.time ?? "12:00";
    const counts = new Map<SlotFormat, number>();

    mine.filter((s) => s.format !== "story").forEach((s) => counts.set(s.format, (counts.get(s.format) ?? 0) + 1));
    const own = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const format = own ?? formatFromUsual(row.provider, conn.usual[id]);

    if (!format) {
      return;
    }
    const slot: AccountSlot = {
      day,
      time: t,
      format,
    };

    change((d) => {
      d[id].slots.push(slot);
    });
    if (at) {
      // Joining a send is the whole gesture: no editor to close after it.
      return;
    }
    pick(
      {
        id,
        slot,
      },
      from,
    );
  };

  const current = picked && accounts[picked.id]?.slots.find((s) => same(s, picked.slot)) ? picked : null;

  /** Move a slot — and, for a post, the story riding on it. */
  const move = (p: Picked, day: number, t: string) => {
    if (!isSend(day, t) && sends.length >= MAX_SENDS) {
      return;
    }
    // A story riding a few minutes after its post keeps that gap (lab 11).
    const gapOf = (rider: AccountSlot, base: AccountSlot) =>
      plusMinutes(
        t,
        Number(rider.time.slice(0, 2)) * 60 +
          Number(rider.time.slice(3)) -
          (Number(base.time.slice(0, 2)) * 60 + Number(base.time.slice(3))),
      );

    change((d) => {
      if (wholeSend) {
        // Every account of the send moves with it, so the send stays one.
        for (const a of Object.values(d)) {
          const later = a.slots.flatMap((s) => {
            const base = riderBase(a.slots, s);

            return base && base.time !== s.time && base.day === p.slot.day && base.time === p.slot.time
              ? [
                  {
                    s,
                    time: gapOf(s, base),
                  },
                ]
              : [];
          });

          for (const s of a.slots) {
            if (s.day === p.slot.day && s.time === p.slot.time) {
              s.day = day;
              s.time = t;
            }
          }
          for (const l of later) {
            l.s.day = day;
            l.s.time = l.time;
          }
        }

        return;
      }
      const a = d[p.id];
      const base = a.slots.find((s) => same(s, p.slot));
      const riders =
        p.slot.format === "story" || !base
          ? []
          : a.slots
              .filter((s) => riderBase(a.slots, s) === base)
              .map((s) => ({
                s,
                time: gapOf(s, base),
              }));

      for (const s of a.slots) {
        if (same(s, p.slot)) {
          s.day = day;
          s.time = t;
        }
      }
      for (const r of riders) {
        r.s.day = day;
        r.s.time = r.time;
      }
    });
    setPicked({
      id: p.id,
      slot: {
        ...p.slot,
        day,
        time: t,
      },
    });
    if (focus && focus.day === p.slot.day && focus.time === p.slot.time) {
      setFocus({
        day,
        time: t,
      });
    }
  };

  /** A carousel's content: six frames across the loop, the sketch's slides, or ask him. */
  const setFrom = (p: Picked, from: CarouselFrom) => {
    change((d) => {
      const s = d[p.id].slots.find((x) => same(x, p.slot));

      if (s) {
        if (from === "loop") {
          delete s.from;
        } else {
          s.from = from;
        }
      }
    });
    setPicked({
      id: p.id,
      slot: {
        ...p.slot,
        ...(from === "loop"
          ? {}
          : {
              from,
            }),
      },
    });
  };

  /**
   * The story riding on an Instagram post (lab 11): none, at the same instant
   * (the old «+ Story»), or `RIDER_MINUTES` after it.
   */
  const setStory = (p: Picked, mode: StoryMode) => {
    const later = plusMinutes(p.slot.time, RIDER_MINUTES);

    change((d) => {
      const a = d[p.id];

      a.slots = a.slots.filter(
        (s) => !(s.format === "story" && s.day === p.slot.day && (s.time === p.slot.time || s.time === later)),
      );
      if (mode !== "none") {
        a.slots.push({
          day: p.slot.day,
          time: mode === "after" ? later : p.slot.time,
          format: "story",
        });
        a.slots.sort(bySlot);
      }
    });
  };

  /** A TikTok slot that goes out only on a day Instagram posts a Reel (lab 11). */
  const setFollows = (p: Picked, on: boolean) => {
    change((d) => {
      const s = d[p.id].slots.find((x) => same(x, p.slot));

      if (s) {
        if (on) {
          s.follows = "instagram";
        } else {
          delete s.follows;
        }
      }
    });
    setPicked({
      id: p.id,
      slot: {
        ...p.slot,
        ...(on
          ? {
              follows: "instagram" as const,
            }
          : {}),
      },
    });
  };

  const setFormat = (p: Picked, format: SlotFormat) => {
    change((d) => {
      const s = d[p.id].slots.find((x) => same(x, p.slot));

      if (s) {
        s.format = format;
      }
    });
    setPicked({
      id: p.id,
      slot: {
        ...p.slot,
        format,
      },
    });
  };

  const remove = (p: Picked) => {
    change((d) => {
      const a = d[p.id];
      const rider = isRider(a.slots, p.slot);

      // A post takes its riding story with it, at its instant or a few minutes later.
      const base = a.slots.find((s) => same(s, p.slot));
      const riders = new Set(
        rider || p.slot.format === "story" ? [] : a.slots.filter((s) => base && riderBase(a.slots, s) === base),
      );

      a.slots = a.slots.filter(
        (s) =>
          !same(s, p.slot) &&
          !riders.has(s) &&
          (rider ||
            p.slot.format === "story" ||
            !(s.format === "story" && s.day === p.slot.day && s.time === p.slot.time)),
      );
    });
    pick(null);
  };

  /** Tick another account into the same send (in its own format), or take it out. */
  const toggleAlso = (p: Picked, id: string) => {
    const row = rowOf(id);

    if (!row) {
      return;
    }
    const there = accounts[id]?.slots.some((s) => s.day === p.slot.day && s.time === p.slot.time);

    change((d) => {
      if (there) {
        d[id].slots = d[id].slots.filter((s) => !(s.day === p.slot.day && s.time === p.slot.time));

        return;
      }
      const format = fitFormat(row.provider, p.slot.format === "story" ? "reel" : p.slot.format);

      if (format) {
        d[id].slots.push({
          day: p.slot.day,
          time: p.slot.time,
          format,
        });
      }
    });
  };

  /** The slot editor for `p`: anchored beside its chip in the panel, or in the flow on a phone. */
  const editorFor = (p: Picked) => (
    <SlotEditor
      className={anchor ? "absolute z-20 w-80 overflow-y-auto shadow-xl" : undefined}
      style={
        anchor
          ? {
              left: anchor.left,
              top: anchor.top,
              maxHeight: anchor.maxHeight,
            }
          : undefined
      }
      wholeSend={wholeSend}
      onWholeSend={setWholeSend}
      onFrom={(from) => setFrom(p, from)}
      picked={p}
      row={rowOf(p.id)}
      rows={rows}
      accounts={accounts}
      canAddSend={sends.length < MAX_SENDS}
      isSend={isSend}
      onFormat={(f) => setFormat(p, f)}
      onMove={(day, t) => move(p, day, t)}
      onAlso={(id) => toggleAlso(p, id)}
      onRemove={() => remove(p)}
      onDone={() => pick(null)}
      onStory={(mode) => setStory(p, mode)}
      onFollows={(on) => setFollows(p, on)}
    />
  );

  const reset = () => {
    pick(null);
    save(seedFor(DEFAULT_RHYTHM));
  };

  const zones = [...new Set([conn.rhythm.timeZone, ...ZONES, Intl.DateTimeFormat().resolvedOptions().timeZone])];
  const warnings = accountWarnings(accounts, nameOf, (id) => rowOf(id)?.provider ?? null);
  const week = weekSends(accounts);
  const slotCount = Object.values(accounts).reduce((n, a) => n + a.slots.length, 0);

  return (
    <>
      <div className="flex items-center gap-2 border-b border-theme px-4 py-2.5">
        <CalendarDays className="h-4 w-4 shrink-0 text-foreground" />
        <DialogTitle className="m-0 shrink-0 text-sm font-medium text-foreground">Your rhythm</DialogTitle>
        <span className="min-w-0 truncate font-mono text-[11px] text-label max-sm:hidden">
          {sends.length} send{sends.length === 1 ? "" : "s"} a week · {slotCount} slot{slotCount === 1 ? "" : "s"} on{" "}
          {rows.length} account{rows.length === 1 ? "" : "s"} · {conn.rhythm.timeZone}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-2 ml-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-label transition-colors hover:bg-hover hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div
        onScroll={follow}
        className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_17rem] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden"
      >
        <div ref={areaRef} onScroll={follow} className="flex min-w-0 flex-col gap-3 p-4 lg:overflow-y-auto">
          {rows.length === 0 ? (
            <p className="m-0 text-sm text-label">Your Postiz lists no account Sketchbook can post to.</p>
          ) : (
            <div className="overflow-x-auto max-sm:hidden">
              <table className="w-full min-w-[36rem] table-fixed border-collapse sm:min-w-[40rem]" data-rhythm-matrix>
                <thead>
                  <tr>
                    <th className="w-32 sm:w-44" />
                    {MONDAY_FIRST.map((day) => {
                      const n = sends.filter((s) => s.day === day).length;

                      return (
                        <th
                          key={day}
                          className={clsx(
                            "rounded-t-lg pb-1.5 pt-1 text-center text-xs font-medium text-label",
                            focus?.day === day && "bg-blue-500/10",
                          )}
                        >
                          {DAYS[day]}
                          <span className="mt-1 flex flex-wrap justify-center gap-1">
                            {n ? (
                              sends
                                .filter((x) => x.day === day)
                                .map((x) => {
                                  const on = focus?.day === day && focus.time === x.time;

                                  return (
                                    <button
                                      key={x.time}
                                      type="button"
                                      aria-pressed={on}
                                      title={`Show who the ${DAYS[day]} ${time(x.time)} send reaches`}
                                      onClick={() =>
                                        setFocus(
                                          on
                                            ? null
                                            : {
                                                day,
                                                time: x.time,
                                              },
                                        )
                                      }
                                      className={clsx(
                                        "rounded-full border px-1.5 font-mono text-[10px] font-normal leading-4 transition-colors",
                                        on
                                          ? "border-blue-600 bg-blue-600 text-white"
                                          : "border-theme bg-background text-label hover:text-foreground",
                                      )}
                                    >
                                      {time(x.time)}
                                    </button>
                                  );
                                })
                            ) : (
                              <span className="font-mono text-[10px] font-normal">—</span>
                            )}
                          </span>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ channel, provider }) => {
                    const a = accounts[channel.id];
                    const counted = a ? countedSlots(a).length : 0;

                    return (
                      <tr key={channel.id} className="border-t border-theme" data-rhythm-account={channel.id}>
                        <th scope="row" className="py-2 pr-2 text-left align-top font-normal">
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              aria-hidden="true"
                              className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-hover font-mono text-[9px] font-semibold"
                            >
                              {PROVIDER_GLYPH[provider]}
                            </span>
                            <span
                              className="min-w-0 truncate text-xs font-medium text-foreground"
                              title={`${PROVIDER_LABEL[provider]} · ${channel.name}`}
                            >
                              {channel.name}
                            </span>
                          </span>
                          <span className="mt-0.5 block pl-8 font-mono text-[10px] text-label max-sm:pl-0">
                            {counted ? `${counted} a week` : "nothing yet"}
                          </span>
                        </th>
                        {MONDAY_FIRST.map((day) => {
                          const here = (a?.slots ?? []).filter((s) => s.day === day);
                          const full = (a?.slots.length ?? 0) >= MAX_ACCOUNT_SLOTS;

                          return (
                            <td
                              key={day}
                              className={clsx(
                                "group border-l border-dashed border-theme px-1 py-2 align-top",
                                focus?.day === day && "bg-blue-500/10",
                              )}
                            >
                              <div className="flex flex-col items-start gap-1">
                                {here.map((s) => {
                                  const rider = isRider(a.slots, s);
                                  const on = current?.id === channel.id && same(current.slot, s);
                                  const inFocus = focus?.day === s.day && focus.time === s.time;
                                  // TikTok that follows Instagram, on a day without a Reel: kept, but no send.
                                  const idle = !slotLive(accounts, s);

                                  return (
                                    <button
                                      key={`${s.time}-${s.format}`}
                                      type="button"
                                      aria-pressed={on}
                                      title={`${channel.name} · ${FORMAT_LABEL[s.format]} · ${DAY_LONG[s.day]} ${time(s.time)}${rider ? " — rides on the post just before it" : ""}${idle ? " — follows Instagram, which posts no Reel that day: it does not go out" : s.follows ? " — follows Instagram’s Reel" : ""}`}
                                      onClick={(event) =>
                                        pick(
                                          on
                                            ? null
                                            : {
                                                id: channel.id,
                                                slot: s,
                                              },
                                          event.currentTarget,
                                        )
                                      }
                                      className={clsx(
                                        "inline-flex max-w-full items-center gap-1 rounded-md border px-1.5 font-mono text-[11px] leading-5 transition-colors",
                                        rider ? "border-dashed" : "",
                                        idle && "opacity-45 line-through",
                                        inFocus && !on && "ring-2 ring-blue-600",
                                        on
                                          ? "border-foreground bg-foreground text-background"
                                          : "border-theme bg-background text-foreground hover:bg-hover",
                                      )}
                                    >
                                      <FormatDot format={s.format} rider={rider} />
                                      <span className="sr-only">{FORMAT_LABEL[s.format]}</span>
                                      <span aria-hidden="true" className="max-sm:hidden">
                                        {FORMAT_GLYPH[s.format]}
                                      </span>
                                      {time(s.time)}
                                    </button>
                                  );
                                })}
                                {!full &&
                                  sends
                                    .filter((x) => x.day === day && !here.some((s) => s.time === x.time))
                                    .slice(0, 2)
                                    .map((x) => (
                                      <button
                                        key={x.time}
                                        type="button"
                                        title={`Add ${channel.name} to the ${DAYS[day]} ${time(x.time)} send, in its usual format`}
                                        aria-label={`Add ${channel.name} to the ${DAY_LONG[day]} ${time(x.time)} send`}
                                        onClick={() => add(channel.id, day, x.time)}
                                        className="rounded-md border border-dashed border-foreground/20 px-1.5 font-mono text-[11px] leading-5 text-label/70 transition-colors hover:border-foreground hover:text-foreground"
                                        data-rhythm-join
                                      >
                                        + {time(x.time)}
                                      </button>
                                    ))}
                                <button
                                  type="button"
                                  disabled={full}
                                  title={
                                    full
                                      ? `${MAX_ACCOUNT_SLOTS} slots is the most for one account`
                                      : `Add a slot at another time on ${DAY_LONG[day]}`
                                  }
                                  aria-label={`Add a slot on ${DAY_LONG[day]} for ${channel.name}`}
                                  onClick={(event) => add(channel.id, day, undefined, event.currentTarget)}
                                  className="rounded-md border border-dashed border-theme px-1.5 text-[11px] leading-5 text-label opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 disabled:hidden pointer-coarse:opacity-70"
                                >
                                  +
                                </button>
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {rows.length > 0 && (
            <DayList
              rows={rows}
              accounts={accounts}
              sends={sends}
              openDay={openDay ?? sends[0]?.day ?? 1}
              onOpenDay={setOpenDay}
              onJoin={(id, day, t) => add(id, day, t)}
              onFormat={(id, slot, f) =>
                f === null
                  ? remove({
                      id,
                      slot,
                    })
                  : setFormat(
                      {
                        id,
                        slot,
                      },
                      f,
                    )
              }
              canAddSend={sends.length < MAX_SENDS}
            />
          )}

          {current && anchor && createPortal(editorFor(current), anchor.panel)}
          {current && !anchor ? (
            editorFor(current)
          ) : (
            // Kept while an anchored editor is open: taking it away shortened the table, its scroll snapped back and the chip slid away from its editor.
            <p className="m-0 text-xs text-label">
              Click a time above a day to see who that send reaches; a dashed «+ 9:00» adds the account to that send.
              Pick a slot to change its format, day and time, or to send the same post to other accounts. A story at the
              same time as a post, or up to five minutes after it, rides on it: it does not count. Several sends a day
              make one piece’s day in the Plan.
            </p>
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-2.5 border-t border-theme bg-hover/40 p-4 lg:overflow-y-auto lg:border-l lg:border-t-0">
          <span className={LEGEND}>Each week gives</span>
          {week.length === 0 && <p className="m-0 text-xs text-label">Nothing: Export will propose no slot.</p>}
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {week.map((s) => (
              <li key={`${s.day}-${s.time}`} className="grid grid-cols-[4.25rem_minmax(0,1fr)] gap-2 text-xs">
                <span className="font-mono text-[11px] text-label">
                  {DAYS[s.day]} {time(s.time)}
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  {s.routes.map((r) => (
                    <span key={r.formats.join("+")} className="flex min-w-0 items-center gap-1.5">
                      <FormatDot format={r.formats[0]} />
                      <span className="min-w-0 truncate">
                        {r.formats.map((f) => FORMAT_LABEL[f]).join(" + ")} → {r.ids.map(shortOf).join(", ")}
                      </span>
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
          <ul
            className="m-0 mt-auto flex list-none flex-col gap-1 border-t border-theme p-0 pt-2.5 text-xs"
            data-rhythm-warnings
          >
            {warnings.length ? (
              warnings.map((w) => (
                <li key={w} className="text-red-600 dark:text-red-400">
                  {w}
                </li>
              ))
            ) : (
              <li className="text-label">{DAILY_CAP_WORDS}.</li>
            )}
          </ul>
        </aside>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-theme px-4 py-3">
        <label className="inline-flex items-center gap-2 text-xs text-label">
          Time zone
          <select
            className={CONTROL}
            value={conn.rhythm.timeZone}
            onChange={(event) =>
              updatePostiz({
                rhythm: {
                  ...conn.rhythm,
                  timeZone: event.target.value,
                },
              })
            }
          >
            {zones.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={GHOST}
          title="Tuesday 9:00, Friday 19:00 and Sunday 10:00 on the accounts Export proposes, each in its usual format"
          onClick={reset}
        >
          Reset
        </button>
        <span className="ml-auto text-[11px] text-label max-sm:hidden">
          Saved as you go · Export proposes the next free send
        </span>
        <button type="button" className={INK} onClick={onClose}>
          Done
        </button>
      </div>
    </>
  );
}

function SlotEditor({
  picked,
  row,
  rows,
  accounts,
  canAddSend,
  isSend,
  onFormat,
  onMove,
  onAlso,
  onRemove,
  onDone,
  onFrom,
  onStory,
  onFollows,
  wholeSend,
  onWholeSend,
  className,
  style,
}: {
  onStory: (mode: StoryMode) => void;
  onFollows: (on: boolean) => void;
  className?: string;
  style?: React.CSSProperties;
  wholeSend: boolean;
  onWholeSend: (on: boolean) => void;
  onFrom: (from: CarouselFrom) => void;
  picked: Picked;
  row: Row | null;
  rows: Row[];
  accounts: AccountRhythms;
  canAddSend: boolean;
  isSend: (day: number, t: string) => boolean;
  onFormat: (f: SlotFormat) => void;
  onMove: (day: number, t: string) => void;
  onAlso: (id: string) => void;
  onRemove: () => void;
  onDone: () => void;
}) {
  const { slot } = picked;
  const allowed = row ? formatsFor(row.provider) : [];
  const own = accounts[picked.id]?.slots ?? [];
  const rider = isRider(own, slot);
  const base = own.find((s) => same(s, slot)) ?? slot;
  const riding = own.find((s) => riderBase(own, s) === base);
  const storyMode: StoryMode = !riding ? "none" : riding.time === slot.time ? "same" : "after";

  return (
    <section
      aria-label="Edit slot"
      style={style}
      className={clsx("flex flex-col gap-3 rounded-xl border border-foreground bg-background p-3", className)}
      data-rhythm-editor
    >
      <div className="flex items-center gap-2">
        <span className="min-w-0 truncate text-sm font-medium text-foreground">
          {row?.channel.name} · {DAY_LONG[slot.day]} {time(slot.time)}
        </span>
        <span className="font-mono text-[10px] text-label">{row ? PROVIDER_LABEL[row.provider] : ""}</span>
        <button type="button" className={clsx(GHOST, "ml-auto")} onClick={onDone}>
          Close
        </button>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className={LEGEND}>Format</span>
        <div role="radiogroup" aria-label="Format" className="inline-flex flex-wrap gap-1">
          {SLOT_FORMATS.map((f) => {
            const ok = allowed.includes(f);

            return (
              <button
                key={f}
                type="button"
                role="radio"
                aria-checked={slot.format === f}
                disabled={!ok}
                title={
                  ok
                    ? undefined
                    : `${row ? PROVIDER_LABEL[row.provider] : "This network"} does not take a ${FORMAT_LABEL[f].toLowerCase()} from Sketchbook`
                }
                onClick={() => onFormat(f)}
                className={clsx(
                  "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-35",
                  slot.format === f
                    ? "border-foreground bg-foreground text-background"
                    : "border-theme bg-background text-foreground hover:bg-hover",
                )}
              >
                <FormatDot format={f} />
                {FORMAT_LABEL[f]}
              </button>
            );
          })}
        </div>
      </div>

      {slot.format === "carousel" && (
        <label className="flex flex-col gap-1.5">
          <span className={LEGEND}>Its slides</span>
          <select
            className={CONTROL}
            value={slot.from ?? "loop"}
            onChange={(event) => onFrom(event.target.value as CarouselFrom)}
            data-rhythm-from
          >
            {CAROUSEL_FROM.map((f) => (
              <option key={f} value={f}>
                {CAROUSEL_FROM_LABEL[f]}
              </option>
            ))}
          </select>
        </label>
      )}

      {row?.provider === "instagram" && slot.format !== "story" && (
        <label className="flex flex-col gap-1.5">
          <span className={LEGEND}>A story with it</span>
          <select
            className={CONTROL}
            value={storyMode}
            onChange={(event) => onStory(event.target.value as StoryMode)}
            data-rhythm-story
          >
            <option value="none">No story</option>
            <option value="same">A story at the same time</option>
            <option value="after">{`A story ${RIDER_MINUTES} minutes later`}</option>
          </select>
        </label>
      )}

      {row?.provider === "tiktok" && (
        <label className="inline-flex items-center gap-2 text-xs text-foreground">
          <input
            type="checkbox"
            checked={slot.follows === "instagram"}
            onChange={(event) => onFollows(event.target.checked)}
            className="h-4 w-4 accent-foreground"
            data-rhythm-follows
          />
          Only on a day Instagram posts a Reel
        </label>
      )}

      {slot.format === "line" && (
        <p className="m-0 text-[11px] leading-snug text-label">
          A line is words alone: the post’s words go out with no file.
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <span className={LEGEND}>Day and time</span>
        <div className="flex flex-wrap items-center gap-2">
          <div role="radiogroup" aria-label="Day" className="inline-flex gap-1">
            {MONDAY_FIRST.map((day) => (
              <button
                key={day}
                type="button"
                role="radio"
                aria-checked={slot.day === day}
                aria-label={DAY_LONG[day]}
                disabled={!canAddSend && !isSend(day, slot.time)}
                onClick={() => onMove(day, slot.time)}
                className={clsx(
                  "grid h-8 w-8 place-items-center rounded-full border text-xs transition-colors disabled:opacity-35",
                  slot.day === day
                    ? "border-foreground bg-foreground text-background"
                    : "border-theme bg-background text-foreground hover:bg-hover",
                )}
              >
                {LETTER[day]}
              </button>
            ))}
          </div>
          <input
            type="time"
            aria-label="Time"
            className={CONTROL}
            value={slot.time}
            onChange={(event) => event.target.value && onMove(slot.day, event.target.value)}
          />
          <label className="inline-flex items-center gap-2 text-xs text-foreground">
            <input
              type="checkbox"
              checked={wholeSend}
              onChange={(event) => onWholeSend(event.target.checked)}
              className="h-4 w-4 accent-foreground"
            />
            Move the whole send
          </label>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className={LEGEND}>Same post also on · each in its own format</span>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {rows
            .filter((r) => r.channel.id !== picked.id)
            .map((r) => {
              const there = (accounts[r.channel.id]?.slots ?? []).filter(
                (s) => s.day === slot.day && s.time === slot.time,
              );

              return (
                <label key={r.channel.id} className="inline-flex items-center gap-2 text-xs text-foreground">
                  <input
                    type="checkbox"
                    checked={there.length > 0}
                    onChange={() => onAlso(r.channel.id)}
                    className="h-4 w-4 accent-foreground"
                  />
                  <span className="truncate">{r.channel.name}</span>
                  <span className="font-mono text-[10px] text-label">{PROVIDER_GLYPH[r.provider]}</span>
                  {there.length > 0 && (
                    <span className="font-mono text-[10px] text-label">
                      {there.map((s) => FORMAT_LABEL[s.format]).join(" + ")}
                    </span>
                  )}
                </label>
              );
            })}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <span className="text-[11px] text-label">
          {rider ? "Rides on the Reel at the same time: not counted." : ""}
        </span>
        <button type="button" className={clsx(GHOST, "ml-auto text-red-600 dark:text-red-400")} onClick={onRemove}>
          Remove
        </button>
      </div>
    </section>
  );
}

/**
 * The rhythm on a phone (lab 10, iteration 2, B): the week day by day instead
 * of a table that scrolls sideways — each day lists its sends, an open day
 * shows each send's accounts with their format (a select, «Remove» last), and
 * two gestures: add an account to a send, add a send on that day.
 */
function DayList({
  rows,
  accounts,
  sends,
  openDay,
  onOpenDay,
  onJoin,
  onFormat,
  canAddSend,
}: {
  rows: Row[];
  accounts: AccountRhythms;
  sends: { day: number; time: string }[];
  openDay: number;
  onOpenDay: (day: number | null) => void;
  onJoin: (id: string, day: number, t: string) => void;
  /** A slot's new format, or null to remove it. */
  onFormat: (id: string, slot: AccountSlot, format: SlotFormat | null) => void;
  canAddSend: boolean;
}) {
  const [newTime, setNewTime] = useState("12:00");
  const [newId, setNewId] = useState(rows[0]?.channel.id ?? "");

  return (
    <div className="flex flex-col sm:hidden" data-rhythm-days>
      {MONDAY_FIRST.map((day) => {
        const own = sends.filter((s) => s.day === day);
        const open = openDay === day;

        return (
          <div key={day} className="border-b border-theme">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => onOpenDay(open ? -1 : day)}
              className="flex min-h-12 w-full items-center gap-3 text-left"
            >
              <span className="w-10 text-sm font-semibold text-foreground">{DAYS[day]}</span>
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-label">
                {own.length
                  ? own.map((s) => (
                      <span key={s.time} className="inline-flex items-center gap-1">
                        {time(s.time)}
                        {rows.flatMap((r) =>
                          (accounts[r.channel.id]?.slots ?? [])
                            .filter((x) => x.day === day && x.time === s.time)
                            .map((x) => (
                              <FormatDot
                                key={r.channel.id + x.format}
                                format={x.format}
                                rider={isRider(accounts[r.channel.id].slots, x)}
                              />
                            )),
                        )}
                      </span>
                    ))
                  : "nothing"}
              </span>
              <span aria-hidden="true" className="text-label">
                {open ? "⌃" : "⌄"}
              </span>
            </button>
            {open && (
              <div className="flex flex-col gap-2 pb-3">
                {own.map((s) => {
                  const inSend = rows.filter((r) =>
                    (accounts[r.channel.id]?.slots ?? []).some((x) => x.day === day && x.time === s.time),
                  );
                  const outside = rows.filter((r) => !inSend.includes(r));

                  return (
                    <div key={s.time} className="flex flex-col gap-2 rounded-xl border border-foreground p-3">
                      <span className="flex items-baseline justify-between">
                        <strong className="text-sm text-foreground">{time(s.time)}</strong>
                        <span className="text-xs text-label">
                          {inSend.length} account{inSend.length === 1 ? "" : "s"}
                        </span>
                      </span>
                      {inSend.flatMap((r) =>
                        (accounts[r.channel.id]?.slots ?? [])
                          .filter((x) => x.day === day && x.time === s.time)
                          .map((x) => (
                            <label
                              key={r.channel.id + x.format}
                              className="grid min-h-9 grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-2"
                            >
                              <span
                                aria-hidden="true"
                                className="grid h-7 w-7 place-items-center rounded-full bg-hover font-mono text-[9px] font-semibold"
                              >
                                {PROVIDER_GLYPH[r.provider]}
                              </span>
                              <span className="truncate text-sm text-foreground">
                                {r.channel.name}
                                {isRider(accounts[r.channel.id].slots, x) && (
                                  <span className="ml-1.5 font-mono text-[10px] text-label">with the Reel</span>
                                )}
                              </span>
                              <select
                                aria-label={`${r.channel.name} at ${time(s.time)}`}
                                className={CONTROL}
                                value={x.format}
                                onChange={(event) =>
                                  onFormat(
                                    r.channel.id,
                                    x,
                                    event.target.value === "remove" ? null : (event.target.value as SlotFormat),
                                  )
                                }
                              >
                                {formatsFor(r.provider).map((f) => (
                                  <option key={f} value={f}>
                                    {FORMAT_LABEL[f]}
                                  </option>
                                ))}
                                <option value="remove">Remove</option>
                              </select>
                            </label>
                          )),
                      )}
                      {outside.length > 0 && (
                        <select
                          aria-label={`Add an account to ${time(s.time)}`}
                          className={clsx(CONTROL, "self-start border-dashed text-label")}
                          value=""
                          onChange={(event) => event.target.value && onJoin(event.target.value, day, s.time)}
                        >
                          <option value="">+ Add an account to {time(s.time)}</option>
                          {outside.map((r) => (
                            <option key={r.channel.id} value={r.channel.id}>
                              {r.channel.name} · {PROVIDER_LABEL[r.provider]}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })}
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Account of the new send"
                    className={CONTROL}
                    value={newId}
                    onChange={(event) => setNewId(event.target.value)}
                  >
                    {rows.map((r) => (
                      <option key={r.channel.id} value={r.channel.id}>
                        {r.channel.name} · {PROVIDER_GLYPH[r.provider]}
                      </option>
                    ))}
                  </select>
                  <input
                    type="time"
                    aria-label="Time of the new send"
                    className={CONTROL}
                    value={newTime}
                    onChange={(event) => event.target.value && setNewTime(event.target.value)}
                  />
                  <button
                    type="button"
                    className={GHOST}
                    disabled={!canAddSend || !newId}
                    onClick={() => onJoin(newId, day, newTime)}
                  >
                    + Add a send on {DAYS[day]}
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
