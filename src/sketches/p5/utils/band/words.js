// ── What the band says ──────────────────────────────────────────────────────
//
// One band serves every slide, so its words come from the slide unless they
// were typed: a slide is named for what it shows, and a slider for the control
// it stands for. Pure.

import { formConfigAt } from "../slides/breakdown/formConfigAt.js";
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

/** The control behind a slider's source: its name, its ends, its step. */
export function sliderControl(source, form, values) {
  const config = source ? formConfigAt(form, source, values) : undefined;

  return {
    label:
      plainLabel(config?.label) || (source ? sentence(humanizeKey(String(source).split(".").pop()).toLowerCase()) : ""),
    min: Number.isFinite(config?.min) ? config.min : 0,
    max: Number.isFinite(config?.max) ? config.max : 1,
    step: Number.isFinite(config?.step) ? config.step : null,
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
 * @param { {
 *   item: { title?: string, label?: string, slider?: string },
 *   slideName?: string,
 *   sketchName?: string,
 *   control?: { label: string, step: number | null } | null,
 *   value?: number | null,
 * } } input
 */
export function bandWords({ item, slideName, sketchName, control = null, value = null }) {
  const typed = String(item.title ?? "").trim();
  const named = slideName && !FILMSTRIP_NAME.test(slideName) ? slideName : "";
  const label = String(item.label ?? "").trim();

  return {
    title: typed || (control?.label ?? "") || named || sketchTitle(sketchName),
    label: label || (control || item.slider !== "none" ? formatNumber(value, control?.step) : ""),
  };
}
