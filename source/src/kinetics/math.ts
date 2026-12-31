/**
 * Pure deterministic math, unit quaternions, OBB vertical extent,
 * and architectural support/boundary geometry for Salle Le Peletier.
 *
 * Zero Three.js, zero DOM, zero Math.random(), zero wall-clock calls.
 * Coordinate frame matches src/contracts/index.ts:
 *   +X audience right, +Y up, +Z stage -> audience, portal centre on floor = 0.
 */
import { SITE, type XYZ, type Zone } from '../contracts/index';

export type Quat = readonly [number, number, number, number]; // [x, y, z, w]

/** Gravity acceleration constant (m/s^2). */
export const GRAVITY_MPS2 = 9.81;

/** Stage rake incline per Moynet p.195 (1/24 rise toward back wall z < 0). */
export const STAGE_RAKE_SLOPE = 1 / 24;
export const STAGE_RAKE_PITCH = Math.atan(STAGE_RAKE_SLOPE);

/** Shallow pit rake parameters matching src/finish/survey.ts & src/finish/parterre.ts. */
const PIT_START_Z = 8.16;
const PIT_END_Z = 15.98;
const PIT_SLOPE = 0.014 / 0.553;
const PIT_PITCH = -Math.atan(PIT_SLOPE);
const AMPHITHEATRE_STEP_Z = 0.631;
const AMPHITHEATRE_BASE_LIFT = 0.33;
const AMPHITHEATRE_RISE = 0.155;

/** Interior horseshoe plan bounds matching src/theatre/geometry.ts HALL_PLAN. */
const HALL_HALF_WIDTH = 6.2;
const HALL_CENTER_Z = 10.3;
const HALL_REAR_RX = 6.25;
const HALL_REAR_RZ = 7.4;

/** Mulberry32 deterministic PRNG (pure 32-bit integer state). */
export function createSeededRng(seed: number): () => number {
  let state = (Number.isFinite(seed) ? Math.trunc(seed) : 1873) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(x: number, lo: number, hi: number): number {
  if (!Number.isFinite(x)) return lo;
  return x <= lo ? lo : x >= hi ? hi : x;
}

export function clamp01(x: number): number {
  return clamp(x, 0, 1);
}

export function smoothstep01(t: number): number {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
}

export function quatNormalize(x: number, y: number, z: number, w: number): Quat {
  const len = Math.hypot(x, y, z, w);
  if (!Number.isFinite(len) || len < 1e-12) return [0, 0, 0, 1];
  const inv = 1 / len;
  return [x * inv, y * inv, z * inv, w * inv];
}

export function quatMul(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return quatNormalize(
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  );
}

export function axisAngleToQuat(ax: number, ay: number, az: number, angle: number): Quat {
  const len = Math.hypot(ax, ay, az);
  if (!Number.isFinite(len) || len < 1e-12 || !Number.isFinite(angle) || angle === 0) {
    return [0, 0, 0, 1];
  }
  const half = angle * 0.5;
  const s = Math.sin(half) / len;
  return quatNormalize(ax * s, ay * s, az * s, Math.cos(half));
}

/** Intrinsic YXZ Euler (matches Three.js Euler(x, y, z, 'YXZ')). */
export function eulerToQuat(rx: number, ry: number, rz: number): Quat {
  const cx = Math.cos(rx * 0.5);
  const sx = Math.sin(rx * 0.5);
  const cy = Math.cos(ry * 0.5);
  const sy = Math.sin(ry * 0.5);
  const cz = Math.cos(rz * 0.5);
  const sz = Math.sin(rz * 0.5);
  return quatNormalize(
    sx * cy * cz + cx * sy * sz,
    cx * sy * cz - sx * cy * sz,
    cx * cy * sz - sx * sy * cz,
    cx * cy * cz + sx * sy * sz,
  );
}

export function quatSlerp(a: Quat, b: Quat, t: number): Quat {
  const u = clamp01(t);
  if (u <= 0) return a;
  if (u >= 1) return b;
  let [bx, by, bz, bw] = b;
  let dot = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
  if (dot < 0) {
    dot = -dot;
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
  }
  if (dot > 0.9995) {
    return quatNormalize(
      a[0] + (bx - a[0]) * u,
      a[1] + (by - a[1]) * u,
      a[2] + (bz - a[2]) * u,
      a[3] + (bw - a[3]) * u,
    );
  }
  const theta0 = Math.acos(clamp(dot, -1, 1));
  const sin0 = Math.sin(theta0);
  const theta = theta0 * u;
  const s0 = Math.cos(theta) - (dot * Math.sin(theta)) / sin0;
  const s1 = Math.sin(theta) / sin0;
  return quatNormalize(
    s0 * a[0] + s1 * bx,
    s0 * a[1] + s1 * by,
    s0 * a[2] + s1 * bz,
    s0 * a[3] + s1 * bw,
  );
}

export function rotateVecByQuat(v: XYZ, q: Quat): XYZ {
  const [vx, vy, vz] = v;
  const [qx, qy, qz, qw] = q;
  const ix = qw * vx + qy * vz - qz * vy;
  const iy = qw * vy + qz * vx - qx * vz;
  const iz = qw * vz + qx * vy - qy * vx;
  const iw = -qx * vx - qy * vy - qz * vz;
  return [
    ix * qw + iw * -qx + iy * -qz - iz * -qy,
    iy * qw + iw * -qy + iz * -qx - ix * -qz,
    iz * qw + iw * -qz + ix * -qy - iy * -qx,
  ];
}

/**
 * Exact vertical half-extent of an oriented box (size = [sx, sy, sz], local Y = thickness)
 * rotated by unit quaternion `q`:
 *   h_eff = |R_10| * sx/2 + |R_11| * sy/2 + |R_12| * sz/2
 * where R_1* is the Y-row of the rotation matrix.
 */
export function obbHalfExtentY(size: XYZ, q: Quat): number {
  const [qx, qy, qz, qw] = q;
  const r10 = 2 * (qx * qy + qw * qz);
  const r11 = 1 - 2 * (qx * qx + qz * qz);
  const r12 = 2 * (qy * qz - qw * qx);
  return 0.5 * (Math.abs(r10) * size[0] + Math.abs(r11) * size[1] + Math.abs(r12) * size[2]);
}

export interface SupportSurface {
  readonly y: number;
  readonly pitchX: number;
  /** Step index >= 0 for amphitheatre risers, -1 elsewhere. */
  readonly stepIndex: number;
}

/**
 * Exact floor support height and longitudinal rake pitch matching:
 *  - stage (z < 0): Moynet 1/24 incline y = -z / 24
 *  - hall / roof (z > 2): SITE.floor (-1.0) in orchestra/stalls, shallow pit rake
 *    on [8.16, 15.98], and 4 Debret amphitheatre risers beyond 15.98.
 */
export function supportSurfaceAt(x: number, z: number, zone: Zone): SupportSurface {
  void x;
  if (zone === 'stage') {
    const zClamped = Math.min(-0.2, z);
    return { y: -zClamped * STAGE_RAKE_SLOPE, pitchX: STAGE_RAKE_PITCH, stepIndex: -1 };
  }
  if (z <= PIT_START_Z) {
    return { y: SITE.floor, pitchX: 0, stepIndex: -1 };
  }
  if (z <= PIT_END_Z) {
    return { y: SITE.floor + (z - PIT_START_Z) * PIT_SLOPE, pitchX: PIT_PITCH, stepIndex: -1 };
  }
  const stepIndex = Math.min(3, Math.max(0, Math.floor((z - PIT_END_Z) / AMPHITHEATRE_STEP_Z)));
  return {
    y: SITE.floor + AMPHITHEATRE_BASE_LIFT + stepIndex * AMPHITHEATRE_RISE,
    pitchX: 0,
    stepIndex,
  };
}

/** Keep a fragment centre strictly inside the real theatre footprint for its zone. */
export function clampInsideTheatre(x: number, z: number, zone: Zone, margin: number): readonly [number, number] {
  const m = Math.max(0.05, margin);
  if (zone === 'stage') {
    const maxX = Math.max(0.5, 10.4 - m);
    const minZ = Math.min(-0.6, -23.2 + m);
    const maxZ = Math.min(-0.25, -0.35 - m * 0.5);
    return [clamp(x, -maxX, maxX), clamp(z, minZ, maxZ)];
  }
  // Hall / roof: keep strictly z > 2 and inside the auditorium horseshoe.
  const minZ = 2.05 + m;
  const maxZ = Math.min(17.55 - m, PIT_END_Z + 2.1);
  let cz = clamp(z, minZ, maxZ);
  let cx = x;
  if (cz <= HALL_CENTER_Z) {
    const maxX = Math.max(0.5, HALL_HALF_WIDTH - m);
    cx = clamp(cx, -maxX, maxX);
  } else {
    const rx = Math.max(0.8, HALL_REAR_RX - m);
    const rz = Math.max(0.8, HALL_REAR_RZ - m);
    const dz = cz - HALL_CENTER_Z;
    const norm = Math.hypot(cx / rx, dz / rz);
    if (norm > 1) {
      cx /= norm;
      cz = HALL_CENTER_Z + dz / norm;
    }
  }
  // Keep hero right-box notch zone [7.22, 4.05, 5.3] clear horizontally as well.
  if (cz >= 3.2 && cz <= 7.0 && cx > HALL_HALF_WIDTH - m) {
    cx = HALL_HALF_WIDTH - m;
  }
  return [cx, cz];
}
