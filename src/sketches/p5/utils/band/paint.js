// ── The band, painted ───────────────────────────────────────────────────────
//
// From a small copy of the picture to a finished band on a 2D context. Shared
// by the layer's renderer and by the style tiles of its settings, so a tile
// shows what a click gives. No p5, no clock.

import { blur, frost, meanColor, pixelate, saturate, unpack } from "./glass.js";
import { OVERHANG } from "./layout.js";
import { drawLettering } from "./lettering.js";
import { groundOf } from "./readable.js";

export const cssColor = (color) => `rgb(${color.map(Math.round).join(" ")})`;

export function readsPalette(item) {
  return item.fill !== "clear" || item.edge === "gradient" || item.edge === "blocks" || item.ink === "image";
}

/** A pill over black would be black on black: its glass is a little grey. */
const FROST = 0.12;

let pane = null;

/** A 2D canvas of that size, made once and resized. */
export function canvasOf(existing, width, height, attributes) {
  const canvas = existing?.canvas ?? document.createElement("canvas");

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  return existing ?? canvas.getContext("2d", attributes);
}

/**
 * Blur and colour the part of the small copy the band can show. `picture` is
 * `{ pixels, width, height }`; the answer keeps where it starts (`from`), the
 * rows that can show (`first` to `last`), its scale, and the mean ground behind the title then behind each part of it.
 */
export function makeGlass(picture, { width, item, layout }) {
  const ratio = picture.width / width;
  const radius = Math.max(1, Math.round(item.blur * layout.u * ratio));
  const over = OVERHANG * layout.u;
  const { atTop } = layout;
  const first = atTop ? 0 : Math.max(0, Math.floor((layout.top - over) * ratio) - 1);
  const last = atTop ? Math.min(picture.height, Math.ceil((layout.bottom + over) * ratio) + 1) : picture.height;
  const pixelated = item.texture === "pixels";
  // Three passes reach three radii away; rows past that cannot show.
  const from = pixelated ? 0 : Math.max(0, first - 3 * radius);
  const to = pixelated ? picture.height : Math.min(picture.height, last + 3 * radius);
  const rows = to - from;
  let rgb = unpack(picture.pixels, picture.width, to, from);

  if (item.fill !== "flat") {
    rgb = pixelated
      ? pixelate(rgb, picture.width, rows, Math.max(2, radius), atTop)
      : blur(rgb, picture.width, rows, radius);
    saturate(rgb, item.vivid / 100);

    if (layout.pill) {
      frost(rgb, FROST);
    }
  }

  const under = ({ x, y, w, h }) =>
    meanColor(rgb, picture.width, rows, x * ratio, y * ratio - from, w * ratio, h * ratio);

  return {
    rgb,
    width: picture.width,
    rows,
    from,
    first,
    last,
    ratio,
    areas: [under(layout.whole), ...layout.parts.map(under)],
  };
}

function paintGlass(ctx, glass, width, look, smooth) {
  const { rgb, rows, from, first, last, ratio } = glass;

  pane = canvasOf(pane, glass.width, rows);

  const image = pane.createImageData(glass.width, rows);

  // Tint and veil are both straight mixes, so what they do to black and to
  // white says what they do to every pixel.
  const floor = groundOf([0, 0, 0], look);
  const gain = groundOf([255, 255, 255], look).map((value, c) => (value - floor[c]) / 255);

  for (let i = Math.max(0, first - from) * glass.width; i < glass.width * (last - from); i++) {
    image.data[i * 4] = floor[0] + gain[0] * rgb[i * 3];
    image.data[i * 4 + 1] = floor[1] + gain[1] * rgb[i * 3 + 1];
    image.data[i * 4 + 2] = floor[2] + gain[2] * rgb[i * 3 + 2];
    image.data[i * 4 + 3] = 255;
  }

  pane.putImageData(image, 0, 0);
  ctx.imageSmoothingEnabled = smooth;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(pane.canvas, 0, from / ratio, width, rows / ratio);
}

function paintEdge(ctx, { y, h }, width, kind, five, ink) {
  if (kind === "gradient") {
    const gradient = ctx.createLinearGradient(0, 0, width, 0);

    five.forEach((stop, i) => {
      gradient.addColorStop(i / 4, cssColor(stop));
    });
    ctx.fillStyle = gradient;
    ctx.fillRect(0, y, width, h);
  } else if (kind === "blocks") {
    five.forEach((block, i) => {
      const left = Math.round((i * width) / 5);

      ctx.fillStyle = cssColor(block);
      ctx.fillRect(left, y, Math.round(((i + 1) * width) / 5) - left, h);
    });
  } else {
    ctx.fillStyle = ink;
    ctx.fillRect(0, y, width, h);
  }
}

export function paintBand(ctx, { width, height, item, layout, glass, five, color, choice, title, label }) {
  const { slider } = layout;
  const ink = cssColor(choice.ink);
  const look = {
    fill: item.fill,
    color,
    side: choice.side,
    level: {
      tint: choice.tint,
      veil: choice.veil,
    },
  };

  ctx.save();
  ctx.beginPath();

  if (layout.pill) {
    const { x, y, w, h } = layout.pill;

    ctx.roundRect(x, y, w, h, h / 2);
  } else {
    ctx.rect(0, layout.top, width, layout.bottom - layout.top);
  }

  if (item.slider === "notch") {
    ctx.rect(slider.notch.x, slider.notch.y, slider.notch.w, slider.notch.h);
  }

  ctx.clip();

  if (item.fill === "flat") {
    ctx.fillStyle = cssColor(groundOf(color, look));
    ctx.fillRect(0, 0, width, height);
  } else {
    paintGlass(ctx, glass, width, look, item.texture !== "pixels");
  }

  if (item.slider === "fill") {
    ctx.fillStyle = choice.side === "dark" ? "rgb(255 255 255 / 34%)" : "rgb(0 0 0 / 34%)";
    ctx.fillRect(0, 0, slider.fill, height);
  }

  // Inside the clip: a curtain uncovers the words, it never carries them.
  drawLettering(ctx, title, {
    left: layout.title.x,
    middle: layout.title.middle,
    size: layout.title.size,
    color: ink,
  });
  drawLettering(ctx, label, {
    right: layout.label.right,
    middle: layout.label.middle,
    size: layout.label.size,
    color: ink,
  });

  if (item.slider === "line") {
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(slider.track.x, slider.track.y, slider.track.w, slider.track.h);
    ctx.globalAlpha = 1;
    ctx.fillRect(slider.bar.x, slider.bar.y, slider.bar.w, slider.bar.h);
  }

  ctx.restore();

  if (layout.edge) {
    paintEdge(ctx, layout.edge, width, item.edge, five, ink);
  }

  if (item.slider === "knob") {
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(slider.x, slider.knob.y, slider.knob.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}
