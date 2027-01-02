/**
 * What stands around a sketch seen whole, made from the sketch itself.
 *
 *   tone   the mean color of its upper half, down to that of its lower half
 *   edges  the same from its first and last rows: the sketch goes on past its frame
 *   soft   its blurred copy
 *
 * Shrunk to a few pixels, then grown in steps. No pixel is read back, which a
 * blur would do on every frame, waiting for the graphics card each time. Each
 * step is a whole canvas onto a whole canvas: cropping and shrinking at once
 * lets the browser mix in what lies outside the crop.
 */
/** By halves: each pixel is then the exact mean of four, whatever the browser. */
const DOWN = [512, 256, 128, 64, 32];
const SOFT = [8, 24, 96, 270];

/** `known` is the last ground, its canvases used again. */
export function groundOf(known, picture, kind) {
  const ratio = picture.height / picture.width;
  const chain = known?.kind === kind ? known.chain : [];
  let count = 0;

  const copy = (from, width, height, draw) => {
    chain[count] ??= document.createElement("canvas");

    const canvas = chain[count++];

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const ctx = canvas.getContext("2d");

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, width, height);
    if (draw) {
      draw(ctx);
    } else {
      ctx.drawImage(from, 0, 0, width, height);
    }

    return canvas;
  };
  const resize = (from, sizes) => sizes.reduce((canvas, [width, height]) => copy(canvas, width, height), from);
  const small = resize(
    picture,
    DOWN.map((side) => [side, side]),
  );

  if (kind === "soft") {
    const canvas = resize(
      small,
      SOFT.map((side) => [side, Math.max(2, Math.round(side * ratio))]),
    );

    return { kind, chain, canvas };
  }

  const rows = kind === "edges" ? 1 : small.height / 2;
  const halves = [16, 8, 4, 2, 1].map((side) => [side, Math.max(1, Math.round((side * rows) / small.width))]);
  const [top, bottom] = [0, small.height - rows].map((y) =>
    resize(
      copy(null, small.width, rows, (ctx) => ctx.drawImage(small, 0, -y)),
      halves,
    ),
  );
  const pair = copy(null, 1, 2, (ctx) => {
    ctx.drawImage(top, 0, 0);
    ctx.drawImage(bottom, 0, 1);
  });

  return { kind, chain, canvas: resize(pair, [[2, 256]]) };
}
