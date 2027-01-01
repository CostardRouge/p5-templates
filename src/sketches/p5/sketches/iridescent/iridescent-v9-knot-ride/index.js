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
// iridescent-v9-knot-ride
//
// The peaks knot (v6) taken as a means of transport: the knot stands still and
// the CAMERA travels along its curve, inside the tube or riding above it, so
// the needles stream past and the knot's other strands cross the view.
//
// The camera's frame is the torus's own, as the needles' is: the curve lies on
// a torus whose normal is perpendicular to it everywhere, so the frame closes
// on itself after a trip with no twist to correct, and the camera comes back
// upright.
//
// The lens is aimed at a point of the curve a little ahead. A BOOST, a whole
// number of times per loop, speeds the ride up, opens the lens, closes in on
// that point by what keeps it the same size (a dolly zoom), stretches the
// depth and sweeps the needles back. One envelope drives all five, so they
// arrive together.
//
// The loop: the camera makes whole trips, the boost is integrated so the
// extra speed it gives is taken back between two boosts and the trip still
// ends where it began, and every other clock (needle flow, roll, wave, camera
// orbit and barrel roll) counts whole cycles.
// ─────────────────────────────────────────────────────────────────────────────

const SPIKE_BODY = `
  uniform float uColumns;
  uniform float uRows;
  uniform float uKnotP;
  uniform float uKnotQ;
  uniform float uMajor;
  uniform float uMinor;
  uniform float uTube;
  uniform float uBodyScale;

  uniform float uFlow;          // trips of the needles along the curve so far
  uniform float uTwist;         // turns of the rows around the tube per trip
  uniform float uRoll;          // the rows' turn around the tube, radians
  uniform float uStagger;       // 1 = every other column half a row round

  uniform float uSpikeLenMin;
  uniform float uSpikeLenMax;
  uniform float uDirection;     // 0 outward, 1 inward, 2 every other one
  uniform float uInwardReach;   // an inward needle's longest reach, × the tube radius
  uniform float uLean;          // how far a needle is swept along the curve (tan of the angle)
  uniform float uWave;
  uniform float uWaveCount;
  uniform float uWavePhase;

  uniform float uSurfNoiseScale;
  uniform vec3  uSurfOffset;
  uniform float uSurfContrast;
  uniform int   uSurfContrastEaseId;
  uniform float uSize;          // the knot's reach, to normalise the noise

  uniform float uDepthStretch;  // view-space depth × this
  uniform float uAngleScale;    // a point's angle off the lens axis × this

  vec3 knot(float u) {
    float a = TAU * uKnotP * u;
    float b = TAU * uKnotQ * u;
    float r = uMajor + uMinor * cos(b);

    return vec3(r * cos(a), r * sin(a), uMinor * sin(b));
  }

  // The point of the curve at u (in trips), its direction and the two axes
  // across it.
  void knotFrame(float u, out vec3 centre, out vec3 tangent, out vec3 n1, out vec3 n2) {
    float a = TAU * uKnotP * u;
    float b = TAU * uKnotQ * u;

    centre = knot(u);
    tangent = normalize(knot(u + 0.0005) - knot(u - 0.0005));

    vec3 normal = vec3(cos(a) * cos(b), sin(a) * cos(b), sin(b));

    n1 = normalize(normal - tangent * dot(normal, tangent));
    n2 = cross(tangent, n1);
  }

  // The terrain, 0..1, at a point of space: needles and tube read one field.
  float terrain(vec3 point) {
    float n = perlinNoise(point / max(uSize, 1.0) * uSurfNoiseScale + uSurfOffset);
    float shaped = mapEase(n, 0.0, 1.0, 0.0, uSurfContrast, uSurfContrastEaseId);

    return uSurfContrast > 0.0 ? shaped / uSurfContrast : 1.0;
  }

  void computeSpike(
    float col, float row,
    out vec3 base, out vec3 dir, out float len, out float radiusMul, out float extra, out float visible
  ) {
    float colNorm = col / uColumns;
    float u = fract(colNorm + uFlow);
    float around = row / uRows
      + uTwist * colNorm
      + uStagger * 0.5 * mod(col, 2.0) / uRows;
    float phi = TAU * around + uRoll;

    vec3 centre;
    vec3 tangent;
    vec3 n1;
    vec3 n2;

    knotFrame(u, centre, tangent, n1, n2);

    vec3 radial = n1 * cos(phi) + n2 * sin(phi);
    float inward = uDirection < 0.5 ? 0.0 : (uDirection < 1.5 ? 1.0 : mod(col + row, 2.0));

    base      = centre + radial * uTube;
    extra     = terrain(base);
    len       = mix(uSpikeLenMin, uSpikeLenMax, extra)
      * (1.0 + uWave * sin(TAU * (uWaveCount * u - uWavePhase)));

    // An inward needle keeps its place in the terrain but is scaled to the
    // room there is: it must stop short of the far wall.
    len       = mix(len, len / max(uSpikeLenMax, 1.0) * uTube * uInwardReach, inward);
    dir       = normalize(mix(radial, -radial, inward) + tangent * uLean);
    radiusMul = 1.0;
    visible   = 1.0;
  }

  // The tube: t runs along the curve, a around it.
  vec4 bodyPoint(float t, float a) {
    vec3 centre;
    vec3 tangent;
    vec3 n1;
    vec3 n2;

    knotFrame(t, centre, tangent, n1, n2);

    float phi = a * TAU;
    vec3 point = centre + (n1 * cos(phi) + n2 * sin(phi)) * uTube * uBodyScale;

    return vec4(point, terrain(point));
  }

  // The lens's own distortions, after the camera has placed a point (view
  // space: x right, y down, z toward the eye). A point keeps its distance to
  // the lens and its side of the axis; only its ANGLE off the axis is scaled.
  // Below 1 that is a fisheye, which brings what is beside and behind the
  // camera into the frame; above 1 the middle is magnified and the edges are
  // pulled out into streaks. Then the depth is stretched, which lengthens the
  // way ahead.
  vec3 viewWarp(vec3 q) {
    float dist = length(q);
    float side = length(q.xy);
    float bent = min(atan(side, -q.z) * uAngleScale, PI);
    vec2 across = side > 1e-5 ? q.xy / side : vec2(0.0);

    return vec3(across * sin(bent) * dist, -cos(bent) * dist * uDepthStretch);
  }
`;

const renderer = createSpikeMeshRenderer({
  spikeBody: SPIKE_BODY,
});

const TAU = Math.PI * 2;
const radians = (degrees) => (degrees * Math.PI) / 180;
const clamp01 = (value) => Math.max(0, Math.min(1, value));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const normalize = (a) => {
  const length = Math.hypot(a[0], a[1], a[2]) || 1;

  return [a[0] / length, a[1] / length, a[2] / length];
};

// The curve and its frame, as the shader's `knot` / `knotFrame` compute them.
function knotPoint(shape, u) {
  const a = TAU * shape.p * u;
  const b = TAU * shape.q * u;
  const r = shape.major + shape.minor * Math.cos(b);

  return [r * Math.cos(a), r * Math.sin(a), shape.minor * Math.sin(b)];
}

function knotFrame(shape, u) {
  const a = TAU * shape.p * u;
  const b = TAU * shape.q * u;
  const centre = knotPoint(shape, u);
  const tangent = normalize(add(knotPoint(shape, u + 0.0005), knotPoint(shape, u - 0.0005), -1));
  const normal = [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)];
  const n1 = normalize(add(normal, tangent, -dot(normal, tangent)));

  return {
    centre,
    tangent,
    n1,
    n2: cross(tangent, n1),
  };
}

// The curve's length, px: what turns a look-ahead in pixels into trips.
function knotLength(shape) {
  const steps = 720;
  let length = 0;
  let previous = knotPoint(shape, 0);

  for (let i = 1; i <= steps; i++) {
    const point = knotPoint(shape, i / steps);

    length += Math.hypot(point[0] - previous[0], point[1] - previous[1], point[2] - previous[2]);
    previous = point;
  }

  return length;
}

// One boost, t in 0..1: rest, rise, fall, rest — `hold` of it spent at rest.
function boostShape(t, boost) {
  const triangle = 1 - Math.abs(2 * t - 1);
  const hold = Math.max(0, Math.min(0.9, boost.hold));
  const ease = easing?.[boost.easing] ?? ((value) => value);

  return clamp01(ease(clamp01((triangle - hold) / (1 - hold))));
}

// The area under one boost from 0 to t (Simpson). The speed is 1 + the boost
// less its mean, so the distance covered needs this integral — and the camera
// is back on a whole trip when the loop ends.
function boostArea(t, boost) {
  const steps = 96;
  const h = t / steps;
  let sum = boostShape(0, boost) + boostShape(t, boost);

  for (let i = 1; i < steps; i++) {
    sum += boostShape(i * h, boost) * (i % 2 ? 4 : 2);
  }

  return (sum * h) / 3;
}

// The model-view matrix (column-major) of a camera at `eye` looking along
// `forward`, `up` being the side its head is on, rolled about its own axis.
// p5's WEBGL convention: x right, y down, z toward the eye.
function viewMatrix(eye, forward, up, roll) {
  const back = [-forward[0], -forward[1], -forward[2]];
  const right = normalize(cross(up, forward));
  const down = cross(back, right);
  const c = Math.cos(roll);
  const s = Math.sin(roll);
  const r = right.map((value, i) => value * c + down[i] * s);
  const d = down.map((value, i) => -right[i] * s + value * c);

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

const DIRECTIONS = {
  outward: 0,
  inward: 1,
  alternate: 2,
};

sketch.setup(() => {}, {});

sketch.draw(() => {
  const p = getP5();
  const o = options.sketch ?? {};

  p.clear();

  const look = resolveLook(o.material, o.background);

  drawBackground(p, look.background);

  const knot = {
    ...defaults.knot,
    ...o.knot,
  };
  const peaks = {
    ...defaults.peaks,
    ...o.peaks,
    point: {
      ...defaults.peaks.point,
      ...o.peaks?.point,
    },
  };
  const surface = {
    ...defaults.surface,
    ...o.surface,
  };
  const motion = {
    ...defaults.motion,
    ...o.motion,
  };
  const ride = {
    ...defaults.ride,
    ...o.ride,
  };
  const camera = {
    ...defaults.camera,
    ...o.camera,
  };
  const lens = {
    ...defaults.lens,
    ...o.lens,
  };
  const boost = {
    ...defaults.boost,
    ...o.boost,
  };
  const body = {
    ...defaults.body,
    ...o.body,
  };
  const noise = {
    ...defaults.noise,
    ...o.noise,
  };

  const phase = animation.progression;
  const angle = animation.angle;

  const columns = Math.max(1, Math.round(knot.columns));
  const rows = Math.max(1, Math.round(knot.rows));
  const size = knot.majorRadius + knot.minorRadius + knot.tubeRadius;
  const shape = {
    p: Math.max(1, Math.round(knot.p)),
    q: Math.round(knot.q),
    major: knot.majorRadius,
    minor: knot.minorRadius,
  };
  const length = probe("knot.length", knotLength(shape), {
    label: "Curve length",
    unit: "px",
    decimals: 0,
  });

  probe("knot.spikes", columns * rows, {
    label: "Spikes",
    decimals: 0,
  });

  // The boost, 0..1, and the area under it so far this loop.
  const boosts = Math.max(0, Math.round(boost.cycles));
  const boostAt = boosts ? (phase * boosts) % 1 : 0;
  const amount = probe("boost.amount", boosts ? boostShape(boostAt, boost) : 0, {
    label: "Boost",
    min: 0,
    max: 1,
    decimals: 2,
  });
  const boostMean = boosts ? boostArea(1, boost) : 0;
  const boostSoFar = boosts ? (Math.floor(phase * boosts) * boostMean + boostArea(boostAt, boost)) / boosts : 0;

  // Where the ride is, in trips: whole trips per loop, the boost running
  // ahead of the mean and the rest giving it back.
  const trips = Math.round(ride.trips);
  const surge = clamp01(boost.speed);
  const travelled = trips * (phase + surge * (boostSoFar - boostMean * phase));
  const position = ride.start + travelled;

  probe("ride.position", ((position % 1) + 1) % 1, {
    label: "Place on the curve",
    min: 0,
    max: 1,
    decimals: 3,
  });
  probe("ride.speed", trips * (1 + surge * (amount - boostMean)), {
    label: "Speed",
    unit: "trips / loop",
    decimals: 2,
  });

  // The lens opens with the boost; the camera closes in on the point it looks
  // at by what keeps that point the same size.
  const fov = probe("lens.fov", lens.fov + (boost.fov - lens.fov) * amount, {
    label: "Field of view",
    unit: "°",
    min: 20,
    max: 160,
    decimals: 0,
  });
  const zoom = Math.tan(radians(lens.fov) / 2) / Math.tan(radians(fov) / 2);
  const closeness = 1 + (zoom - 1) * clamp01(boost.dolly);
  const direction = trips < 0 ? -1 : 1;
  const ahead = (direction * Math.max(camera.lookAhead, 1)) / Math.max(length, 1);
  const cameraAt = position + ahead * (1 - closeness);
  const targetAt = position + ahead;

  probe("camera.dolly", (1 - closeness) * Math.max(camera.lookAhead, 1), {
    label: "Dolly in",
    unit: "px",
    decimals: 0,
  });

  // The camera's side of the tube, turning whole turns around it per loop.
  const around = radians(camera.around) + Math.round(camera.orbitTurns) * angle;
  const here = knotFrame(shape, cameraAt);
  const there = knotFrame(shape, targetAt);
  const sideHere = add(
    here.n1.map((value) => value * Math.cos(around)),
    here.n2,
    Math.sin(around),
  );
  const sideThere = add(
    there.n1.map((value) => value * Math.cos(around)),
    there.n2,
    Math.sin(around),
  );
  const eye = add(here.centre, sideHere, camera.offset);
  const target = add(there.centre, sideThere, camera.offset * clamp01(camera.level));
  const forward = normalize(add(target, eye, -1));

  const roll = probe(
    "camera.roll",
    Math.round(camera.rollTurns) * 360 * phase + camera.sway * Math.sin(angle * Math.round(camera.swayCycles)),
    {
      label: "Camera roll",
      unit: "°",
      decimals: 1,
    },
  );

  const depthStretch = probe("lens.stretch", lens.stretch + (boost.stretch - lens.stretch) * amount, {
    label: "Depth stretch",
    unit: "×",
    decimals: 2,
  });
  const lean = probe("peaks.lean", peaks.lean + (boost.lean - peaks.lean) * amount, {
    label: "Needle sweep",
    unit: "°",
    decimals: 0,
  });

  // The tube is long and thin: many rings along it, few segments around.
  const rendering = renderingSettings(o.rendering, {
    spikeRings: 32,
    spikeSegments: 16,
    bodyRings: 220,
    bodySegments: 20,
  });

  const reach = size + peaks.spikeLengthMax;
  const material = materialRender(look.material, look.background, {
    scale: reach,
    axis: "z",
    pixelScale: rendering.supersample,
  });

  // The terrain drifts on a circle, so it is back where it started.
  const drift = surface.animated ? surface.drift : 0;

  renderer.render({
    view: viewMatrix(eye, forward, sideHere, radians(roll)),
    lens: {
      fov: radians(fov),
      near: Math.max(lens.near, 0.1),
      far: Math.max(reach * 6 * Math.max(depthStretch, 1), 4000),
    },
    grid: {
      cols: columns,
      rows,
    },
    ...rendering,
    body: body.enabled,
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
      uColumns: columns,
      uRows: rows,
      uKnotP: shape.p,
      uKnotQ: shape.q,
      uMajor: shape.major,
      uMinor: shape.minor,
      uTube: knot.tubeRadius,
      uBodyScale: body.scale,
      uFlow: Math.round(motion.flowTrips) * phase,
      uTwist: Math.round(knot.twist),
      uRoll: Math.round(motion.rollTurns) * angle,
      uStagger: knot.stagger ? 1 : 0,
      uSpikeLenMin: peaks.spikeLengthMin,
      uSpikeLenMax: peaks.spikeLengthMax,
      uDirection: DIRECTIONS[peaks.direction] ?? 0,
      uInwardReach: clamp01(peaks.inwardReach),
      // Swept BACK: against the way the camera goes.
      uLean: -direction * Math.tan(radians(Math.max(-80, Math.min(80, lean)))),
      uWave: motion.wave,
      uWaveCount: Math.round(motion.waveCount),
      uWavePhase: Math.round(motion.waveSpeed) * phase,
      uSurfNoiseScale: surface.noiseScale,
      // p5's Perlin mirrors negative inputs: keep the samples positive.
      uSurfOffset: [surface.noiseOffset + 20 + drift * Math.cos(angle), 20 + drift * Math.sin(angle), 20],
      uSurfContrast: surface.contrast,
      uSurfContrastEaseId: easingId(surface.contrastEasing),
      uSize: size,
      uDepthStretch: Math.max(depthStretch, 0.05),
      uAngleScale: lens.fisheye >= 0 ? 1 / (1 + lens.fisheye) : 1 - lens.fisheye,
    },
  });
});
