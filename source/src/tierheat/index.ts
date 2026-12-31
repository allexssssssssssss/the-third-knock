/**
 * THE THIRD KNOCK · P13 Deterministic Five-Tier Box Thermal Profile (src/tierheat/index.ts).
 * Contract version: le-peletier/1.
 *
 * Purely illustrative, renderer-independent vertical stratification & propagation
 * profile across the 5 auditorium box tiers above the P12 fireline (`src/fireline/index.ts`).
 * Parapet elevations from `src/theatre/auditorium.ts` (TIERS):
 *   tier 0 = 0.90 m (Baignoires)
 *   tier 1 = 4.05 m (Tier 1)
 *   tier 2 = 7.15 m (Tier 2)
 *   tier 3 = 10.25 m (Tier 3)
 *   tier 4 = 13.30 m (Tier 4)
 *
 * Output layout per `sampleTierHeat(run, tick, out)`:
 *   640 floats in [0, 1] at `offset = 4 * ((side * 5 + tier) * 16 + j)`:
 *     - side 0: X = -6.12 (X < 0), side 1: X = +6.12 (X > 0)
 *     - tier 0..4: bottom to top
 *     - j 0..15: LINE_NEAR (1.695) to LINE_FAR (15.525)
 *     - R: manifestation share of P12.r (strictly 0 when P12.r === 0; NEVER reads P12.b / char)
 *     - G: manifestation share of P12.g (strictly 0 when P12.g === 0)
 *     - B: absolute irreversible char trace at this height (strictly non-decreasing)
 *     - A: absolute thermal response [0, 1]
 *
 * Incremental memory budget per Run:
 *   Uint8Array((LAST_TICK + 1) * 640) = 1,152,640 B (~1.099 MiB) + ~8.2 KB state
 *   = ~1,160,832 B (< 1.4 MB) in a lazy WeakMap<Run, TierHeatSeries>.
 *
 * Pure TypeScript: ZERO Three.js, DOM, Date, Math.random(), timers, or network calls.
 * NEVER modifies Run, telemetry, receipts, events, outcomes, or P12.
 * Artistic/illustrative game model only — NOT fire-safety engineering guidance.
 */
import { FPS, LAST_TICK, SITE, type Run } from '../contracts/index';
import { instrument } from '../engineering/instrument';
import {
  LINE_CELLS,
  LINE_FAR,
  LINE_NEAR,
  LINE_X_LEFT,
  LINE_X_RIGHT,
  lineCellZ,
  sampleFireline,
} from '../fireline/index';
import { getRunTelemetry } from '../sim/telemetry';

export const TIER_COUNT = 5;
export const TIER_HEIGHTS: readonly number[] = Object.freeze([0.90, 4.05, 7.15, 10.25, 13.30] as const);

const SIDES = 2;
const SIDE_NODES = TIER_COUNT * LINE_CELLS; // 80
const NODE_COUNT = SIDES * SIDE_NODES; // 160
const CHANNELS = 4;
const SAMPLE_FLOATS = NODE_COUNT * CHANNELS; // 640
const DT = 1 / FPS;
const INV_U8_MAX = 1 / 255;

const BOX_FRONT_X: readonly number[] = Object.freeze([LINE_X_LEFT, LINE_X_RIGHT]);
const IGN_X = SITE.ignition[0]; // -2.4
const IGN_Y = SITE.ignition[1]; // 0.5
const IGN_Z = SITE.ignition[2]; // -3.8
const BREACH_X = -1.35; // matches src/sim/field.ts
const SPAN_Z = LINE_FAR - LINE_NEAR;

// Overhang step-back shielding transmission from tier k-1 into tier k.
// Derived qualitatively from TIER offsets [-0.10, 0.00, 0.18, 0.36, 0.52] m.
const UP_SHIELD: readonly number[] = Object.freeze([0.0, 0.85, 0.56, 0.48, 0.62]);
// Effective thermal inertia (larger = slower heating/cooling).
const HEAT_CAP: readonly number[] = Object.freeze([1.85, 0.90, 1.15, 1.48, 1.25]);
// Hot gas layer stratification coupling (upper tiers sit in rising ceiling layer).
const LAYER_WEIGHT: readonly number[] = Object.freeze([0.06, 0.22, 0.45, 0.78, 1.00]);
// Roof-void thermal coupling (strongest near upper gallery beneath ceiling).
const ROOF_WEIGHT: readonly number[] = Object.freeze([0.00, 0.01, 0.06, 0.28, 0.78]);
// Per-tier thermal ignition threshold & ramp span for flame manifestation share R.
const IGN_THR: readonly number[] = Object.freeze([0.46, 0.22, 0.31, 0.42, 0.37]);
const IGN_SPAN = 0.52;

const HALL_HEAT_FLOOR = 0.18;
const ROOF_HEAT_FLOOR = 0.18;
const EPS_SNAP = 1e-4;

function clamp01(x: number): number {
  if (!Number.isFinite(x) || x <= 0) return 0;
  return x >= 1 ? 1 : x;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function clampTick(tick: number): number {
  if (!Number.isFinite(tick)) return 0;
  const r = Math.round(tick);
  if (r <= 0) return 0;
  if (r >= LAST_TICK) return LAST_TICK;
  return r;
}

function toU8(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 0;
  if (v >= 1) return 255;
  return Math.round(v * 255);
}

// Precomputed shared geometry tables (0 B per Run).
const PORTAL_VF = new Float64Array(NODE_COUNT);
const BREACH_VF = new Float64Array(NODE_COUNT);
const LAYER_Z_SIDE = new Float64Array(SIDES * LINE_CELLS);
const PLUME_COL_W = new Float64Array(SIDE_NODES);

(() => {
  const z0 = lineCellZ(0);
  const dxRef = LINE_X_LEFT - IGN_X;
  const dyRef = TIER_HEIGHTS[1]! - IGN_Y;
  const dzRef = z0 - IGN_Z;
  const r2Ref = dxRef * dxRef + dyRef * dyRef + dzRef * dzRef;

  for (let s = 0; s < SIDES; s++) {
    const x = BOX_FRONT_X[s]!;
    const dx = x - IGN_X;
    const bx = x - BREACH_X;
    const sideBias = s === 0 ? 1.07 : 0.93;
    for (let j = 0; j < LINE_CELLS; j++) {
      const z = lineCellZ(j);
      const u = (z - LINE_NEAR) / SPAN_Z;
      LAYER_Z_SIDE[s * LINE_CELLS + j] = (1 - 0.42 * u) * sideBias;
      const dz = z - IGN_Z;
      for (let k = 0; k < TIER_COUNT; k++) {
        const y = TIER_HEIGHTS[k]!;
        const dy = y - IGN_Y;
        const r2 = dx * dx + dy * dy + dz * dz;
        const node = (s * TIER_COUNT + k) * LINE_CELLS + j;
        PORTAL_VF[node] = r2Ref / r2;
        BREACH_VF[node] = 28 / (bx * bx + z * z + 14);
      }
    }
  }

  // Rising plume core height shifts upward with Z as hot gases travel from stage toward rear.
  for (let k = 0; k < TIER_COUNT; k++) {
    const y = TIER_HEIGHTS[k]!;
    for (let j = 0; j < LINE_CELLS; j++) {
      const u = (lineCellZ(j) - LINE_NEAR) / SPAN_Z;
      const yPeak = 4.4 + 7.2 * u;
      const d = (y - yPeak) / 3.4;
      PLUME_COL_W[k * LINE_CELLS + j] = 0.18 + 0.82 * Math.exp(-d * d);
    }
  }
})();

class TierHeatSeries {
  // Compact playback table: 1801 * 640 = 1,152,640 bytes (~1.099 MiB < 1.4 MB).
  private readonly packed = new Uint8Array((LAST_TICK + 1) * SAMPLE_FLOATS);
  // Integration state & reused scratch buffers (6 * 160 * 8 + 512 = 8,192 bytes).
  private readonly theta = new Float64Array(NODE_COUNT);
  private readonly flameShare = new Float64Array(NODE_COUNT);
  private readonly emberShare = new Float64Array(NODE_COUNT);
  private readonly tierChar = new Float64Array(NODE_COUNT);
  private readonly nextTheta = new Float64Array(NODE_COUNT);
  private readonly nextFlame = new Float64Array(NODE_COUNT);
  private readonly p12Buf = new Float32Array(SIDES * LINE_CELLS * CHANNELS);
  // Per-tier vertical weighting scratch (reused every tick).
  private readonly gapBand = new Float64Array(TIER_COUNT);
  private readonly breachBand = new Float64Array(TIER_COUNT);
  private readonly portalArea: number;
  private latest = 0;

  constructor(private readonly run: Run) {
    const tel = getRunTelemetry(run);
    const rawW = tel?.portalWidth ?? run.input?.portalWidth;
    const portalW = Number.isFinite(rawW) && rawW! > 0 ? rawW! : SITE.portalWidth;
    this.portalArea = portalW * SITE.portalHeight;
  }

  private advanceTo(targetTick: number): void {
    const tel = getRunTelemetry(this.run);
    const clearingSeries = tel?.service?.response;
    const invPortalArea = 1 / this.portalArea;
    const p12 = this.p12Buf;
    const th = this.theta;
    const fs = this.flameShare;
    const es = this.emberShare;
    const ch = this.tierChar;
    const nTh = this.nextTheta;
    const nFs = this.nextFlame;
    const gBand = this.gapBand;
    const bBand = this.breachBand;
    const packed = this.packed;

    for (let t = this.latest + 1; t <= targetTick; t++) {
      sampleFireline(this.run, t, p12);
      const frame = this.run.at(t);
      const m = instrument(this.run, t);

      const hStage = clamp01(frame.zones.stage.heat);
      const hHall = clamp01(frame.zones.hall.heat);
      const hRoof = clamp01(frame.zones.roof.heat);
      const dHall = Math.max(0, Number.isFinite(frame.zones.hall.dose) ? frame.zones.hall.dose : 0);
      const gapM = Math.max(0, Number.isFinite(frame.gapM) ? frame.gapM : 0);
      const qFire = clamp01(m.fire);
      const breach = clamp01(m.breach);
      const openFrac = clamp01(m.effectiveM2 * invPortalArea);
      const clearing = clearingSeries ? clamp01(clearingSeries[t]!) : 0;

      const hallExc = Math.max(0, hHall - HALL_HEAT_FLOOR);
      const roofExc = Math.max(0, hRoof - ROOF_HEAT_FLOOR);
      const doseFactor = 0.20 + 0.80 * smoothstep(0.45, 3.0, dHall);
      const portalSrc = openFrac * (0.68 * qFire + 0.32 * hStage);
      const breachSrc = 0.65 * breach * hStage;
      const coolHall = 0.36 + 0.78 * clearing + 0.26 * (1 - clamp01(hHall / 0.28));
      const emberCool = 0.14 + 0.32 * clearing;

      const yJet = Math.min(gapM * 0.62, 5.2);
      const sigmaJet = Math.max(2.2, 0.48 * gapM + 1.6);
      const holeY = gapM + 0.42 * (SITE.portalHeight - gapM);
      for (let k = 0; k < TIER_COUNT; k++) {
        const y = TIER_HEIGHTS[k]!;
        const dj = (y - yJet) / sigmaJet;
        gBand[k] =
          portalSrc > 0
            ? Math.exp(-dj * dj) * smoothstep(gapM + 3.2, Math.max(0, gapM - 0.5), y)
            : 0;
        const db = (y - holeY) / 3.1;
        bBand[k] = breachSrc > 0 ? Math.exp(-db * db) : 0;
      }

      // Phase 1: compute next thermal response and flame share from tick t-1 state.
      for (let s = 0; s < SIDES; s++) {
        const sideNodeBase = s * SIDE_NODES;
        const p12SideBase = s * LINE_CELLS * CHANNELS;
        for (let k = 0; k < TIER_COUNT; k++) {
          const cap = HEAT_CAP[k]!;
          const invCap = 1 / cap;
          const upShield = UP_SHIELD[k]!;
          const layerW = LAYER_WEIGHT[k]!;
          const roofW = ROOF_WEIGHT[k]!;
          const ignThr = IGN_THR[k]!;
          const tierLayerExc = layerW * hallExc + 0.55 * roofW * roofExc;
          const coolRate = (coolHall + (k === 4 ? 0.08 * clearing : 0)) * invCap;
          const gb = gBand[k]!;
          const bb = bBand[k]!;
          const tierNodeBase = sideNodeBase + k * LINE_CELLS;
          const plumeTierBase = k * LINE_CELLS;

          for (let j = 0; j < LINE_CELLS; j++) {
            const pIdx = p12SideBase + j * CHANNELS;
            const p12R = p12[pIdx]!;
            const p12A = p12[pIdx + 3]!;
            const node = tierNodeBase + j;

            const qPort = portalSrc * gb * PORTAL_VF[node]! + breachSrc * bb * BREACH_VF[node]!;
            const qLayer = LAYER_Z_SIDE[s * LINE_CELLS + j]! * doseFactor * tierLayerExc;
            const qCol = PLUME_COL_W[plumeTierBase + j]! * (0.18 * p12A + 0.72 * p12R);

            // Vertical & along-Z convective coupling from tick t-1 (uses actual local flame share).
            let qUp = 0;
            if (k > 0) {
              const b1 = node - LINE_CELLS;
              const eff1 = fs[b1]! * p12R;
              qUp = upShield * (1.05 * eff1 + 0.28 * Math.max(0, th[b1]! - 0.22));
              if (k > 1) {
                const b2 = node - 2 * LINE_CELLS;
                const eff2 = fs[b2]! * p12R;
                qUp += 0.24 * upShield * (0.75 * eff2 + 0.16 * Math.max(0, th[b2]! - 0.28));
              }
            }
            let qDn = 0;
            if (k < TIER_COUNT - 1) {
              const a1 = node + LINE_CELLS;
              qDn = 0.10 * (fs[a1]! * p12R + 0.22 * th[a1]!);
            }
            let qAlong = 0;
            if (j > 0) {
              const pj = node - 1;
              const p12RPrevJ = p12[pIdx - CHANNELS]!;
              qAlong = 0.28 * (fs[pj]! * p12RPrevJ + 0.24 * Math.max(0, th[pj]! - 0.24));
            }

            const heatIn =
              (0.62 * qPort + 0.86 * qLayer + 0.82 * qCol + 0.90 * qUp + qDn + qAlong) * invCap;
            const thPrev = th[node]!;
            let thNext = clamp01(thPrev + (heatIn * (1 - thPrev) - coolRate * thPrev) * DT);
            if (heatIn === 0 && thNext < EPS_SNAP) thNext = 0;
            nTh[node] = thNext;

            const fsPrev = fs[node]!;
            if (p12R === 0) {
              let decayed = fsPrev - (1.8 + 1.5 * clearing) * fsPrev * DT;
              if (decayed < EPS_SNAP) decayed = 0;
              nFs[node] = decayed;
            } else {
              const drive = thNext + 0.22 * qUp + 0.12 * qPort;
              const rawShare = smoothstep(ignThr, ignThr + IGN_SPAN, drive);
              const kRate =
                rawShare > fsPrev
                  ? (0.78 * (1 - 0.65 * clearing)) * invCap
                  : 0.65 + 1.1 * clearing;
              nFs[node] = clamp01(fsPrev + (rawShare - fsPrev) * kRate * DT);
            }
          }
        }
      }

      // Phase 2: commit state, ember share, irreversible char, and pack RGBA8.
      const prevOff = (t - 1) * SAMPLE_FLOATS;
      const outOff = t * SAMPLE_FLOATS;
      for (let s = 0; s < SIDES; s++) {
        const sideNodeBase = s * SIDE_NODES;
        const p12SideBase = s * LINE_CELLS * CHANNELS;
        for (let k = 0; k < TIER_COUNT; k++) {
          const invCap = 1 / HEAT_CAP[k]!;
          const tierNodeBase = sideNodeBase + k * LINE_CELLS;
          for (let j = 0; j < LINE_CELLS; j++) {
            const pIdx = p12SideBase + j * CHANNELS;
            const p12R = p12[pIdx]!;
            const p12G = p12[pIdx + 1]!;
            const node = tierNodeBase + j;

            const thNext = nTh[node]!;
            const fsNext = nFs[node]!;
            const outR = p12R === 0 ? 0 : fsNext;

            const esPrev = es[node]!;
            let outG = 0;
            let esNext: number;
            if (p12G === 0) {
              esNext = esPrev - (1.2 + emberCool) * esPrev * DT;
              if (esNext < EPS_SNAP) esNext = 0;
              outG = 0;
            } else {
              const target = clamp01(Math.max(outR, 0.75 * smoothstep(0.36, 0.74, thNext)));
              const kRate = target > esPrev ? 0.55 * invCap : emberCool;
              esNext = clamp01(esPrev + (target - esPrev) * kRate * DT);
              outG = esNext;
            }

            const effF = outR * p12R;
            const effG = outG * p12G;
            const chPrev = ch[node]!;
            const chNext = clamp01(chPrev + (0.16 * effF + 0.055 * effG) * (1 - chPrev) * DT);

            th[node] = thNext;
            fs[node] = fsNext;
            es[node] = esNext;
            ch[node] = chNext;

            const o = outOff + node * CHANNELS;
            const prevCharU8 = packed[prevOff + node * CHANNELS + 2]!;
            packed[o] = p12R === 0 ? 0 : toU8(outR);
            packed[o + 1] = p12G === 0 ? 0 : toU8(outG);
            packed[o + 2] = Math.max(prevCharU8, toU8(chNext));
            packed[o + 3] = toU8(thNext);
          }
        }
      }
    }

    if (targetTick > this.latest) this.latest = targetTick;
  }

  sampleInto(tick: number, out: Float32Array): void {
    const t = clampTick(tick);
    if (t > this.latest) this.advanceTo(t);
    const base = t * SAMPLE_FLOATS;
    const p = this.packed;
    for (let i = 0; i < SAMPLE_FLOATS; i++) {
      out[i] = p[base + i]! * INV_U8_MAX;
    }
  }
}

const cacheByRun = new WeakMap<Run, TierHeatSeries>();

function seriesForRun(run: Run): TierHeatSeries | null {
  if (!run || typeof run !== 'object' || typeof run.at !== 'function') return null;
  let s = cacheByRun.get(run);
  if (!s) {
    s = new TierHeatSeries(run);
    cacheByRun.set(run, s);
  }
  return s;
}

/**
 * Sample the deterministic five-tier thermal profile for both auditorium box fronts.
 * Writes exactly 640 floats into `out[0..639]` with layout:
 *   offset = 4 * ((side * 5 + tier) * 16 + j)
 *   R = share of P12.r (0 if P12.r === 0)
 *   G = share of P12.g (0 if P12.g === 0)
 *   B = absolute irreversible char trace at this height
 *   A = absolute thermal response
 *
 * Throws `RangeError` BEFORE writing if `!(out instanceof Float32Array) || out.length < 640`.
 * Never writes past index 639. Zero allocations on warm path. Returns `out`.
 */
export function sampleTierHeat(run: Run, tick: number, out: Float32Array): Float32Array {
  if (!(out instanceof Float32Array) || out.length < SAMPLE_FLOATS) {
    throw new RangeError('sampleTierHeat requires a Float32Array of length >= 640');
  }
  const s = seriesForRun(run);
  if (!s) {
    for (let i = 0; i < SAMPLE_FLOATS; i++) out[i] = 0;
    return out;
  }
  s.sampleInto(tick, out);
  return out;
}
