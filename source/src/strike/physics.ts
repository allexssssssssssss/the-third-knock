/**
 * Deterministic direct-access physics tracks for the three family baton strikes (P21).
 *
 * Precomputed once (or inside a Web Worker) using 360 Hz internal substeps against:
 *   - ALL actual rendered vertices PLUS long edge midpoints/quarters (`getCollisionSamples`),
 *   - exact analytical rail/groove/shoulder surface matching `src/finish/chisel.ts`,
 *   - real `hero_box_remnant` parapet wall & top ledge strictly in Hit 1 & Hit 2
 *     (`x ∈ [7.18, 7.32], y ∈ [3.10, 3.98], z ∈ [3.6, 6.9]`, never in Hit 0 timber),
 *   - exact radial envelope of `baton_brass` + `baton_walnut` collars,
 *   - one-sided interior hero-box floor (`x >= 7.34`), top approach only; open auditorium
 *     side continues free-fall with monotonic terminal fade,
 *   - contact-keyframe alignment when a bounce hits on an intermediate 360 Hz substep
 *     (prevents mid-air velocity reversals between 120 Hz keyframes),
 *   - anchor-relative shrinking `P + s * (C - P)` for resting/fading fragments so
 *     contact points stay seated on wood/ledge/floor through fade-out.
 *
 * Pure math, zero DOM, zero Math.random(), fully transferable via structuredClone+transfer.
 */
import type { Quality } from '../contracts/index';
import { getCollisionSamples } from './geometries';
import {
  NOTCH_X,
  NOTCH_Y,
  NOTCH_Z,
  PARAPET_X_MAX,
  PARAPET_X_MIN,
  PARAPET_Y_MAX,
  PARAPET_Y_MIN,
  RAIL_SHOULDER_APEX_DY,
  RAIL_Z_MAX,
  RAIL_Z_MIN,
  STRIKE_DURATION,
  batonEnvelopeRadius,
  batonFootAt,
  hasRemnantParapet,
  heroBoxFloorY,
  lowerRailHalfWidth,
  railSurfaceAt,
  type BatonObstacle,
  type RailSurfaceSample,
} from './rail';

export const RIGID_TRACK_FPS = 120;
export const RIGID_TRACK_FRAMES = Math.round(STRIKE_DURATION * RIGID_TRACK_FPS) + 1; // 217
const RIGID_SUBSTEPS = 3; // 360 Hz integration
const RIGID_DT = 1 / (RIGID_TRACK_FPS * RIGID_SUBSTEPS);

export const MOTE_TRACK_FPS = 90;
export const MOTE_TRACK_FRAMES = Math.round(STRIKE_DURATION * MOTE_TRACK_FPS) + 1; // 163
const MOTE_SUBSTEPS = 4; // 360 Hz integration
const MOTE_DT = 1 / (MOTE_TRACK_FPS * MOTE_SUBSTEPS);

export const TRACK_FPS = MOTE_TRACK_FPS;
export const TRACK_FRAMES = MOTE_TRACK_FRAMES;

const GRAVITY = 9.81;
const RAIL_CLEAR_MARGIN = 0.00050; // absorbs chisel chord variance (0.23 high / 0.67 low mm)
const RAIL_BODY_Y_CUTOFF = NOTCH_Y + RAIL_SHOULDER_APEX_DY - 0.003; // ~4.0218 m
const PARAPET_MARGIN = 0.00060;
const BATON_CLEARANCE = 0.0010;

export const RIGID_STRIDE = 8; // px, py, pz, qx, qy, qz, qw, scaleFactor
export const MOTE_STRIDE = 4;  // px, py, pz, alpha

export interface RigidTrack {
  readonly count: number;
  readonly frames: number;
  readonly fps: number;
  readonly data: Float32Array;       // count * frames * 8
  readonly baseScale: Float32Array;  // count * 3
  readonly baseColor: Float32Array;  // count * 3 (linear RGB)
  readonly radii: Float32Array;      // count (max local sample radius scaled)
  readonly byteLength: number;
}

export interface MoteTrack {
  readonly count: number;
  readonly frames: number;
  readonly fps: number;
  readonly data: Float32Array;       // count * frames * 4
  readonly sizes: Float32Array;      // count
  readonly colors: Float32Array;     // count * 3
  readonly seeds: Float32Array;      // count
  readonly byteLength: number;
}

export interface HitTrack {
  readonly hit: 0 | 1 | 2;
  readonly groups: readonly RigidTrack[];
  readonly motes: MoteTrack | null;
  readonly byteLength: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToLinearRgb(hex: number, out: Float32Array, offset: number): void {
  const sr = ((hex >> 16) & 255) / 255;
  const sg = ((hex >> 8) & 255) / 255;
  const sb = (hex & 255) / 255;
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  out[offset] = lin(sr);
  out[offset + 1] = lin(sg);
  out[offset + 2] = lin(sb);
}

function lerpRgb(c0: number, c1: number, t: number, out: Float32Array, offset: number): void {
  const r0 = (c0 >> 16) & 255;
  const g0 = (c0 >> 8) & 255;
  const b0 = c0 & 255;
  const r1 = (c1 >> 16) & 255;
  const g1 = (c1 >> 8) & 255;
  const b1 = c1 & 255;
  const r = Math.round(r0 + (r1 - r0) * t);
  const g = Math.round(g0 + (g1 - g0) * t);
  const b = Math.round(b0 + (b1 - b0) * t);
  hexToLinearRgb((r << 16) | (g << 8) | b, out, offset);
}

interface RigidParticleInit {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  qx: number; qy: number; qz: number; qw: number;
  wx: number; wy: number; wz: number;
  sx: number; sy: number; sz: number;
  radius: number;
  restitution: number;
  friction: number;
  drag: number;
  gravityScale: number;
  spinDrag: number;
  fadeStart: number;
  fadeEnd: number;
  slopeSlideBoost: number;
  inertiaScale: number;
}

const surfScratch: RailSurfaceSample = { overUpper: false, y: 0, nx: 0, ny: 1, nz: 0 };
const batonScratch: BatonObstacle = { x: 0, y: 0, z: 0, radius: 0.0166 };

function stepQuaternion(p: RigidParticleInit, dt: number): void {
  const wLen = Math.hypot(p.wx, p.wy, p.wz);
  if (wLen < 1e-6) return;
  const half = 0.5 * wLen * dt;
  const s = Math.sin(half) / wLen;
  const dqx = p.wx * s;
  const dqy = p.wy * s;
  const dqz = p.wz * s;
  const dqw = Math.cos(half);

  const nx = dqw * p.qx + dqx * p.qw + dqy * p.qz - dqz * p.qy;
  const ny = dqw * p.qy - dqx * p.qz + dqy * p.qw + dqz * p.qx;
  const nz = dqw * p.qz + dqx * p.qy - dqy * p.qx + dqz * p.qw;
  const nw = dqw * p.qw - dqx * p.qx - dqy * p.qy - dqz * p.qz;
  const inv = 1 / (Math.hypot(nx, ny, nz, nw) || 1);
  p.qx = nx * inv;
  p.qy = ny * inv;
  p.qz = nz * inv;
  p.qw = nw * inv;
}

function randomQuat(rng: () => number): [number, number, number, number] {
  const u1 = rng();
  const u2 = rng() * Math.PI * 2;
  const u3 = rng() * Math.PI * 2;
  const s1 = Math.sqrt(1 - u1);
  const s2 = Math.sqrt(u1);
  return [s1 * Math.sin(u2), s1 * Math.cos(u2), s2 * Math.sin(u3), s2 * Math.cos(u3)];
}

function rotateScaled(
  lx: number, ly: number, lz: number,
  qx: number, qy: number, qz: number, qw: number,
  out: [number, number, number],
): void {
  const tx = 2 * (qy * lz - qz * ly);
  const ty = 2 * (qz * lx - qx * lz);
  const tz = 2 * (qx * ly - qy * lx);
  out[0] = lx + qw * tx + (qy * tz - qz * ty);
  out[1] = ly + qw * ty + (qz * tx - qx * tz);
  out[2] = lz + qw * tz + (qx * ty - qy * tx);
}

function maxLocalExtent(verts: Float32Array, sx: number, sy: number, sz: number): number {
  let maxR = 0;
  for (let i = 0; i < verts.length; i += 3) {
    const r = Math.hypot(verts[i]! * sx, verts[i + 1]! * sy, verts[i + 2]! * sz);
    if (r > maxR) maxR = r;
  }
  return maxR;
}

const rVert: [number, number, number] = [0, 0, 0];

function resolveBatonVertices(
  p: { x: number; y: number; z: number; vx: number; vy: number; vz: number },
  qx: number, qy: number, qz: number, qw: number,
  sx: number, sy: number, sz: number,
  verts: Float32Array,
  b: BatonObstacle,
  applyVelocity: boolean,
): boolean {
  let worstPush = 0;
  let pushNx = 0;
  let pushNz = 0;
  for (let j = 0; j < verts.length; j += 3) {
    rotateScaled(verts[j]! * sx, verts[j + 1]! * sy, verts[j + 2]! * sz, qx, qy, qz, qw, rVert);
    const wy = p.y + rVert[1];
    const localY = wy - b.y;
    if (localY < -0.0005 || localY > 0.21) continue;
    const wx = p.x + rVert[0];
    const wz = p.z + rVert[2];
    const dx = wx - b.x;
    const dz = wz - b.z;
    const dist = Math.hypot(dx, dz);
    const minR = batonEnvelopeRadius(localY) + BATON_CLEARANCE;
    if (dist < minR) {
      const pen = minR - dist;
      if (pen > worstPush) {
        worstPush = pen;
        if (dist > 1e-5) {
          pushNx = dx / dist;
          pushNz = dz / dist;
        } else {
          const cdx = p.x - b.x;
          const cdz = p.z - b.z;
          const cd = Math.hypot(cdx, cdz);
          pushNx = cd > 1e-5 ? cdx / cd : 0.707;
          pushNz = cd > 1e-5 ? cdz / cd : 0.707;
        }
      }
    }
  }
  if (worstPush <= 0) return false;
  p.x += pushNx * (worstPush + 0.0003);
  p.z += pushNz * (worstPush + 0.0003);
  if (applyVelocity) {
    const vn = p.vx * pushNx + p.vz * pushNz;
    if (vn < 0) {
      p.vx -= 1.25 * vn * pushNx;
      p.vz -= 1.25 * vn * pushNz;
    }
  }
  return true;
}

interface ContactResult {
  hitUpper: boolean;
  hitLower: boolean;
  count: number;
  deepestPen: number;
  nx: number; ny: number; nz: number;
  rx: number; ry: number; rz: number;
  contactX: number; contactY: number; contactZ: number;
}

const contactScratch: ContactResult = {
  hitUpper: false, hitLower: false, count: 0, deepestPen: 0,
  nx: 0, ny: 1, nz: 0, rx: 0, ry: 0, rz: 0,
  contactX: 0, contactY: 0, contactZ: 0,
};

function solveRailVertices(
  p: { x: number; y: number; z: number },
  qx: number, qy: number, qz: number, qw: number,
  sx: number, sy: number, sz: number,
  verts: Float32Array,
  margin: number,
  out: ContactResult,
  hit: 0 | 1 | 2,
): ContactResult {
  out.hitUpper = false;
  out.hitLower = false;
  out.count = 0;
  out.deepestPen = 0;
  out.nx = 0; out.ny = 1; out.nz = 0;
  out.rx = 0; out.ry = 0; out.rz = 0;
  out.contactX = p.x; out.contactY = p.y; out.contactZ = p.z;

  for (let pass = 0; pass < 2; pass++) {
    let passUpperLift = 0;
    let passUpperN: [number, number, number] = [0, 1, 0];
    let passUpperArm: [number, number, number] = [0, 0, 0];
    let passContact: [number, number, number] = [0, 0, 0];
    let passLowerPush = 0;
    let passLowerSign = 1;
    let passCount = 0;

    for (let j = 0; j < verts.length; j += 3) {
      rotateScaled(verts[j]! * sx, verts[j + 1]! * sy, verts[j + 2]! * sz, qx, qy, qz, qw, rVert);
      const wx = p.x + rVert[0];
      const wy = p.y + rVert[1];
      const wz = p.z + rVert[2];

      railSurfaceAt(wx, wz, surfScratch, hit);
      const upperFloorCutoff = Math.max(RAIL_BODY_Y_CUTOFF - 0.006, surfScratch.y - 0.014);
      if (surfScratch.overUpper && wy > upperFloorCutoff) {
        const floor = surfScratch.y + margin;
        if (wy < floor) {
          const lift = floor - wy;
          passCount++;
          if (lift > passUpperLift) {
            passUpperLift = lift;
            passUpperN = [surfScratch.nx, surfScratch.ny, surfScratch.nz];
            passUpperArm = [rVert[0], rVert[1], rVert[2]];
            passContact = [wx, surfScratch.y, wz];
          }
        }
      } else if (wz >= RAIL_Z_MIN && wz <= RAIL_Z_MAX && wy <= RAIL_BODY_Y_CUTOFF + 0.001 && wy > NOTCH_Y - 0.115) {
        const hw = lowerRailHalfWidth(wy) + 0.0006;
        const dx = wx - NOTCH_X;
        const adx = Math.abs(dx);
        if (adx < hw) {
          const push = hw - adx;
          if (push > passLowerPush) {
            passLowerPush = push;
            passLowerSign = dx >= 0 ? 1 : -1;
          }
        }
      }
    }

    if (passUpperLift > 0) {
      const sideBlend = passUpperN[1] < 0.90 ? 0.35 : 0.0;
      p.y += passUpperLift;
      p.x += passUpperN[0] * passUpperLift * sideBlend;
      p.z += passUpperN[2] * passUpperLift * sideBlend;
      if (pass === 0) {
        out.hitUpper = true;
        out.count = passCount;
        out.deepestPen = passUpperLift;
        out.nx = passUpperN[0];
        out.ny = passUpperN[1];
        out.nz = passUpperN[2];
        out.rx = passUpperArm[0];
        out.ry = passUpperArm[1];
        out.rz = passUpperArm[2];
        out.contactX = passContact[0];
        out.contactY = passContact[1];
        out.contactZ = passContact[2];
      }
    }

    if (passLowerPush > 0) {
      p.x += passLowerSign * (passLowerPush + 0.0001);
      if (pass === 0) {
        out.hitLower = true;
        if (!out.hitUpper) {
          out.nx = passLowerSign;
          out.ny = 0;
          out.nz = 0;
        }
      }
    }

    if (passUpperLift === 0 && passLowerPush === 0) break;
  }

  return out;
}

interface ParapetContact {
  hitTop: boolean;
  hitSide: boolean;
  sideSign: number;
  contactX: number;
  contactY: number;
  contactZ: number;
  rx: number;
  ry: number;
  rz: number;
}

const parapetScratch: ParapetContact = {
  hitTop: false, hitSide: false, sideSign: 1,
  contactX: 0, contactY: 0, contactZ: 0,
  rx: 0, ry: 0, rz: 0,
};

/**
 * Exact `hero_box_remnant` parapet wall & top ledge collision (`x ∈ [7.18, 7.32],
 * y ∈ [3.10, 3.98], z ∈ [3.6, 6.9]`). Strictly active in Hit 1 & Hit 2 only.
 * Never teleports a particle across to the opposite side: pushes out the nearest face
 * or upward onto the top ledge when approaching from above.
 */
function solveParapetSamples(
  p: { x: number; y: number; z: number },
  qx: number, qy: number, qz: number, qw: number,
  sx: number, sy: number, sz: number,
  samples: Float32Array,
  prevMinVy: number,
  prevCenterX: number,
  hit: 0 | 1 | 2,
  out: ParapetContact,
): ParapetContact {
  out.hitTop = false;
  out.hitSide = false;
  if (!hasRemnantParapet(hit)) return out;

  const xMin = PARAPET_X_MIN - PARAPET_MARGIN;
  const xMax = PARAPET_X_MAX + PARAPET_MARGIN;
  const yTop = PARAPET_Y_MAX + PARAPET_MARGIN;

  let maxTopLift = 0;
  let maxSidePush = 0;
  let sideSign = 1;
  let topContact: [number, number, number] = [0, PARAPET_Y_MAX, 0];
  let topArm: [number, number, number] = [0, 0, 0];

  for (let j = 0; j < samples.length; j += 3) {
    rotateScaled(samples[j]! * sx, samples[j + 1]! * sy, samples[j + 2]! * sz, qx, qy, qz, qw, rVert);
    const wx = p.x + rVert[0];
    const wy = p.y + rVert[1];
    const wz = p.z + rVert[2];

    if (wz < RAIL_Z_MIN || wz > RAIL_Z_MAX) continue;
    if (wy < PARAPET_Y_MIN - 0.001 || wy > yTop) continue;
    if (wx < xMin || wx > xMax) continue;

    const dTop = yTop - wy;
    const dLeft = wx - xMin;
    const dRight = xMax - wx;

    // One-sided top ledge when approaching from above (or already seated on top)
    if (prevMinVy >= PARAPET_Y_MAX - 0.010 && dTop <= Math.min(dLeft, dRight) + 0.005) {
      if (dTop > maxTopLift) {
        maxTopLift = dTop;
        topContact = [wx, PARAPET_Y_MAX, wz];
        topArm = [rVert[0], rVert[1], rVert[2]];
      }
    } else {
      // Push strictly out the side the particle came from (or nearest face if centered)
      const wallMid = (PARAPET_X_MIN + PARAPET_X_MAX) * 0.5;
      const preferRight = Math.abs(prevCenterX - wallMid) > 0.01 ? prevCenterX >= wallMid : dRight <= dLeft;
      const push = preferRight ? dRight : dLeft;
      if (push > maxSidePush) {
        maxSidePush = push;
        sideSign = preferRight ? 1 : -1;
      }
    }
  }

  if (maxTopLift > 0) {
    p.y += maxTopLift;
    out.hitTop = true;
    out.contactX = topContact[0];
    out.contactY = topContact[1];
    out.contactZ = topContact[2];
    out.rx = topArm[0];
    out.ry = topArm[1];
    out.rz = topArm[2];
  }
  if (maxSidePush > 0) {
    p.x += sideSign * (maxSidePush + 0.0002);
    out.hitSide = true;
    out.sideSign = sideSign;
  }
  return out;
}

/**
 * Evaluate exact 360 Hz interpolated poses u ∈ {1/3, 2/3} between saved frames
 * using the actual interpolated scale `s(u)`, preventing nlerp chord dips into the
 * rail crown, chisel groove, baton, or remnant parapet without lifting anchored fading pieces.
 */
function guardInterpolatedChord(
  data: Float32Array,
  baseOffset: number,
  fPrev: number,
  fCurr: number,
  sx: number, sy: number, sz: number,
  samples: Float32Array,
  margin: number,
  hit: 0 | 1 | 2,
): void {
  const o0 = baseOffset + fPrev * RIGID_STRIDE;
  const o1 = baseOffset + fCurr * RIGID_STRIDE;
  const tPrev = fPrev / RIGID_TRACK_FPS;
  const tCurr = fCurr / RIGID_TRACK_FPS;
  const s0 = data[o0 + 7]!;
  const s1 = data[o1 + 7]!;

  for (const u of [1 / 3, 2 / 3]) {
    const invU = 1 - u;
    const sU = s0 * invU + s1 * u;
    if (sU <= 0.001) continue;
    const px = data[o0]! * invU + data[o1]! * u;
    const py = data[o0 + 1]! * invU + data[o1 + 1]! * u;
    const pz = data[o0 + 2]! * invU + data[o1 + 2]! * u;

    let q0x = data[o0 + 3]!, q0y = data[o0 + 4]!, q0z = data[o0 + 5]!, q0w = data[o0 + 6]!;
    let q1x = data[o1 + 3]!, q1y = data[o1 + 4]!, q1z = data[o1 + 5]!, q1w = data[o1 + 6]!;
    if (q0x * q1x + q0y * q1y + q0z * q1z + q0w * q1w < 0) {
      q1x = -q1x; q1y = -q1y; q1z = -q1z; q1w = -q1w;
    }
    const qx = q0x * invU + q1x * u;
    const qy = q0y * invU + q1y * u;
    const qz = q0z * invU + q1z * u;
    const qw = q0w * invU + q1w * u;
    const qInv = 1 / (Math.hypot(qx, qy, qz, qw) || 1);
    const nqx = qx * qInv, nqy = qy * qInv, nqz = qz * qInv, nqw = qw * qInv;

    const esx = sx * sU, esy = sy * sU, esz = sz * sU;
    const probe = { x: px, y: py, z: pz, vx: 0, vy: 0, vz: 0 };
    batonFootAt(tPrev * invU + tCurr * u, batonScratch, hit);
    if (resolveBatonVertices(probe, nqx, nqy, nqz, nqw, esx, esy, esz, samples, batonScratch, false)) {
      data[o1]! += (probe.x - px) / u;
      data[o1 + 2]! += (probe.z - pz) / u;
    }

    const rProbe = { x: probe.x, y: probe.y, z: probe.z };
    const c = solveRailVertices(rProbe, nqx, nqy, nqz, nqw, esx, esy, esz, samples, margin, contactScratch, hit);
    if (c.hitUpper || c.hitLower) {
      const dy = rProbe.y - probe.y;
      const dx = rProbe.x - probe.x;
      const dz = rProbe.z - probe.z;
      if (dy > 0) data[o1 + 1]! += dy / u;
      if (Math.abs(dx) > 0) data[o1]! += dx / u;
      if (Math.abs(dz) > 0) data[o1 + 2]! += dz / u;
    }

    if (hasRemnantParapet(hit)) {
      const pProbe = { x: rProbe.x, y: rProbe.y, z: rProbe.z };
      const pc = solveParapetSamples(pProbe, nqx, nqy, nqz, nqw, esx, esy, esz, samples, data[o0 + 1]!, data[o0]!, hit, parapetScratch);
      if (pc.hitTop || pc.hitSide) {
        const dy = pProbe.y - rProbe.y;
        const dx = pProbe.x - rProbe.x;
        if (dy > 0) data[o1 + 1]! += dy / u;
        if (Math.abs(dx) > 0) data[o1]! += dx / u;
      }
    }
  }
}

/** Find lowest sample point on a particle for accurate anchor-relative fade shrinking. */
function findLowestSample(
  p: { x: number; y: number; z: number },
  qx: number, qy: number, qz: number, qw: number,
  sx: number, sy: number, sz: number,
  samples: Float32Array,
  out: [number, number, number],
): number {
  let minY = Infinity;
  for (let j = 0; j < samples.length; j += 3) {
    rotateScaled(samples[j]! * sx, samples[j + 1]! * sy, samples[j + 2]! * sz, qx, qy, qz, qw, rVert);
    const wy = p.y + rVert[1];
    if (wy < minY) {
      minY = wy;
      out[0] = p.x + rVert[0];
      out[1] = wy;
      out[2] = p.z + rVert[2];
    }
  }
  return minY;
}

const lowPtScratch: [number, number, number] = [0, 0, 0];

function bakeRigidTrack(
  inits: readonly RigidParticleInit[],
  baseColor: Float32Array,
  samples: Float32Array,
  hit: 0 | 1 | 2,
): RigidTrack {
  const count = inits.length;
  const data = new Float32Array(count * RIGID_TRACK_FRAMES * RIGID_STRIDE);
  const baseScale = new Float32Array(count * 3);
  const radii = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const p = inits[i]!;
    baseScale[i * 3] = p.sx;
    baseScale[i * 3 + 1] = p.sy;
    baseScale[i * 3 + 2] = p.sz;
    radii[i] = maxLocalExtent(samples, p.sx, p.sy, p.sz);

    batonFootAt(0, batonScratch, hit);
    for (let iter = 0; iter < 3; iter++) {
      resolveBatonVertices(p, p.qx, p.qy, p.qz, p.qw, p.sx, p.sy, p.sz, samples, batonScratch, false);
      solveRailVertices(p, p.qx, p.qy, p.qz, p.qw, p.sx, p.sy, p.sz, samples, RAIL_CLEAR_MARGIN, contactScratch, hit);
      solveParapetSamples(p, p.qx, p.qy, p.qz, p.qw, p.sx, p.sy, p.sz, samples, p.y, p.x, hit, parapetScratch);
    }

    let resting = false;
    let extinguished = false;
    let minScale = 1;
    let hasAnchor = false;
    let anchorX = 0, anchorY = 0, anchorZ = 0;
    let anchorCX = 0, anchorCY = 0, anchorCZ = 0;
    const baseOffset = i * RIGID_TRACK_FRAMES * RIGID_STRIDE;

    for (let f = 0; f < RIGID_TRACK_FRAMES; f++) {
      const t = f / RIGID_TRACK_FPS;
      if (f > 0 && !extinguished) {
        for (let s = 0; s < RIGID_SUBSTEPS; s++) {
          const ts = (f - 1) / RIGID_TRACK_FPS + (s + 1) * RIGID_DT;
          batonFootAt(ts, batonScratch, hit);

          const prevCX = p.x;
          const prevMinVy = findLowestSample(p, p.qx, p.qy, p.qz, p.qw, p.sx, p.sy, p.sz, samples, lowPtScratch);

          if (!resting) {
            const dragFactor = Math.exp(-p.drag * RIGID_DT);
            p.vy -= GRAVITY * p.gravityScale * RIGID_DT;
            p.vx *= dragFactor;
            p.vy *= dragFactor;
            p.vz *= dragFactor;

            p.x += p.vx * RIGID_DT;
            p.y += p.vy * RIGID_DT;
            p.z += p.vz * RIGID_DT;

            const spinFactor = Math.exp(-p.spinDrag * RIGID_DT);
            p.wx *= spinFactor;
            p.wy *= spinFactor;
            p.wz *= spinFactor;
            stepQuaternion(p, RIGID_DT);
          }

          // 1. Multi-sample baton collision
          resolveBatonVertices(p, p.qx, p.qy, p.qz, p.qw, p.sx, p.sy, p.sz, samples, batonScratch, true);

          // 2. Multi-sample upper rail / groove / shoulder / lower moulding collision
          const c = solveRailVertices(p, p.qx, p.qy, p.qz, p.qw, p.sx, p.sy, p.sz, samples, RAIL_CLEAR_MARGIN, contactScratch, hit);
          let bouncedThisSubstep = false;
          if (c.hitUpper) {
            const vn = p.vx * c.nx + p.vy * c.ny + p.vz * c.nz;
            if (vn < 0) {
              const rest = Math.abs(vn) > 0.08 ? p.restitution : 0;
              const jn = -(1 + rest) * vn;
              if (vn < -0.06 && rest > 0) bouncedThisSubstep = true;
              p.vx += jn * c.nx;
              p.vy += jn * c.ny;
              p.vz += jn * c.nz;

              const vNewN = p.vx * c.nx + p.vy * c.ny + p.vz * c.nz;
              const vtx = p.vx - vNewN * c.nx;
              const vty = p.vy - vNewN * c.ny;
              const vtz = p.vz - vNewN * c.nz;
              const damp = Math.max(0, 1 - p.friction * 0.30);
              p.vx -= vtx * (1 - damp);
              p.vy -= vty * (1 - damp);
              p.vz -= vtz * (1 - damp);

              const torqueGain = p.inertiaScale;
              const tx = c.ry * c.nz - c.rz * c.ny;
              const ty = c.rz * c.nx - c.rx * c.nz;
              const tz = c.rx * c.ny - c.ry * c.nx;
              p.wx = p.wx * 0.72 + tx * jn * torqueGain;
              p.wy = p.wy * 0.72 + ty * jn * torqueGain * 0.5;
              p.wz = p.wz * 0.72 + tz * jn * torqueGain;

              if (c.ny > 0.85 && c.count < 2) {
                const flatGain = 18 * RIGID_DT * (p.inertiaScale / 1800);
                p.wx -= (c.ry * c.nz - c.rz * c.ny) * 2400 * flatGain;
                p.wz -= (c.rx * c.ny - c.ry * c.nx) * 2400 * flatGain;
              }
            } else if (c.count === 1 && c.ny > 0.88 && !resting) {
              p.wx += (c.ry * c.nz - c.rz * c.ny) * 2200 * RIGID_DT;
              p.wz += (c.rx * c.ny - c.ry * c.nx) * 2200 * RIGID_DT;
            }

            if (p.slopeSlideBoost > 0 && c.ny < 0.93) {
              p.vx += c.nx * p.slopeSlideBoost * RIGID_DT;
              p.vz += c.nz * p.slopeSlideBoost * RIGID_DT;
            }

            // Track live contact anchor while seated/sliding on upper rail
            if (!hasAnchor || !resting) {
              anchorX = c.contactX;
              anchorY = c.contactY + RAIL_CLEAR_MARGIN * 0.5;
              anchorZ = c.contactZ;
              anchorCX = p.x;
              anchorCY = p.y;
              anchorCZ = p.z;
              hasAnchor = true;
            }

            const speed = Math.hypot(p.vx, p.vy, p.vz);
            const wSpeed = Math.hypot(p.wx, p.wy, p.wz);
            if (speed < 0.028 && wSpeed < 1.2 && c.ny > 0.90 && Math.abs(vn) < 0.045) {
              p.vx = p.vy = p.vz = 0;
              p.wx = p.wy = p.wz = 0;
              resting = true;
            }
          } else if (c.hitLower) {
            if (p.vx * c.nx < 0) p.vx = -p.vx * 0.25;
          }

          // 3. Real `hero_box_remnant` parapet wall & top ledge (Hit 1 & Hit 2 ONLY)
          const pc = solveParapetSamples(p, p.qx, p.qy, p.qz, p.qw, p.sx, p.sy, p.sz, samples, prevMinVy, prevCX, hit, parapetScratch);
          if (pc.hitTop) {
            if (p.vy < 0) {
              if (p.vy < -0.06 && p.restitution > 0) bouncedThisSubstep = true;
              p.vy = Math.abs(p.vy) > 0.08 ? -p.vy * p.restitution * 0.5 : 0;
              p.vx *= 0.72;
              p.vz *= 0.72;
              p.wx *= 0.65;
              p.wy *= 0.65;
              p.wz *= 0.65;
            }
            if (!hasAnchor || !resting) {
              anchorX = pc.contactX;
              anchorY = pc.contactY + PARAPET_MARGIN * 0.5;
              anchorZ = pc.contactZ;
              anchorCX = p.x;
              anchorCY = p.y;
              anchorCZ = p.z;
              hasAnchor = true;
            }
            if (Math.hypot(p.vx, p.vy, p.vz) < 0.028 && Math.hypot(p.wx, p.wy, p.wz) < 1.2) {
              p.vx = p.vy = p.vz = 0;
              p.wx = p.wy = p.wz = 0;
              resting = true;
            }
          } else if (pc.hitSide) {
            if (p.vx * pc.sideSign < 0) p.vx = -p.vx * 0.16;
            p.vy *= 0.94;
          }

          if (resolveBatonVertices(p, p.qx, p.qy, p.qz, p.qw, p.sx, p.sy, p.sz, samples, batonScratch, false)) {
            solveRailVertices(p, p.qx, p.qy, p.qz, p.qw, p.sx, p.sy, p.sz, samples, RAIL_CLEAR_MARGIN, contactScratch, hit);
            solveParapetSamples(p, p.qx, p.qy, p.qz, p.qw, p.sx, p.sy, p.sz, samples, prevMinVy, prevCX, hit, parapetScratch);
          }

          // 4. One-sided hero-box interior floor support (top approach only)
          const boxFloor = heroBoxFloorY(hit, p.x, p.z);
          if (
            boxFloor !== null &&
            prevMinVy >= boxFloor - 0.005 &&
            p.vy <= 0.05 &&
            p.y < boxFloor + radii[i]! + 0.002
          ) {
            const minVy = findLowestSample(p, p.qx, p.qy, p.qz, p.qw, p.sx, p.sy, p.sz, samples, lowPtScratch);
            if (minVy < boxFloor + 0.0005) {
              p.y += boxFloor + 0.0005 - minVy;
              if (p.vy < 0) p.vy = Math.abs(p.vy) * 0.12;
              p.vx *= 0.65;
              p.vz *= 0.65;
              p.wx *= 0.6;
              p.wy *= 0.6;
              p.wz *= 0.6;
              if (!hasAnchor || !resting) {
                anchorX = lowPtScratch[0];
                anchorY = boxFloor + 0.0004;
                anchorZ = lowPtScratch[2];
                anchorCX = p.x;
                anchorCY = p.y;
                anchorCZ = p.z;
                hasAnchor = true;
              }
              if (Math.hypot(p.vx, p.vy, p.vz) < 0.03) {
                p.vx = p.vy = p.vz = 0;
                p.wx = p.wy = p.wz = 0;
                resting = true;
              }
            }
          }

          // Preserve exact contact keyframe when a bounce triggers mid-frame (prevents emptyKicks)
          if (bouncedThisSubstep && s < RIGID_SUBSTEPS - 1) break;
        }
      }

      // Monotonic terminal fade
      let rawScale = 1;
      if (t > p.fadeStart) {
        const u = Math.min(1, (t - p.fadeStart) / Math.max(0.01, p.fadeEnd - p.fadeStart));
        rawScale *= 1 - u * u * (3 - 2 * u);
      }
      if (heroBoxFloorY(hit, p.x, p.z) === null && p.y < 3.48) {
        const u = Math.min(1, (3.48 - p.y) / 0.30);
        rawScale *= 1 - u * u * (3 - 2 * u);
      }
      let scale = extinguished ? 0 : Math.min(minScale, rawScale);
      if (scale <= 1e-6) {
        scale = 0;
        minScale = 0;
        extinguished = true;
        resting = true;
      } else {
        minScale = scale;
      }

      // Anchor-relative shrinking P + s * (C - P) for resting fragments during fade
      let outX = p.x;
      let outY = p.y;
      let outZ = p.z;
      if (resting && hasAnchor && scale < 1 && scale > 0) {
        outX = anchorX + scale * (anchorCX - anchorX);
        outY = anchorY + scale * (anchorCY - anchorY);
        outZ = anchorZ + scale * (anchorCZ - anchorZ);
      }

      const off = baseOffset + f * RIGID_STRIDE;
      data[off] = outX;
      data[off + 1] = outY;
      data[off + 2] = outZ;
      data[off + 3] = p.qx;
      data[off + 4] = p.qy;
      data[off + 5] = p.qz;
      data[off + 6] = p.qw;
      data[off + 7] = scale;

      if (f > 0 && scale > 0.001 && data[baseOffset + (f - 1) * RIGID_STRIDE + 7]! > 0.001) {
        guardInterpolatedChord(data, baseOffset, f - 1, f, p.sx, p.sy, p.sz, samples, RAIL_CLEAR_MARGIN * 0.85, hit);
      }
    }
  }

  return {
    count,
    frames: RIGID_TRACK_FRAMES,
    fps: RIGID_TRACK_FPS,
    data,
    baseScale,
    baseColor,
    radii,
    byteLength: data.byteLength + baseScale.byteLength + baseColor.byteLength + radii.byteLength,
  };
}

interface MoteInit {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  drag: number;
  gravityScale: number;
  driftAmp: number;
  driftFreq: number;
  driftPhase: number;
  baseAlpha: number;
  fadeStart: number;
  fadeEnd: number;
  radius: number;
}

function bakeMoteTrack(
  inits: readonly MoteInit[],
  sizes: Float32Array,
  colors: Float32Array,
  seeds: Float32Array,
  hit: 0 | 1 | 2,
): MoteTrack {
  const count = inits.length;
  const data = new Float32Array(count * MOTE_TRACK_FRAMES * MOTE_STRIDE);

  for (let i = 0; i < count; i++) {
    const p = inits[i]!;

    batonFootAt(0, batonScratch, hit);
    const bdx = p.x - batonScratch.x;
    const bdz = p.z - batonScratch.z;
    const bDist = Math.hypot(bdx, bdz);
    const bMinR = batonEnvelopeRadius(p.y - batonScratch.y) + p.radius + 0.002;
    if (bDist < bMinR) {
      const nx = bDist > 1e-5 ? bdx / bDist : 0.707;
      const nz = bDist > 1e-5 ? bdz / bDist : 0.707;
      p.x = batonScratch.x + nx * bMinR;
      p.z = batonScratch.z + nz * bMinR;
    }
    railSurfaceAt(p.x, p.z, surfScratch, hit);
    if (surfScratch.overUpper && p.y < surfScratch.y + p.radius + 0.0005) {
      p.y = surfScratch.y + p.radius + 0.0005;
    }

    let minPostPeakAlpha = Infinity;
    const baseOff = i * MOTE_TRACK_FRAMES * MOTE_STRIDE;
    for (let f = 0; f < MOTE_TRACK_FRAMES; f++) {
      const t = f / MOTE_TRACK_FPS;
      if (f > 0) {
        for (let s = 0; s < MOTE_SUBSTEPS; s++) {
          const ts = (f - 1) / MOTE_TRACK_FPS + (s + 1) * MOTE_DT;
          batonFootAt(ts, batonScratch, hit);

          const prevX = p.x;
          const prevY = p.y;
          const d = Math.exp(-p.drag * MOTE_DT);
          p.vy -= GRAVITY * p.gravityScale * MOTE_DT;
          p.vx += Math.sin(ts * p.driftFreq + p.driftPhase) * p.driftAmp * MOTE_DT;
          p.vz += Math.cos(ts * p.driftFreq * 0.87 + p.driftPhase * 1.3) * p.driftAmp * MOTE_DT;
          p.vx *= d;
          p.vy *= d;
          p.vz *= d;

          const spd = Math.hypot(p.vx, p.vy, p.vz);
          if (spd > 0.85) {
            const k = 0.85 / spd;
            p.vx *= k; p.vy *= k; p.vz *= k;
          }

          p.x += p.vx * MOTE_DT;
          p.y += p.vy * MOTE_DT;
          p.z += p.vz * MOTE_DT;

          const localY = p.y - batonScratch.y;
          if (localY >= -0.0005 && localY <= 0.21) {
            const dx = p.x - batonScratch.x;
            const dz = p.z - batonScratch.z;
            const dist = Math.hypot(dx, dz);
            const minR = batonEnvelopeRadius(localY) + p.radius + 0.0008;
            if (dist < minR) {
              const nx = dist > 1e-5 ? dx / dist : 0.707;
              const nz = dist > 1e-5 ? dz / dist : 0.707;
              p.x = batonScratch.x + nx * minR;
              p.z = batonScratch.z + nz * minR;
              const vn = p.vx * nx + p.vz * nz;
              if (vn < 0) {
                p.vx -= 1.1 * vn * nx;
                p.vz -= 1.1 * vn * nz;
              }
            }
          }

          // Mutually exclusive upper-shell vs lower-moulding contact
          railSurfaceAt(p.x, p.z, surfScratch, hit);
          if (surfScratch.overUpper && p.y > RAIL_BODY_Y_CUTOFF) {
            const floor = surfScratch.y + p.radius + 0.0004;
            if (p.y < floor) {
              p.y = floor;
              if (p.vy < 0) p.vy = -p.vy * 0.08;
              p.vx *= 0.72;
              p.vz *= 0.72;
            }
          } else if (
            !surfScratch.overUpper &&
            p.z >= RAIL_Z_MIN &&
            p.z <= RAIL_Z_MAX &&
            p.y <= RAIL_BODY_Y_CUTOFF &&
            p.y > NOTCH_Y - 0.115
          ) {
            const hw = lowerRailHalfWidth(p.y) + p.radius + 0.0005;
            const dx = p.x - NOTCH_X;
            if (Math.abs(dx) < hw) {
              const sign = dx >= 0 ? 1 : -1;
              p.x = NOTCH_X + sign * hw;
              if (p.vx * sign < 0) p.vx *= -0.15;
            }
          }

          // Real `hero_box_remnant` parapet exclusion for dust/ash (Hit 1 & Hit 2 ONLY)
          if (hasRemnantParapet(hit) && p.z >= RAIL_Z_MIN && p.z <= RAIL_Z_MAX) {
            const xMin = PARAPET_X_MIN - p.radius - 0.0005;
            const xMax = PARAPET_X_MAX + p.radius + 0.0005;
            const yTop = PARAPET_Y_MAX + p.radius + 0.0005;
            if (p.x > xMin && p.x < xMax && p.y > PARAPET_Y_MIN && p.y < yTop) {
              if (prevY >= PARAPET_Y_MAX - 0.003) {
                p.y = yTop;
                if (p.vy < 0) p.vy = -p.vy * 0.08;
                p.vx *= 0.72;
                p.vz *= 0.72;
              } else {
                const mid = (PARAPET_X_MIN + PARAPET_X_MAX) * 0.5;
                const goRight = Math.abs(prevX - mid) > 0.005 ? prevX >= mid : (xMax - p.x) <= (p.x - xMin);
                p.x = goRight ? xMax : xMin;
                if ((goRight && p.vx < 0) || (!goRight && p.vx > 0)) p.vx *= -0.15;
              }
            }
          }
        }
      }

      let alpha = p.baseAlpha;
      if (t < 0.025) {
        alpha *= 0.55 + 0.45 * (t / 0.025);
      }
      if (t > p.fadeStart) {
        const u = Math.min(1, (t - p.fadeStart) / Math.max(0.01, p.fadeEnd - p.fadeStart));
        alpha *= 1 - u * u * (3 - 2 * u);
      }
      if (p.y < 3.45) {
        const u = Math.min(1, (3.45 - p.y) / 0.30);
        alpha *= 1 - u * u * (3 - 2 * u);
      }
      if (t >= 0.025) {
        if (alpha > minPostPeakAlpha) alpha = minPostPeakAlpha;
        else minPostPeakAlpha = alpha;
      }
      if (alpha <= 1e-6) alpha = 0;

      const off = baseOff + f * MOTE_STRIDE;
      data[off] = p.x;
      data[off + 1] = p.y;
      data[off + 2] = p.z;
      data[off + 3] = alpha;
    }
  }

  return {
    count,
    frames: MOTE_TRACK_FRAMES,
    fps: MOTE_TRACK_FPS,
    data,
    sizes,
    colors,
    seeds,
    byteLength: data.byteLength + sizes.byteLength + colors.byteLength + seeds.byteLength,
  };
}

/** Hit 0 (1821 timber): fresh golden wood curls + irregular splinter chips + fine pale wood dust. */
function buildHit0(q: Quality): HitTrack {
  const high = q === 'high';
  const rng = mulberry32(182101);
  const curlCount = high ? 34 : 18;
  const chipCount = high ? 46 : 24;
  const moteCount = high ? 44 : 0;

  const curlSamples = getCollisionSamples('woodCurl', q);
  const chipSamples = getCollisionSamples('woodChip', q);

  const curls: RigidParticleInit[] = [];
  const curlColors = new Float32Array(curlCount * 3);
  for (let i = 0; i < curlCount; i++) {
    const ang = rng() * Math.PI * 2;
    const scale = 0.0085 + rng() * 0.0125;
    const ext = maxLocalExtent(curlSamples, scale, scale * 1.15, scale * 1.15);
    const r0 = 0.022 + ext + rng() * 0.024;
    const x = NOTCH_X + Math.cos(ang) * r0;
    const z = NOTCH_Z + Math.sin(ang) * r0 * 0.72;
    railSurfaceAt(x, z, surfScratch, 0);
    const y = (surfScratch.overUpper ? surfScratch.y : NOTCH_Y + 0.001) + ext * 0.55 + 0.001;

    const spdH = 0.16 + rng() * 0.42;
    const spdY = 0.42 + rng() * 0.70;
    const [qx, qy, qz, qw] = randomQuat(rng);
    curls.push({
      x, y, z,
      vx: Math.cos(ang) * spdH + (rng() - 0.5) * 0.08,
      vy: spdY,
      vz: Math.sin(ang) * spdH + (rng() - 0.5) * 0.08,
      qx, qy, qz, qw,
      wx: (rng() - 0.5) * 24,
      wy: (rng() - 0.5) * 20,
      wz: (rng() - 0.5) * 24,
      sx: scale,
      sy: scale * (0.78 + rng() * 0.48),
      sz: scale * (0.82 + rng() * 0.45),
      radius: ext,
      restitution: 0.28 + rng() * 0.14,
      friction: 0.48,
      drag: 1.45 + rng() * 0.9,
      gravityScale: 0.88 + rng() * 0.12,
      spinDrag: 2.2,
      fadeStart: 1.56 + rng() * 0.08,
      fadeEnd: 1.80,
      slopeSlideBoost: 0.35,
      inertiaScale: 1600,
    });
    lerpRgb(0xd4a45a, 0xf2d99d, rng(), curlColors, i * 3);
  }

  const chips: RigidParticleInit[] = [];
  const chipColors = new Float32Array(chipCount * 3);
  for (let i = 0; i < chipCount; i++) {
    const ang = rng() * Math.PI * 2;
    const scale = 0.0045 + rng() * 0.0082;
    const ext = maxLocalExtent(chipSamples, scale * 1.4, scale, scale * 1.1);
    const r0 = 0.021 + ext + rng() * 0.022;
    const x = NOTCH_X + Math.cos(ang) * r0;
    const z = NOTCH_Z + Math.sin(ang) * r0 * 0.72;
    railSurfaceAt(x, z, surfScratch, 0);
    const y = (surfScratch.overUpper ? surfScratch.y : NOTCH_Y + 0.001) + ext * 0.45 + 0.001;

    const spdH = 0.18 + rng() * 0.54;
    const spdY = 0.46 + rng() * 0.78;
    const [qx, qy, qz, qw] = randomQuat(rng);
    chips.push({
      x, y, z,
      vx: Math.cos(ang) * spdH + (rng() - 0.5) * 0.09,
      vy: spdY,
      vz: Math.sin(ang) * spdH + (rng() - 0.5) * 0.09,
      qx, qy, qz, qw,
      wx: (rng() - 0.5) * 30,
      wy: (rng() - 0.5) * 26,
      wz: (rng() - 0.5) * 30,
      sx: scale * (0.9 + rng() * 0.6),
      sy: scale * (0.55 + rng() * 0.45),
      sz: scale * (0.65 + rng() * 0.5),
      radius: ext,
      restitution: 0.32 + rng() * 0.14,
      friction: 0.44,
      drag: 0.75 + rng() * 0.55,
      gravityScale: 1.0,
      spinDrag: 1.8,
      fadeStart: 1.56 + rng() * 0.08,
      fadeEnd: 1.80,
      slopeSlideBoost: 0.4,
      inertiaScale: 1900,
    });
    lerpRgb(0xb88142, 0xe8c785, rng(), chipColors, i * 3);
  }

  let motes: MoteTrack | null = null;
  if (moteCount > 0) {
    const mInits: MoteInit[] = [];
    const sizes = new Float32Array(moteCount);
    const colors = new Float32Array(moteCount * 3);
    const seeds = new Float32Array(moteCount);
    for (let i = 0; i < moteCount; i++) {
      const ang = rng() * Math.PI * 2;
      const r0 = 0.022 + rng() * 0.030;
      const x = NOTCH_X + Math.cos(ang) * r0;
      const z = NOTCH_Z + Math.sin(ang) * r0 * 0.72;
      railSurfaceAt(x, z, surfScratch, 0);
      const y = (surfScratch.overUpper ? surfScratch.y : NOTCH_Y + 0.002) + 0.0025;
      const spdH = 0.12 + rng() * 0.34;
      mInits.push({
        x, y, z,
        vx: Math.cos(ang) * spdH,
        vy: 0.24 + rng() * 0.48,
        vz: Math.sin(ang) * spdH,
        drag: 3.4 + rng() * 2.2,
        gravityScale: 0.12 + rng() * 0.12,
        driftAmp: 0.04,
        driftFreq: 3.2 + rng() * 2.5,
        driftPhase: rng() * Math.PI * 2,
        baseAlpha: 0.38 + rng() * 0.32,
        fadeStart: 0.72 + rng() * 0.28,
        fadeEnd: 1.48 + rng() * 0.22,
        radius: 0.0015,
      });
      sizes[i] = 0.0042 + rng() * 0.0055;
      lerpRgb(0xd9b879, 0xf2e0b6, rng(), colors, i * 3);
      seeds[i] = rng();
    }
    motes = bakeMoteTrack(mInits, sizes, colors, seeds, 0);
  }

  const curlTrack = bakeRigidTrack(curls, curlColors, curlSamples, 0);
  const chipTrack = bakeRigidTrack(chips, chipColors, chipSamples, 0);
  return {
    hit: 0,
    groups: [curlTrack, chipTrack],
    motes,
    byteLength: curlTrack.byteLength + chipTrack.byteLength + (motes?.byteLength ?? 0),
  };
}

/** Hit 1 (1873 opera): very restrained dull dust + sparse tarnished gilt micro-flakes. */
function buildHit1(q: Quality): HitTrack {
  const high = q === 'high';
  const rng = mulberry32(187302);
  const giltCount = high ? 14 : 8;
  const dustCount = high ? 54 : 28;
  const giltSamples = getCollisionSamples('giltFlake', q);

  const gilts: RigidParticleInit[] = [];
  const giltColors = new Float32Array(giltCount * 3);
  for (let i = 0; i < giltCount; i++) {
    const ang = rng() * Math.PI * 2;
    const scale = 0.0028 + rng() * 0.0036;
    const ext = maxLocalExtent(giltSamples, scale, scale, scale * 1.2);
    const r0 = 0.022 + ext + rng() * 0.026;
    const x = NOTCH_X + Math.cos(ang) * r0;
    const z = NOTCH_Z + Math.sin(ang) * r0 * 0.65;
    railSurfaceAt(x, z, surfScratch);
    const y = (surfScratch.overUpper ? surfScratch.y : NOTCH_Y + 0.001) + 0.001;

    const spdH = 0.05 + rng() * 0.16;
    const spdY = 0.09 + rng() * 0.24;
    const [qx, qy, qz, qw] = randomQuat(rng);
    gilts.push({
      x, y, z,
      vx: Math.cos(ang) * spdH,
      vy: spdY,
      vz: Math.sin(ang) * spdH,
      qx, qy, qz, qw,
      wx: (rng() - 0.5) * 14,
      wy: (rng() - 0.5) * 12,
      wz: (rng() - 0.5) * 14,
      sx: scale,
      sy: scale,
      sz: scale * (0.8 + rng() * 0.4),
      radius: ext,
      restitution: 0.14 + rng() * 0.10,
      friction: 0.58,
      drag: 3.1 + rng() * 1.6,
      gravityScale: 0.16 + rng() * 0.12,
      spinDrag: 2.8,
      fadeStart: 0.95 + rng() * 0.25,
      fadeEnd: 1.55 + rng() * 0.18,
      slopeSlideBoost: 0,
      inertiaScale: 1200,
    });
    lerpRgb(0x9b7e3c, 0xc7a75b, rng(), giltColors, i * 3);
  }

  const mInits: MoteInit[] = [];
  const sizes = new Float32Array(dustCount);
  const colors = new Float32Array(dustCount * 3);
  const seeds = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    const ang = rng() * Math.PI * 2;
    const r0 = 0.022 + rng() * 0.032;
    const x = NOTCH_X + Math.cos(ang) * r0;
    const z = NOTCH_Z + Math.sin(ang) * r0 * 0.68;
    railSurfaceAt(x, z, surfScratch);
    const y = (surfScratch.overUpper ? surfScratch.y : NOTCH_Y + 0.002) + 0.002;
    const spdH = 0.04 + rng() * 0.18;
    mInits.push({
      x, y, z,
      vx: Math.cos(ang) * spdH,
      vy: 0.08 + rng() * 0.26,
      vz: Math.sin(ang) * spdH,
      drag: 4.5 + rng() * 3.4,
      gravityScale: 0.065 + rng() * 0.055,
      driftAmp: 0.025,
      driftFreq: 2.4 + rng() * 2.0,
      driftPhase: rng() * Math.PI * 2,
      baseAlpha: 0.24 + rng() * 0.22,
      fadeStart: 0.42 + rng() * 0.28,
      fadeEnd: 1.28 + rng() * 0.22,
      radius: 0.0012,
    });
    sizes[i] = 0.0038 + rng() * 0.0052;
    if (rng() < 0.24) {
      lerpRgb(0xb09455, 0xcab072, rng(), colors, i * 3);
    } else {
      lerpRgb(0x9b8c78, 0xbcb09e, rng(), colors, i * 3);
    }
    seeds[i] = rng();
  }

  const giltTrack = bakeRigidTrack(gilts, giltColors, giltSamples, 1);
  const motes = bakeMoteTrack(mInits, sizes, colors, seeds, 1);
  return {
    hit: 1,
    groups: [giltTrack],
    motes,
    byteLength: giltTrack.byteLength + motes.byteLength,
  };
}

/** Hit 2 (ruin): matte black thin char plates + faster crumbling char crumbs + light grey ash. */
function buildHit2(q: Quality): HitTrack {
  const high = q === 'high';
  const rng = mulberry32(187303);
  const plateCount = high ? 16 : 10;
  const crumbCount = high ? 28 : 14;
  const ashCount = high ? 64 : 30;
  const plateSamples = getCollisionSamples('charPlate', q);
  const crumbSamples = getCollisionSamples('charCrumb', q);

  const plates: RigidParticleInit[] = [];
  const plateColors = new Float32Array(plateCount * 3);
  for (let i = 0; i < plateCount; i++) {
    const keepOnTop = i < Math.ceil(plateCount * 0.42);
    const scale = 0.0145 + rng() * 0.0155;
    const ext = maxLocalExtent(plateSamples, scale, scale * 0.55, scale * 1.2);
    let x: number;
    let z: number;
    let vx: number;
    let vy: number;
    let vz: number;

    if (keepOnTop) {
      const ang = rng() * Math.PI * 2;
      const r0 = 0.024 + ext * 0.5 + rng() * 0.022;
      x = NOTCH_X + Math.cos(ang) * Math.min(r0, 0.044);
      z = NOTCH_Z + Math.sin(ang) * r0 * 1.15;
      vx = Math.cos(ang) * (0.03 + rng() * 0.05);
      vy = 0.07 + rng() * 0.12;
      vz = Math.sin(ang) * (0.03 + rng() * 0.05);
    } else {
      const side = rng() < 0.5 ? -1 : 1;
      x = NOTCH_X + side * (0.050 + rng() * 0.022);
      z = NOTCH_Z + (rng() - 0.5) * 0.11;
      vx = side * (0.10 + rng() * 0.18);
      vy = 0.06 + rng() * 0.14;
      vz = (rng() - 0.5) * 0.10;
    }
    railSurfaceAt(x, z, surfScratch);
    const y = (surfScratch.overUpper ? surfScratch.y : NOTCH_Y - 0.004) + 0.0025;
    const [qx, qy, qz, qw] = keepOnTop ? [0, Math.sin(rng() * Math.PI), 0, Math.cos(rng() * Math.PI)] : randomQuat(rng);
    plates.push({
      x, y, z, vx, vy, vz,
      qx, qy, qz, qw,
      wx: (rng() - 0.5) * (keepOnTop ? 2.5 : 9),
      wy: (rng() - 0.5) * (keepOnTop ? 2.0 : 7),
      wz: (rng() - 0.5) * (keepOnTop ? 2.5 : 9),
      sx: scale,
      sy: scale * 0.55,
      sz: scale * (0.78 + rng() * 0.42),
      radius: ext,
      restitution: 0.06 + rng() * 0.06,
      friction: 0.52,
      drag: 0.65 + rng() * 0.45,
      gravityScale: 1.0,
      spinDrag: 2.2,
      fadeStart: 1.62 + rng() * 0.06,
      fadeEnd: 1.80,
      slopeSlideBoost: keepOnTop ? 0 : 0.95,
      inertiaScale: 1400,
    });
    lerpRgb(0x161414, 0x2b2826, rng(), plateColors, i * 3);
  }

  const crumbs: RigidParticleInit[] = [];
  const crumbColors = new Float32Array(crumbCount * 3);
  for (let i = 0; i < crumbCount; i++) {
    const side = rng() < 0.5 ? -1 : 1;
    const ang = (side > 0 ? 0 : Math.PI) + (rng() - 0.5) * 1.8;
    const scale = 0.0038 + rng() * 0.0068;
    const ext = maxLocalExtent(crumbSamples, scale, scale * 1.2, scale * 1.2);
    const r0 = 0.024 + ext + rng() * 0.034;
    const x = NOTCH_X + Math.cos(ang) * r0;
    const z = NOTCH_Z + Math.sin(ang) * r0 * 0.85;
    railSurfaceAt(x, z, surfScratch);
    const y = (surfScratch.overUpper ? surfScratch.y : NOTCH_Y - 0.002) + ext * 0.6 + 0.001;

    const spdH = 0.13 + rng() * 0.28;
    const [qx, qy, qz, qw] = randomQuat(rng);
    crumbs.push({
      x, y, z,
      vx: Math.cos(ang) * spdH,
      vy: 0.08 + rng() * 0.24,
      vz: Math.sin(ang) * spdH,
      qx, qy, qz, qw,
      wx: (rng() - 0.5) * 18,
      wy: (rng() - 0.5) * 16,
      wz: (rng() - 0.5) * 18,
      sx: scale,
      sy: scale * (0.65 + rng() * 0.55),
      sz: scale * (0.75 + rng() * 0.5),
      radius: ext,
      restitution: 0.08 + rng() * 0.06,
      friction: 0.40,
      drag: 0.45 + rng() * 0.4,
      gravityScale: 1.0,
      spinDrag: 1.6,
      fadeStart: 1.58 + rng() * 0.08,
      fadeEnd: 1.80,
      slopeSlideBoost: 1.2,
      inertiaScale: 1800,
    });
    lerpRgb(0x1b1918, 0x3b3634, rng(), crumbColors, i * 3);
  }

  const mInits: MoteInit[] = [];
  const sizes = new Float32Array(ashCount);
  const colors = new Float32Array(ashCount * 3);
  const seeds = new Float32Array(ashCount);
  for (let i = 0; i < ashCount; i++) {
    const ang = rng() * Math.PI * 2;
    const r0 = 0.022 + rng() * 0.048;
    const x = NOTCH_X + Math.cos(ang) * r0;
    const z = NOTCH_Z + Math.sin(ang) * r0 * 0.92;
    railSurfaceAt(x, z, surfScratch);
    const y = (surfScratch.overUpper ? surfScratch.y : NOTCH_Y) + 0.0025;
    const spdH = 0.06 + rng() * 0.22;
    mInits.push({
      x, y, z,
      vx: Math.cos(ang) * spdH,
      vy: 0.14 + rng() * 0.34,
      vz: Math.sin(ang) * spdH,
      drag: 4.2 + rng() * 3.1,
      gravityScale: 0.075 + rng() * 0.065,
      driftAmp: 0.036,
      driftFreq: 2.2 + rng() * 2.2,
      driftPhase: rng() * Math.PI * 2,
      baseAlpha: 0.22 + rng() * 0.20,
      fadeStart: 0.60 + rng() * 0.36,
      fadeEnd: 1.58 + rng() * 0.18,
      radius: 0.0014,
    });
    sizes[i] = 0.0040 + rng() * 0.0060;
    lerpRgb(0x6e6d6a, 0xa8a59f, rng(), colors, i * 3);
    seeds[i] = rng();
  }

  const plateTrack = bakeRigidTrack(plates, plateColors, plateSamples, 2);
  const crumbTrack = bakeRigidTrack(crumbs, crumbColors, crumbSamples, 2);
  const motes = bakeMoteTrack(mInits, sizes, colors, seeds, 2);
  return {
    hit: 2,
    groups: [plateTrack, crumbTrack],
    motes,
    byteLength: plateTrack.byteLength + crumbTrack.byteLength + motes.byteLength,
  };
}

export function buildAllTracks(quality: Quality): readonly [HitTrack, HitTrack, HitTrack] {
  return [buildHit0(quality), buildHit1(quality), buildHit2(quality)];
}
