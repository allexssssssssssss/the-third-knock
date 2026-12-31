/** Exact analytic handrail & 1821 chisel-gouge surface math matching
 *  `src/finish/chisel.ts`, in local coordinates relative to `SITE.notch`. */
import { SITE } from '../contracts';

export const NOTCH_ORIGIN: readonly [number, number, number] = SITE.notch;

export const CROWN_HALF_W = 0.058;
export const CROWN_PEAK_Y = 0.002;
export const CROWN_DROP_Y = 0.004;

/** Exact oblique slope of the 1821 carpenter's chisel gouge (`mid ≈ -0.357 * x`). */
export const SCAR_SLOPE = -0.357;

/** Oblique scarf splice (`enture`) footprint strictly on the `-Z` side of `hero_notch`,
 *  leaving >= 12 mm preservation margin to the 1821 gouge and zero overlap with the
 *  fingertip's `+Z -> 0` sweep path in `present`. */
export const SCARF_Z_FRONT_OFFSET = -0.024;
export const SCARF_Z_BACK_OFFSET = -0.114;
export const SCARF_LENGTH = SCARF_Z_FRONT_OFFSET - SCARF_Z_BACK_OFFSET; // 0.090 m

/** Outer auditorium rolled shoulder limit (`t = 0.46`) and inner crown limit (`+0.040 m`). */
export const SHOULDER_T_MAX = 0.46;
export const CROWN_X_MAX = 0.040;

export interface ProfilePoint {
  readonly x: number;
  readonly y: number;
  readonly nx: number;
  readonly ny: number;
  /** Monotonic parameter `s ∈ [0, 1]` from outer rolled shoulder (`0`) to inner crown (`1`). */
  readonly s: number;
}

export function railTopY(x: number): number {
  const r = x / CROWN_HALF_W;
  return CROWN_PEAK_Y - CROWN_DROP_Y * r * r;
}

export function crownNormal(x: number): [number, number] {
  const k = (2 * CROWN_DROP_Y * x) / (CROWN_HALF_W * CROWN_HALF_W);
  const d = Math.hypot(1, k);
  return [k / d, 1 / d];
}

/** Rolled outer shoulder (`sign = -1`) from `src/finish/chisel.ts`. */
export function outerShoulder(t: number): { x: number; y: number; nx: number; ny: number } {
  const a = 1 - t;
  const x = -(CROWN_HALF_W * a * a + 0.19 * a * t + 0.088 * t * t);
  const y = -0.002 * a * a - 0.024 * a * t - 0.042 * t * t;
  // Exact derivative w.r.t. t (pointing outward & downward along shoulder).
  const dx = -(-2 * CROWN_HALF_W * a + 0.19 * (1 - 2 * t) + 2 * 0.088 * t);
  const dy = 0.004 * a - 0.024 * (1 - 2 * t) - 0.084 * t;
  // As `t` goes 0 -> 1, curve moves `-X, -Y`; outward normal is `(dy, -dx)`.
  const len = Math.hypot(dy, -dx) || 1;
  return { x, y, nx: dy / len, ny: -dx / len };
}

/** Evaluates the exact analytic handrail surface & smooth outward unit normal across
 *  the scarf span (`s = 0` outer shoulder -> `sSplit` at `x = -0.058` -> `s = 1` crown `+0.040`). */
const SHOULDER_APPROX_LEN = 0.029;
const CROWN_LEN = CROWN_X_MAX - -CROWN_HALF_W; // 0.098
const TOTAL_LEN = SHOULDER_APPROX_LEN + CROWN_LEN;
export const SHOULDER_SPLIT_S = SHOULDER_APPROX_LEN / TOTAL_LEN;

export function sampleRailProfile(sRaw: number): ProfilePoint {
  const s = sRaw <= 0 ? 0 : sRaw >= 1 ? 1 : sRaw;
  if (s < SHOULDER_SPLIT_S) {
    const t = SHOULDER_T_MAX * (1 - s / SHOULDER_SPLIT_S);
    const p = outerShoulder(t);
    // Smooth miter blend only in the last 3% approaching the crown crease to keep
    // normal offsets strictly monotonic and kink-free.
    const w = s / SHOULDER_SPLIT_S;
    if (w > 0.90) {
      const m = (w - 0.90) / 0.10;
      const [cnx, cny] = crownNormal(-CROWN_HALF_W);
      const nx = p.nx + (cnx - p.nx) * m * 0.5;
      const ny = p.ny + (cny - p.ny) * m * 0.5;
      const d = Math.hypot(nx, ny) || 1;
      return { x: p.x, y: p.y, nx: nx / d, ny: ny / d, s };
    }
    return { x: p.x, y: p.y, nx: p.nx, ny: p.ny, s };
  }
  const u = (s - SHOULDER_SPLIT_S) / (1 - SHOULDER_SPLIT_S);
  const x = -CROWN_HALF_W + u * CROWN_LEN;
  const y = railTopY(x);
  const [cnx, cny] = crownNormal(x);
  if (u < 0.08) {
    const m = 1 - u / 0.08;
    const sp = outerShoulder(0);
    const nx = cnx + (sp.nx - cnx) * m * 0.5;
    const ny = cny + (sp.ny - cny) * m * 0.5;
    const d = Math.hypot(nx, ny) || 1;
    return { x, y, nx: nx / d, ny: ny / d, s };
  }
  return { x, y, nx: cnx, ny: cny, s };
}

/** Exact front & back oblique Z boundaries of the restoration scarf at local `x`. */
export function scarfZFront(x: number): number {
  return SCAR_SLOPE * x + SCARF_Z_FRONT_OFFSET;
}

export function scarfZBack(x: number): number {
  return SCAR_SLOPE * x + SCARF_Z_BACK_OFFSET;
}

/** Exact conservative 1821 chisel-gouge centerline & max half-width from `src/finish/chisel.ts`. */
export function gougeCenterZ(x: number): number {
  return SCAR_SLOPE * x + 0.00049 * Math.sin(x * 230) + 0.00009 * Math.sin(x * 1019);
}

export function gougeHalfWidth(x: number): number {
  const u = (x + 0.052) / 0.087;
  if (u <= 0 || u >= 1) return 0;
  const amp = Math.pow(Math.sin(u * Math.PI), 0.56) * (0.8 + 0.29 * u);
  return (0.0101 + 0.0007 * Math.sin(x * 245) + 0.00031 * Math.cos(x * 714)) * amp;
}

/** Distance from local `(x, z)` to the exact top surface height & outward normal of the rail.
 *  Approximates the shoulder segment analytically for exact seating checks. */
export function evalRailAtX(x: number): { y: number; nx: number; ny: number } {
  if (x >= -CROWN_HALF_W && x <= CROWN_HALF_W) {
    const [nx, ny] = crownNormal(x);
    return { y: railTopY(x), nx, ny };
  }
  // Binary search outerShoulder(t) for x < -CROWN_HALF_W.
  if (x < -CROWN_HALF_W) {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) * 0.5;
      if (outerShoulder(mid).x > x) lo = mid;
      else hi = mid;
    }
    const p = outerShoulder((lo + hi) * 0.5);
    return { y: p.y, nx: p.nx, ny: p.ny };
  }
  const [nx, ny] = crownNormal(CROWN_HALF_W);
  return { y: railTopY(CROWN_HALF_W), nx, ny };
}

/** The 4 corner pinning dowel coordinates strictly on the crown inside the scarf splice. */
export const PIN_ANCHORS: readonly { readonly x: number; readonly z: number }[] = [
  { x: -0.036, z: scarfZFront(-0.036) - 0.014 },
  { x: +0.020, z: scarfZFront(+0.020) - 0.014 },
  { x: -0.036, z: scarfZBack(-0.036) + 0.014 },
  { x: +0.020, z: scarfZBack(+0.020) + 0.014 },
];
