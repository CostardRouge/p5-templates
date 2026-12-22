import clsx from "clsx";
import { Download } from "lucide-react";

import { PROVIDER_GLYPH } from "@/components/ChannelChip";
import type { FormatPill } from "@/lib/gallery/formatPills";
import { PROVIDER_LABEL, type Provider } from "@/lib/postiz/client";
import { STATE_WORD } from "./marks";

/** Each network's contour, and the fill behind its two letters. */
const LOOK: Record<Provider, { edge: string; fill: string }> = {
  instagram: { edge: "border-[#d62f74]", fill: "bg-[linear-gradient(100deg,#cf4d2c,#c9256b_55%,#8134af)]" },
  tiktok: { edge: "border-[#27b9b4]", fill: "bg-[linear-gradient(100deg,#0a716e,#111_40%,#111_62%,#c01c43)]" },
  youtube: { edge: "border-[#e02020]", fill: "bg-[#d00000]" },
  threads: { edge: "border-neutral-400", fill: "bg-neutral-800" },
  x: { edge: "border-neutral-400", fill: "bg-black" },
  bluesky: { edge: "border-[#1185fe]", fill: "bg-[#0b6fd6]" },
  other: { edge: "border-neutral-500", fill: "bg-neutral-600" },
};

function Pill({ pill }: { pill: FormatPill }) {
  const { provider, state } = pill;
  const look = provider ? LOOK[provider] : { edge: "border-neutral-500", fill: "bg-hover text-foreground" };
  const edge = state === "error" ? "border-red-500" : look.edge;
  const title = provider
    ? `${PROVIDER_LABEL[provider]} (${pill.accounts.join(", ")}) · ${STATE_WORD[state as keyof typeof STATE_WORD]}`
    : "Exported, not posted";

  return (
    <span
      title={title}
      data-format-pill={provider ?? "exported"}
      data-state={state}
      className={clsx(
        "inline-flex max-w-full overflow-hidden rounded-full border bg-background text-[11.5px] leading-5 tabular-nums",
        edge,
        (state === "queue" || state === "draft") && "border-dashed",
      )}
    >
      <span
        className={clsx(
          "grid shrink-0 place-items-center border-r pl-2 pr-1.5 text-[10px] font-bold",
          edge,
          look.fill,
          provider && "text-white",
        )}
      >
        <span className="sr-only">{provider ? PROVIDER_LABEL[provider] : "Exported"}</span>
        <span aria-hidden="true">{provider ? PROVIDER_GLYPH[provider] : <Download className="h-3 w-3" />}</span>
      </span>
      <span
        className={clsx(
          "min-w-0 truncate pl-1.5 pr-2.5",
          state === "error" ? "text-red-600 dark:text-red-400" : "text-foreground/80",
        )}
      >
        {pill.parts.join(" · ")}
      </span>
    </span>
  );
}

/** A piece's formats, each a pill as wide as what it says; past `max`, a count (the sketch's sheet shows them all). */
export default function FormatPills({
  pills,
  max = Number.POSITIVE_INFINITY,
  className,
}: {
  pills: readonly FormatPill[];
  max?: number;
  className?: string;
}) {
  if (!pills.length) {
    return null;
  }

  const shown = pills.length > max ? pills.slice(0, max) : pills;

  return (
    <span className={className}>
      {shown.map((pill) => (
        <Pill key={pill.key} pill={pill} />
      ))}
      {pills.length > shown.length && (
        <span className="pl-2 text-[11.5px] leading-5 text-label">+{pills.length - shown.length} more</span>
      )}
    </span>
  );
}
