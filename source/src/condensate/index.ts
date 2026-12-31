/**
 * THE THIRD KNOCK · P14 Local Steam Condensation Layer (src/condensate/index.ts).
 * Contract version: le-peletier/1.
 *
 * Optically distinct, translucent, wispy vapour formed strictly where real water
 * jet arcs strike genuinely heated masonry surfaces.
 *
 * Architectural contract:
 *  - Exports `createCondensate(routes, quality)` returning `{ root, apply, dispose }`.
 *  - Imports `StreetReading` strictly as a type (`import type`).
 *  - Zero runtime imports of `Streams`, `src/street/**`, or cameras.
 *  - Reused contacts and uniforms, zero textures, 1 draw call total for up to 3 jets.
 *  - Triangle budget: 840 tris (low <= 1300), 2400 tris (high <= 3600).
 *  - Kinematics use screen time and a bounded record of past hot contact (pause-safe, A->B->A identical).
 *
 * Illustrative artistic model only — NO 1873 thermometry or fire-safety engineering claims.
 */
import * as T from 'three';
import type { Quality } from '../contracts/index';
import type { StreetReading, StreetSource } from '../director/streetTime';
import { makeArrival } from './arrival';

export interface CondensateRoute {
  readonly start: readonly number[];
  readonly target: readonly number[];
}

export type CondensateZone = 'foyer' | 'hall' | 'stage' | 'none';

export interface CondensateSample {
  readonly active: boolean;
  readonly zone: CondensateZone;
  readonly hitPoint: readonly [number, number, number] | null;
  readonly normal: readonly [number, number, number] | null;
  readonly u: number;
  readonly flightSeconds: number;
  readonly contactFactor: number;
  readonly proximityFactor: number;
  readonly surfaceHeat: number;
  readonly intensity: number;
}

export interface CondensateLayer {
  readonly root: T.Group;
  apply(s: StreetReading, hits: readonly T.Vector4[], reach: number, source?: StreetSource): void;
  dispose(): void;
}

const GRAVITY = 9.81;
const MIN_WATER_POWER = 0.02;
const MIN_INTENSITY = 0.004;
const MAX_ROUTES = 3;

const BASIS_TEXT =
  'Illustrative local steam condensation at hot masonry jet impacts (no 1873 thermometry; motif from fire §§9, 13, 219, 222)';

// Known G8 heated facade/wall opening anchors (world metres, street frame).
// Used solely to gate condensation by proximity to an actual heated bay/cornice.
const FOYER_OPENINGS: readonly (readonly [number, number, number])[] = Object.freeze([
  [-15.6, 12.2, -0.35],
  [-10.4, 12.2, -0.35],
  [-5.2, 12.2, -0.35],
  [0.0, 12.2, -0.35],
  [5.2, 12.2, -0.35],
  [10.4, 12.2, -0.35],
  [15.6, 12.2, -0.35],
  [-5.16, 13.91, -2.3],
  [4.91, 13.85, -3.8],
]);

const HALL_OPENINGS: readonly (readonly [number, number, number])[] = Object.freeze([
  [-14.6, 15.93, -10.96],
  [-14.6, 15.93, -15.36],
  [-14.6, 15.93, -19.76],
  [-14.6, 15.93, -24.16],
  [-14.6, 15.93, -28.56],
  [14.6, 15.93, -10.96],
  [14.6, 15.93, -15.36],
  [14.6, 15.93, -19.76],
  [14.6, 15.93, -24.16],
  [14.6, 15.93, -28.56],
  [-8.2, 24.03, -15.19],
]);

const STAGE_OPENINGS: readonly (readonly [number, number, number])[] = Object.freeze([
  [-14.6, 15.42, -37.1],
  [-14.6, 15.42, -41.2],
  [-14.6, 15.42, -45.3],
  [-14.6, 15.42, -49.4],
  [-14.6, 15.42, -53.5],
  [14.6, 15.42, -37.1],
  [14.6, 15.42, -41.2],
  [14.6, 15.42, -45.3],
  [14.6, 15.42, -49.4],
  [14.6, 15.42, -53.5],
  [-6.6, 25.93, -40.0],
  [5.1, 26.77, -48.66],
]);

function clamp01(x: number): number {
  if (!Number.isFinite(x) || x <= 0) return 0;
  return x >= 1 ? 1 : x;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function flightDuration(i: number): number {
  return i === 2 ? 1.22 : 1.55;
}

function evalArcPoint(
  route: CondensateRoute,
  i: number,
  u: number,
  point: [number, number, number],
): void {
  const a = route.start;
  const b = route.target;
  const dur = flightDuration(i);
  const bend = 0.125 * GRAVITY * dur * dur;
  point[0] = a[0]! + u * (b[0]! - a[0]!);
  point[1] = a[1]! + u * (b[1]! - a[1]!) + 4 * bend * u * (1 - u);
  point[2] = a[2]! + u * (b[2]! - a[2]!);
}

function isValidVec3(arr: readonly number[] | undefined): arr is readonly [number, number, number] {
  return (
    Array.isArray(arr) &&
    arr.length >= 3 &&
    Number.isFinite(arr[0]) &&
    Number.isFinite(arr[1]) &&
    Number.isFinite(arr[2])
  );
}

function minDist(
  px: number,
  py: number,
  pz: number,
  anchors: readonly (readonly [number, number, number])[],
): number {
  let best2 = Infinity;
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i]!;
    const dx = px - a[0];
    const dy = py - a[1];
    const dz = pz - a[2];
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < best2) best2 = d2;
  }
  return Math.sqrt(best2);
}

type Signals = Pick<StreetReading, 'heat' | 'embers' | 'water'>;
type Contact = {
  point: [number, number, number];
  normal: [number, number, number];
  zone: CondensateZone;
  roofShare: number;
  proximity: number;
  u: number;
  flightSeconds: number;
  factor: number;
  heat: number;
  intensity: number;
};

function newContact(): Contact {
  return {
    point: [0, 0, 0], normal: [0, 1, 0], zone: 'none', roofShare: 0, proximity: 0,
    u: 2, flightSeconds: 0, factor: 0, heat: 0, intensity: 0,
  };
}

function locate(site: Contact): void {
  const [px, py, pz] = site.point;
  site.roofShare = 0;
  if (pz > -6.6 && pz <= 4.0 && Math.abs(px) <= 26.5 && py >= 0.4 && py <= 19.0) {
    site.zone = 'foyer';
    site.proximity = 1 - smoothstep(1.2, 8.5, minDist(px, py, pz, FOYER_OPENINGS));
  } else if (pz <= -6.6 && pz > -33.0 && Math.abs(px) <= 16.5 && py >= 0.4 && py <= 28.0) {
    const sideX = px < 0 ? -14.6 : 14.6;
    const clampedZ = Math.max(-28.5, Math.min(-10.5, pz));
    const dCornice = Math.hypot(px - sideX, py - 20.3, pz - clampedZ);
    const d = Math.min(dCornice, minDist(px, py, pz, HALL_OPENINGS));
    site.zone = 'hall';
    site.proximity = 1 - smoothstep(0.8, 7.5, d);
    site.roofShare = smoothstep(14.0, 21.0, py);
  } else if (pz <= -33.0 && pz >= -58.5 && Math.abs(px) <= 16.5 && py >= 0.4 && py <= 29.0) {
    site.zone = 'stage';
    site.proximity = 1 - smoothstep(1.0, 8.0, minDist(px, py, pz, STAGE_OPENINGS));
  } else {
    site.zone = 'none';
    site.proximity = 0;
  }
}

// Current and prior contact use the same local signals and thresholds.
function surfaceHeat(site: Contact, s: Signals, foyer: number): number {
  if (site.zone === 'foyer') return clamp01(foyer);
  if (site.zone === 'hall') {
    const mix = site.roofShare;
    const activeHeat = clamp01((0.82 - 0.20 * mix) * clamp01(s.heat?.hall ?? 0)
      + (0.20 + 0.35 * mix) * clamp01(s.heat?.roof ?? 0));
    return Math.max(activeHeat, 0.55 * clamp01(s.embers?.hall ?? 0));
  }
  if (site.zone === 'stage') {
    return Math.max(clamp01(s.heat?.stage ?? 0), 0.50 * clamp01(s.embers?.stage ?? 0));
  }
  return 0;
}

function factor(water: number, margin: number): number {
  return smoothstep(0.0, 0.22, margin) * smoothstep(MIN_WATER_POWER, 0.24, water);
}

function strength(site: Contact, contact: number, heat: number): number {
  const raw = contact * site.proximity * smoothstep(0.08, 0.85, heat);
  return raw >= MIN_INTENSITY ? raw : 0;
}

function wasHot(site: Contact, s: Signals, foyer: number, reach: number): boolean {
  const contact = factor(s.water, reach - site.flightSeconds);
  return contact > 0 && strength(site, contact, surfaceHeat(site, s, foyer)) > 0;
}

/** Write one reusable contact for the render path. A cold but valid impact
 * still has useful coordinates and a normal for diagnostics. */
function sampleInto(
  site: Contact, route: CondensateRoute, i: number, s: StreetReading,
  hit: T.Vector4 | undefined, reach: number,
): boolean {
  site.u = 2;
  if (!route || !isValidVec3(route.start) || !isValidVec3(route.target) || !hit) return false;
  const u = site.u = hit.w;
  if (!Number.isFinite(u) || u <= 0 || u > 1) return false;
  const water = clamp01(s?.water);
  const flight = site.flightSeconds = u * flightDuration(i);
  if (water <= MIN_WATER_POWER || !Number.isFinite(reach) || reach <= flight) return false;
  const nLen = Math.hypot(hit.x, hit.y, hit.z);
  if (!Number.isFinite(nLen) || nLen < 0.5) return false;
  const invN = 1 / nLen;
  site.normal[0] = hit.x * invN;
  site.normal[1] = hit.y * invN;
  site.normal[2] = hit.z * invN;
  evalArcPoint(route, i, u, site.point);
  if (!Number.isFinite(site.point[0]) || !Number.isFinite(site.point[1]) || !Number.isFinite(site.point[2])) return false;
  locate(site);
  site.factor = factor(water, reach - flight);
  site.heat = surfaceHeat(site, s, s.foyer?.heat ?? 0);
  site.intensity = strength(site, site.factor, site.heat);
  return true;
}

function emptySample(u = 2): CondensateSample {
  return {
    active: false,
    zone: 'none',
    hitPoint: null,
    normal: null,
    u: Number.isFinite(u) ? u : 2,
    flightSeconds: 0,
    contactFactor: 0,
    proximityFactor: 0,
    surfaceHeat: 0,
    intensity: 0,
  };
}

/**
 * Pure deterministic evaluator for tests, audits, and diagnostics.
 * Never mutates `routes`, `s`, or `hits`.
 */
export function evaluateCondensate(
  routes: readonly CondensateRoute[],
  s: StreetReading,
  hits: readonly T.Vector4[],
  reach: number,
): readonly CondensateSample[] {
  const count = Math.min(Array.isArray(routes) ? routes.length : 0, MAX_ROUTES);
  const out: CondensateSample[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const site = newContact();
    if (!sampleInto(site, routes[i]!, i, s, Array.isArray(hits) ? hits[i] : undefined, reach)) {
      out[i] = emptySample(site.u);
      continue;
    }
    out[i] = {
      active: site.intensity > 0,
      zone: site.zone,
      hitPoint: site.point,
      normal: site.normal,
      u: site.u,
      flightSeconds: site.flightSeconds,
      contactFactor: site.factor,
      proximityFactor: site.proximity,
      surfaceHeat: site.heat,
      intensity: site.intensity,
    };
  }

  return out;
}

// Deterministic Mulberry32 PRNG (no Math.random()).
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildGeometry(routeCount: number, high: boolean): T.BufferGeometry {
  const quadsPerRoute = high ? 400 : 140; // 3 routes -> 2400 tris (high) / 840 tris (low)
  const totalQuads = Math.max(1, routeCount) * quadsPerRoute;
  const positions = new Float32Array(totalQuads * 4 * 3);
  const wispAttr = new Float32Array(totalQuads * 4 * 4);
  const curlAttr = new Float32Array(totalQuads * 4 * 4);
  const indices = new Uint16Array(totalQuads * 6);

  const corners: readonly (readonly [number, number])[] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];

  let qIdx = 0;
  for (let r = 0; r < routeCount; r++) {
    const rng = seeded(187314 + r * 997);
    for (let j = 0; j < quadsPerRoute; j++, qIdx++) {
      const s0 = rng();
      const s1 = rng();
      const s2 = rng() * Math.PI * 2;
      const s3 = rng();
      const c0 = (rng() - 0.5) * 2;
      const c1 = (rng() - 0.5) * 2;
      const c2 = (rng() - 0.5) * 2.1;
      const c3 = rng();

      const vBase = qIdx * 4;
      for (let c = 0; c < 4; c++) {
        const pOff = (vBase + c) * 3;
        positions[pOff] = corners[c]![0];
        positions[pOff + 1] = corners[c]![1];
        positions[pOff + 2] = r;

        const wOff = (vBase + c) * 4;
        wispAttr[wOff] = s0;
        wispAttr[wOff + 1] = s1;
        wispAttr[wOff + 2] = s2;
        wispAttr[wOff + 3] = s3;

        curlAttr[wOff] = c0;
        curlAttr[wOff + 1] = c1;
        curlAttr[wOff + 2] = c2;
        curlAttr[wOff + 3] = c3;
      }

      const iOff = qIdx * 6;
      indices[iOff] = vBase;
      indices[iOff + 1] = vBase + 1;
      indices[iOff + 2] = vBase + 2;
      indices[iOff + 3] = vBase;
      indices[iOff + 4] = vBase + 2;
      indices[iOff + 5] = vBase + 3;
    }
  }

  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(positions, 3));
  geo.setAttribute('wisp', new T.BufferAttribute(wispAttr, 4));
  geo.setAttribute('curl', new T.BufferAttribute(curlAttr, 4));
  geo.setIndex(new T.BufferAttribute(indices, 1));
  return geo;
}

const VERTEX_SHADER = `
  uniform vec4 hitPos[MAX_ROUTES];
  uniform vec4 hitNorm[MAX_ROUTES];
  uniform float uTime;
  uniform float sourceAge[MAX_ROUTES];
  attribute vec4 wisp;
  attribute vec4 curl;
  varying vec2 vUv;
  varying vec4 vMeta; // x = fade phase, y = intensity, z = localHeat, w = seed

  void main() {
    int idx = int(position.z + 0.5);
    vec4 hp = hitPos[idx];
    float intensity = hp.w;
    float elapsed = sourceAge[idx];
    if (intensity <= 0.003 || elapsed <= 0.0) {
      vUv = vec2(0.0);
      vMeta = vec4(1.0, 0.0, 0.0, 0.0);
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    vec4 hn = hitNorm[idx];
    vec3 n = normalize(hn.xyz);
    vec3 tA = normalize(cross(n, abs(n.y) < 0.85 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    vec3 tB = cross(n, tA);

    float life = mix(0.95, 2.15, wisp.y);
    // Keep the original fade at each phase wrap. Distribute the centers
    // across the time since first hot contact so no old plume appears on
    // the very first frame. Once mature, age equals the original cycle.
    float cycle = fract(wisp.x + uTime / life) * life;
    float age = cycle * min(1.0, elapsed / life);
    float openFan = smoothstep(0.0, 0.42, elapsed);
    float tau = age / life;

    // Gentle normal rebound damped rapidly so steam hugs the wet masonry
    // without billowing into the street or covering nozzle crews.
    float nRebound = 0.025 + (0.14 + 0.34 * curl.w) * (1.0 - exp(-3.4 * age));
    float spread = (0.11 + 0.42 * pow(tau, 0.72)) * (0.65 + 0.35 * intensity);
    float swirlA = curl.x * spread + 0.11 * sin(uTime * 1.9 + wisp.z + tau * 5.0);
    float swirlB = curl.y * spread + 0.11 * cos(uTime * 1.6 + wisp.z * 1.3 + tau * 4.5);
    float rise = (0.50 + 1.15 * wisp.w) * pow(age, 1.08) * (0.65 + 0.35 * intensity);

    vec3 offset = n * nRebound + tA * (swirlA * openFan) + tB * (swirlB * openFan) + vec3(0.0, rise, 0.0);
    // Strict wall-side clip: push behind-wall drift back outside along normal.
    float alongN = dot(offset, n);
    if (alongN < 0.018) offset += n * (0.018 - alongN);

    vec3 center = hp.xyz + offset;
    vec3 toCam = normalize(cameraPosition - center);
    vec3 camRight = normalize(cross(vec3(0.0, 1.0, 0.0), toCam) + vec3(0.0001, 0.0, 0.0));
    vec3 camUp = cross(toCam, camRight);

    float ang = wisp.z + curl.z * age;
    float ca = cos(ang);
    float sa = sin(ang);
    vec2 corner = position.xy;
    vec2 rot = vec2(corner.x * ca - corner.y * sa, corner.x * sa + corner.y * ca);

    float baseSize = mix(0.11, 0.24, wisp.w);
    float grow = mix(0.95, 3.05, pow(tau, 0.85));
    float sz = baseSize * grow * (0.62 + 0.38 * intensity) * mix(0.15, 1.0, openFan);
    // Slight vertical elongation as wisps rise and thin out.
    vec3 worldPos = center + camRight * (rot.x * sz * 0.92) + camUp * (rot.y * sz * (1.0 + 0.38 * tau));

    vUv = corner;
    vMeta = vec4(cycle / life, intensity, hn.w, wisp.x);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  uniform vec4 uLight; // x = day, y = twilight, z = lamps, w = qualityAlphaScale
  varying vec2 vUv;
  varying vec4 vMeta;

  float hash2(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
      mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    float r2 = dot(vUv, vUv);
    if (r2 >= 1.0) discard;

    float tau = vMeta.x;
    float intensity = vMeta.y;
    float localHeat = vMeta.z;
    float seed = vMeta.w;

    // Shredded multi-harmonic curl mask: delicate wispy steam tendrils,
    // never a solid soft white sphere or opaque wall.
    vec2 q = vUv * (2.55 + 1.25 * tau) + vec2(seed * 11.7, tau * 2.1);
    float n1 = vnoise(q);
    float n2 = vnoise(q * 2.25 + vec2(n1 * 1.5, -tau * 1.8));
    float filament = smoothstep(0.40, 0.88, 0.56 * n1 + 0.44 * n2);
    float envelope = pow(max(0.0, 1.0 - r2), 1.8);

    // Denser near the wet heated impact core, fading smoothly as it rises.
    float lifeFade = smoothstep(0.0, 0.12, tau) * pow(max(0.0, 1.0 - smoothstep(0.20, 1.0, tau)), 1.9);
    float alpha = envelope * filament * lifeFade * intensity * uLight.w;
    if (alpha < 0.004) discard;

    float day = uLight.x;
    float twilight = uLight.y;
    float lamps = uLight.z;

    // Non-emissive ambient-matched scattering colour: cooler translucent mist
    // faintly tinted by nearby fire/lamp glow so it stays distinct from orange flame.
    vec3 nightBase = vec3(0.28, 0.34, 0.41);
    vec3 fireScatter = vec3(0.56, 0.43, 0.34) * (0.30 + 0.70 * localHeat);
    vec3 nightCol = mix(nightBase, fireScatter, clamp(0.14 + 0.32 * localHeat + 0.10 * lamps, 0.0, 0.48));
    vec3 dayCol = mix(vec3(0.74, 0.77, 0.80), vec3(0.84, 0.69, 0.58), twilight * 0.65);
    vec3 col = mix(nightCol, dayCol, clamp(day + twilight * 0.38, 0.0, 1.0));

    // Subtle lift near the wet contact zone (still softer than specular water drops).
    col *= 0.88 + 0.18 * (1.0 - tau);

    gl_FragColor = vec4(col, min(alpha, 0.28));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createCondensate(
  routes: readonly CondensateRoute[],
  quality: Quality,
): CondensateLayer {
  const safeRoutes = Array.isArray(routes) ? routes.slice(0, MAX_ROUTES) : [];
  const routeCount = Math.max(1, safeRoutes.length);
  const high = quality === 'high';

  const root = new T.Group();
  root.name = 'steam_condensate';
  root.visible = false;
  root.userData = { evidence: 'invented', basis: BASIS_TEXT };

  const hitPos = Array.from({ length: routeCount }, () => new T.Vector4(0, 0, 0, 0));
  const hitNorm = Array.from({ length: routeCount }, () => new T.Vector4(0, 1, 0, 0));
  const sourceAge = new Float32Array(routeCount);
  const site = newContact();
  const arrival = makeArrival(wasHot);
  const uTime = { value: 0 };
  const uLight = { value: new T.Vector4(0, 0, 0, high ? 0.068 : 0.125) };

  const geometry = buildGeometry(routeCount, high);
  const material = new T.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    defines: { MAX_ROUTES: routeCount },
    uniforms: { hitPos: { value: hitPos }, hitNorm: { value: hitNorm }, sourceAge: { value: sourceAge }, uTime, uLight },
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.NormalBlending,
  });

  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'steam_condensate_wisps';
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  mesh.userData = { evidence: 'invented', basis: BASIS_TEXT };
  root.add(mesh);

  let disposed = false;

  function apply(s: StreetReading, hits: readonly T.Vector4[], reach: number, source?: StreetSource): void {
    if (disposed) return;

    let anyActive = false;
    for (let i = 0; i < routeCount; i++) {
      const hit = Array.isArray(hits) ? hits[i] : undefined;
      if (sampleInto(site, safeRoutes[i], i, s, hit, reach) && site.intensity > 0) {
        anyActive = true;
        hitPos[i]!.set(site.point[0], site.point[1], site.point[2], site.intensity);
        hitNorm[i]!.set(site.normal[0], site.normal[1], site.normal[2], site.heat);
        sourceAge[i] = arrival(site, i, s.time, source);
      } else {
        hitPos[i]!.set(0, 0, 0, 0);
        hitNorm[i]!.set(0, 1, 0, 0);
        sourceAge[i] = 0;
      }
    }

    if (!anyActive) {
      root.visible = false;
      return;
    }

    uTime.value = s && Number.isFinite(s.time) ? s.time : 0;
    const day = s && Number.isFinite(s.day) ? clamp01(s.day) : 0;
    const twilight = s && Number.isFinite(s.twilight) ? clamp01(s.twilight) : 0;
    const lamps = s && Number.isFinite(s.lamps) ? clamp01(s.lamps) : 0;
    uLight.value.set(day, twilight, lamps, high ? 0.068 : 0.125);
    root.visible = true;
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    geometry.dispose();
    material.dispose();
    root.visible = false;
    root.removeFromParent();
    root.clear();
  }

  return { root, apply, dispose };
}
