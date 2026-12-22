import type { Provider } from "../postiz/client";
import { formatDetails, formatKey, formatWord, type ExportFormat } from "./exportFormat";
import { sendDay, shortDate, type AccountState, type GallerySend, type SendAccount } from "./sends";
import type { GalleryEntry } from "./types";

/** One format of a piece, on one network — or merely exported, when `provider` is null. */
export interface FormatPill {
  key: string;
  provider: Provider | null;
  /** The accounts it went to, for the hover. */
  accounts: string[];
  state: AccountState | "exported";
  /** `Reel · 1080×1920 · 12 s · MP4`, then its date when it is not the open day's. */
  parts: string[];
}

const KIND: Record<GallerySend["kind"], string> = { reel: "Reel", post: "Post", carousel: "Carousel", story: "Story" };

/** What an account was sent: what its send recorded, else the piece's export of the same name (an older send). */
function formatOf(account: SendAccount, send: GallerySend, exports: readonly ExportFormat[]): ExportFormat | null {
  return account.format ?? exports.find((e) => e.name === send.variantName) ?? null;
}

function wordOf(account: SendAccount, send: GallerySend, format: ExportFormat | null): string {
  if (account.format === null) {
    return "Text";
  }
  if (account.story) {
    return "Story";
  }
  if (send.kind === "carousel" && (!format || (format.file === "PNG" && format.files > 1))) {
    return "Carousel";
  }

  return format ? formatWord(format) : KIND[send.kind];
}

/**
 * A piece's formats as pills: one per format and network, `sends` in the order
 * given, then what was exported and sent nowhere. A failed post says only that.
 * `day` is the day on screen, whose own posts need no date.
 */
export function formatPills(
  entry: Pick<GalleryEntry, "exports"> | null,
  sends: readonly GallerySend[],
  tz: string,
  day: string | null,
): FormatPill[] {
  const exports = entry?.exports ?? [];
  const pills = new Map<string, FormatPill>();
  const sent = new Set<string>();

  for (const send of sends) {
    for (const account of send.accounts) {
      const format = account.format === null ? null : formatOf(account, send, exports);
      const word = wordOf(account, send, format);
      const date = send.target === "draft" || sendDay(send, tz) === day ? null : shortDate(send.at, tz);
      const parts =
        account.state === "error"
          ? [word, "failed"]
          : [
              word,
              ...(format ? formatDetails(format) : []),
              ...(account.state === "draft" ? ["draft"] : date ? [date] : []),
            ];
      const key = [account.provider, account.state, ...parts].join("|");
      const known = pills.get(key);

      if (format) {
        sent.add(formatKey(format));
      }
      if (known) {
        known.accounts = [...new Set([...known.accounts, account.name])];
      } else {
        pills.set(key, { key, provider: account.provider, accounts: [account.name], state: account.state, parts });
      }
    }
  }

  return [
    ...pills.values(),
    ...exports
      .filter((e) => !sent.has(formatKey(e)))
      .map((e) => ({
        key: `exported|${formatKey(e)}`,
        provider: null,
        accounts: [],
        state: "exported" as const,
        parts: [formatWord(e), ...formatDetails(e)],
      })),
  ];
}
