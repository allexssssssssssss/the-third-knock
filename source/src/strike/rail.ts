/**
 * Analytical collision surface for the carved mahogany handrail and chisel notch
 * matching `src/finish/chisel.ts`, plus the moving baton obstacle matching
 * `src/director/actors.ts` and `src/theatre/performerGeometry.ts`.
 *
 * Units: real metres in world space around SITE.notch = [7.22, 4.05, 5.3].
 * Zero allocations in query helpers.
 */
import { SITE } from '../contracts/index';

export const STRIKE_DURATION = 1.8;

export const NOTCH_X = SITE.notch[0]; // 7.22
export const NOTCH_Y = SITE.notch[1]; // 4.05
export const NOTCH_Z = SITE.notch[2]; // 5.30

export const RAIL_Z_MIN = 3.6;
export const RAIL_Z_MAX = 6.9;
export const RAIL_HALF_CROWN = 0.058;
export const RAIL_MAX_HALF_WIDTH = 0.089114; // peak of bezier arc(sign, t) at t = 37/44
export const RAIL_BODY_Y_TOP = NOTCH_Y - 0.025216; // shoulder apex
export const RAIL_BODY_Y_BOTTOM = NOTCH_Y - 0.115; // 3.935

export const BATON_RADIUS = 0.0166; // brass shoe collar max radius ≈ 0.0163 m + clearance

// Real `hero_box_remnant` parapet wall bounds (`src/theatre/heroBox.ts` line 122):
// createBoxGeometryAt(0.14, 0.88, zLen, 7.22 + 0.03, 3.10 + 0.44, zMid)
// Present strictly in Hit 1 (`opera`) and Hit 2 (`ruin`) — NOT in Hit 0 (`timber`).
export const PARAPET_X_MIN = 7.18;
export const PARAPET_X_MAX = 7.32;
export const PARAPET_Y_MIN = 3.10;
export const PARAPET_Y_MAX = 3.98;

export function hasRemnantParapet(hit: 0 | 1 | 2): boolean {
  return hit === 1 || hit === 2;
}

/**
 * Conservative radial envelope of the real baton (brass heel shoe, turned brass
 * collars, and walnut shaft) from `src/theatre/performerGeometry.ts`, indexed by
 * local height above `batonFootAt().y`.
 */
export function batonEnvelopeRadius(localY: number): number {
  if (localY < 0.031) return 0.0166; // brass foot collar max r = 0.0163 m
  if (localY < 0.080) return 0.0176; // rings at 34/39/71/75 mm, max r = 0.0172 m
  return 0.0185;                     // shaft & 210 mm collar, max r = 0.0179 m
}

/**
 * Actual theatre floor height strictly inside the supported hero box interior
 * (measured via raycast against `createTheatre` across all three BLOW eras).
 * Returns `null` on the open auditorium side so fragments continue free-fall
 * instead of stopping on an invisible mid-air shelf.
 */
export function heroBoxFloorY(hit: 0 | 1 | 2, x: number, z: number): number | null {
  if (x < 7.34 || x > 9.25 || z < 3.65 || z > 6.85) return null;
  if (hit === 0) return 3.12;
  if (hit === 1) return 3.116;
  return 3.10;
}

// Exact bezier x(t) = (1-t)^2 * x0 + 2(1-t)t * x1 + t^2 * x2
// x0 = 0.058, x1 = 0.095, x2 = 0.088 -> dx/dt = 2*( (x1-x0)*(1-t) + (x2-x1)*t ) = 0
// Note chisel.ts writes: .058*a*a + .19*a*t + .088*t*t -> middle term is 2 * 0.095 * a * t!
const ARC_X0 = 0.058;
const ARC_X1 = 0.095;
const ARC_X2 = 0.088;
const ARC_Y0 = -0.002;
const ARC_Y1 = -0.012; // chisel.ts: -.024*a*t = 2*(-0.012)*a*t
const ARC_Y2 = -0.042;
// dx/dt = 0 => (0.095 - 0.058)(1-t) + (0.088 - 0.095)t = 0 => 0.037 - 0.044*t = 0 => t = 37/44
const ARC_T_MAX_X = 37 / 44; // 0.840909...

function arcX(t: number): number {
  const a = 1 - t;
  return ARC_X0 * a * a + 2 * ARC_X1 * a * t + ARC_X2 * t * t;
}
function arcY(t: number): number {
  const a = 1 - t;
  return ARC_Y0 * a * a + 2 * ARC_Y1 * a * t + ARC_Y2 * t * t;
}
function arcDX(t: number): number {
  return 2 * ((ARC_X1 - ARC_X0) * (1 - t) + (ARC_X2 - ARC_X1) * t);
}
function arcDY(t: number): number {
  return 2 * ((ARC_Y1 - ARC_Y0) * (1 - t) + (ARC_Y2 - ARC_Y1) * t);
}

export const RAIL_PEAK_HALF_WIDTH = arcX(ARC_T_MAX_X); // ≈ 0.089114
export const RAIL_SHOULDER_APEX_DY = arcY(ARC_T_MAX_X); // ≈ -0.025216

// Precomputed bevel table from src/finish/chisel.ts
const BEVEL = [-1, -0.88, -0.258, 0, 0.208, 0.91, 1] as const;
const LOWS = [0, 0.145, 0.927, 1, 0.91, 0.075, 0] as const;

export function crownTopLocal(dx: number): number {
  return 0.002 - 0.004 * (dx / RAIL_HALF_CROWN) * (dx / RAIL_HALF_CROWN);
}

function grooveProfileAt(dx: number, out: { amp: number; mid: number; half: number; depth: number }): boolean {
  const u = (dx + 0.052) / 0.087;
  if (u <= 0 || u >= 1) return false;
  const amp = Math.pow(Math.sin(u * Math.PI), 0.56) * (0.8 + 0.29 * u);
  const mid = -0.357 * dx + 0.00049 * Math.sin(dx * 230) + 0.00009 * Math.sin(dx * 1019);
  const half = (0.0101 + 0.0007 * Math.sin(dx * 245) + 0.00031 * Math.cos(dx * 714)) * amp;
  const depth = 0.009 * amp * (1 + 0.028 * Math.sin(dx * 263));
  out.amp = amp;
  out.mid = mid;
  out.half = half;
  out.depth = depth;
  return true;
}

const gScratch = { amp: 0, mid: 0, half: 0, depth: 0 };

function upperHeightLocal(dx: number, dz: number, blank = false): number | null {
  const adx = Math.abs(dx);
  if (adx <= RAIL_HALF_CROWN) {
    let y = crownTopLocal(dx);
    if (!blank && grooveProfileAt(dx, gScratch)) {
      const s = (dz - gScratch.mid) / gScratch.half;
      if (s > -1 && s < 1) {
        let low = 0;
        for (let i = 0; i < BEVEL.length - 1; i++) {
          const b0 = BEVEL[i]!;
          const b1 = BEVEL[i + 1]!;
          if (s >= b0 && s <= b1) {
            const f = (s - b0) / (b1 - b0);
            low = LOWS[i]! + (LOWS[i + 1]! - LOWS[i]!) * f;
            break;
          }
        }
        y -= gScratch.depth * low;
      }
    }
    return y;
  }
  if (adx <= RAIL_PEAK_HALF_WIDTH) {
    // Invert monotonic arcX(t) on [0, ARC_T_MAX_X] via 10 binary search iterations
    let lo = 0;
    let hi = ARC_T_MAX_X;
    for (let it = 0; it < 12; it++) {
      const mid = (lo + hi) * 0.5;
      if (arcX(mid) < adx) lo = mid;
      else hi = mid;
    }
    return arcY((lo + hi) * 0.5);
  }
  return null;
}

export interface RailSurfaceSample {
  overUpper: boolean;
  y: number;
  nx: number;
  ny: number;
  nz: number;
}

/**
 * Evaluates the exact upper surface of the mahogany handrail & carved groove at world (x, z).
 * Returns `overUpper: false` outside the rail span or horizontal footprint.
 */
export function railSurfaceAt(x: number, z: number, out: RailSurfaceSample, hit: 0 | 1 | 2 = 1): RailSurfaceSample {
  if (z < RAIL_Z_MIN || z > RAIL_Z_MAX) {
    out.overUpper = false;
    out.y = -1e9;
    out.nx = 0;
    out.ny = 1;
    out.nz = 0;
    return out;
  }
  const dx = x - NOTCH_X;
  const dz = z - NOTCH_Z;
  const adx = Math.abs(dx);
  if (adx > RAIL_PEAK_HALF_WIDTH) {
    out.overUpper = false;
    out.y = -1e9;
    out.nx = 0;
    out.ny = 1;
    out.nz = 0;
    return out;
  }

  // The apprentice strikes intact timber. The knife cuts it that evening.
  const yLocal = upperHeightLocal(dx, dz, hit === 0);
  if (yLocal === null) {
    out.overUpper = false;
    out.y = -1e9;
    out.nx = 0;
    out.ny = 1;
    out.nz = 0;
    return out;
  }

  if (adx > RAIL_HALF_CROWN) {
    // Exact bezier tangent normal on rolled shoulder
    let lo = 0;
    let hi = ARC_T_MAX_X;
    for (let it = 0; it < 12; it++) {
      const mid = (lo + hi) * 0.5;
      if (arcX(mid) < adx) lo = mid;
      else hi = mid;
    }
    const t = (lo + hi) * 0.5;
    const sign = dx >= 0 ? 1 : -1;
    const tx = sign * arcDX(t);
    const ty = arcDY(t);
    // Outward upward normal perpendicular to (tx, ty)
    let nx = -sign * ty;
    let ny = sign * tx;
    const len = Math.hypot(nx, ny) || 1;
    nx /= len;
    ny /= len;
    if (ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    out.overUpper = true;
    out.y = NOTCH_Y + yLocal;
    out.nx = nx;
    out.ny = ny;
    out.nz = 0;
    return out;
  }

  // Crown or V-groove: smooth crown normal outside groove, finite-difference inside groove
  if (hit !== 0 && grooveProfileAt(dx, gScratch) && Math.abs(dz - gScratch.mid) < gScratch.half * 1.05) {
    const eps = 0.0005;
    const hx0 = upperHeightLocal(Math.max(-RAIL_HALF_CROWN, dx - eps), dz) ?? yLocal;
    const hx1 = upperHeightLocal(Math.min(RAIL_HALF_CROWN, dx + eps), dz) ?? yLocal;
    const hz0 = upperHeightLocal(dx, dz - eps) ?? yLocal;
    const hz1 = upperHeightLocal(dx, dz + eps) ?? yLocal;
    const dhx = (hx1 - hx0) / (2 * eps);
    const dhz = (hz1 - hz0) / (2 * eps);
    const len = Math.hypot(-dhx, 1, -dhz) || 1;
    out.overUpper = true;
    out.y = NOTCH_Y + yLocal;
    out.nx = -dhx / len;
    out.ny = 1 / len;
    out.nz = -dhz / len;
    return out;
  }

  const slope = (-0.008 * dx) / (RAIL_HALF_CROWN * RAIL_HALF_CROWN);
  const len = Math.hypot(-slope, 1) || 1;
  out.overUpper = true;
  out.y = NOTCH_Y + yLocal;
  out.nx = -slope / len;
  out.ny = 1 / len;
  out.nz = 0;
  return out;
}

/**
 * Exact lower-rail lateral width matching `chisel.ts` moulding profile below the shoulder apex.
 */
export function lowerRailHalfWidth(worldY: number): number {
  const dy = worldY - NOTCH_Y;
  if (dy > 0.002 || dy < -0.115) return 0;
  if (dy >= RAIL_SHOULDER_APEX_DY) return RAIL_PEAK_HALF_WIDTH;
  if (dy >= -0.042) {
    // Lower half of bezier arc (t ∈ [ARC_T_MAX_X, 1])
    let lo = ARC_T_MAX_X;
    let hi = 1;
    for (let it = 0; it < 10; it++) {
      const mid = (lo + hi) * 0.5;
      if (arcY(mid) > dy) lo = mid;
      else hi = mid;
    }
    return arcX((lo + hi) * 0.5);
  }
  if (dy >= -0.060) {
    const f = (-0.042 - dy) / 0.018;
    return 0.088 + (0.068 - 0.088) * f;
  }
  if (dy >= -0.085) {
    const f = (-0.060 - dy) / 0.025;
    return 0.068 + (0.080 - 0.068) * f;
  }
  const f = (-0.085 - dy) / 0.030;
  return 0.080 + (0.060 - 0.080) * f;
}

// --- Exact baton kinematics from src/director/actors.ts & src/director/math.ts ---
function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}
function smoothstep(a: number, b: number, x: number): number {
  const f = clamp01((x - a) / (b - a));
  return f * f * (3 - 2 * f);
}
function pulse(a: number, b: number, c: number, d: number, t: number): number {
  return smoothstep(a, b, t) * (1 - smoothstep(c, d, t));
}
// Different wrists, one brass shoe. A weighted lift, an accelerating
// downstroke and a smaller damped recoil before the wrist takes the load.
// The last hand keeps the shoe close to the mute, burned rail.
const arcs = [
  {lift:.143, peak:-.236, spring:.022, scale:.075, settle:.068, regain:.33},
  {lift:.168, peak:-.206, spring:.029, scale:.069, settle:.085, regain:.28},
  {lift:.126, peak:-.262, spring:.012, scale:.068, settle:.055, regain:.329}
] as const;
export function blowHeight(dt: number, hit = 1): number {
  const m = arcs[hit];
  if (dt < m.peak) return .046 + (m.lift - .046) * smoothstep(-.53, m.peak, dt);
  if (dt < 0) return m.lift * (1 - (1 - dt / m.peak) ** 2);
  const u = dt / m.scale;
  return m.spring * u * Math.exp(1 - u) + m.settle * smoothstep(.048, m.regain, dt);
}

// The first shoe meets the full crown. Keep the two later poses intact.
export const strikeSeat = (hit: number) => hit === 0 ? 0.002 : 0.003;

export interface BatonObstacle {
  x: number;
  y: number;
  z: number;
  radius: number;
}

/**
 * World-space position of the baton brass shoe bottom center at `elapsed` seconds after contact.
 * Shaft axis is strictly vertical (0, 1, 0) across all three BLOWS.
 */
export function batonFootAt(elapsed: number, out: BatonObstacle, hit: 0 | 1 | 2 = 1): BatonObstacle {
  // Withdraw to camera right. Pulling straight towards the eye made
  // the push into the ruined rail travel through the centre of the shaft.
  const last = hit === 2;
  const z = 1 - (last ? pulse(-2.6, -.84, .39, 1.57, elapsed)
    : pulse(-3.58, -1.04, .88, 2.38, elapsed));
  const off = 1 - (last ? pulse(-2.77, -2.39, 1.15, 1.82, elapsed)
    : pulse(-3.87, -3.3, 1.89, 2.52, elapsed));
  out.x = NOTCH_X + .47 * z + .72 * off;
  out.y = NOTCH_Y + blowHeight(elapsed, hit) + strikeSeat(hit) + .025 * z - .25 * off;
  out.z = NOTCH_Z - .26 * z - .28 * off;
  out.radius = BATON_RADIUS;
  return out;
}
