/**
 * THE THIRD KNOCK · P12 Deterministic Auditorium Box Fireline Profile (src/fireline/index.ts).
 * Contract version: le-peletier/1.
 *
 * Renderer-independent spatially uneven fire-front profile along the left (X = -6.12)
 * and right (X = +6.12) auditorium box fronts, Z ∈ [1.695, 15.525] (16 equal cells/side).
 * Replaces symmetric box fire walls with local ignition tongues, stage-to-rear front
 * propagation, smouldering glow, cooling, and irreversible char trace.
 *
 * Output layout per `sampleFireline(run, tick, out)`:
 *   128 floats = 2 sides × 16 cells × 4 channels (RGBA in [0, 1]):
 *     - First side 0: X = -6.12 (prompt/left, closer to SITE.ignition = [-2.4, 0.5, -3.8])
 *     - Then  side 1: X = +6.12 (right, farther from SITE.ignition)
 *     - R: local active flame [0, 1]
 *     - G: residual ember glow [0, 1]
 *     - B: irreversible char trace [0, 1] (strictly non-decreasing across ticks)
 *     - A: heated surface readiness to ignite [0, 1]
 *
 * Memory budget:
 *   Uint16Array((LAST_TICK + 1) * 128) = 461,056 B (~450.25 KiB) + 1,792 B state
 *   = 462,848 B (~452.0 KiB < 500 KB) per cached Run via WeakMap.
 *
 * Pure TypeScript: ZERO Three.js, DOM, Date, Math.random(), timers, or network calls.
 * Illustrative game model only — NOT fire-safety engineering or historical timing.
 * Reads ONLY physical thermal/geometry state from Run (NEVER smoke, box probe,
 * player decisions work/care/fabric/measures, saved flag, or events).
 */
import { FPS, LAST_TICK, SITE, type Run } from '../contracts/index';
import { instrument } from '../engineering/instrument';
import { getRunTelemetry } from '../sim/telemetry';

export const LINE_CELLS = 16;
export const LINE_NEAR = 1.695;
export const LINE_FAR = 15.525;
export const LINE_X_LEFT = -6.12;
export const LINE_X_RIGHT = 6.12;

const SIDES = 2;
const CELL_COUNT = SIDES * LINE_CELLS; // 32
const CHANNELS = 4; // R, G, B, A
const SAMPLE_FLOATS = CELL_COUNT * CHANNELS; // 128
const DT = 1 / FPS;
const U16_MAX = 65535;
const INV_U16_MAX = 1 / U16_MAX;

const BOX_FRONT_X: readonly number[] = Object.freeze([LINE_X_LEFT, LINE_X_RIGHT]);
const PROBE_Y = SITE.boxProbe[1]; // 4.25 m representative box-rail elevation
const IGN_X = SITE.ignition[0]; // -2.4
const IGN_Y = SITE.ignition[1]; // 0.5
const IGN_Z = SITE.ignition[2]; // -3.8
const BREACH_X = -1.35; // matches src/sim/field.ts breach jet centre
const CELL_DZ = (LINE_FAR - LINE_NEAR) / LINE_CELLS;
const SPAN_Z = LINE_FAR - LINE_NEAR;

/** Cell centre Z coordinate for cell index j in 0..LINE_CELLS-1. */
export function lineCellZ(j: number): number {
  return LINE_NEAR + (j + 0.5) * CELL_DZ;
}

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

function toU16(v: number): number {
  const c = clamp01(v);
  return Math.round(c * U16_MAX);
}

// Precomputed static geometry arrays (shared across all Runs; 0 B per Run).
const CELL_Z = new Float64Array(LINE_CELLS);
const CELL_U = new Float64Array(LINE_CELLS);
const DIST2_RATIO = new Float64Array(CELL_COUNT);
const X_CROSS = new Float64Array(CELL_COUNT);
const BREACH_VF = new Float64Array(CELL_COUNT);
const HALL_SPATIAL = new Float64Array(CELL_COUNT);

(() => {
  const dy = PROBE_Y - IGN_Y;
  const z0 = lineCellZ(0);
  const dxRef = LINE_X_LEFT - IGN_X;
  const dzRef = z0 - IGN_Z;
  const r2Ref = dxRef * dxRef + dy * dy + dzRef * dzRef;

  for (let j = 0; j < LINE_CELLS; j++) {
    const z = lineCellZ(j);
    CELL_Z[j] = z;
    CELL_U[j] = (z - LINE_NEAR) / SPAN_Z;
  }

  for (let s = 0; s < SIDES; s++) {
    const x = BOX_FRONT_X[s]!;
    const dx = x - IGN_X;
    const bx = x - BREACH_X;
    const sideBias = s === 0 ? 1.12 : 0.88;
    for (let j = 0; j < LINE_CELLS; j++) {
      const idx = s * LINE_CELLS + j;
      const z = CELL_Z[j]!;
      const dz = z - IGN_Z;
      const r2 = dx * dx + dy * dy + dz * dz;
      DIST2_RATIO[idx] = r2Ref / r2;
      X_CROSS[idx] = IGN_X + ((0 - IGN_Z) / dz) * dx;
      BREACH_VF[idx] = 24 / (bx * bx + z * z + 12);
      HALL_SPATIAL[idx] = (1 - 0.62 * CELL_U[j]!) * sideBias;
    }
  }
})();

// Model tuning constants (dimensionless, engineering study P12).
const IGN_ONSET = 0.56;
const HALL_HEAT_FLOOR = 0.16;
const HALL_ACTIVE_HEAT = 0.238;
const HALL_ACTIVE_DOSE = 0.52;
const PORTAL_ACTIVE_HEAT = 0.21;
const PORTAL_ACTIVE_OPEN_FIRE = 0.20;
const EPS_SNAP = 1e-4;

class FirelineSeries {
  // Exact per-Run packed playback buffer: 1801 * 128 * 2 = 461,056 bytes (~450.25 KiB).
  private readonly packed = new Uint16Array((LAST_TICK + 1) * SAMPLE_FLOATS);
  // Integration state (7 * 32 * 8 = 1,792 bytes).
  private readonly ready = new Float64Array(CELL_COUNT);
  private readonly flame = new Float64Array(CELL_COUNT);
  private readonly glow = new Float64Array(CELL_COUNT);
  private readonly char = new Float64Array(CELL_COUNT);
  private readonly fuel = new Float64Array(CELL_COUNT).fill(1);
  private readonly nextReady = new Float64Array(CELL_COUNT);
  private readonly nextFlame = new Float64Array(CELL_COUNT);
  // Static-per-Run portal geometric view factors (32 * 8 = 256 bytes).
  private readonly geomVF = new Float64Array(CELL_COUNT);
  private readonly portalArea: number;
  private latest = 0;

  constructor(private readonly run: Run) {
    const tel = getRunTelemetry(run);
    const rawW = tel?.portalWidth ?? run.input?.portalWidth;
    const portalW = Number.isFinite(rawW) && rawW! > 0 ? rawW! : SITE.portalWidth;
    this.portalArea = portalW * SITE.portalHeight;

    const halfW = 0.5 * portalW;
    for (let idx = 0; idx < CELL_COUNT; idx++) {
      // Smooth proscenium jamb shadowing from SITE.ignition line-of-sight
      const vis = smoothstep(halfW + 0.75, halfW - 0.65, Math.abs(X_CROSS[idx]!));
      this.geomVF[idx] = vis * DIST2_RATIO[idx]!;
    }
    // Tick 0 is already all-zeros in `packed`.
  }

  private advanceTo(targetTick: number): void {
    const tel = getRunTelemetry(this.run);
    const clearingSeries = tel?.service?.response;
    const invPortalArea = 1 / this.portalArea;

    for (let t = this.latest + 1; t <= targetTick; t++) {
      const frame = this.run.at(t);
      const m = instrument(this.run, t);

      const hStage = clamp01(frame.zones.stage.heat);
      const hHall = clamp01(frame.zones.hall.heat);
      const dHall = Math.max(0, Number.isFinite(frame.zones.hall.dose) ? frame.zones.hall.dose : 0);
      const qFire = clamp01(m.fire);
      const breach = clamp01(m.breach);
      const openFrac = clamp01(m.effectiveM2 * invPortalArea);
      const clearing = clearingSeries ? clamp01(clearingSeries[t]!) : 0;

      const hallHeatExcess = Math.max(0, hHall - HALL_HEAT_FLOOR);
      const doseGate = smoothstep(0.35, 2.4, dHall);
      const portalFireTerm = openFrac * (0.68 * qFire + 0.32 * hStage);
      const breachTerm = 0.55 * breach * hStage;
      const coolBase = 0.30 + 0.65 * clearing + 0.24 * (1 - clamp01(hHall / 0.25));
      const glowCoolRate = 0.095 + 0.28 * clearing + 0.08 * (1 - clamp01(hHall / 0.22));
      const simThermalActive =
        (hHall > HALL_ACTIVE_HEAT && dHall > HALL_ACTIVE_DOSE) ||
        (openFrac * qFire > PORTAL_ACTIVE_OPEN_FIRE && hHall > PORTAL_ACTIVE_HEAT);

      // Phase 1: compute next readiness & flame from tick t-1 state (order-symmetric).
      for (let s = 0; s < SIDES; s++) {
        const sideBase = s * LINE_CELLS;
        const oppBase = (1 - s) * LINE_CELLS;
        for (let j = 0; j < LINE_CELLS; j++) {
          const idx = sideBase + j;
          const upF = j > 0 ? this.flame[idx - 1]! : 0;
          const upG = j > 0 ? this.glow[idx - 1]! : 0;
          const dnF = j < LINE_CELLS - 1 ? this.flame[idx + 1]! : 0;
          const dnG = j < LINE_CELLS - 1 ? this.glow[idx + 1]! : 0;
          const oppF = this.flame[oppBase + j]!;

          const portalFlux = this.geomVF[idx]! * portalFireTerm + BREACH_VF[idx]! * breachTerm;
          const hallFlux = HALL_SPATIAL[idx]! * hallHeatExcess * (0.28 + 0.72 * doseGate);
          const neighborHeat = 0.76 * (upF + 0.30 * upG) + 0.16 * (dnF + 0.18 * dnG) + 0.07 * oppF;

          const fuelVal = this.fuel[idx]!;
          const fuelMask = 0.15 + 0.85 * fuelVal;
          const heatIn = (0.72 * portalFlux + 1.15 * hallFlux + 0.88 * neighborHeat) * fuelMask;

          const rPrev = this.ready[idx]!;
          const rNext = clamp01(rPrev + (heatIn * (1 - rPrev) - coolBase * rPrev) * DT);
          this.nextReady[idx] = rNext < EPS_SNAP && heatIn === 0 ? 0 : rNext;

          const fPrev = this.flame[idx]!;
          const energyDrive = simThermalActive
            ? clamp01((rNext - IGN_ONSET) / (1 - IGN_ONSET))
            : 0;
          const fuelFactor = clamp01(fuelVal / 0.12);
          const hallSupport = clamp01((hHall - 0.18) / 0.35 + 0.5 * portalFlux);
          const fTarget =
            energyDrive * fuelFactor * clamp01(0.36 + 0.64 * hallSupport + 0.25 * upF);

          let fNext: number;
          if (fTarget > fPrev) {
            const kGrow = 0.48 * (1 - 0.85 * clearing);
            fNext = fPrev + (fTarget - fPrev) * kGrow * DT;
          } else {
            const kDecay = 0.38 + 0.95 * clearing + 0.30 * (1 - hallSupport);
            fNext = fPrev + (fTarget - fPrev) * kDecay * DT;
          }
          fNext = clamp01(fNext);
          if (energyDrive === 0 && fNext < EPS_SNAP) fNext = 0;
          this.nextFlame[idx] = fNext;
        }
      }

      // Phase 2: commit states, glow, irreversible char, fuel depletion, and pack RGBA16.
      const prevOff = (t - 1) * SAMPLE_FLOATS;
      const outOff = t * SAMPLE_FLOATS;
      for (let idx = 0; idx < CELL_COUNT; idx++) {
        const rNext = this.nextReady[idx]!;
        const fNext = this.nextFlame[idx]!;
        const gPrev = this.glow[idx]!;
        const cPrev = this.char[idx]!;
        const fuelPrev = this.fuel[idx]!;

        const glowFeed = 0.44 * fNext * (0.28 + 0.72 * cPrev) * (1 - gPrev);
        let gNext = clamp01(gPrev + (glowFeed - glowCoolRate * gPrev) * DT);
        if (fNext === 0 && hHall < 0.20 && gNext < EPS_SNAP) gNext = 0;

        const cDelta = (0.14 * fNext + 0.045 * gNext) * (1 - cPrev) * DT;
        const cNext = clamp01(cPrev + cDelta);

        const fuelDrop = (0.048 * fNext + 0.012 * gNext) * fuelPrev * DT;
        const fuelNext = clamp01(fuelPrev - fuelDrop);

        this.ready[idx] = rNext;
        this.flame[idx] = fNext;
        this.glow[idx] = gNext;
        this.char[idx] = cNext;
        this.fuel[idx] = fuelNext;

        const pIdx = outOff + idx * CHANNELS;
        const prevCharU16 = this.packed[prevOff + idx * CHANNELS + 2]!;
        const charU16 = Math.max(prevCharU16, toU16(cNext));
        this.packed[pIdx] = toU16(fNext);
        this.packed[pIdx + 1] = toU16(gNext);
        this.packed[pIdx + 2] = charU16;
        this.packed[pIdx + 3] = toU16(rNext);
      }
    }

    if (targetTick > this.latest) this.latest = targetTick;
  }

  sampleInto(tick: number, out: Float32Array): void {
    const t = clampTick(tick);
    if (t > this.latest) this.advanceTo(t);
    const base = t * SAMPLE_FLOATS;
    const p = this.packed;
    for (let k = 0; k < SAMPLE_FLOATS; k++) {
      out[k] = p[base + k]! * INV_U16_MAX;
    }
  }
}

const cacheByRun = new WeakMap<Run, FirelineSeries>();

function seriesForRun(run: Run): FirelineSeries | null {
  if (!run || typeof run !== 'object' || typeof run.at !== 'function') return null;
  let s = cacheByRun.get(run);
  if (!s) {
    s = new FirelineSeries(run);
    cacheByRun.set(run, s);
  }
  return s;
}

/**
 * Sample the spatially uneven auditorium box fireline profile at `tick`.
 * Writes 128 floats into `out[0..127]`:
 *   side 0 (X = -6.12) × 16 cells, then side 1 (X = +6.12) × 16 cells,
 *   each cell RGBA = [localFlame, residualGlow, irreversibleCharTrace, readiness].
 *
 * Throws `RangeError` BEFORE writing if `!(out instanceof Float32Array) || out.length < 128`.
 * Never writes past index 127. Zero allocations on warm path. Returns `out`.
 */
export function sampleFireline(run: Run, tick: number, out: Float32Array): Float32Array {
  if (!(out instanceof Float32Array) || out.length < SAMPLE_FLOATS) {
    throw new RangeError('sampleFireline requires a Float32Array of length >= 128');
  }
  const s = seriesForRun(run);
  if (!s) {
    for (let k = 0; k < SAMPLE_FLOATS; k++) out[k] = 0;
    return out;
  }
  s.sampleInto(tick, out);
  return out;
}
