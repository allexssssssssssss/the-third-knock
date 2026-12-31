/**
 * P22 Compact Causal Parterre Bench Heat Model (`src/benchheat/model.ts`).
 *
 * Strictly uses ONLY thermal/geometry state from Run (hStage, hHall, dHall, gapM,
 * qFire, breach, openFrac, clearing) and active P12/P13 channels (R, G, A — NEVER
 * P12.B / P13.B, smoke, damage, contained, saved, events, or player decision tags).
 *
 * Memory per standard Run (excluding existing P12/P13 caches):
 *   cpPacked: Uint16Array(46 * 484 * 5) = 222,640 B (~217.42 KiB)
 *   cursor:   8 * Float32Array(484)     =  15,488 B (~15.13 KiB)
 *   total:    238,128 B (~232.55 KiB <= 256 KiB budget).
 *
 * Pure TypeScript: ZERO Three.js, DOM, Date, Math.random(), or timers.
 */
import { FPS, LAST_TICK, SITE, type Run } from '../contracts/index';
import { instrument } from '../engineering/instrument';
import { LINE_CELLS, sampleFireline } from '../fireline/index';
import { getRunTelemetry } from '../sim/telemetry';
import { TIER_COUNT, sampleTierHeat } from '../tierheat/index';
import {
  BOX_J0,
  BOX_J1,
  BOX_OPP_VF,
  BOX_T0_VF,
  BOX_T1_VF,
  BOX_W0,
  BOX_W1,
  BREACH_VF,
  CELL_CAP_INV,
  CELL_COUNT,
  CELL_IGN_THR,
  CELL_OUT_OFF,
  CELL_PHASE,
  CELL_SIDE,
  DEFAULT_PORTAL_VF,
  HALL_SPATIAL,
  NEIGH_IDX,
  NEIGH_OFF,
  NEIGH_W,
  PORTAL_DRAFT,
  SAMPLE_FLOATS,
  computePortalVF,
} from './layout';

export const CP_STRIDE = 40; // ticks (1.333 s)
export const CP_COUNT = LAST_TICK / CP_STRIDE + 1; // 46 checkpoints: 0, 40, ..., 1800
export const MACRO_STEP = 10; // ticks (1/3 s); divides CP_STRIDE cleanly (4 macro-steps/cp)
const CP_CHANNELS = 5; // R, G, B, A, fuel
const CP_FRAME_LEN = CELL_COUNT * CP_CHANNELS; // 2420

const U16_MAX = 65535;
const INV_U16_MAX = 1 / U16_MAX;
const INV_FPS = 1 / FPS;

const P12_FLOATS = 2 * LINE_CELLS * 4; // 128
const P13_FLOATS = 2 * TIER_COUNT * LINE_CELLS * 4; // 640
const P12_SIDE_STRIDE = LINE_CELLS * 4; // 64
const P13_SIDE_STRIDE = TIER_COUNT * LINE_CELLS * 4; // 320
const P13_TIER_STRIDE = LINE_CELLS * 4; // 64

// Shared synchronous scratch buffers (0 B per Run).
const p12Scratch = new Float32Array(P12_FLOATS);
const p13Scratch = new Float32Array(P13_FLOATS);

// Physical/artistic calibration constants (dimensionless, disclosed in P22.md).
const HALL_HEAT_FLOOR = 0.22;
const EPS_SNAP = 1e-4;
const K_CHAR_R = 0.075;
const K_CHAR_G = 0.025;
const K_FUEL_R = 0.042;
const K_FUEL_G = 0.012;
const FUEL_MIN_BURN = 0.02;

function clamp01(x: number): number {
  if (!Number.isFinite(x) || x <= 0) return 0;
  return x >= 1 ? 1 : x;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function clampTick(tick: number): number {
  if (!Number.isFinite(tick)) return 0;
  const r = Math.round(tick);
  if (r <= 0) return 0;
  if (r >= LAST_TICK) return LAST_TICK;
  return r;
}

function toU16(v: number): number {
  const c = clamp01(v);
  return Math.round(c * U16_MAX);
}

function maxSideBoxFlame(p12: Float32Array, side: number): number {
  let m = 0;
  const base = side * P12_SIDE_STRIDE;
  for (let j = 0; j < LINE_CELLS; j++) {
    const r = p12[base + j * 4]!;
    if (r > m) m = r;
  }
  return m;
}

export class BenchHeatSeries {
  // Memory comment update
  // Compact checkpoint table: 46 * 484 * 5 * 2 = 222,640 B (~217.42 KiB).
  private readonly cpPacked = new Uint16Array(CP_COUNT * CP_FRAME_LEN);
  // Live cursor state: 8 * 484 * 4 = 15,488 B (~15.13 KiB).
  private readonly curR = new Float32Array(CELL_COUNT);
  private readonly curG = new Float32Array(CELL_COUNT);
  private readonly curB = new Float32Array(CELL_COUNT);
  private readonly curA = new Float32Array(CELL_COUNT);
  private readonly curFuel = new Float32Array(CELL_COUNT);
  private readonly curNeigh = new Float32Array(CELL_COUNT);
  private readonly nextA = new Float32Array(CELL_COUNT);
  private readonly nextR = new Float32Array(CELL_COUNT);
  private readonly portalVF: Float32Array;
  private readonly portalArea: number;
  private latestCp = 0;
  private cursorTick = 0;
  private cursorNeighValid = false;
  // Bounded idle priming state: `primeTick` is always a multiple of MACRO_STEP and >= latestCp * CP_STRIDE.
  // `primeSnap` is allocated ONLY transiently while mid-checkpoint (9,680 B) and cleared on alignment.
  private primeTick = 0;
  private primeSnap: Float32Array | null = null;

  constructor(private readonly run: Run) {
    const tel = getRunTelemetry(run);
    const rawW = tel?.portalWidth ?? run.input?.portalWidth;
    const portalW = Number.isFinite(rawW) && rawW! > 0 ? rawW! : SITE.portalWidth;
    this.portalArea = portalW * SITE.portalHeight;
    this.portalVF = computePortalVF(portalW);

    // Initialize checkpoint 0 and live cursor: cold unburned wood, full fuel.
    const cp = this.cpPacked;
    for (let i = 0; i < CELL_COUNT; i++) {
      cp[i * CP_CHANNELS + 4] = U16_MAX;
    }
    this.curFuel.fill(1);
  }

  /** Exact per-Run TypedArray payload owned by P22 (excluding shared tables & P12/P13). */
  get ownBytes(): number {
    return (
      this.cpPacked.byteLength +
      this.curR.byteLength +
      this.curG.byteLength +
      this.curB.byteLength +
      this.curA.byteLength +
      this.curFuel.byteLength +
      this.curNeigh.byteLength +
      this.nextA.byteLength +
      this.nextR.byteLength +
      (this.portalVF === DEFAULT_PORTAL_VF ? 0 : this.portalVF.byteLength) +
      (this.primeSnap ? this.primeSnap.byteLength : 0)
    );
  }

  private loadCheckpoint(cpIndex: number): void {
    const base = cpIndex * CP_FRAME_LEN;
    const cp = this.cpPacked;
    const cR = this.curR;
    const cG = this.curG;
    const cB = this.curB;
    const cA = this.curA;
    const cF = this.curFuel;
    for (let i = 0; i < CELL_COUNT; i++) {
      const o = base + i * CP_CHANNELS;
      cR[i] = cp[o]! * INV_U16_MAX;
      cG[i] = cp[o + 1]! * INV_U16_MAX;
      cB[i] = cp[o + 2]! * INV_U16_MAX;
      cA[i] = cp[o + 3]! * INV_U16_MAX;
      cF[i] = cp[o + 4]! * INV_U16_MAX;
    }
    this.cursorTick = cpIndex * CP_STRIDE;
    this.cursorNeighValid = false;
  }

  /**
   * Quantize live cursor into checkpoint `cpIndex`, strictly clamping B upwards
   * with `Math.ceil` only when `curB` truly increased above the prior checkpoint.
   * Immediately reloads quantized state so sequential & jumped paths are bit-exact.
   */
  private storeAndReloadCheckpoint(cpIndex: number): void {
    const prevBase = (cpIndex - 1) * CP_FRAME_LEN;
    const cold = this.run.at(this.cursorTick).zones.hall.heat < HALL_HEAT_FLOOR;
    const base = cpIndex * CP_FRAME_LEN;
    const cp = this.cpPacked;
    const cR = this.curR;
    const cG = this.curG;
    const cB = this.curB;
    const cA = this.curA;
    const cF = this.curFuel;
    for (let i = 0; i < CELL_COUNT; i++) {
      const o = base + i * CP_CHANNELS;
      const po = prevBase + i * CP_CHANNELS;
      const prevQ = cp[po + 2]!;
      const prevValF32 = Math.fround(prevQ * INV_U16_MAX);
      const b = clamp01(cB[i]!);
      let nextQ = prevQ;
      if (b > prevValF32) {
        const ceiled = Math.ceil(b * U16_MAX);
        nextQ = ceiled <= prevQ ? prevQ : ceiled >= U16_MAX ? U16_MAX : ceiled;
      }
      const rQ = toU16(cR[i]!);
      // In a cold cell with no flame there is no ember feed. Nearest U16
      // rounding can still increase its glow relative to the previous tick.
      // Round cooling embers towards zero, then apply the same extinction
      // floor to the represented value as to an ordinary integration step.
      const cooling = cold && cR[i] === 0;
      const glow = cooling ? Math.floor(clamp01(cG[i]!) * U16_MAX) : toU16(cG[i]!);
      const gQ = cooling && glow * INV_U16_MAX < EPS_SNAP ? 0 : glow;
      const aQ = toU16(cA[i]!);
      const fQ = toU16(cF[i]!);
      cp[o] = rQ;
      cp[o + 1] = gQ;
      cp[o + 2] = nextQ;
      cp[o + 3] = aQ;
      cp[o + 4] = fQ;
      // Reload exact quantized state so advancing from checkpoint matches identically.
      cR[i] = rQ * INV_U16_MAX;
      cG[i] = gQ * INV_U16_MAX;
      cB[i] = nextQ * INV_U16_MAX;
      cA[i] = aQ * INV_U16_MAX;
      cF[i] = fQ * INV_U16_MAX;
    }
    this.cursorTick = cpIndex * CP_STRIDE;
    this.cursorNeighValid = false;
  }

  private computeNeighbors(): void {
    const cR = this.curR;
    const cG = this.curG;
    const cA = this.curA;
    const dst = this.curNeigh;
    for (let i = 0; i < CELL_COUNT; i++) {
      const e0 = NEIGH_OFF[i]!;
      const e1 = NEIGH_OFF[i + 1]!;
      let sum = 0;
      for (let e = e0; e < e1; e++) {
        const j = NEIGH_IDX[e]!;
        const aExc = cA[j]! - 0.28;
        sum += NEIGH_W[e]! * (1.10 * cR[j]! + 0.28 * cG[j]! + (aExc > 0 ? 0.12 * aExc : 0));
      }
      dst[i] = sum;
    }
    this.cursorNeighValid = true;
  }

  /**
   * Unified single physics evaluation step from `this.cursorTick` to `tick`
   * (`dt = (tick - this.cursorTick) / FPS`).
   * - When `out === null`: commits a macro-step in-place into `curR..curFuel`
   *   and updates `this.cursorTick = tick`.
   * - When `out !== null`: non-mutating fractional preview written directly
   *   into caller's `out` buffer at `CELL_OUT_OFF[i] + 0..3`.
   *
   * Uses the exact same smooth, locally-decoupled C1 `thermalGate` and exact
   * start-of-step `(r0, g0, b0)` char formula on both paths — zero global
   * boolean switch, zero code duplication, exact `B` monotonicity across
   * macro, fractional, and checkpoint boundaries.
   */
  private evaluateStep(tick: number, out: Float32Array | null): void {
    if (!this.cursorNeighValid) this.computeNeighbors();
    const dt = (tick - this.cursorTick) * INV_FPS;
    const tSec = tick * INV_FPS;

    const frame = this.run.at(tick);
    const m = instrument(this.run, tick);
    sampleFireline(this.run, tick, p12Scratch);
    sampleTierHeat(this.run, tick, p13Scratch);
    const tel = getRunTelemetry(this.run);
    const clearing = tel?.service?.response ? clamp01(tel.service.response[tick]!) : 0;

    const hStage = clamp01(frame.zones.stage.heat);
    const hHall = clamp01(frame.zones.hall.heat);
    const dHall = Math.max(0, Number.isFinite(frame.zones.hall.dose) ? frame.zones.hall.dose : 0);
    const gapM = Math.max(0, Number.isFinite(frame.gapM) ? frame.gapM : 0);
    const qFire = clamp01(m.fire);
    const breach = clamp01(m.breach);
    const openFrac = clamp01(m.effectiveM2 / this.portalArea);

    const gapFactor = 0.25 + 0.75 * clamp01(gapM / 4.5);
    const portalDrive = openFrac * (0.66 * qFire + 0.34 * hStage) * gapFactor;
    const breachDrive = 0.55 * breach * hStage;
    const hallHeatExcess = Math.max(0, hHall - HALL_HEAT_FLOOR);
    const hallDrive = hallHeatExcess * (0.24 + 0.76 * smoothstep(0.45, 3.2, dHall));

    // Smooth C1 thermal gates (strictly 0 for hHall <= 0.375 / dHall <= 0.75 on hall branch,
    // and strictly 0 for hHall <= 0.26 or boxSignal <= 0.018 on per-side box branch).
    const hallGate1 = smoothstep(0.375, 0.455, hHall) * smoothstep(2.0, 2.9, dHall);
    const hallGate2 = smoothstep(0.420, 0.495, hHall) * smoothstep(0.75, 1.45, dHall);
    const hallGate = 1 - (1 - hallGate1) * (1 - hallGate2);
    const hBoxGate = smoothstep(0.26, 0.34, hHall);
    const sideMaxR0 = maxSideBoxFlame(p12Scratch, 0);
    const sideMaxR1 = maxSideBoxFlame(p12Scratch, 1);

    const coolBase = 0.34 + 0.68 * clearing + 0.26 * (1 - clamp01(hHall / 0.28));
    const emberCool = 0.24 + 0.52 * clearing + 0.18 * (1 - clamp01(hHall / 0.26));
    const kGrow = 0.36 * (1 - 0.80 * clearing);
    const kDecay = 0.48 + 0.98 * clearing + 0.30 * (1 - clamp01(hHall / 0.38));

    const cR = this.curR;
    const cG = this.curG;
    const cB = this.curB;
    const cA = this.curA;
    const cF = this.curFuel;
    const neigh = this.curNeigh;
    const nA = this.nextA;
    const nR = this.nextR;
    const pVF = this.portalVF;
    const p12 = p12Scratch;
    const p13 = p13Scratch;

    const preview = out !== null;

    for (let i = 0; i < CELL_COUNT; i++) {
      const side = CELL_SIDE[i]!;
      const opp = 1 - side;
      const j0 = BOX_J0[i]!;
      const j1 = BOX_J1[i]!;
      const w0 = BOX_W0[i]!;
      const w1 = BOX_W1[i]!;

      const p12b0 = side * P12_SIDE_STRIDE + j0 * 4;
      const p12b1 = side * P12_SIDE_STRIDE + j1 * 4;
      const p12R = w0 * p12[p12b0]! + w1 * p12[p12b1]!;
      const p12G = w0 * p12[p12b0 + 1]! + w1 * p12[p12b1 + 1]!;

      // Active channels ONLY (R, G, A) — NEVER P12.B or P13.B.
      const t0Base0 = side * P13_SIDE_STRIDE + j0 * 4;
      const t0Base1 = side * P13_SIDE_STRIDE + j1 * 4;
      const t0R = (w0 * p13[t0Base0]! + w1 * p13[t0Base1]!) * p12R;
      const t0G = (w0 * p13[t0Base0 + 1]! + w1 * p13[t0Base1 + 1]!) * p12G;
      const t0A = w0 * p13[t0Base0 + 3]! + w1 * p13[t0Base1 + 3]!;

      const t1Base0 = t0Base0 + P13_TIER_STRIDE;
      const t1Base1 = t0Base1 + P13_TIER_STRIDE;
      const t1R = (w0 * p13[t1Base0]! + w1 * p13[t1Base1]!) * p12R;
      const t1G = (w0 * p13[t1Base0 + 1]! + w1 * p13[t1Base1 + 1]!) * p12G;
      const t1A = w0 * p13[t1Base0 + 3]! + w1 * p13[t1Base1 + 3]!;

      const oppP12R =
        w0 * p12[opp * P12_SIDE_STRIDE + j0 * 4]! + w1 * p12[opp * P12_SIDE_STRIDE + j1 * 4]!;
      const oppT1Base0 = opp * P13_SIDE_STRIDE + P13_TIER_STRIDE + j0 * 4;
      const oppT1Base1 = opp * P13_SIDE_STRIDE + P13_TIER_STRIDE + j1 * 4;
      const oppT1R = (w0 * p13[oppT1Base0]! + w1 * p13[oppT1Base1]!) * oppP12R;
      const oppT1A = w0 * p13[oppT1Base0 + 3]! + w1 * p13[oppT1Base1 + 3]!;

      const portalFlux = pVF[i]! * portalDrive + BREACH_VF[i]! * breachDrive;
      const boxFlux =
        BOX_T0_VF[i]! * (0.95 * t0R + 0.25 * t0G + 0.16 * t0A) +
        BOX_T1_VF[i]! * (0.70 * t1R + 0.18 * t1G + 0.14 * t1A) +
        BOX_OPP_VF[i]! * (0.35 * oppT1R + 0.08 * oppT1A);
      const hallFlux = HALL_SPATIAL[i]! * hallDrive;
      const neighFlux = neigh[i]!;

      const fuelVal = cF[i]!;
      const heatIn =
        (0.80 * portalFlux + 1.45 * boxFlux + 0.48 * hallFlux + 1.15 * neighFlux) *
        (0.18 + 0.82 * fuelVal);
      const coolRate = coolBase + 0.12 * PORTAL_DRAFT[i]! * clearing;

      const aPrev = cA[i]!;
      let aVal = clamp01(aPrev + (heatIn * (1 - aPrev) - coolRate * aPrev) * CELL_CAP_INV[i]! * dt);
      if (heatIn === 0 && aVal < EPS_SNAP) aVal = 0;

      const sideMaxR = side === 0 ? sideMaxR0 : sideMaxR1;
      const boxSignal = Math.max(p12R, 0.60 * sideMaxR);
      const boxGate = smoothstep(0.018, 0.115, boxSignal) * hBoxGate;
      const thermalGate = 1 - (1 - hallGate) * (1 - boxGate);

      const r0 = cR[i]!;
      const thr = CELL_IGN_THR[i]!;
      const drive = clamp01((aVal - thr) / (1 - thr));
      const fuelFactor = smoothstep(FUEL_MIN_BURN, 0.24, fuelVal);
      const support = clamp01((hHall - 0.22) / 0.45 + 0.55 * boxFlux + 0.35 * portalFlux);
      const wave = 1 + 0.05 * Math.sin(0.45 * tSec + CELL_PHASE[i]!);
      const rTarget = clamp01(thermalGate * drive * fuelFactor * (0.42 + 0.58 * support) * wave);
      const k = rTarget > r0 ? kGrow : kDecay;
      let rVal = clamp01(r0 + (rTarget - r0) * Math.min(1, k * dt));
      if (rTarget === 0 && rVal < EPS_SNAP) rVal = 0;

      if (preview) {
        const g0 = cG[i]!;
        const b0 = cB[i]!;
        const gFeed = 0.62 * rVal * (0.25 + 0.75 * b0) * (1 - g0);
        let gVal = clamp01(g0 + (gFeed - emberCool * g0) * dt);
        if (rVal === 0 && hHall < 0.22 && gVal < EPS_SNAP) gVal = 0;
        const bVal = clamp01(b0 + (K_CHAR_R * r0 + K_CHAR_G * g0) * (1 - b0) * dt);
        const off = CELL_OUT_OFF[i]!;
        out[off] = rVal;
        out[off + 1] = gVal;
        out[off + 2] = bVal;
        out[off + 3] = aVal;
      } else {
        nA[i] = aVal;
        nR[i] = rVal;
      }
    }

    if (!preview) {
      for (let i = 0; i < CELL_COUNT; i++) {
        const r0 = cR[i]!;
        const g0 = cG[i]!;
        const b0 = cB[i]!;
        const f0 = cF[i]!;
        const r1 = nR[i]!;
        const a1 = nA[i]!;

        const gFeed = 0.62 * r1 * (0.25 + 0.75 * b0) * (1 - g0);
        let g1 = clamp01(g0 + (gFeed - emberCool * g0) * dt);
        if (r1 === 0 && hHall < 0.22 && g1 < EPS_SNAP) g1 = 0;

        const b1 = clamp01(b0 + (K_CHAR_R * r0 + K_CHAR_G * g0) * (1 - b0) * dt);
        const f1 = clamp01(f0 - (K_FUEL_R * r0 + K_FUEL_G * g0) * f0 * dt);

        cR[i] = r1;
        cG[i] = g1;
        cB[i] = b1;
        cA[i] = a1;
        cF[i] = f1;
      }
      this.cursorTick = tick;
      this.cursorNeighValid = false;
    }
  }

  private savePrimeSnap(): void {
    let snap = this.primeSnap;
    if (!snap) {
      snap = new Float32Array(CELL_COUNT * CP_CHANNELS);
      this.primeSnap = snap;
    }
    const cR = this.curR;
    const cG = this.curG;
    const cB = this.curB;
    const cA = this.curA;
    const cF = this.curFuel;
    for (let i = 0; i < CELL_COUNT; i++) {
      const o = i * CP_CHANNELS;
      snap[o] = cR[i]!;
      snap[o + 1] = cG[i]!;
      snap[o + 2] = cB[i]!;
      snap[o + 3] = cA[i]!;
      snap[o + 4] = cF[i]!;
    }
  }

  private loadPrimeSnap(): void {
    const snap = this.primeSnap!;
    const cR = this.curR;
    const cG = this.curG;
    const cB = this.curB;
    const cA = this.curA;
    const cF = this.curFuel;
    for (let i = 0; i < CELL_COUNT; i++) {
      const o = i * CP_CHANNELS;
      cR[i] = snap[o]!;
      cG[i] = snap[o + 1]!;
      cB[i] = snap[o + 2]!;
      cA[i] = snap[o + 3]!;
      cF[i] = snap[o + 4]!;
    }
    this.cursorTick = this.primeTick;
    this.cursorNeighValid = false;
  }

  /**
   * Bounded idle priming: advances at most `maxSteps` internal macro integration
   * steps (`MACRO_STEP = 10` ticks each; `4` steps = `1` checkpoint of `40` ticks)
   * toward `targetCp = floor(clampTick(targetTick) / CP_STRIDE)`.
   * Returns `true` iff `latestCp >= targetCp` (never reads past `targetCp * CP_STRIDE`).
   */
  primeInto(targetTick: number, maxSteps: number): boolean {
    const t = clampTick(targetTick);
    const targetCp = Math.floor(t / CP_STRIDE);

    // Reconcile if sampleInto() already advanced latestCp past primeTick.
    if (this.latestCp * CP_STRIDE >= this.primeTick) {
      this.primeTick = this.latestCp * CP_STRIDE;
      this.primeSnap = null;
    }

    if (this.latestCp >= targetCp) {
      if (this.primeTick % CP_STRIDE === 0) this.primeSnap = null;
      return true;
    }

    if (Number.isNaN(maxSteps) || maxSteps <= 0) return false;
    const budget = maxSteps === Infinity ? Infinity : Math.floor(maxSteps);
    if (budget <= 0) return false;

    const targetCpTick = targetCp * CP_STRIDE;
    const remainingSteps = (targetCpTick - this.primeTick) / MACRO_STEP;
    const stepsToRun = budget < remainingSteps ? budget : remainingSteps;

    if (this.cursorTick !== this.primeTick) {
      if (this.primeSnap !== null) {
        this.loadPrimeSnap();
      } else {
        this.loadCheckpoint(this.latestCp);
      }
    }

    for (let s = 0; s < stepsToRun; s++) {
      const nextTick = this.primeTick + MACRO_STEP;
      this.evaluateStep(nextTick, null);
      this.primeTick = nextTick;
      if (nextTick % CP_STRIDE === 0) {
        const newCp = nextTick / CP_STRIDE;
        this.storeAndReloadCheckpoint(newCp);
        this.latestCp = newCp;
        this.primeSnap = null;
      }
    }

    if (this.primeTick % CP_STRIDE !== 0) {
      this.savePrimeSnap();
    }

    return this.latestCp >= targetCp;
  }

  sampleInto(tick: number, out: Float32Array): void {
    const t = clampTick(tick);
    const cp = Math.floor(t / CP_STRIDE);

    // Strictly causal checkpoint construction: NEVER reads any tick > cp * CP_STRIDE <= t.
    if (cp > this.latestCp) {
      if (this.cursorTick !== this.latestCp * CP_STRIDE) {
        this.loadCheckpoint(this.latestCp);
      }
      for (let c = this.latestCp; c < cp; c++) {
        const startTick = c * CP_STRIDE;
        const endTick = startTick + CP_STRIDE;
        for (let m = startTick + MACRO_STEP; m <= endTick; m += MACRO_STEP) {
          this.evaluateStep(m, null);
        }
        this.storeAndReloadCheckpoint(c + 1);
      }
      this.latestCp = cp;
      if (this.latestCp * CP_STRIDE >= this.primeTick) {
        this.primeTick = this.latestCp * CP_STRIDE;
        this.primeSnap = null;
      }
    }

    const cpTick = cp * CP_STRIDE;
    const remFromCp = t - cpTick;
    const targetMacro = cpTick + Math.floor(remFromCp / MACRO_STEP) * MACRO_STEP;

    if (this.cursorTick !== targetMacro) {
      if (this.cursorTick < cpTick || this.cursorTick > targetMacro) {
        this.loadCheckpoint(cp);
      }
      for (let m = this.cursorTick + MACRO_STEP; m <= targetMacro; m += MACRO_STEP) {
        this.evaluateStep(m, null);
      }
    }

    if (t === targetMacro) {
      const cR = this.curR;
      const cG = this.curG;
      const cB = this.curB;
      const cA = this.curA;
      for (let i = 0; i < CELL_COUNT; i++) {
        const off = CELL_OUT_OFF[i]!;
        out[off] = cR[i]!;
        out[off + 1] = cG[i]!;
        out[off + 2] = cB[i]!;
        out[off + 3] = cA[i]!;
      }
    } else {
      this.evaluateStep(t, out);
    }
  }
}

export { SAMPLE_FLOATS };
