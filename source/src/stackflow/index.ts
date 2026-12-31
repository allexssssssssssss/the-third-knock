/**
 * THE THIRD KNOCK · P11 Deterministic Vertical Stackflow Model (src/stackflow/index.ts).
 * Contract version: le-peletier/1.
 *
 * One-way 8-layer finite-volume smoke/heat/soot tracer model along the G9 walkable
 * staircase shaft between the vestibule (lower landing y = 0.00 m, door 0..2.91 m)
 * and the foyer (upper landing y = 6.40 m, open portal 6.40..9.93 m) under the
 * coffered ceiling (y ≈ 11.97 m).
 *
 * P11 hardening (preserving bit-exact P10 stackAt/stackDiagnostics outputs):
 *  - Strict parameter validation in simulateStackSource (rejects zero/negative
 *    layerHeightM, fluxScale, arrivalThreshold<=0 or >1, negative coefficients,
 *    explicit undefined, non-finite values, invalid source/maxTick).
 *  - Everyday playback cache (runCache) stores ONLY smoke/heat/soot/upward in
 *    Float64 (~461 KB beyond galleryAt, saving ~605 KB per Run with zero precision loss).
 *    Detailed per-layer/cumulative diagnostics live in a separate lazy WeakMap (diagCache).
 *  - Exports zero-allocation sampleStack(run, tick, out: Float32Array) filling 32 floats
 *    (8 layers × [smoke, heat, soot, upward]) bit-equal to Math.fround(stackAt(...)).
 *
 * Pure TypeScript: ZERO Three.js, DOM, Date, Math.random(), timers, or network calls.
 * NEVER modifies Run, telemetry, estimates, receipts, or the main compartment solver.
 */
import { FPS, LAST_TICK, type Run } from '../contracts/index';
import { galleryAt } from '../sim/galleries';
import { getRunTelemetry } from '../sim/telemetry';

/** Exact 8 vertical layer centres (m, local G9 Y axis) spanning [0.00, 12.00] m. */
export const stackLevels: readonly number[] = Object.freeze([
  0.75, 2.25, 3.75, 5.25, 6.75, 8.25, 9.75, 11.25,
] as const);

const LAYER_COUNT = stackLevels.length; // 8
const INTERFACE_COUNT = LAYER_COUNT - 1; // 7
const SAMPLE_FLOATS = LAYER_COUNT * 4; // 32
const DT = 1 / FPS;

/** Disclosed smoke threshold at queried eyeY defining `arrival` (normalized 0..1). */
export const STACK_ARRIVAL_THRESHOLD = 0.04;

export interface StackParams {
  /** Uniform layer thickness (m), measured from G9 shaft height 12.0 / 8. Strictly > 0. */
  readonly layerHeightM: number;
  /** Smoke threshold defining `arrival` at the interpolated `eyeY`. Strictly in (0, 1]. */
  readonly arrivalThreshold: number;
  /** Scale (units/s) mapping net vertical smoke flux through tanh into [-1, 1]. Strictly > 0. */
  readonly fluxScale: number;
  /** Buoyant upward advection speed (m/s per unit local heat). >= 0. */
  readonly buoyancy: number;
  /** Extra upward velocity (m/s per unit positive temperature inversion). >= 0. */
  readonly unstabBuoyancy: number;
  /** Baseline turbulent eddy diffusivity (m^2/s). >= 0. */
  readonly diffBase: number;
  /** Thermally enhanced eddy diffusivity (m^2/s per unit mean interface heat). >= 0. */
  readonly diffThermal: number;
  /** Ratio of heat diffusivity to smoke diffusivity. >= 0. */
  readonly thermalDiffRatio: number;
  /** Vestibule portal coupling rate (1/s) split over lower layers 0..1. >= 0. */
  readonly portalLower: number;
  /** Open foyer portal coupling rate (1/s) split over upper layers 4..6. >= 0. */
  readonly portalUpper: number;
  /** Lantern/roof-edge vent removal rate (1/s) at top layer 7. >= 0. */
  readonly lanternVent: number;
  /** Envelope leakage removal rate (1/s) per layer. >= 0. */
  readonly leakVent: number;
  /** Additional clearing vent rate (1/s) driven by late brigade response. >= 0. */
  readonly clearVent: number;
  /** Wall/surface tracer deposition rate (1/s) per layer. >= 0. */
  readonly deposition: number;
  /** Passive wall cooling rate (1/s) per layer. >= 0. */
  readonly wallCooling: number;
  /** Extra top-lantern cooling rate (1/s) at layer 7. >= 0. */
  readonly lanternCooling: number;
  /** Extra cooling rate (1/s) driven by late brigade response. >= 0. */
  readonly clearCooling: number;
  /** Irreversible soot gain per unit deposited smoke marker. >= 0. */
  readonly sootDepGain: number;
  /** Irreversible soot gain rate (1/s per unit excess heat above sootHeatOnset). >= 0. */
  readonly sootHeatGain: number;
  /** Heat threshold above which thermal staining adds to soot. >= 0. */
  readonly sootHeatOnset: number;
}

/** Explicitly disclosed invented parameters for the G9 stairwell teaching model. */
export const DEFAULT_STACK_PARAMS: Readonly<StackParams> = Object.freeze({
  layerHeightM: 1.5,
  arrivalThreshold: STACK_ARRIVAL_THRESHOLD,
  fluxScale: 0.06,
  buoyancy: 0.95,
  unstabBuoyancy: 0.50,
  diffBase: 0.22,
  diffThermal: 0.45,
  thermalDiffRatio: 0.30,
  portalLower: 0.36,
  portalUpper: 0.44,
  lanternVent: 0.14,
  leakVent: 0.022,
  clearVent: 0.42,
  deposition: 0.018,
  wallCooling: 0.065,
  lanternCooling: 0.05,
  clearCooling: 0.26,
  sootDepGain: 0.85,
  sootHeatGain: 0.075,
  sootHeatOnset: 0.18,
});

const PARAM_KEYS = Object.keys(DEFAULT_STACK_PARAMS) as (keyof StackParams)[];
const STRICTLY_POSITIVE_KEYS = new Set<string>(['layerHeightM', 'fluxScale', 'arrivalThreshold']);
const PARAM_KEY_SET = new Set<string>(PARAM_KEYS);

const MIN_LAYER_HEIGHT_M = 1e-3;
const MAX_LAYER_HEIGHT_M = 1e6;
const MIN_FLUX_SCALE = 1e-9;
const MAX_FLUX_SCALE = 1e9;
const MAX_PARAM_RATE = 1e6;
const MAX_CONDITIONING_BOUND = 1e12;

export type StairReading = {
  tick: number;
  smoke: number;
  heat: number;
  soot: number;
  arrival: number | null;
  // Positive is net upward transport of the smoke marker.
  upward: number;
};

export interface BoundarySignal {
  readonly vestibuleSmoke: number;
  readonly vestibuleHeat: number;
  readonly foyerSmoke: number;
  readonly foyerHeat: number;
  /** Exterior/late clearing factor in [0, 1] (0 for synthetic tests unless supplied). */
  readonly clearing?: number;
}

export type StackSource = (tick: number) => BoundarySignal;

export interface StackBalanceSnapshot {
  readonly tick: number;
  readonly stored: readonly number[];
  readonly inflow: readonly number[];
  readonly vented: readonly number[];
  readonly deposited: readonly number[];
  readonly netFluxIn: readonly number[];
  /** Per-layer single-tick conservation residual: dC - (inflow + netFluxIn - vented - deposited). */
  readonly layerResidual: readonly number[];
  readonly interfaceFlux: readonly number[];
  readonly totalStored: number;
  readonly cumInflow: number;
  readonly cumVented: number;
  readonly cumDeposited: number;
  /** Cumulative global balance residual: cumInflow - (totalStored + cumVented + cumDeposited). */
  readonly totalResidual: number;
}

export interface StackTestHarness {
  at(tick: number, eyeY: number): StairReading;
  balanceAt(tick: number): StackBalanceSnapshot;
}

// Lower vestibule portal (door y = 0..2.91 m) touches layers 0 (0.75) & 1 (2.25).
const LOWER_WEIGHTS: readonly number[] = [0.55, 0.45];
// Upper open foyer portal (door y = 6.40..9.93 m) touches layers 4 (6.75), 5 (8.25) & 6 (9.75).
const UPPER_WEIGHTS: readonly number[] = [0.25, 0.50, 0.25];

function clamp01(x: number): number {
  if (!Number.isFinite(x) || x <= 0) return 0;
  return x >= 1 ? 1 : x;
}

function nonNeg(x: number): number {
  return Number.isFinite(x) && x > 0 ? x : 0;
}

/** Matches exact tick clamping/rounding semantics of `src/sim/index.ts`. */
function clampTick(tick: number, maxTick: number): number {
  if (!Number.isFinite(tick)) return 0;
  const rounded = Math.round(tick);
  if (rounded <= 0) return 0;
  if (rounded >= maxTick) return maxTick;
  return rounded;
}

function clampEyeY(eyeY: number): number {
  const lo = stackLevels[0]!;
  const hi = stackLevels[LAYER_COUNT - 1]!;
  if (!Number.isFinite(eyeY)) return lo;
  return eyeY <= lo ? lo : eyeY >= hi ? hi : eyeY;
}

function interpBracket(eyeY: number): { k: number; w: number } {
  const y = clampEyeY(eyeY);
  if (y <= stackLevels[0]!) return { k: 0, w: 0 };
  const last = LAYER_COUNT - 1;
  if (y >= stackLevels[last]!) return { k: last - 1, w: 1 };
  for (let i = 0; i < last; i++) {
    const a = stackLevels[i]!;
    const b = stackLevels[i + 1]!;
    if (y >= a && y <= b) {
      return { k: i, w: (y - a) / (b - a) };
    }
  }
  return { k: 0, w: 0 };
}

/**
 * Strictly validate every public StackParams field before integration.
 * Takes a single named snapshot across all known keys (including prototype
 * getters and non-enumerable own properties) so every getter is read ONCE.
 * Rejects non-objects, unknown own enumerable keys, explicit-undefined keys,
 * NaN/Infinity, out-of-range values, and extreme parameter combinations that
 * could overflow fluxes or corrupt residuals.
 */
function validateStackParams(raw: Partial<StackParams> | undefined, maxTick: number): StackParams {
  if (raw === undefined) return DEFAULT_STACK_PARAMS;
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new RangeError('StackParams must be a plain object');
  }
  const overrides = raw as Record<string, unknown>;
  for (const key of Object.keys(overrides)) {
    if (!PARAM_KEY_SET.has(key)) {
      throw new RangeError(`Unknown stack parameter: ${key}`);
    }
  }

  const snapshot = {} as Record<keyof StackParams, number>;
  for (const key of PARAM_KEYS) {
    if (key in overrides) {
      const v = overrides[key];
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        throw new RangeError(`Stack parameter ${key} must be a finite number`);
      }
      if (STRICTLY_POSITIVE_KEYS.has(key)) {
        if (v <= 0) {
          throw new RangeError(`Stack parameter ${key} must be > 0, got ${v}`);
        }
        if (key === 'arrivalThreshold' && v > 1) {
          throw new RangeError(`Stack parameter arrivalThreshold must be <= 1, got ${v}`);
        }
      } else if (v < 0) {
        throw new RangeError(`Stack parameter ${key} must be >= 0, got ${v}`);
      }
      snapshot[key] = v;
    } else {
      snapshot[key] = DEFAULT_STACK_PARAMS[key];
    }
  }

  const p = snapshot as unknown as StackParams;
  if (p.layerHeightM < MIN_LAYER_HEIGHT_M || p.layerHeightM > MAX_LAYER_HEIGHT_M) {
    throw new RangeError(
      `Stack parameter layerHeightM must be in [${MIN_LAYER_HEIGHT_M}, ${MAX_LAYER_HEIGHT_M}], got ${p.layerHeightM}`,
    );
  }
  if (p.fluxScale < MIN_FLUX_SCALE || p.fluxScale > MAX_FLUX_SCALE) {
    throw new RangeError(
      `Stack parameter fluxScale must be in [${MIN_FLUX_SCALE}, ${MAX_FLUX_SCALE}], got ${p.fluxScale}`,
    );
  }
  for (const key of PARAM_KEYS) {
    if (key === 'layerHeightM' || key === 'fluxScale' || key === 'arrivalThreshold') continue;
    if (p[key] > MAX_PARAM_RATE) {
      throw new RangeError(`Stack parameter ${key} must be <= ${MAX_PARAM_RATE}, got ${p[key]}`);
    }
  }

  // Combined step-rate conditioning guard prevents silent overflow/NaN from
  // individually valid large rates combined with small layerHeightM.
  const invDy = 1 / p.layerHeightM;
  const invDy2 = invDy * invDy;
  const invFluxScale = 1 / p.fluxScale;
  const maxPortal = Math.max(p.portalLower, p.portalUpper);
  const maxCumScale = 1 + (p.portalLower + p.portalUpper) * DT * Math.max(1, maxTick);
  const maxAdvStep = (p.buoyancy + p.unstabBuoyancy) * maxCumScale * invDy * maxCumScale * DT;
  const maxDiffStep = (p.diffBase + p.diffThermal * maxCumScale) * invDy2 * maxCumScale * DT;
  const maxThermalDiffStep = p.thermalDiffRatio * maxDiffStep;
  const maxSinkStep =
    (maxPortal +
      p.lanternVent +
      p.leakVent +
      p.clearVent +
      p.deposition +
      p.wallCooling +
      p.lanternCooling +
      p.clearCooling) *
    maxCumScale *
    DT;
  const maxSootStep =
    (p.sootDepGain * p.deposition * maxCumScale + p.sootHeatGain * maxCumScale) * DT;

  const cond = [
    invDy,
    invDy2,
    invFluxScale,
    maxCumScale,
    maxAdvStep,
    maxDiffStep,
    maxThermalDiffStep,
    maxSinkStep,
    maxSootStep,
  ];
  for (const x of cond) {
    if (!Number.isFinite(x) || x > MAX_CONDITIONING_BOUND) {
      throw new RangeError('Stack parameters exceed safe numerical conditioning bounds');
    }
  }

  return Object.freeze(p);
}

class StackSeries {
  readonly maxTick: number;
  readonly params: StackParams;
  readonly stride: number;
  readonly recordDiagnostics: boolean;
  // Everyday playback arrays (4 × 1801 × 8 × 8 = 461,056 B, strictly < 550 KB).
  readonly smoke: Float64Array;
  readonly heat: Float64Array;
  readonly soot: Float64Array;
  readonly upward: Float64Array;
  readonly layerFirstArr: Int32Array;

  // Diagnostic arrays (allocated ONLY when recordDiagnostics === true; 0 B on hot path).
  readonly inflow: Float64Array | null;
  readonly vented: Float64Array | null;
  readonly deposited: Float64Array | null;
  readonly netFluxIn: Float64Array | null;
  readonly ifaceFlux: Float64Array | null;
  readonly cumInflow: Float64Array | null;
  readonly cumVented: Float64Array | null;
  readonly cumDeposited: Float64Array | null;
  private latest = 0;

  // Scratch arrays reused across ticks (zero per-tick heap allocations; 640 B total).
  private readonly rawF = new Float64Array(INTERFACE_COUNT);
  private readonly limF = new Float64Array(INTERFACE_COUNT);
  private readonly rawQ = new Float64Array(INTERFACE_COUNT);
  private readonly limQ = new Float64Array(INTERFACE_COUNT);
  private readonly inC = new Float64Array(LAYER_COUNT);
  private readonly outC = new Float64Array(LAYER_COUNT);
  private readonly ventC = new Float64Array(LAYER_COUNT);
  private readonly depC = new Float64Array(LAYER_COUNT);
  private readonly inQ = new Float64Array(LAYER_COUNT);
  private readonly outQ = new Float64Array(LAYER_COUNT);

  constructor(
    private readonly source: StackSource,
    params: StackParams,
    maxTick: number,
    recordDiagnostics: boolean,
  ) {
    this.params = params;
    this.maxTick = maxTick;
    this.stride = maxTick + 1;
    this.recordDiagnostics = recordDiagnostics;
    const total = this.stride * LAYER_COUNT;
    this.smoke = new Float64Array(total);
    this.heat = new Float64Array(total);
    this.soot = new Float64Array(total);
    this.upward = new Float64Array(total);
    this.layerFirstArr = new Int32Array(LAYER_COUNT).fill(-1);

    if (recordDiagnostics) {
      this.inflow = new Float64Array(total);
      this.vented = new Float64Array(total);
      this.deposited = new Float64Array(total);
      this.netFluxIn = new Float64Array(total);
      this.ifaceFlux = new Float64Array(this.stride * INTERFACE_COUNT);
      this.cumInflow = new Float64Array(this.stride);
      this.cumVented = new Float64Array(this.stride);
      this.cumDeposited = new Float64Array(this.stride);
    } else {
      this.inflow = null;
      this.vented = null;
      this.deposited = null;
      this.netFluxIn = null;
      this.ifaceFlux = null;
      this.cumInflow = null;
      this.cumVented = null;
      this.cumDeposited = null;
    }
  }

  private advanceTo(targetTick: number): void {
    const p = this.params;
    const dy = p.layerHeightM;
    const invDy = 1 / dy;
    const invDy2 = invDy * invDy;
    if (!Number.isFinite(invDy) || !Number.isFinite(invDy2)) {
      throw new RangeError('Stack parameter layerHeightM produces non-finite inverse spacing');
    }
    const recDiag = this.recordDiagnostics;

    for (let t = this.latest + 1; t <= targetTick; t++) {
      const bOff = (t - 1) * LAYER_COUNT;
      const cOff = t * LAYER_COUNT;
      const iOff = t * INTERFACE_COUNT;
      const sig = this.source(t);
      const vSmoke = clamp01(sig.vestibuleSmoke);
      const vHeat = clamp01(sig.vestibuleHeat);
      const fSmoke = clamp01(sig.foyerSmoke);
      const fHeat = clamp01(sig.foyerHeat);
      const clearing = clamp01(sig.clearing ?? 0);

      // 1. Internal vertical interface fluxes (j -> j+1, positive = upward).
      //    Buoyancy advection is strictly >= 0 (never fabricates constant hot downdraft).
      for (let j = 0; j < INTERFACE_COUNT; j++) {
        const cLo = this.smoke[bOff + j]!;
        const cHi = this.smoke[bOff + j + 1]!;
        const tLo = this.heat[bOff + j]!;
        const tHi = this.heat[bOff + j + 1]!;

        const wBuoy = p.buoyancy * tLo + p.unstabBuoyancy * Math.max(0, tLo - tHi);
        const diff = p.diffBase + p.diffThermal * 0.5 * (tLo + tHi);
        const fVal = (wBuoy * invDy * cLo + diff * invDy2 * (cLo - cHi)) * DT;
        const qVal = (wBuoy * invDy * tLo + p.thermalDiffRatio * diff * invDy2 * (tLo - tHi)) * DT;
        if (!Number.isFinite(fVal) || !Number.isFinite(qVal)) {
          throw new RangeError(`Non-finite stack interface flux at tick ${t}, interface ${j}`);
        }
        this.rawF[j] = fVal;
        this.rawQ[j] = qVal;
        this.limF[j] = fVal;
        this.limQ[j] = qVal;
      }

      // 2. Boundary couplings & sink rates per layer (using previous tick donor state).
      this.inC.fill(0);
      this.outC.fill(0);
      this.ventC.fill(0);
      this.depC.fill(0);
      this.inQ.fill(0);
      this.outQ.fill(0);

      for (let m = 0; m < LOWER_WEIGHTS.length; m++) {
        const idx = m;
        const rate = p.portalLower * LOWER_WEIGHTS[m]!;
        this.inC[idx] += rate * vSmoke * DT;
        this.outC[idx] += rate * this.smoke[bOff + idx]! * DT;
        this.inQ[idx] += rate * vHeat * DT;
        this.outQ[idx] += rate * this.heat[bOff + idx]! * DT;
      }
      for (let m = 0; m < UPPER_WEIGHTS.length; m++) {
        const idx = 4 + m;
        const rate = p.portalUpper * UPPER_WEIGHTS[m]!;
        this.inC[idx] += rate * fSmoke * DT;
        this.outC[idx] += rate * this.smoke[bOff + idx]! * DT;
        this.inQ[idx] += rate * fHeat * DT;
        this.outQ[idx] += rate * this.heat[bOff + idx]! * DT;
      }

      for (let i = 0; i < LAYER_COUNT; i++) {
        const cPrev = this.smoke[bOff + i]!;
        const tPrev = this.heat[bOff + i]!;
        const extraTop = i === LAYER_COUNT - 1 ? p.lanternVent : 0;
        const ventRate = extraTop + p.leakVent + p.clearVent * clearing;
        this.ventC[i] = ventRate * cPrev * DT;
        this.depC[i] = p.deposition * cPrev * DT;

        const coolRate = p.wallCooling + (i === LAYER_COUNT - 1 ? p.lanternCooling : 0) + p.clearCooling * clearing;
        this.outQ[i] += coolRate * tPrev * DT;
      }

      // 3. Strictly conservative positive-preserving donor limiter (<= 0.90 * prev total).
      //    Scales outgoing transfers from each layer proportionally without dropping mass.
      for (let i = 0; i < LAYER_COUNT; i++) {
        const cPrev = this.smoke[bOff + i]!;
        const outUp = i < INTERFACE_COUNT ? Math.max(0, this.limF[i]!) : 0;
        const outDn = i > 0 ? Math.max(0, -this.limF[i - 1]!) : 0;
        const sink = this.outC[i]! + this.ventC[i]! + this.depC[i]!;
        const totalOut = outUp + outDn + sink;
        const budget = 0.9 * cPrev;
        if (totalOut > budget && totalOut > 0) {
          const s = budget / totalOut;
          if (outUp > 0) this.limF[i] = this.limF[i]! * s;
          if (outDn > 0) this.limF[i - 1] = this.limF[i - 1]! * s;
          this.outC[i] *= s;
          this.ventC[i] *= s;
          this.depC[i] *= s;
        }

        const tPrev = this.heat[bOff + i]!;
        const qUp = i < INTERFACE_COUNT ? Math.max(0, this.limQ[i]!) : 0;
        const qDn = i > 0 ? Math.max(0, -this.limQ[i - 1]!) : 0;
        const qOut = qUp + qDn + this.outQ[i]!;
        const qBudget = 0.9 * tPrev;
        if (qOut > qBudget && qOut > 0) {
          const s = qBudget / qOut;
          if (qUp > 0) this.limQ[i] = this.limQ[i]! * s;
          if (qDn > 0) this.limQ[i - 1] = this.limQ[i - 1]! * s;
          this.outQ[i] *= s;
        }
      }

      // 4. Commit unclamped conservative updates.
      let stepIn = 0;
      let stepVent = 0;
      let stepDep = 0;
      if (recDiag) {
        const iface = this.ifaceFlux!;
        for (let j = 0; j < INTERFACE_COUNT; j++) {
          iface[iOff + j] = this.limF[j]! / DT; // units/s
        }
      }

      for (let i = 0; i < LAYER_COUNT; i++) {
        const fIn = i > 0 ? this.limF[i - 1]! : 0;
        const fOut = i < INTERFACE_COUNT ? this.limF[i]! : 0;
        const netF = fIn - fOut;
        const vented = this.outC[i]! + this.ventC[i]!;
        const dep = this.depC[i]!;
        const inf = this.inC[i]!;

        const cNext = nonNeg(this.smoke[bOff + i]! + inf + netF - vented - dep);
        this.smoke[cOff + i] = cNext;
        if (recDiag) {
          this.inflow![cOff + i] = inf;
          this.vented![cOff + i] = vented;
          this.deposited![cOff + i] = dep;
          this.netFluxIn![cOff + i] = netF;
          stepIn += inf;
          stepVent += vented;
          stepDep += dep;
        }

        const qIn = i > 0 ? this.limQ[i - 1]! : 0;
        const qOut = i < INTERFACE_COUNT ? this.limQ[i]! : 0;
        const tNext = nonNeg(this.heat[bOff + i]! + this.inQ[i]! + (qIn - qOut) - this.outQ[i]!);
        this.heat[cOff + i] = tNext;

        // Irreversible soot accumulation from deposition + high-temperature staining.
        const sootPrev = this.soot[bOff + i]!;
        const sootDelta = p.sootDepGain * dep + p.sootHeatGain * Math.max(0, tNext - p.sootHeatOnset) * DT;
        this.soot[cOff + i] = clamp01(sootPrev + sootDelta);

        // Local vertical transport speed (units/s) at layer centre.
        const vLo = i > 0 ? this.limF[i - 1]! / DT : 0;
        const vHi = i < INTERFACE_COUNT ? this.limF[i]! / DT : 0;
        this.upward[cOff + i] = i === 0 ? vHi : i === LAYER_COUNT - 1 ? vLo : 0.5 * (vLo + vHi);

        if (this.layerFirstArr[i] === -1 && cNext >= p.arrivalThreshold) {
          this.layerFirstArr[i] = t;
        }
      }

      if (recDiag) {
        this.cumInflow![t] = this.cumInflow![t - 1]! + stepIn;
        this.cumVented![t] = this.cumVented![t - 1]! + stepVent;
        this.cumDeposited![t] = this.cumDeposited![t - 1]! + stepDep;
      }
    }

    if (targetTick > this.latest) this.latest = targetTick;
  }

  private findArrivalCausal(t: number, k: number, w: number): number | null {
    const aK = this.layerFirstArr[k]!;
    const aK1 = this.layerFirstArr[k + 1]!;
    const okK = aK !== -1 && aK <= t;
    const okK1 = aK1 !== -1 && aK1 <= t;
    if (!okK && !okK1) return null;

    const start = okK && okK1 ? Math.min(aK, aK1) : okK ? aK : aK1;
    const thr = this.params.arrivalThreshold;
    const w0 = 1 - w;
    for (let u = start; u <= t; u++) {
      const off = u * LAYER_COUNT;
      const val = w0 * this.smoke[off + k]! + w * this.smoke[off + k + 1]!;
      if (val >= thr) return u;
    }
    return null;
  }

  at(tick: number, eyeY: number): StairReading {
    const t = clampTick(tick, this.maxTick);
    if (t > this.latest) this.advanceTo(t);
    const { k, w } = interpBracket(eyeY);
    const w0 = 1 - w;
    const off = t * LAYER_COUNT;

    const smokeVal = w0 * this.smoke[off + k]! + w * this.smoke[off + k + 1]!;
    const heatVal = w0 * this.heat[off + k]! + w * this.heat[off + k + 1]!;
    const sootVal = w0 * this.soot[off + k]! + w * this.soot[off + k + 1]!;
    const fluxVal = w0 * this.upward[off + k]! + w * this.upward[off + k + 1]!;

    return {
      tick: t,
      smoke: clamp01(smokeVal),
      heat: clamp01(heatVal),
      soot: clamp01(sootVal),
      arrival: this.findArrivalCausal(t, k, w),
      upward: fluxVal === 0 ? 0 : Math.tanh(fluxVal / this.params.fluxScale),
    };
  }

  /** Zero-allocation warm-path pack of all 8 layers into `out[0..31]`. */
  sampleInto(tick: number, out: Float32Array): void {
    const t = clampTick(tick, this.maxTick);
    if (t > this.latest) this.advanceTo(t);
    const off = t * LAYER_COUNT;
    const invScale = 1 / this.params.fluxScale;
    for (let i = 0; i < LAYER_COUNT; i++) {
      const idx = off + i;
      const o = i * 4;
      const fluxVal = this.upward[idx]!;
      out[o] = clamp01(this.smoke[idx]!);
      out[o + 1] = clamp01(this.heat[idx]!);
      out[o + 2] = clamp01(this.soot[idx]!);
      out[o + 3] = fluxVal === 0 ? 0 : Math.tanh(fluxVal * invScale);
    }
  }

  balanceAt(tick: number): StackBalanceSnapshot {
    if (!this.recordDiagnostics) {
      throw new Error('StackSeries was created without diagnostics');
    }
    const t = clampTick(tick, this.maxTick);
    if (t > this.latest) this.advanceTo(t);

    const off = t * LAYER_COUNT;
    const bOff = t > 0 ? (t - 1) * LAYER_COUNT : 0;
    const iOff = t * INTERFACE_COUNT;

    const stored: number[] = new Array(LAYER_COUNT);
    const inflow: number[] = new Array(LAYER_COUNT);
    const vented: number[] = new Array(LAYER_COUNT);
    const deposited: number[] = new Array(LAYER_COUNT);
    const netFluxIn: number[] = new Array(LAYER_COUNT);
    const layerResidual: number[] = new Array(LAYER_COUNT);
    const interfaceFlux: number[] = new Array(INTERFACE_COUNT);

    let totalStored = 0;
    for (let i = 0; i < LAYER_COUNT; i++) {
      const c = this.smoke[off + i]!;
      const cPrev = t > 0 ? this.smoke[bOff + i]! : 0;
      const inf = this.inflow![off + i]!;
      const ven = this.vented![off + i]!;
      const dep = this.deposited![off + i]!;
      const nfi = this.netFluxIn![off + i]!;
      stored[i] = c;
      inflow[i] = inf;
      vented[i] = ven;
      deposited[i] = dep;
      netFluxIn[i] = nfi;
      const rawRes = t === 0 ? 0 : (c - cPrev) - (inf + nfi - ven - dep);
      layerResidual[i] = Number.isFinite(rawRes) ? rawRes : Number.NaN;
      totalStored += c;
    }
    for (let j = 0; j < INTERFACE_COUNT; j++) {
      interfaceFlux[j] = this.ifaceFlux![iOff + j]!;
    }

    const cumInflow = this.cumInflow![t]!;
    const cumVented = this.cumVented![t]!;
    const cumDeposited = this.cumDeposited![t]!;
    const totRes = cumInflow - (totalStored + cumVented + cumDeposited);
    return Object.freeze({
      tick: t,
      stored: Object.freeze(stored),
      inflow: Object.freeze(inflow),
      vented: Object.freeze(vented),
      deposited: Object.freeze(deposited),
      netFluxIn: Object.freeze(netFluxIn),
      layerResidual: Object.freeze(layerResidual),
      interfaceFlux: Object.freeze(interfaceFlux),
      totalStored,
      cumInflow,
      cumVented,
      cumDeposited,
      totalResidual: Number.isFinite(totRes) ? totRes : Number.NaN,
    });
  }
}

// Separate WeakMaps: lean playback cache (~461 KB/Run) vs lazy diagnostic cache.
const runCache = new WeakMap<Run, StackSeries>();
const diagCache = new WeakMap<Run, StackSeries>();

function buildRunSource(run: Run): StackSource | null {
  const tel = getRunTelemetry(run);
  if (!tel) return null;
  return (tick: number) => {
    const vest = galleryAt(run, 'vestibule', tick);
    const foyer = galleryAt(run, 'foyer', tick);
    const clearing = tel.service?.response[tick] ?? 0;
    return {
      vestibuleSmoke: vest.smoke,
      vestibuleHeat: vest.heat,
      foyerSmoke: foyer.smoke,
      foyerHeat: foyer.heat,
      clearing,
    };
  };
}

function playbackSeriesForRun(run: Run): StackSeries | null {
  if (!run || typeof run !== 'object') return null;
  const cached = runCache.get(run);
  if (cached) return cached;
  const source = buildRunSource(run);
  if (!source) return null;
  const s = new StackSeries(source, DEFAULT_STACK_PARAMS, LAST_TICK, false);
  runCache.set(run, s);
  return s;
}

function diagnosticSeriesForRun(run: Run): StackSeries | null {
  if (!run || typeof run !== 'object') return null;
  const cached = diagCache.get(run);
  if (cached) return cached;
  const source = buildRunSource(run);
  if (!source) return null;
  const s = new StackSeries(source, DEFAULT_STACK_PARAMS, LAST_TICK, true);
  diagCache.set(run, s);
  return s;
}

/**
 * Deterministic vertical smoke/heat/soot profile along the G9 staircase shaft.
 * One-way consumer of `galleryAt(run, 'vestibule' | 'foyer', t)`.
 * Lazy-cached per `Run` via `WeakMap`; safe for arbitrary rewind/order.
 */
export function stackAt(run: Run, tick: number, eyeY: number): StairReading {
  const s = playbackSeriesForRun(run);
  if (!s) {
    return {
      tick: clampTick(tick, LAST_TICK),
      smoke: 0,
      heat: 0,
      soot: 0,
      arrival: null,
      upward: 0,
    };
  }
  return s.at(tick, eyeY);
}

/**
 * Zero-allocation warm-path sampler writing all 8 vertical layers into `out[0..31]`:
 *   [smoke_0, heat_0, soot_0, upward_0, ..., smoke_7, heat_7, soot_7, upward_7].
 * Throws `RangeError` BEFORE writing if `out` is not a `Float32Array` of length >= 32.
 * Never writes past index 31. Returns `out` itself.
 */
export function sampleStack(run: Run, tick: number, out: Float32Array): Float32Array {
  if (!(out instanceof Float32Array) || out.length < SAMPLE_FLOATS) {
    throw new RangeError('sampleStack requires a Float32Array of length >= 32');
  }
  const s = playbackSeriesForRun(run);
  if (!s) {
    for (let i = 0; i < SAMPLE_FLOATS; i++) out[i] = 0;
    return out;
  }
  s.sampleInto(tick, out);
  return out;
}

/**
 * Diagnostic per-layer and cumulative tracer balance snapshot (outside hot path).
 * Allocated lazily in a separate WeakMap so everyday stackAt/sampleStack stays lean.
 */
export function stackDiagnostics(run: Run, tick: number): StackBalanceSnapshot {
  const s = diagnosticSeriesForRun(run);
  if (!s) {
    const zeros8 = Object.freeze(new Array<number>(LAYER_COUNT).fill(0));
    const zeros7 = Object.freeze(new Array<number>(INTERFACE_COUNT).fill(0));
    return Object.freeze({
      tick: clampTick(tick, LAST_TICK),
      stored: zeros8,
      inflow: zeros8,
      vented: zeros8,
      deposited: zeros8,
      netFluxIn: zeros8,
      layerResidual: zeros8,
      interfaceFlux: zeros7,
      totalStored: 0,
      cumInflow: 0,
      cumVented: 0,
      cumDeposited: 0,
      totalResidual: 0,
    });
  }
  return s.balanceAt(tick);
}

/**
 * Standalone synthetic source harness for unit tests and parameter sensitivity checks.
 * Strictly validates `source`, `params`, and `maxTick` BEFORE integrating.
 */
export function simulateStackSource(
  source: StackSource,
  params?: Partial<StackParams>,
  maxTick = LAST_TICK,
): StackTestHarness {
  if (typeof source !== 'function') {
    throw new TypeError('simulateStackSource requires a source function');
  }
  if (!Number.isInteger(maxTick) || !Number.isFinite(maxTick) || maxTick < 0 || maxTick > LAST_TICK * 10) {
    throw new RangeError(`maxTick must be an integer in [0, ${LAST_TICK * 10}], got ${String(maxTick)}`);
  }
  const validated = validateStackParams(params, maxTick);
  const s = new StackSeries(source, validated, maxTick, true);
  return {
    at: (tick: number, eyeY: number) => s.at(tick, eyeY),
    balanceAt: (tick: number) => s.balanceAt(tick),
  };
}
