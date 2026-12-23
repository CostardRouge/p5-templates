// ─── Site Identity ────────────────────────────────────────────────────────────
export const SITE_NAME = "Sketchbook";
export const SITE_SHORT_NAME = "Sketchbook";
export const SITE_TAGLINE = "a studio for generative art and creative coding.";
export const SITE_DESCRIPTION =
  "Generative art and creative coding sketches built on p5.js, GSAP, and Three.js. Tweak parameters in a live editor, then export images or record full animations to video — never leaving the browser.";

// What a search result shows for the home page, so both say what people type:
// "generative art" is the term that brings visitors to the author's sites, and
// a bare "Sketchbook" says nothing of what this is. Kept under ~60 and ~180
// characters, past which a result page cuts them.
export const HOME_TITLE = `${SITE_NAME}: generative art and creative coding studio`;
export const HOME_DESCRIPTION =
  "Make generative art in the browser: hundreds of creative coding sketches in p5.js, GSAP and Three.js. Tune them live with sliders, sound or a camera, then export images and video.";

// ─── Canonical origin ─────────────────────────────────────────────────────────
// The domain the site is actually served from, hardcoded on purpose: it is the
// fallback for `getBaseUrl()` in any production build, so a build that forgot
// `NEXT_PUBLIC_SITE_URL` still emits real canonicals instead of localhost.
//
// Same rationale as the Umami defaults in `lib/analytics/umami.ts`, which name
// this host too — a value that is not secret, appears in the page HTML anyway,
// and whose absence breaks something silently belongs in the repo with an env
// var to override it, not in an env var alone.
export const SITE_URL = "https://p5.steeve.website";

// ─── Author / Publisher ───────────────────────────────────────────────────────
export const SITE_AUTHOR = "Steeve Pommier";

// The source repository, linked from the home page's footer and the legal
// notice. Still the p5-templates slug until the repo itself is renamed (see
// TODO.md, "Rename follow-ups") — GitHub will redirect the old URL afterwards.
export const SOURCE_URL = "https://github.com/CostardRouge/p5-templates";

// ─── Locale & Category ───────────────────────────────────────────────────────
export const SITE_LOCALE = "en_US";
export const SITE_CATEGORY = "technology";

// ─── SEO Keywords ─────────────────────────────────────────────────────────────
export const SITE_KEYWORDS: string[] = [
  "generative art",
  "generative art sketches",
  "generative art generator",
  "creative coding",
  "creative coding sketches",
  "sketchbook",
  "video generator",
  "p5.js",
  "GSAP animation",
  "Three.js",
  "motion graphics",
  "video recording",
  "video export",
  "animation editor",
  "social media visuals",
  "content creation tool",
  "audio reactive visuals",
  "face tracking visuals",
  "hand tracking visuals",
  "parameter modulation",
  "batch video export",
  "browser video recorder",
];

// ─── Default Open Graph Image ─────────────────────────────────────────────────
export const OG_IMAGE = {
  path: "/assets/images/icon-512x512.png",
  width: 512,
  height: 512,
  alt: `${SITE_NAME} — ${SITE_TAGLINE}`,
};

// ─── Theme Colors ─────────────────────────────────────────────────────────────
export const THEME_COLOR_LIGHT = "#ffffff";
export const THEME_COLOR_DARK = "#000000";

// ─── App Feature List (for JSON-LD WebApplication) ───────────────────────────
// Kept in step with the studio tour on the home page
// (`components/StudioFeatures/features.ts`): if a feature is worth showing
// there, it belongs here too.
export const APP_FEATURE_LIST = [
  "p5.js sketch rendering",
  "GSAP animation sequences",
  "Three.js 3D scene rendering",
  "Parameter form generated from each sketch",
  "Image, video and audio drop-zones",
  "Parameters bound to audio, camera, hands, face, MIDI and gamepad input",
  "Oscillator, ramp, sequence, noise and random modulation generators",
  "Layered modulation with per-layer weight, blend, mute and solo",
  "Text, image, QR code, specs and breakdown overlays",
  "Live telemetry overlays: badge, gauge, sparkline, counter, crosshairs, swatch, bounding box",
  "Slides — per-sketch variants with their own size and layers",
  "Montage slides that morph the other slides into one another",
  "Batch export of several sizes at once",
  "Video recording and export to mp4, webm and gif",
  "PNG stills and png frame sequences",
  "Headless server-side rendering queue",
  "Settings import and export as JSON",
  "Shareable links and embeddable iframes",
  "Presentation and fullscreen modes",
];
