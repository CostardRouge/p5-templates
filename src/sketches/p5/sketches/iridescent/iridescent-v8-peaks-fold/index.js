import options from "@/p5/utils/options.js";
import sketch, { getP5 } from "@/p5/utils/sketch.js";
import animation from "@/p5/utils/animation.js";
import easing from "@/p5/utils/easing.js";
import probe from "@/p5/utils/probe.js";
import createSpikeMeshRenderer from "@/p5/utils/spikeMeshGpu.js";
import { easingId } from "@/p5/utils/easingGlsl.js";

import { resolveLook, materialRender, renderingSettings, drawBackground } from "../_iridescence.js";

import { formValues as defaults } from "./options";

// ─────────────────────────────────────────────────────────────────────────────
// iridescent-v8-peaks-fold
//
// The peaks family as a town seen from inside it, and the town folding up over
// its own horizon. The field is flat: blocks of spikes with straight streets
// between them, a ground under them, one tall pillar in the middle street that
// the camera follows. Nothing in the field is bent.
//
// What bends is the VIEW. Once the camera has placed a point, the point is
// turned about the camera's own horizontal axis by an angle that grows with
// its distance (`viewWarp`, spikeMeshGpu's hook): what is near stays where it
// was, what is far rises, and past a right angle the far field hangs where the
// sky was, its spikes pointing back at the lens. The straight streets are what
// make it readable — they run to the horizon, pinch there, and open again
// above it.
//
// The lens opens as the field folds, and the camera closes in by as much as
// keeps the pillar the same size (a dolly zoom): the one thing that holds
// still while everything around it stretches.
//
// The loop: the fold breathes a whole number of times, the camera sways a
// whole number of times, and the field travels a whole number of blocks —
// which maps the grid onto itself, because the terrain that decides each
// spike's height is read where the spike IS, not from which spike it is.
// ─────────────────────────────────────────────────────────────────────────────

const SPIKE_BODY = `
  uniform vec2  uBlocks;          // blocks across, along
  uniform float uBlockCells;      // spikes per block side
  uniform float uStreetCells;     // cells left empty between two blocks
  uniform float uSpacing;
  uniform float uBehind;          // how far the field runs behind the pillar
  uniform float uTravel;          // px travelled so far this loop
  uniform float uCrown;

  uniform float uSpikeLenMin;
  uniform float uSpikeLenMax;

  uniform float uHero;
  uniform float uHeroHeight;
  uniform float uHeroThickness;

  uniform float uSurfNoiseScale;
  uniform vec3  uSurfOffset;
  uniform float uSurfContrast;
  uniform int   uSurfContrastEaseId;
  uniform float uSize;

  uniform float uFoldAngle;       // radians, at the reach and beyond
  uniform float uFoldStart;
  uniform float uFoldReach;
  uniform float uFoldCurve;

  float terrain(vec3 point) {
    float n = perlinNoise(point / max(uSize, 1.0) * uSurfNoiseScale + uSurfOffset);
    float shaped = mapEase(n, 0.0, 1.0, 0.0, uSurfContrast, uSurfContrastEaseId);

    return uSurfContrast > 0.0 ? shaped / uSurfContrast : 1.0;
  }

  // A cell index → its place along one axis, in cells: blocks of uBlockCells
  // spikes with uStreetCells empty cells between two of them.
  float laneCoord(float index) {
    float block = floor(index / uBlockCells);

    return block * (uBlockCells + uStreetCells) + (index - block * uBlockCells);
  }

  // 0 at a block's edge, 1 at its heart.
  float crownAt(float index) {
    float inner = index - floor(index / uBlockCells) * uBlockCells;

    return sin(PI * (inner + 0.5) / uBlockCells);
  }

  float fieldLength() {
    return uBlocks.y * (uBlockCells + uStreetCells) * uSpacing;
  }

  // First spike to last, across.
  float fieldWidth() {
    return (uBlocks.x * (uBlockCells + uStreetCells) - uStreetCells - 1.0) * uSpacing;
  }

  // The ground is y = 0 and up is -y (p5's y points down); the pillar stands
  // at the origin, the camera behind it on +z, the field runs away on -z.
  void computeSpike(
    float col, float row,
    out vec3 base, out vec3 dir, out float len, out float radiusMul, out float extra, out float visible
  ) {
    dir = vec3(0.0, -1.0, 0.0);

    // The first cell is the pillar: it does not travel.
    if (col < 0.5 && row < 0.5) {
      base      = vec3(0.0);
      len       = uHeroHeight;
      radiusMul = uHeroThickness;
      extra     = 1.0;
      visible   = uHero;

      return;
    }

    float along = fieldLength();
    float x = laneCoord(col) * uSpacing - fieldWidth() * 0.5;
    float z = uBehind - along + mod(laneCoord(row) * uSpacing + uTravel, along);

    base      = vec3(x, 0.0, z);
    extra     = terrain(base);
    len       = mix(uSpikeLenMin, uSpikeLenMax, extra)
      * mix(1.0 - uCrown, 1.0, crownAt(col) * crownAt(row));
    radiusMul = 1.0;
    visible   = 1.0;
  }

  // The ground: t runs from behind the camera to the far end, a across.
  vec4 bodyPoint(float t, float a) {
    float margin = uSpacing * 2.0;
    float x = (a - 0.5) * (fieldWidth() + 2.0 * margin);
    float z = mix(uBehind + margin, uBehind - fieldLength() - margin, t);
    vec3 point = vec3(x, 0.0, z);

    return vec4(point, terrain(point));
  }

  // The fold. View space: x right, y down, z toward the eye, the camera at
  // the origin. A point is turned about the camera's x axis by an angle that
  // grows with its depth, so its distance to the lens never changes (the fog
  // reads the same folded or flat) and the far ground rises.
  vec3 viewWarp(vec3 q) {
    float depth = max(-q.z, 0.0);
    float s = clamp((depth - uFoldStart) / max(uFoldReach - uFoldStart, 1.0), 0.0, 1.0);
    float a = uFoldAngle * pow(s, uFoldCurve);
    float c = cos(a);
    float sn = sin(a);

    return vec3(q.x, q.y * c + q.z * sn, -q.y * sn + q.z * c);
  }
`;

const renderer = createSpikeMeshRenderer({
  spikeBody: SPIKE_BODY,
});

const radians = (degrees) => (degrees * Math.PI) / 180;
const clamp01 = (value) => Math.max(0, Math.min(1, value));

// 0 → 1 → 0 once per fold, resting `hold` of the way at each end.
function foldEnvelope(phase, fold) {
  const cycles = Math.max(1, Math.round(fold.cycles));
  const triangle = 1 - Math.abs(2 * ((phase * cycles) % 1) - 1);
  const hold = Math.max(0, Math.min(0.9, fold.hold));
  const u = clamp01((triangle - hold * 0.5) / (1 - hold));
  const ease = easing?.[fold.easing] ?? ((t) => t);

  return clamp01(ease(u));
}

// The model-view matrix (column-major) of a camera at `eye` looking along
// yaw / tilt, rolled about its own axis. p5's WEBGL convention: x right,
// y down, z toward the eye.
function viewMatrix(eye, yaw, tilt, roll) {
  const back = [Math.sin(yaw) * Math.cos(tilt), -Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt)];
  // right = down × back, with the world's down (0, 1, 0)
  const rightLength = Math.hypot(back[2], back[0]) || 1;
  const right = [back[2] / rightLength, 0, -back[0] / rightLength];
  const down = [
    back[1] * right[2] - back[2] * right[1],
    back[2] * right[0] - back[0] * right[2],
    back[0] * right[1] - back[1] * right[0],
  ];
  const c = Math.cos(roll);
  const s = Math.sin(roll);
  const r = right.map((value, i) => value * c + down[i] * s);
  const d = down.map((value, i) => -right[i] * s + value * c);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  return [
    r[0],
    d[0],
    back[0],
    0,
    r[1],
    d[1],
    back[1],
    0,
    r[2],
    d[2],
    back[2],
    0,
    -dot(r, eye),
    -dot(d, eye),
    -dot(back, eye),
    1,
  ];
}

sketch.setup(() => {}, {});

sketch.draw(() => {
  const p = getP5();
  const o = options.sketch ?? {};

  p.clear();

  const look = resolveLook(o.material, o.background);

  drawBackground(p, look.background);

  const fold = {
    ...defaults.fold,
    ...o.fold,
  };
  const lens = {
    ...defaults.lens,
    ...o.lens,
  };
  const camera = {
    ...defaults.camera,
    ...o.camera,
  };
  const travel = {
    ...defaults.travel,
    ...o.travel,
  };
  const field = {
    ...defaults.field,
    ...o.field,
  };
  const peaks = {
    ...defaults.peaks,
    ...o.peaks,
    point: {
      ...defaults.peaks.point,
      ...o.peaks?.point,
    },
  };
  const hero = {
    ...defaults.hero,
    ...o.hero,
  };
  const surface = {
    ...defaults.surface,
    ...o.surface,
  };
  const ground = {
    ...defaults.ground,
    ...o.ground,
  };
  const noise = {
    ...defaults.noise,
    ...o.noise,
  };

  const phase = animation.progression;
  const angle = animation.angle;

  // The field: an even number of blocks across, so a street runs under the
  // camera; the first cell of the grid is the pillar.
  const blockCells = Math.max(1, Math.round(field.blockCells));
  const streetCells = Math.max(0, Math.round(field.streetCells));
  const blocksAcross = Math.max(2, Math.round(field.blocksAcross / 2) * 2);
  const blocksAlong = Math.max(2, Math.round(field.blocksAlong));
  const columns = blocksAcross * blockCells;
  const rows = blocksAlong * blockCells;
  const period = (blockCells + streetCells) * field.spacing;
  const length = blocksAlong * period;
  const width = (blocksAcross * (blockCells + streetCells) - streetCells - 1) * field.spacing;

  probe("field.spikes", columns * rows, {
    label: "Spikes",
    decimals: 0,
  });

  // The fold, 0..1: its own slider, times the loop's breath when animated.
  const amount = probe("fold.amount", clamp01(fold.amount) * (fold.animated ? foldEnvelope(phase, fold) : 1), {
    label: "Fold",
    min: 0,
    max: 1,
    decimals: 2,
  });
  const foldAngle = probe("fold.angle", fold.angle * amount, {
    label: "Fold angle at the reach",
    unit: "°",
    min: 0,
    max: 170,
    decimals: 0,
  });

  // The lens opens with the fold; the camera closes in on the pillar by what
  // keeps it the same size on screen.
  const fov = probe("lens.fov", lens.fov + (lens.fovFolded - lens.fov) * amount, {
    label: "Field of view",
    unit: "°",
    min: 20,
    max: 160,
    decimals: 0,
  });
  const zoom = Math.tan(radians(lens.fov) / 2) / Math.tan(radians(fov) / 2);
  const closeness = 1 + (zoom - 1) * clamp01(lens.dolly);

  const sways = Math.round(camera.swayCycles);
  const yaw = probe("camera.yaw", camera.yawSway * Math.sin(angle * sways), {
    label: "Camera yaw",
    unit: "°",
    decimals: 1,
  });
  const roll = probe("camera.roll", camera.rollSway * Math.sin(angle * sways + Math.PI / 2) * amount, {
    label: "Camera roll",
    unit: "°",
    decimals: 1,
  });

  // Flat, the camera looks down at the pillar; folded, it looks up at the
  // seam where the field turns over.
  const tilt = probe("camera.tilt", camera.tilt + (camera.tiltFolded - camera.tilt) * amount, {
    label: "Camera tilt",
    unit: "°",
    decimals: 1,
  });

  // The camera orbits the pillar's middle: that is the point the dolly holds.
  const focusHeight = hero.height * 0.5;
  const reach = closeness * camera.distance;
  const eye = [
    Math.sin(radians(yaw)) * reach,
    -(focusHeight + closeness * (camera.height - focusHeight)),
    Math.cos(radians(yaw)) * reach,
  ];

  probe("camera.distance", reach, {
    label: "Camera distance",
    unit: "px",
    decimals: 0,
  });
  probe("camera.height", -eye[1], {
    label: "Camera height",
    unit: "px",
    decimals: 0,
  });

  const travelled = probe("travel.offset", Math.round(travel.streetsPerLoop) * period * phase, {
    label: "Travelled",
    unit: "px",
    decimals: 0,
  });

  const rendering = renderingSettings(o.rendering, {
    spikeRings: 18,
    spikeSegments: 14,
    bodyRings: 200,
    bodySegments: 48,
  });

  const size = Math.max(width, length);

  const material = materialRender(look.material, look.background, {
    scale: size,
    axis: "y",
    pixelScale: rendering.supersample,
  });

  const drift = surface.animated ? surface.drift : 0;

  renderer.render({
    view: viewMatrix(eye, radians(yaw), radians(tilt), radians(roll)),
    lens: {
      fov: radians(fov),
      near: 6,
      far: Math.max(length * 3, 20000),
    },
    grid: {
      cols: columns,
      rows,
    },
    ...rendering,
    body: ground.enabled,
    seed: noise.seed,
    octaves: noise.detail,
    falloff: noise.falloff,
    profile: {
      lengthEasing: easingId(peaks.depthEasing),
      radiusMin: peaks.point.strokeWeightMin,
      radiusMax: peaks.point.strokeWeightMax,
      radiusEasing: easingId(peaks.point.strokeWeightEasing),
    },
    ramp: material.ramp,
    shade: material.shade,
    uniforms: {
      ...material.uniforms,
      uBlocks: [blocksAcross, blocksAlong],
      uBlockCells: blockCells,
      uStreetCells: streetCells,
      uSpacing: field.spacing,
      uBehind: field.behind,
      uTravel: travelled,
      uCrown: clamp01(field.crown),
      uSpikeLenMin: peaks.spikeLengthMin,
      uSpikeLenMax: peaks.spikeLengthMax,
      uHero: hero.enabled ? 1 : 0,
      uHeroHeight: hero.height,
      uHeroThickness: hero.thickness,
      uSurfNoiseScale: surface.noiseScale,
      // p5's Perlin mirrors negative inputs: keep the samples positive.
      uSurfOffset: [surface.noiseOffset + 20 + drift * Math.cos(angle), 20, 20 + drift * Math.sin(angle)],
      uSurfContrast: surface.contrast,
      uSurfContrastEaseId: easingId(surface.contrastEasing),
      uSize: size * 0.5,
      uFoldAngle: radians(foldAngle),
      uFoldStart: fold.start,
      uFoldReach: fold.reach,
      uFoldCurve: Math.max(fold.curve, 0.05),
    },
  });
});
