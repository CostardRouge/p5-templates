// ── What the band says ──────────────────────────────────────────────────────
//
// One band serves every slide, so its words come from the slide unless they
// were typed: a slide is named for what it shows, and a slider for the control
// it stands for. Pure.

import { isProbeSource, probeSourceName } from "../hud/keyPaths.js";
import { formConfigAt } from "../slides/breakdown/formConfigAt.js";
import { numericRange } from "../slides/breakdown/startValues.js";
import { plainLabel } from "../slides/breakdown/names.js";
import { humanizeKey } from "../slides/breakdown/format.js";

// The letters the filmstrip gives by itself ("A", "B-1"): places, not names.
const FILMSTRIP_NAME = /^[A-Z]{1,2}\d*(-\d+)?$/;

const sentence = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** "iridescent-v6-peaks-knot" → "Peaks knot"; a name without version stays whole. */
export function sketchTitle(name) {
  const bare = String(name ?? "")
    .split("/")
    .pop();
  const [, after] = /-v\d+(?:-(.+))?$/.exec(bare) ?? [];

  return sentence((after ?? bare.replace(/-v\d+$/, "")).replaceAll("-", " ").trim());
}

const finite = (value) => (Number.isFinite(value) ? value : null);

/**
 * What stands behind a slider's source: its name, its ends, its step. An end
 * nobody gave is null, never a guess: 0 to 1 put every value under zero at one
 * end and most of the others at the other. `meta` is what a probe says of itself.
 *
 * @param { string } source
 * @param { object } [form]
 * @param { object } [values]
 * @param { { label?: string, min?: number, max?: number, decimals?: number } | null } [meta]
 */
export function sliderControl(source, form, values, meta = null) {
  const path = isProbeSource(source) ? probeSourceName(source) : String(source ?? "");
  const last = path.split(".").pop();
  const config = isProbeSource(source) ? null : formConfigAt(form, path, values);
  // One axis of a pad: the pad holds the range, and it goes under zero unless told not to.
  const pad = config ? null : formConfigAt(form, path.slice(0, -last.length - 1), values);
  const range = numericRange(config, null) ?? numericRange(pad, last) ?? config ?? meta;
  const decimals = finite(meta?.decimals);

  return {
    label: plainLabel(config?.label ?? meta?.label) || (path ? sentence(humanizeKey(last).toLowerCase()) : ""),
    min: finite(range?.min),
    max: finite(range?.max),
    step: finite(range?.step) ?? (decimals === null ? null : 10 ** -decimals),
  };
}

/** A value as its control shows it: no more decimals than its step has. */
export function formatNumber(value, step) {
  if (!Number.isFinite(value)) {
    return "";
  }

  const decimals = step ? (String(step).split(".")[1]?.length ?? 0) : 2;

  return String(Number(value.toFixed(Math.min(decimals, 4))));
}

/**
 * `item.words` says whose words: the band's own, or those of the step on
 * screen (slides/step.js), which it reads as they come.
 *
 * @param { {
 *   item: { title?: string, label?: string, slider?: string, words?: string },
 *   step?: { title: string, label: string } | null,
 *   slideName?: string,
 *   sketchName?: string,
 *   control?: { label: string, step: number | null } | null,
 *   value?: number | null,
 * } } input
 */
export function bandWords({ item, slideName, sketchName, control = null, value = null, step = null }) {
  // Following, a step's words come first and the band's own fill what it leaves out.
  const followed = item.words === "steps" ? step : null;
  const typed = followed?.title || String(item.title ?? "").trim();
  const named = slideName && !FILMSTRIP_NAME.test(slideName) ? slideName : "";
  const label = followed?.label || String(item.label ?? "").trim();

  return {
    title: typed || (control?.label ?? "") || named || sketchTitle(sketchName),
    label: label || (control || item.slider !== "none" ? formatNumber(value, control?.step) : ""),
  };
}
