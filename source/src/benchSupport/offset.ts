/** Pure-math vertical offset and floor projection formulas for A37 (`src/benchSupport/offset.ts`).
 *  ZERO Three.js imports so `src/afterTrace` or other pure simulation modules can import `benchOffset`.
 *
 *  Matches `src/backstage/bench.ts` (`BENCH_ANCHOR`, Euler `'XYZ'` `(0.03*k, -0.22, -0.10*k)`,
 *  `yLift = sin(0.10*k) * (BENCH_W * 0.5 + 0.7) + 0.03 * k`).
 *  Anchors the intact front-left leg center foot `(-0.82, localFloorY0(-0.82, 0.25), 0.25)`
 *  flush on the raked stage deck `stageFloorY(z) = -z / 24`. */

export const BENCH_ANCHOR_X = -4.85;
export const BENCH_ANCHOR_Z = -17.35;
export const BENCH_ANCHOR_YAW = -0.22;
export const BENCH_W = 1.92;
export const BENCH_D = 0.72;
export const BENCH_TOP_H = 0.86;
export const BENCH_TOP_THICK = 0.078;

const BENCH_HALF_W_EXT = BENCH_W * 0.5 + 0.7; // 1.66 m, matches bench.ts apply()
const ANCHOR_FOOT_LX = -BENCH_W * 0.5 + 0.14; // -0.82 m (intact leg_LF center X)
const ANCHOR_FOOT_LZ = BENCH_D * 0.5 - 0.11;  // +0.25 m (intact leg_LF center Z)
const COS_YAW = Math.cos(BENCH_ANCHOR_YAW);
const SIN_YAW = Math.sin(BENCH_ANCHOR_YAW);

/** Stage floor height in world metres at depth z (matches `src/backstage/geom.ts`). */
export function benchStageFloorY(z: number): number {
  return -z / 24;
}

/** Clamp to [0, 1]; non-finite values return 0 (matches `src/backstage/geom.ts`). */
export function benchClamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

/** Smoothstep collapse parameter matching `src/backstage/bench.ts`. */
export function benchSmooth(fall: number): number {
  const f = benchClamp01(fall);
  if (f <= 1e-4) return 0;
  return f * f * (3 - 2 * f);
}

/** Original Euler `'XYZ'` rotation angles applied by `bench.apply(fall)`.
 *  Pass optional `out` tuple to avoid allocating on hot paths. */
export function benchRotation(
  fall: number,
  out?: [number, number, number],
): readonly [number, number, number] {
  const k = benchSmooth(fall);
  if (out) {
    out[0] = 0.03 * k;
    out[1] = BENCH_ANCHOR_YAW;
    out[2] = -0.10 * k;
    return out;
  }
  return [0.03 * k, BENCH_ANCHOR_YAW, -0.10 * k];
}

/** Original `yLift` added to `anchorY` by `bench.apply(fall)`. */
export function benchOriginalLift(fall: number): number {
  const k = benchSmooth(fall);
  if (k === 0) return 0;
  return Math.sin(0.10 * k) * BENCH_HALF_W_EXT + 0.03 * k;
}

/** Bench-local rest floor height offset relative to `stageFloorY(BENCH_ANCHOR_Z)`. */
export function benchLocalFloorY0(lx: number, lz: number): number {
  const wz = BENCH_ANCHOR_Z - lx * SIN_YAW + lz * COS_YAW;
  return benchStageFloorY(wz) - benchStageFloorY(BENCH_ANCHOR_Z);
}

const ANCHOR_FOOT_LY = benchLocalFloorY0(ANCHOR_FOOT_LX, ANCHOR_FOOT_LZ);

/** Linear coefficients `(phi0, phi1, phi2)` such that for any bench-local point `(lx, ly, lz)`:
 *    `worldY - stageFloorY(worldZ) = netY + phi0*lx + phi1*ly + phi2*lz`
 *  Derived directly from Three.js Euler `'XYZ'` matrix `R = Rx(rx) * Ry(ry) * Rz(rz)`. */
export function benchFloorLinearCoeffs(
  fall: number,
  out?: { phi0: number; phi1: number; phi2: number },
): { phi0: number; phi1: number; phi2: number } {
  const k = benchSmooth(fall);
  const rx = 0.03 * k;
  const rz = -0.10 * k;
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);

  // Row 1 of R = Rx * Ry * Rz
  const r10 = cx * sz + sx * SIN_YAW * cz;
  const r11 = cx * cz - sx * SIN_YAW * sz;
  const r12 = -sx * COS_YAW;

  // Row 2 of R = Rx * Ry * Rz
  const r20 = sx * sz - cx * SIN_YAW * cz;
  const r21 = sx * cz + cx * SIN_YAW * sz;
  const r22 = cx * COS_YAW;

  const inv24 = 1 / 24;
  const phi0 = r10 + r20 * inv24;
  const phi1 = r11 + r21 * inv24;
  const phi2 = r12 + r22 * inv24;

  if (out) {
    out.phi0 = phi0;
    out.phi1 = phi1;
    out.phi2 = phi2;
    return out;
  }
  return { phi0, phi1, phi2 };
}

/** Net vertical shift relative to `anchorY` so the intact front-left leg foot rests flush on the deck.
 *  Equals `0` at `fall <= 1e-4` and approximately `-0.079998 m` at `fall = 1`.
 *  Scalar-only computation matching `benchFloorLinearCoeffs` bit-for-bit with zero allocations. */
export function benchNetY(fall: number): number {
  const k = benchSmooth(fall);
  if (k === 0) return 0;
  const rx = 0.03 * k;
  const rz = -0.10 * k;
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);

  const r10 = cx * sz + sx * SIN_YAW * cz;
  const r11 = cx * cz - sx * SIN_YAW * sz;
  const r12 = -sx * COS_YAW;

  const r20 = sx * sz - cx * SIN_YAW * cz;
  const r21 = sx * cz + cx * SIN_YAW * sz;
  const r22 = cx * COS_YAW;

  const inv24 = 1 / 24;
  const phi0 = r10 + r20 * inv24;
  const phi1 = r11 + r21 * inv24;
  const phi2 = r12 + r22 * inv24;

  return -(phi0 * ANCHOR_FOOT_LX + phi1 * ANCHOR_FOOT_LY + phi2 * ANCHOR_FOOT_LZ);
}

/** Vertical offset in metres relative to the original `bench.apply(fall)` pose at the same `fall`.
 *  `0` at `fall <= 1e-4`; approximately `-0.275722 m` at `fall = 1`.
 *  Add to `afterTrace`'s workbench world Y coordinate when A37 is enabled. */
export function benchOffset(fall: number): number {
  const k = benchSmooth(fall);
  if (k === 0) return 0;
  return benchNetY(fall) - benchOriginalLift(fall);
}
