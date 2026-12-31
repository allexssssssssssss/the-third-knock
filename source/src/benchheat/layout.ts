/**
 * Shared static parterre geometry, view factors, and sparse neighbor graph
 * for P22 (`src/benchheat/`). Allocated once at module load (0 B per Run).
 *
 * Pure TypeScript: ZERO Three.js, DOM, Date, Math.random(), or timers.
 */
import { SITE } from '../contracts/index';
import {
  LINE_CELLS,
  LINE_FAR,
  LINE_NEAR,
  LINE_X_LEFT,
  LINE_X_RIGHT,
} from '../fireline/index';
import { TIER_HEIGHTS } from '../tierheat/index';
import { portals, rows, seats } from '../finish/survey';

export const CELL_COUNT = seats.length; // 484
export const SAMPLE_FLOATS = CELL_COUNT * 4; // 1936

const KIND_WING = 0;
const KIND_STALLS = 1;
const KIND_PIT = 2;
const KIND_AMPHITHEATRE = 3;

const IGN_X = SITE.ignition[0]; // -2.4
const IGN_Y = SITE.ignition[1]; // 0.5
const IGN_Z = SITE.ignition[2]; // -3.8
const BREACH_X = -1.35; // matches src/sim/field.ts
const SPAN_Z = LINE_FAR - LINE_NEAR;
const INV_CELL_DZ = LINE_CELLS / SPAN_Z;
const TIER0_Y = TIER_HEIGHTS[0]!; // 0.90 m
const TIER1_Y = TIER_HEIGHTS[1]!; // 4.05 m
const IGN_BASE = 0.56;

function clamp01(x: number): number {
  if (!Number.isFinite(x) || x <= 0) return 0;
  return x >= 1 ? 1 : x;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Deterministic unit hash in [0, 1) from integer cell id and salt. */
function hash01(id: number, salt: number): number {
  let h = (id * 374761393 + salt * 668265263) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

// Per-cell static arrays indexed by survey order `i` (0..CELL_COUNT-1).
// Output is ALWAYS written to `CELL_OUT_OFF[i] = cell.id * 4`.
export const CELL_OUT_OFF = new Uint16Array(CELL_COUNT);
export const CELL_X = new Float32Array(CELL_COUNT);
export const CELL_Y = new Float32Array(CELL_COUNT);
export const CELL_Z = new Float32Array(CELL_COUNT);
export const CELL_SIDE = new Uint8Array(CELL_COUNT); // 0: X < 0 (left/prompt), 1: X >= 0 (right)
export const CELL_ROW_ID = new Uint8Array(CELL_COUNT);
export const CELL_KIND = new Uint8Array(CELL_COUNT);

// Direct portal / ignition / breach view-factor tables.
const IGN_DIST2_RATIO = new Float32Array(CELL_COUNT);
const IGN_X_CROSS = new Float32Array(CELL_COUNT);
export const BREACH_VF = new Float32Array(CELL_COUNT);
export const DEFAULT_PORTAL_VF = new Float32Array(CELL_COUNT);

// Box-front (P12/P13) linear Z-interpolation indices & weights.
export const BOX_J0 = new Uint8Array(CELL_COUNT);
export const BOX_J1 = new Uint8Array(CELL_COUNT);
export const BOX_W0 = new Float32Array(CELL_COUNT);
export const BOX_W1 = new Float32Array(CELL_COUNT);
export const BOX_T0_VF = new Float32Array(CELL_COUNT);
export const BOX_T1_VF = new Float32Array(CELL_COUNT);
export const BOX_OPP_VF = new Float32Array(CELL_COUNT);

// Hall upper-layer downwash and doorway cooling weights.
export const HALL_SPATIAL = new Float32Array(CELL_COUNT);
export const PORTAL_DRAFT = new Float32Array(CELL_COUNT);

// Deterministic cell material variations (zero runtime noise).
export const CELL_CAP_INV = new Float32Array(CELL_COUNT);
export const CELL_IGN_THR = new Float32Array(CELL_COUNT);
export const CELL_PHASE = new Float32Array(CELL_COUNT);

// CSR sparse neighbor graph built once from real curved cell coordinates.
export const NEIGH_OFF = new Uint16Array(CELL_COUNT + 1);
export let NEIGH_IDX: Uint16Array;
export let NEIGH_W: Float32Array;
export let ORCHESTRA_CROSS_EDGES = 0;
export let EDGE_COUNT = 0;
export let MAX_NEIGH_SUM = 0;

function kindCode(kind: (typeof rows)[number]['kind']): number {
  switch (kind) {
    case 'wing':
      return KIND_WING;
    case 'stalls':
      return KIND_STALLS;
    case 'pit':
      return KIND_PIT;
    case 'amphitheatre':
      return KIND_AMPHITHEATRE;
  }
}

function fillPortalVF(target: Float32Array, portalW: number): void {
  const halfW = 0.5 * portalW;
  for (let i = 0; i < CELL_COUNT; i++) {
    const vis = smoothstep(halfW + 0.75, halfW - 0.65, Math.abs(IGN_X_CROSS[i]!));
    target[i] = vis * IGN_DIST2_RATIO[i]!;
  }
}

// Validate survey IDs and initialize per-cell static geometry tables.
(() => {
  const seen = new Uint8Array(CELL_COUNT);
  // Reference cell: closest left-side (X < 0) cell to SITE.ignition.
  let r2Ref = Infinity;
  for (let i = 0; i < CELL_COUNT; i++) {
    const c = seats[i]!;
    if (!Number.isInteger(c.id) || c.id < 0 || c.id >= CELL_COUNT || seen[c.id]) {
      throw new RangeError(`Non-contiguous or duplicate survey Cell.id: ${c.id}`);
    }
    seen[c.id] = 1;
    const dx = c.x - IGN_X;
    const dy = c.y - IGN_Y;
    const dz = c.z - IGN_Z;
    const r2 = dx * dx + dy * dy + dz * dz;
    if (c.x < 0 && r2 < r2Ref) r2Ref = r2;
  }

  for (let i = 0; i < CELL_COUNT; i++) {
    const c = seats[i]!;
    CELL_OUT_OFF[i] = c.id * 4;
    CELL_X[i] = c.x;
    CELL_Y[i] = c.y;
    CELL_Z[i] = c.z;
    const side = c.x < 0 ? 0 : 1;
    CELL_SIDE[i] = side;
    CELL_ROW_ID[i] = c.row.id;
    const kind = kindCode(c.row.kind);
    CELL_KIND[i] = kind;

    // Portal line-of-sight & inverse-square distance ratio from ignition.
    const dx = c.x - IGN_X;
    const dy = c.y - IGN_Y;
    const dz = c.z - IGN_Z;
    const r2 = dx * dx + dy * dy + dz * dz;
    IGN_DIST2_RATIO[i] = r2Ref / r2;
    IGN_X_CROSS[i] = IGN_X + ((0 - IGN_Z) / dz) * dx;

    const bx = c.x - BREACH_X;
    const dyB = c.y - 3.5;
    BREACH_VF[i] = 18 / (bx * bx + dyB * dyB + c.z * c.z + 10);

    // P12/P13 Z-grid projection (clamped cleanly outside [LINE_NEAR, LINE_FAR]).
    const u = (c.z - LINE_NEAR) * INV_CELL_DZ - 0.5;
    const uClamped = Math.max(0, Math.min(LINE_CELLS - 1, u));
    const j0 = Math.floor(uClamped);
    const j1 = Math.min(LINE_CELLS - 1, j0 + 1);
    const frac = uClamped - j0;
    BOX_J0[i] = j0;
    BOX_J1[i] = j1;
    BOX_W0[i] = 1 - frac;
    BOX_W1[i] = frac;

    const zClamped = Math.max(LINE_NEAR, Math.min(LINE_FAR, c.z));
    const dzBox = c.z - zClamped;
    const xBox = side === 0 ? LINE_X_LEFT : LINE_X_RIGHT;
    const xOpp = side === 0 ? LINE_X_RIGHT : LINE_X_LEFT;
    const dx0 = c.x - xBox;
    const dy0 = c.y - TIER0_Y;
    const dy1 = c.y - TIER1_Y;
    const dxOpp = c.x - xOpp;

    BOX_T0_VF[i] = 4.2 / (dx0 * dx0 + dy0 * dy0 + dzBox * dzBox + 1.8);
    BOX_T1_VF[i] = 10.5 / (dx0 * dx0 + dy1 * dy1 + dzBox * dzBox + 7.5);
    BOX_OPP_VF[i] = 5.5 / (dxOpp * dxOpp + dy1 * dy1 + dzBox * dzBox + 22.0);

    // Hall upper-layer downwash: stronger near front & outer flanks,
    // attenuated toward rear amphitheatre under overhang.
    const zNorm = clamp01((c.z - 4.29) / (17.87 - 4.29));
    const flank = clamp01(Math.abs(c.x) / 6.43);
    const sideBias = side === 0 ? 1.14 : 0.86;
    const amphiAtten = kind === KIND_AMPHITHEATRE ? 0.55 : 1.0;
    const rowFront = 1.0 - 0.68 * zNorm;
    HALL_SPATIAL[i] = sideBias * amphiAtten * (rowFront + 0.52 * flank * Math.sqrt(flank));

    // Doorway draft cooling factor (smooth proximity within 1.6 m of any portal).
    let draft = 0;
    for (let p = 0; p < portals.length; p++) {
      const portal = portals[p]!;
      const pd = Math.hypot(c.x - portal.x, c.z - portal.z);
      if (pd < 1.6) {
        const w = 1 - pd / 1.6;
        if (w * w > draft) draft = w * w;
      }
    }
    PORTAL_DRAFT[i] = draft;

    // Deterministic per-cell variation (no runtime PRNG).
    CELL_CAP_INV[i] = 0.93 + 0.14 * hash01(c.id, 11);
    CELL_IGN_THR[i] = IGN_BASE - 0.025 + 0.05 * hash01(c.id, 23);
    CELL_PHASE[i] = hash01(c.id, 37) * Math.PI * 2;
  }

  fillPortalVF(DEFAULT_PORTAL_VF, SITE.portalWidth);

  // Build physically motivated CSR sparse neighbor graph.
  // Edge direction: `j` is an incoming heat source feeding destination `i`.
  const tmpIdx: number[] = [];
  const tmpW: number[] = [];
  const MAX_INCOMING_SUM = 2.25;
  let crossCount = 0;
  let maxSum = 0;

  for (let i = 0; i < CELL_COUNT; i++) {
    NEIGH_OFF[i] = tmpIdx.length;
    const rowI = CELL_ROW_ID[i]!;
    const kindI = CELL_KIND[i]!;
    const xi = CELL_X[i]!;
    const yi = CELL_Y[i]!;
    const zi = CELL_Z[i]!;
    const absXi = Math.abs(xi);

    const startE = tmpIdx.length;
    let sumW = 0;

    for (let j = 0; j < CELL_COUNT; j++) {
      if (j === i) continue;
      const rowJ = CELL_ROW_ID[j]!;
      const rowDiff = Math.abs(rowI - rowJ);
      if (rowDiff > 1) continue;

      const xj = CELL_X[j]!;
      const yj = CELL_Y[j]!;
      const zj = CELL_Z[j]!;
      const dx = xj - xi;
      const dy = yj - yi;
      const dz = zj - zi;

      let w = 0;
      if (rowDiff === 0) {
        const d3 = Math.hypot(dx, dy, dz);
        if (d3 > 0.65) continue;
        // Partitioned wing/stalls transmit slightly less laterally than continuous pit benches.
        const rowTypeMult =
          kindI === KIND_WING || kindI === KIND_STALLS
            ? 0.72
            : kindI === KIND_AMPHITHEATRE
              ? 0.85
              : 1.0;
        w = (0.58 / (0.32 + d3)) * rowTypeMult;
      } else {
        const dXZ = Math.hypot(dx, dz);
        if (dXZ > 0.92) continue;
        const kindJ = CELL_KIND[j]!;
        let wRow = 0.42 * Math.exp(-(dXZ * dXZ) / (0.58 * 0.58));
        // Directional bias: forward-to-rear (zj < zi) & outer-flank-to-interior (|xj| > |xi| + 0.15).
        if (zj < zi - 0.05 || Math.abs(xj) > absXi + 0.15) {
          wRow *= 1.18;
        } else if (zj > zi + 0.05) {
          wRow *= 0.45;
        }
        // Step riser attenuation between pit 19 <-> amphitheatre 20 and inside amphitheatre.
        if (
          (kindI === KIND_PIT && kindJ === KIND_AMPHITHEATRE) ||
          (kindI === KIND_AMPHITHEATRE && kindJ === KIND_PIT)
        ) {
          wRow *= 0.52;
        } else if (kindI === KIND_AMPHITHEATRE && kindJ === KIND_AMPHITHEATRE) {
          wRow *= 0.68;
        }
        w = wRow;
      }

      if (w <= 0) continue;
      if (rowI <= 3 && rowJ <= 3 && CELL_SIDE[i] !== CELL_SIDE[j]) {
        crossCount++;
      }
      tmpIdx.push(j);
      tmpW.push(w);
      sumW += w;
    }

    if (sumW > MAX_INCOMING_SUM) {
      const scale = MAX_INCOMING_SUM / sumW;
      for (let e = startE; e < tmpW.length; e++) tmpW[e]! *= scale;
      sumW = MAX_INCOMING_SUM;
    }
    if (sumW > maxSum) maxSum = sumW;
  }

  NEIGH_OFF[CELL_COUNT] = tmpIdx.length;
  NEIGH_IDX = new Uint16Array(tmpIdx);
  NEIGH_W = new Float32Array(tmpW);
  EDGE_COUNT = tmpIdx.length;
  ORCHESTRA_CROSS_EDGES = crossCount;
  MAX_NEIGH_SUM = maxSum;
})();

/** Return shared DEFAULT_PORTAL_VF for standard portalWidth, or allocate once for custom width. */
export function computePortalVF(portalW: number): Float32Array {
  if (portalW === SITE.portalWidth) return DEFAULT_PORTAL_VF;
  const arr = new Float32Array(CELL_COUNT);
  fillPortalVF(arr, portalW);
  return arr;
}

/** Total static shared table payload in bytes (0 B per Run). */
export const STATIC_LAYOUT_BYTES =
  CELL_OUT_OFF.byteLength +
  CELL_X.byteLength +
  CELL_Y.byteLength +
  CELL_Z.byteLength +
  CELL_SIDE.byteLength +
  CELL_ROW_ID.byteLength +
  CELL_KIND.byteLength +
  IGN_DIST2_RATIO.byteLength +
  IGN_X_CROSS.byteLength +
  BREACH_VF.byteLength +
  DEFAULT_PORTAL_VF.byteLength +
  BOX_J0.byteLength +
  BOX_J1.byteLength +
  BOX_W0.byteLength +
  BOX_W1.byteLength +
  BOX_T0_VF.byteLength +
  BOX_T1_VF.byteLength +
  BOX_OPP_VF.byteLength +
  HALL_SPATIAL.byteLength +
  PORTAL_DRAFT.byteLength +
  CELL_CAP_INV.byteLength +
  CELL_IGN_THR.byteLength +
  CELL_PHASE.byteLength +
  NEIGH_OFF.byteLength +
  NEIGH_IDX.byteLength +
  NEIGH_W.byteLength;
