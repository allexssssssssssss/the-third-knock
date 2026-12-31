/**
 * THE THIRD KNOCK · P15 Two-Layer Corridor Smoke & Heat Model (src/passageair/index.ts).
 * Contract version: le-peletier/1.
 *
 * One-way deterministic finite-volume passive tracer & heat illustration inside the
 * closed first-tier corridor adjacent to the single open box door at (x = 9.35, z = 5.25).
 *
 * Separates FIXED CORRIDOR GEOMETRY (from P15 brief, independent of A13 mesh edits)
 * from CALIBRATION ASSUMPTIONS (`DEFAULT_PASSAGE_PARAMS`).
 *
 * Local door inputs are sampled strictly causally from the hall exit zone
 * (x ≈ 6.97, y = 4.25..5.14, z = 5.25) using `spatialSmoke` trilinear lookup
 * reconciled with `instrument(run, tick).box` (matching `src/director/transport.ts`).
 *
 * Hot-path memory budget:
 *   Float32Array((LAST_TICK + 1) * 48) = 345,792 B (~0.330 MiB) + ~3 KB state
 *   <= 0.65 MiB incremental per Run via lazy WeakMap. Zero allocations in `samplePassage`.
 *   Detailed balance diagnostics live in a separate lazy WeakMap (`diagCache`).
 *
 * Pure TypeScript: ZERO Three.js, DOM, WebGL, Date, Math.random(), or timers.
 * Illustrative game model only — NOT real evacuation times or engineering guarantees.
 */
import { FPS, LAST_TICK, SITE, type Run } from '../contracts/index';
import { instrument } from '../engineering/instrument';
import { decodedDensity, grid as voxelGrid, spatialSmoke } from '../sim/field';
import { getRunTelemetry } from '../sim/telemetry';

export const PASSAGE_COUNT = 12;
export const PASSAGE_MIN_Z = 1.62;
export const PASSAGE_MAX_Z = 16.18;

const CHANNELS = 4; // [upperSmoke, eyeSmoke, heat, soot]
const SAMPLE_FLOATS = PASSAGE_COUNT * CHANNELS; // 48
const IFACE_COUNT = PASSAGE_COUNT - 1; // 11 internal horizontal interfaces
const DT = 1 / FPS;

const SPAN_Z = PASSAGE_MAX_Z - PASSAGE_MIN_Z; // 14.56 m
const DZ = SPAN_Z / PASSAGE_COUNT; // 1.213333... m
const CORRIDOR_WIDTH = 12.08 - 9.41; // 2.67 m
const FLOOR_Y = 3.10;
const CEILING_Y = 6.08;
const CORRIDOR_HEIGHT = CEILING_Y - FLOOR_Y; // 2.98 m
const EYE_Y = 4.69;
const DOOR_X = 9.35;
const DOOR_Z = 5.25;
const DOOR_WIDTH = 0.82;
const DOOR_LINTEL_Y = 5.14;
const DOOR_HEIGHT = DOOR_LINTEL_Y - FLOOR_Y; // 2.04 m
const DOOR_AREA = DOOR_WIDTH * DOOR_HEIGHT; // 1.6728 m^2

// Two-layer split plane at y = 4.95 m:
//   upper layer: [4.95, 6.08] m (thickness 1.13 m, beneath ceiling)
//   lower layer: [3.10, 4.95] m (thickness 1.85 m, encloses camera/eye y = 4.69 m)
const SPLIT_Y = 4.95;
const UPPER_H = CEILING_Y - SPLIT_Y; // 1.13 m
const LOWER_H = SPLIT_Y - FLOOR_Y; // 1.85 m
const MID_H = 0.5 * (UPPER_H + LOWER_H); // 1.49 m
const AREA_UPPER = CORRIDOR_WIDTH * UPPER_H;
const AREA_LOWER = CORRIDOR_WIDTH * LOWER_H;
const AREA_VERT = CORRIDOR_WIDTH * DZ;
const VOL_UPPER = AREA_UPPER * DZ;
const VOL_LOWER = AREA_LOWER * DZ;

// Exact geometric overlap of door opening z in [5.25 - 0.41, 5.25 + 0.41] with the 12 equal cells.
const DOOR_WEIGHTS: readonly number[] = Object.freeze(
  Array.from({ length: PASSAGE_COUNT }, (_, j) => {
    const cLo = PASSAGE_MIN_Z + j * DZ;
    const cHi = cLo + DZ;
    const dLo = DOOR_Z - DOOR_WIDTH * 0.5;
    const dHi = DOOR_Z + DOOR_WIDTH * 0.5;
    const overlap = Math.max(0, Math.min(cHi, dHi) - Math.max(cLo, dLo));
    return overlap / DOOR_WIDTH;
  }),
);

/** Fixed known corridor geometry (metres), separated from calibration parameters. */
export const PASSAGE_GEOMETRY = Object.freeze({
  minX: 9.41,
  maxX: 12.08,
  width: CORRIDOR_WIDTH,
  minZ: PASSAGE_MIN_Z,
  maxZ: PASSAGE_MAX_Z,
  length: SPAN_Z,
  floorY: FLOOR_Y,
  ceilingY: CEILING_Y,
  height: CORRIDOR_HEIGHT,
  splitY: SPLIT_Y,
  upperLayerH: UPPER_H,
  lowerLayerH: LOWER_H,
  eyeY: EYE_Y,
  doorX: DOOR_X,
  doorZ: DOOR_Z,
  doorWidth: DOOR_WIDTH,
  doorLintelY: DOOR_LINTEL_Y,
  doorHeight: DOOR_HEIGHT,
  doorArea: DOOR_AREA,
  dz: DZ,
  cellVolUpper: VOL_UPPER,
  cellVolLower: VOL_LOWER,
  doorWeights: DOOR_WEIGHTS,
});

/** Cell centre Z coordinate for j in 0..PASSAGE_COUNT-1. */
export function passageCellZ(j: number): number {
  return PASSAGE_MIN_Z + (j + 0.5) * DZ;
}

/** Explicitly disclosed calibration assumptions for the illustrative two-layer model. */
export interface PassageParams {
  /** Orifice discharge factor at the open box door (dimensionless, >= 0). */
  readonly doorDischarge: number;
  /** Baseline door exchange speed (m/s, >= 0). */
  readonly doorBaseVel: number;
  /** Buoyancy-driven door exchange speed scale (m/s, >= 0). */
  readonly doorBuoyVel: number;
  /** Ceiling-jet gravity-current spread coefficient (m/s, >= 0). */
  readonly gravSpread: number;
  /** Upper ceiling horizontal eddy diffusivity (m^2/s, >= 0). */
  readonly diffHorizUpper: number;
  /** Lower layer horizontal eddy diffusivity (m^2/s, >= 0). */
  readonly diffHorizLower: number;
  /** Thermal-to-tracer horizontal diffusivity ratio (dimensionless, >= 0). */
  readonly thermalDiffRatio: number;
  /** Vertical turbulent diffusivity across split plane (m^2/s, >= 0). */
  readonly diffVert: number;
  /** Thermal-to-tracer vertical exchange ratio (dimensionless, >= 0). */
  readonly thermalVertRatio: number;
  /** Thermal stratification damping against instant mixing (>= 0). */
  readonly stratDamping: number;
  /** Gentle baseline gravitational settling (m/s, >= 0). */
  readonly settleBase: number;
  /** Accumulation-driven downward descent speed (m/s, >= 0). */
  readonly descentGain: number;
  /** Normalized upper smoke onset for accelerated downward descent in [0, 1]. */
  readonly descentOnset: number;
  /** Hard speed cap (m/s, > 0) enforcing finite propagation speed. */
  readonly maxSpeed: number;
  /** Passive wall/ceiling deposition rate in upper layer (1/s, >= 0). */
  readonly depUpper: number;
  /** Passive wall/floor deposition rate in lower layer (1/s, >= 0). */
  readonly depLower: number;
  /** Background envelope/closed-door leakage (1/s, >= 0). */
  readonly leakage: number;
  /** Additional clearing rate driven by late exterior brigade response (1/s, >= 0). */
  readonly clearRate: number;
  /** Passive cooling rate in upper layer (1/s, >= 0). */
  readonly wallCoolUpper: number;
  /** Passive cooling rate in lower layer (1/s, >= 0). */
  readonly wallCoolLower: number;
  /** Additional cooling driven by late exterior response (1/s, >= 0). */
  readonly clearCool: number;
  /** Irreversible soot gain per unit normalized deposited mass (>= 0). */
  readonly sootDepGain: number;
  /** Irreversible thermal staining gain rate (1/s, >= 0). */
  readonly sootHeatGain: number;
  /** Heat threshold above which thermal staining adds soot in [0, 1]. */
  readonly sootHeatOnset: number;
}

export const DEFAULT_PASSAGE_PARAMS: Readonly<PassageParams> = Object.freeze({
  doorDischarge: 0.62,
  doorBaseVel: 0.34,
  doorBuoyVel: 1.15,
  gravSpread: 1.45,
  diffHorizUpper: 0.42,
  diffHorizLower: 0.14,
  thermalDiffRatio: 0.65,
  diffVert: 0.055,
  thermalVertRatio: 0.55,
  stratDamping: 4.2,
  settleBase: 0.008,
  descentGain: 0.065,
  descentOnset: 0.18,
  maxSpeed: 1.65,
  depUpper: 0.022,
  depLower: 0.014,
  leakage: 0.018,
  clearRate: 0.28,
  wallCoolUpper: 0.085,
  wallCoolLower: 0.065,
  clearCool: 0.22,
  sootDepGain: 0.95,
  sootHeatGain: 0.055,
  sootHeatOnset: 0.20,
});

const PARAM_KEYS = Object.keys(DEFAULT_PASSAGE_PARAMS) as (keyof PassageParams)[];
const PARAM_KEY_SET = new Set<string>(PARAM_KEYS);
const POSITIVE_KEYS = new Set<string>(['maxSpeed']);
const UNIT_KEYS = new Set<string>(['descentOnset', 'sootHeatOnset']);

export interface PassageBoundarySignal {
  /** Optical normalized smoke density under door lintel (y ≈ 5.14 m) in [0, 1]. */
  readonly lintelSmoke: number;
  /** Optical normalized smoke density at eye height (y ≈ 4.25 m) in [0, 1]. */
  readonly eyeSmoke: number;
  /** Dimensionless hall heat at the box exit in [0, 1]. */
  readonly heat: number;
  /** Optional late exterior clearing factor in [0, 1]. */
  readonly clearing?: number;
}

export type PassageSource = (tick: number) => PassageBoundarySignal;

export interface PassageBalanceSnapshot {
  readonly tick: number;
  readonly upperMass: readonly number[];
  readonly lowerMass: readonly number[];
  readonly upperHeat: readonly number[];
  readonly lowerHeat: readonly number[];
  readonly soot: readonly number[];
  readonly upperInflow: readonly number[];
  readonly lowerInflow: readonly number[];
  readonly upperReturn: readonly number[];
  readonly lowerReturn: readonly number[];
  readonly upperLeak: readonly number[];
  readonly lowerLeak: readonly number[];
  readonly upperDep: readonly number[];
  readonly lowerDep: readonly number[];
  readonly horizUpperFlux: readonly number[];
  readonly horizLowerFlux: readonly number[];
  readonly vertFlux: readonly number[];
  readonly heatInflow: number;
  readonly heatReturn: number;
  readonly heatCooled: number;
  readonly totalMassStored: number;
  readonly cumMassInflow: number;
  readonly cumMassRemoved: number;
  readonly massResidual: number;
  readonly totalHeatStored: number;
  readonly cumHeatInflow: number;
  readonly cumHeatRemoved: number;
  readonly heatResidual: number;
}

export interface PassageReading {
  readonly upperSmoke: readonly number[];
  readonly eyeSmoke: readonly number[];
  readonly heat: readonly number[];
  readonly soot: readonly number[];
}

export interface PassageTestHarness {
  sample(tick: number, out: Float32Array): void;
  balanceAt(tick: number): PassageBalanceSnapshot;
}

function clamp01(x: number): number {
  if (!Number.isFinite(x) || x <= 0) return 0;
  return x >= 1 ? 1 : x;
}

function clamp(lo: number, hi: number, x: number): number {
  return x <= lo ? lo : x >= hi ? hi : x;
}

function nonNeg(x: number): number {
  return Number.isFinite(x) && x > 0 ? x : 0;
}

function clampTick(tick: number, maxTick: number): number {
  if (!Number.isFinite(tick)) return 0;
  const r = Math.round(tick);
  if (r <= 0) return 0;
  if (r >= maxTick) return maxTick;
  return r;
}

/**
 * Single-read named parameter snapshot (supports prototype/class getters and
 * non-enumerable own properties) with strict range & conditioning guards.
 */
function validatePassageParams(raw: Partial<PassageParams> | undefined, maxTick: number): PassageParams {
  if (raw === undefined) return DEFAULT_PASSAGE_PARAMS;
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new RangeError('PassageParams must be a plain object');
  }
  const overrides = raw as Record<string, unknown>;
  for (const key of Object.keys(overrides)) {
    if (!PARAM_KEY_SET.has(key)) {
      throw new RangeError(`Unknown passage parameter: ${key}`);
    }
  }
  const snap = {} as Record<keyof PassageParams, number>;
  for (const key of PARAM_KEYS) {
    if (key in overrides) {
      const v = overrides[key];
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        throw new RangeError(`Passage parameter ${key} must be a finite number`);
      }
      if (POSITIVE_KEYS.has(key)) {
        if (v <= 0 || v > 1e3) {
          throw new RangeError(`Passage parameter ${key} must be in (0, 1000], got ${v}`);
        }
      } else if (UNIT_KEYS.has(key)) {
        if (v < 0 || v > 1) {
          throw new RangeError(`Passage parameter ${key} must be in [0, 1], got ${v}`);
        }
      } else if (v < 0 || v > 1e4) {
        throw new RangeError(`Passage parameter ${key} must be in [0, 10000], got ${v}`);
      }
      snap[key] = v;
    } else {
      snap[key] = DEFAULT_PASSAGE_PARAMS[key];
    }
  }
  const p = snap as unknown as PassageParams;
  const maxStep =
    (p.maxSpeed / DZ +
      p.diffHorizUpper / (DZ * DZ) +
      p.diffHorizLower / (DZ * DZ) +
      p.diffVert / (MID_H * MID_H) +
      p.doorDischarge * (p.doorBaseVel + p.doorBuoyVel) +
      p.depUpper +
      p.leakage +
      p.wallCoolUpper) *
    DT *
    Math.max(1, maxTick);
  if (!Number.isFinite(maxStep) || maxStep > 1e12) {
    throw new RangeError('Passage parameters exceed safe conditioning bounds');
  }
  return Object.freeze(p);
}

// Local trilinear sampler into `spatialSmoke(run).frame(t)` within the hall box.
const { x: NX, y: NY, stage: NST, hall: NH, split: HALL_SPLIT } = voxelGrid;
const SLICE = NX * NY;
const VOX_DX = SITE.hallWidth / NX; // 2.4 m
const VOX_DZ = SITE.stageDepth / NST; // 2.0 m
const VOX_DY_HALL = (SITE.hallHeight * HALL_SPLIT) / NH; // 1.332 m

function sampleHallVoxel(pixels: Uint8Array, wx: number, wy: number, wz: number): number {
  const gx = clamp(0, NX - 1, (wx + SITE.hallWidth * 0.5) / VOX_DX - 0.5);
  const gy = clamp(0, NH - 1, wy / VOX_DY_HALL - 0.5);
  const gz = clamp(NST, voxelGrid.z - 1, NST + wz / VOX_DZ - 0.5);
  const x0 = Math.floor(gx);
  const x1 = Math.min(NX - 1, x0 + 1);
  const fx = gx - x0;
  const y0 = Math.floor(gy);
  const y1 = Math.min(NH - 1, y0 + 1);
  const fy = gy - y0;
  const z0 = Math.floor(gz);
  const z1 = Math.min(voxelGrid.z - 1, z0 + 1);
  const fz = gz - z0;

  const at = (x: number, y: number, z: number) => decodedDensity(pixels[x + y * NX + z * SLICE]!);
  const c00 = at(x0, y0, z0) * (1 - fx) + at(x1, y0, z0) * fx;
  const c10 = at(x0, y1, z0) * (1 - fx) + at(x1, y1, z0) * fx;
  const c01 = at(x0, y0, z1) * (1 - fx) + at(x1, y0, z1) * fx;
  const c11 = at(x0, y1, z1) * (1 - fx) + at(x1, y1, z1) * fx;
  const c0 = c00 * (1 - fy) + c10 * fy;
  const c1 = c01 * (1 - fy) + c11 * fy;
  return c0 * (1 - fz) + c1 * fz;
}

// Match `src/director/transport.ts` boxProbe blending weight at z = 5.25.
const BOX_BLEND_W = Math.exp(-Math.pow((DOOR_Z - SITE.boxProbe[2]) / 1.67, 2));

function buildRunSource(run: Run): PassageSource | null {
  const tel = getRunTelemetry(run);
  if (!tel) return null;
  const sf = spatialSmoke(run);
  return (tick: number) => {
    const pixels = sf.frame(tick);
    const vEye = sampleHallVoxel(pixels, SITE.boxProbe[0], SITE.boxProbe[1], DOOR_Z);
    const vLintel = sampleHallVoxel(pixels, SITE.boxProbe[0], DOOR_LINTEL_Y, DOOR_Z);
    const box = nonNeg(instrument(run, tick).box);
    const hHall = clamp01(run.at(tick).zones.hall.heat);
    const clearing = tel.service ? clamp01(tel.service.response[tick]!) : 0;

    // Reconcile voxel advection depletion with the continuous delayed boxProbe reading.
    const cEyeRaw = vEye * (1 - BOX_BLEND_W) + box * BOX_BLEND_W;
    const cLintel = Math.max(vLintel, cEyeRaw * (1 + 0.35 * hHall) + Math.max(0, vLintel - vEye));
    const cEyeDoor = Math.max(vEye, cEyeRaw * (1 - 0.32 * hHall));

    // Same hyperbolic optical compression used across field.ts / transport.ts / galleries.ts.
    return {
      lintelSmoke: cLintel / (0.75 + cLintel),
      eyeSmoke: cEyeDoor / (0.75 + cEyeDoor),
      heat: hHall,
      clearing,
    };
  };
}

class PassageSeries {
  readonly maxTick: number;
  readonly params: PassageParams;
  readonly recordDiagnostics: boolean;
  // Hot-path playback table: 1801 * 48 * 4 = 345,792 bytes (~0.330 MiB <= 0.65 MiB).
  readonly packed: Float32Array;
  private latest = 0;

  // Compact current-state vectors (5 * 12 * 8 = 480 B).
  private readonly mu = new Float64Array(PASSAGE_COUNT);
  private readonly ml = new Float64Array(PASSAGE_COUNT);
  private readonly eu = new Float64Array(PASSAGE_COUNT);
  private readonly el = new Float64Array(PASSAGE_COUNT);
  private readonly soot = new Float64Array(PASSAGE_COUNT);

  // Reused per-tick scratch arrays (zero heap allocations during advanceTo).
  private readonly inU = new Float64Array(PASSAGE_COUNT);
  private readonly inL = new Float64Array(PASSAGE_COUNT);
  private readonly retU = new Float64Array(PASSAGE_COUNT);
  private readonly retL = new Float64Array(PASSAGE_COUNT);
  private readonly leakU = new Float64Array(PASSAGE_COUNT);
  private readonly leakL = new Float64Array(PASSAGE_COUNT);
  private readonly depU = new Float64Array(PASSAGE_COUNT);
  private readonly depL = new Float64Array(PASSAGE_COUNT);
  private readonly hInU = new Float64Array(PASSAGE_COUNT);
  private readonly hInL = new Float64Array(PASSAGE_COUNT);
  private readonly hRetU = new Float64Array(PASSAGE_COUNT);
  private readonly hRetL = new Float64Array(PASSAGE_COUNT);
  private readonly hCoolU = new Float64Array(PASSAGE_COUNT);
  private readonly hCoolL = new Float64Array(PASSAGE_COUNT);
  private readonly fu = new Float64Array(IFACE_COUNT);
  private readonly fl = new Float64Array(IFACE_COUNT);
  private readonly hfu = new Float64Array(IFACE_COUNT);
  private readonly hfl = new Float64Array(IFACE_COUNT);
  private readonly fv = new Float64Array(PASSAGE_COUNT);
  private readonly hfv = new Float64Array(PASSAGE_COUNT);

  // Optional lazy diagnostic history (allocated ONLY when recordDiagnostics === true).
  private readonly diagMU: Float64Array | null;
  private readonly diagML: Float64Array | null;
  private readonly diagEU: Float64Array | null;
  private readonly diagEL: Float64Array | null;
  private readonly diagInU: Float64Array | null;
  private readonly diagInL: Float64Array | null;
  private readonly diagRetU: Float64Array | null;
  private readonly diagRetL: Float64Array | null;
  private readonly diagLeakU: Float64Array | null;
  private readonly diagLeakL: Float64Array | null;
  private readonly diagDepU: Float64Array | null;
  private readonly diagDepL: Float64Array | null;
  private readonly diagFU: Float64Array | null;
  private readonly diagFL: Float64Array | null;
  private readonly diagFV: Float64Array | null;
  private readonly diagCumMassIn: Float64Array | null;
  private readonly diagCumMassOut: Float64Array | null;
  private readonly diagHeatIn: Float64Array | null;
  private readonly diagHeatRet: Float64Array | null;
  private readonly diagHeatCool: Float64Array | null;
  private readonly diagCumHeatIn: Float64Array | null;
  private readonly diagCumHeatOut: Float64Array | null;

  constructor(
    private readonly source: PassageSource,
    params: PassageParams,
    maxTick: number,
    recordDiagnostics: boolean,
  ) {
    this.params = params;
    this.maxTick = maxTick;
    this.recordDiagnostics = recordDiagnostics;
    const stride = maxTick + 1;
    this.packed = new Float32Array(stride * SAMPLE_FLOATS);

    if (recordDiagnostics) {
      const cells = stride * PASSAGE_COUNT;
      const ifaces = stride * IFACE_COUNT;
      this.diagMU = new Float64Array(cells);
      this.diagML = new Float64Array(cells);
      this.diagEU = new Float64Array(cells);
      this.diagEL = new Float64Array(cells);
      this.diagInU = new Float64Array(cells);
      this.diagInL = new Float64Array(cells);
      this.diagRetU = new Float64Array(cells);
      this.diagRetL = new Float64Array(cells);
      this.diagLeakU = new Float64Array(cells);
      this.diagLeakL = new Float64Array(cells);
      this.diagDepU = new Float64Array(cells);
      this.diagDepL = new Float64Array(cells);
      this.diagFU = new Float64Array(ifaces);
      this.diagFL = new Float64Array(ifaces);
      this.diagFV = new Float64Array(cells);
      this.diagCumMassIn = new Float64Array(stride);
      this.diagCumMassOut = new Float64Array(stride);
      this.diagHeatIn = new Float64Array(stride);
      this.diagHeatRet = new Float64Array(stride);
      this.diagHeatCool = new Float64Array(stride);
      this.diagCumHeatIn = new Float64Array(stride);
      this.diagCumHeatOut = new Float64Array(stride);
    } else {
      this.diagMU = null;
      this.diagML = null;
      this.diagEU = null;
      this.diagEL = null;
      this.diagInU = null;
      this.diagInL = null;
      this.diagRetU = null;
      this.diagRetL = null;
      this.diagLeakU = null;
      this.diagLeakL = null;
      this.diagDepU = null;
      this.diagDepL = null;
      this.diagFU = null;
      this.diagFL = null;
      this.diagFV = null;
      this.diagCumMassIn = null;
      this.diagCumMassOut = null;
      this.diagHeatIn = null;
      this.diagHeatRet = null;
      this.diagHeatCool = null;
      this.diagCumHeatIn = null;
      this.diagCumHeatOut = null;
    }
  }

  private advanceTo(targetTick: number): void {
    const p = this.params;
    const invVU = 1 / VOL_UPPER;
    const invVL = 1 / VOL_LOWER;
    const invDZ = 1 / DZ;
    const invMidH = 1 / MID_H;
    const rec = this.recordDiagnostics;

    for (let t = this.latest + 1; t <= targetTick; t++) {
      const sig = this.source(t);
      const lintelSmoke = clamp01(sig.lintelSmoke);
      const eyeSmoke = clamp01(sig.eyeSmoke);
      const doorHeat = clamp01(sig.heat);
      const clearing = clamp01(sig.clearing ?? 0);

      // 1. Door exchange strictly at cells overlapping z = 5.25 ± 0.41 (j = 2, 3).
      const tDoorMean = 0.5 * (this.eu[2]! + this.eu[3]!) * invVU;
      const vDoor = Math.min(
        p.maxSpeed,
        p.doorBaseVel + p.doorBuoyVel * Math.sqrt(Math.max(0, doorHeat - tDoorMean)),
      );
      const qU = p.doorDischarge * (DOOR_AREA * 0.55) * vDoor;
      const qL = p.doorDischarge * (DOOR_AREA * 0.45) * (0.55 * vDoor);

      this.inU.fill(0);
      this.inL.fill(0);
      this.retU.fill(0);
      this.retL.fill(0);
      this.hInU.fill(0);
      this.hInL.fill(0);
      this.hRetU.fill(0);
      this.hRetL.fill(0);

      for (let j = 0; j < PASSAGE_COUNT; j++) {
        const w = DOOR_WEIGHTS[j]!;
        if (w > 0) {
          this.inU[j] = w * qU * lintelSmoke * DT;
          this.retU[j] = w * qU * (this.mu[j]! * invVU) * DT;
          this.inL[j] = w * qL * eyeSmoke * DT;
          this.retL[j] = w * qL * (this.ml[j]! * invVL) * DT;

          this.hInU[j] = w * qU * doorHeat * DT;
          this.hRetU[j] = w * qU * (this.eu[j]! * invVU) * DT;
          this.hInL[j] = w * qL * (0.45 * doorHeat) * DT;
          this.hRetL[j] = w * qL * (this.el[j]! * invVL) * DT;
        }
        const leakRate = p.leakage + p.clearRate * clearing;
        this.leakU[j] = leakRate * this.mu[j]! * DT;
        this.leakL[j] = leakRate * this.ml[j]! * DT;
        this.depU[j] = p.depUpper * this.mu[j]! * DT;
        this.depL[j] = p.depLower * this.ml[j]! * DT;
        this.hCoolU[j] = (p.wallCoolUpper + p.clearCool * clearing) * this.eu[j]! * DT;
        this.hCoolL[j] = (p.wallCoolLower + p.clearCool * clearing) * this.el[j]! * DT;
      }

      // 2. Internal horizontal fluxes j -> j+1 (impermeable dead ends: no flux outside 0..11).
      for (let j = 0; j < IFACE_COUNT; j++) {
        const cUL = this.mu[j]! * invVU;
        const cUR = this.mu[j + 1]! * invVU;
        const tUL = this.eu[j]! * invVU;
        const tUR = this.eu[j + 1]! * invVU;

        const vGrav = clamp(
          -p.maxSpeed,
          p.maxSpeed,
          p.gravSpread * (tUL - tUR + 0.35 * (cUL - cUR)),
        );
        const advU = vGrav >= 0 ? vGrav * cUL : vGrav * cUR;
        const diffU = p.diffHorizUpper * invDZ * (cUL - cUR);
        this.fu[j] = AREA_UPPER * (advU + diffU) * DT;

        const hAdvU = vGrav >= 0 ? vGrav * tUL : vGrav * tUR;
        const hDiffU = p.thermalDiffRatio * p.diffHorizUpper * invDZ * (tUL - tUR);
        this.hfu[j] = AREA_UPPER * (hAdvU + hDiffU) * DT;

        const cLL = this.ml[j]! * invVL;
        const cLR = this.ml[j + 1]! * invVL;
        const tLL = this.el[j]! * invVL;
        const tLR = this.el[j + 1]! * invVL;
        this.fl[j] = AREA_LOWER * (p.diffHorizLower * invDZ * (cLL - cLR)) * DT;
        this.hfl[j] =
          AREA_LOWER * (p.thermalDiffRatio * p.diffHorizLower * invDZ * (tLL - tLR)) * DT;
      }

      // 3. Vertical exchange U -> L (positive = settling/entrainment down to eye height y=4.69 m).
      for (let j = 0; j < PASSAGE_COUNT; j++) {
        const cU = this.mu[j]! * invVU;
        const cL = this.ml[j]! * invVL;
        const tU = this.eu[j]! * invVU;
        const tL = this.el[j]! * invVL;

        const strat = 1 / (1 + p.stratDamping * Math.max(0, tU - tL));
        const vDown = p.settleBase + p.descentGain * Math.max(0, cU - p.descentOnset) * strat;
        const vMix = p.diffVert * strat * invMidH;

        this.fv[j] = AREA_VERT * (vDown * cU + vMix * (cU - cL)) * DT;
        this.hfv[j] = AREA_VERT * p.thermalVertRatio * (vDown * tU + vMix * (tU - tL)) * DT;
      }

      // 4. Positive-preserving donor limiter across all 24 finite volumes (mass & heat).
      for (let j = 0; j < PASSAGE_COUNT; j++) {
        // Upper mass donor
        const muPrev = this.mu[j]!;
        const uOutR = j < IFACE_COUNT ? Math.max(0, this.fu[j]!) : 0;
        const uOutL = j > 0 ? Math.max(0, -this.fu[j - 1]!) : 0;
        const uOutD = Math.max(0, this.fv[j]!);
        const uTotal = uOutR + uOutL + uOutD + this.retU[j]! + this.leakU[j]! + this.depU[j]!;
        const uBudget = 0.9 * muPrev;
        if (uTotal > uBudget && uTotal > 0) {
          const s = uBudget / uTotal;
          if (uOutR > 0) this.fu[j] = this.fu[j]! * s;
          if (uOutL > 0) this.fu[j - 1] = this.fu[j - 1]! * s;
          if (uOutD > 0) this.fv[j] = this.fv[j]! * s;
          this.retU[j] *= s;
          this.leakU[j] *= s;
          this.depU[j] *= s;
        }

        // Lower mass donor
        const mlPrev = this.ml[j]!;
        const lOutR = j < IFACE_COUNT ? Math.max(0, this.fl[j]!) : 0;
        const lOutL = j > 0 ? Math.max(0, -this.fl[j - 1]!) : 0;
        const lOutU = Math.max(0, -this.fv[j]!);
        const lTotal = lOutR + lOutL + lOutU + this.retL[j]! + this.leakL[j]! + this.depL[j]!;
        const lBudget = 0.9 * mlPrev;
        if (lTotal > lBudget && lTotal > 0) {
          const s = lBudget / lTotal;
          if (lOutR > 0) this.fl[j] = this.fl[j]! * s;
          if (lOutL > 0) this.fl[j - 1] = this.fl[j - 1]! * s;
          if (lOutU > 0) this.fv[j] = this.fv[j]! * s;
          this.retL[j] *= s;
          this.leakL[j] *= s;
          this.depL[j] *= s;
        }

        // Upper heat donor
        const euPrev = this.eu[j]!;
        const huOutR = j < IFACE_COUNT ? Math.max(0, this.hfu[j]!) : 0;
        const huOutL = j > 0 ? Math.max(0, -this.hfu[j - 1]!) : 0;
        const huOutD = Math.max(0, this.hfv[j]!);
        const huTotal = huOutR + huOutL + huOutD + this.hRetU[j]! + this.hCoolU[j]!;
        const huBudget = 0.9 * euPrev;
        if (huTotal > huBudget && huTotal > 0) {
          const s = huBudget / huTotal;
          if (huOutR > 0) this.hfu[j] = this.hfu[j]! * s;
          if (huOutL > 0) this.hfu[j - 1] = this.hfu[j - 1]! * s;
          if (huOutD > 0) this.hfv[j] = this.hfv[j]! * s;
          this.hRetU[j] *= s;
          this.hCoolU[j] *= s;
        }

        // Lower heat donor
        const elPrev = this.el[j]!;
        const hlOutR = j < IFACE_COUNT ? Math.max(0, this.hfl[j]!) : 0;
        const hlOutL = j > 0 ? Math.max(0, -this.hfl[j - 1]!) : 0;
        const hlOutU = Math.max(0, -this.hfv[j]!);
        const hlTotal = hlOutR + hlOutL + hlOutU + this.hRetL[j]! + this.hCoolL[j]!;
        const hlBudget = 0.9 * elPrev;
        if (hlTotal > hlBudget && hlTotal > 0) {
          const s = hlBudget / hlTotal;
          if (hlOutR > 0) this.hfl[j] = this.hfl[j]! * s;
          if (hlOutL > 0) this.hfl[j - 1] = this.hfl[j - 1]! * s;
          if (hlOutU > 0) this.hfv[j] = this.hfv[j]! * s;
          this.hRetL[j] *= s;
          this.hCoolL[j] *= s;
        }
      }

      // 5. Commit conservative updates and pack Float32 RGBA frame.
      const prevOff = (t - 1) * SAMPLE_FLOATS;
      const outOff = t * SAMPLE_FLOATS;
      const cOff = t * PASSAGE_COUNT;
      const iOff = t * IFACE_COUNT;

      let stepMassIn = 0;
      let stepMassOut = 0;
      let stepHeatIn = 0;
      let stepHeatRet = 0;
      let stepHeatCool = 0;

      for (let j = 0; j < PASSAGE_COUNT; j++) {
        const fuIn = j > 0 ? this.fu[j - 1]! : 0;
        const fuOut = j < IFACE_COUNT ? this.fu[j]! : 0;
        const flIn = j > 0 ? this.fl[j - 1]! : 0;
        const flOut = j < IFACE_COUNT ? this.fl[j]! : 0;
        const fv = this.fv[j]!;

        const muNext = nonNeg(
          this.mu[j]! + this.inU[j]! + (fuIn - fuOut) - fv - this.retU[j]! - this.leakU[j]! - this.depU[j]!,
        );
        const mlNext = nonNeg(
          this.ml[j]! + this.inL[j]! + (flIn - flOut) + fv - this.retL[j]! - this.leakL[j]! - this.depL[j]!,
        );

        const hfuIn = j > 0 ? this.hfu[j - 1]! : 0;
        const hfuOut = j < IFACE_COUNT ? this.hfu[j]! : 0;
        const hflIn = j > 0 ? this.hfl[j - 1]! : 0;
        const hflOut = j < IFACE_COUNT ? this.hfl[j]! : 0;
        const hfv = this.hfv[j]!;

        const euNext = nonNeg(
          this.eu[j]! + this.hInU[j]! + (hfuIn - hfuOut) - hfv - this.hRetU[j]! - this.hCoolU[j]!,
        );
        const elNext = nonNeg(
          this.el[j]! + this.hInL[j]! + (hflIn - hflOut) + hfv - this.hRetL[j]! - this.hCoolL[j]!,
        );

        const cU = clamp01(muNext * invVU);
        const cL = clamp01(mlNext * invVL);
        const tU = euNext * invVU;
        const tL = elNext * invVL;
        const heatOpt = clamp01(0.65 * tU + 0.35 * tL);

        const sootDelta =
          p.sootDepGain * (this.depU[j]! * invVU + 0.45 * this.depL[j]! * invVL) +
          p.sootHeatGain * Math.max(0, tU - p.sootHeatOnset) * DT;
        const sootNext = clamp01(this.soot[j]! + sootDelta);

        this.mu[j] = muNext;
        this.ml[j] = mlNext;
        this.eu[j] = euNext;
        this.el[j] = elNext;
        this.soot[j] = sootNext;

        const pIdx = outOff + j * CHANNELS;
        const prevSoot = this.packed[prevOff + j * CHANNELS + 3]!;
        this.packed[pIdx] = cU;
        this.packed[pIdx + 1] = cL;
        this.packed[pIdx + 2] = heatOpt;
        this.packed[pIdx + 3] = Math.max(prevSoot, Math.fround(sootNext));

        if (rec) {
          this.diagMU![cOff + j] = muNext;
          this.diagML![cOff + j] = mlNext;
          this.diagEU![cOff + j] = euNext;
          this.diagEL![cOff + j] = elNext;
          this.diagInU![cOff + j] = this.inU[j]!;
          this.diagInL![cOff + j] = this.inL[j]!;
          this.diagRetU![cOff + j] = this.retU[j]!;
          this.diagRetL![cOff + j] = this.retL[j]!;
          this.diagLeakU![cOff + j] = this.leakU[j]!;
          this.diagLeakL![cOff + j] = this.leakL[j]!;
          this.diagDepU![cOff + j] = this.depU[j]!;
          this.diagDepL![cOff + j] = this.depL[j]!;
          this.diagFV![cOff + j] = fv;
          if (j < IFACE_COUNT) {
            this.diagFU![iOff + j] = this.fu[j]!;
            this.diagFL![iOff + j] = this.fl[j]!;
          }
          stepMassIn += this.inU[j]! + this.inL[j]!;
          stepMassOut +=
            this.retU[j]! + this.retL[j]! + this.leakU[j]! + this.leakL[j]! + this.depU[j]! + this.depL[j]!;
          stepHeatIn += this.hInU[j]! + this.hInL[j]!;
          stepHeatRet += this.hRetU[j]! + this.hRetL[j]!;
          stepHeatCool += this.hCoolU[j]! + this.hCoolL[j]!;
        }
      }

      if (rec) {
        this.diagCumMassIn![t] = this.diagCumMassIn![t - 1]! + stepMassIn;
        this.diagCumMassOut![t] = this.diagCumMassOut![t - 1]! + stepMassOut;
        this.diagHeatIn![t] = stepHeatIn;
        this.diagHeatRet![t] = stepHeatRet;
        this.diagHeatCool![t] = stepHeatCool;
        this.diagCumHeatIn![t] = this.diagCumHeatIn![t - 1]! + stepHeatIn;
        this.diagCumHeatOut![t] = this.diagCumHeatOut![t - 1]! + stepHeatRet + stepHeatCool;
      }
    }

    if (targetTick > this.latest) this.latest = targetTick;
  }

  sampleInto(tick: number, out: Float32Array): void {
    const t = clampTick(tick, this.maxTick);
    if (t > this.latest) this.advanceTo(t);
    const base = t * SAMPLE_FLOATS;
    const p = this.packed;
    for (let k = 0; k < SAMPLE_FLOATS; k++) {
      out[k] = p[base + k]!;
    }
  }

  balanceAt(tick: number): PassageBalanceSnapshot {
    if (!this.recordDiagnostics) {
      throw new Error('PassageSeries was created without diagnostics');
    }
    const t = clampTick(tick, this.maxTick);
    if (t > this.latest) this.advanceTo(t);

    const cOff = t * PASSAGE_COUNT;
    const iOff = t * IFACE_COUNT;
    const pOff = t * SAMPLE_FLOATS;
    const upperMass = Array.from(this.diagMU!.subarray(cOff, cOff + PASSAGE_COUNT));
    const lowerMass = Array.from(this.diagML!.subarray(cOff, cOff + PASSAGE_COUNT));
    const upperHeat = Array.from(this.diagEU!.subarray(cOff, cOff + PASSAGE_COUNT));
    const lowerHeat = Array.from(this.diagEL!.subarray(cOff, cOff + PASSAGE_COUNT));
    const soot = Array.from({ length: PASSAGE_COUNT }, (_, j) => this.packed[pOff + j * CHANNELS + 3]!);

    let totalMassStored = 0;
    let totalHeatStored = 0;
    for (let j = 0; j < PASSAGE_COUNT; j++) {
      totalMassStored += upperMass[j]! + lowerMass[j]!;
      totalHeatStored += upperHeat[j]! + lowerHeat[j]!;
    }

    const cumMassInflow = this.diagCumMassIn![t]!;
    const cumMassRemoved = this.diagCumMassOut![t]!;
    const cumHeatInflow = this.diagCumHeatIn![t]!;
    const cumHeatRemoved = this.diagCumHeatOut![t]!;

    return Object.freeze({
      tick: t,
      upperMass: Object.freeze(upperMass),
      lowerMass: Object.freeze(lowerMass),
      upperHeat: Object.freeze(upperHeat),
      lowerHeat: Object.freeze(lowerHeat),
      soot: Object.freeze(soot),
      upperInflow: Object.freeze(Array.from(this.diagInU!.subarray(cOff, cOff + PASSAGE_COUNT))),
      lowerInflow: Object.freeze(Array.from(this.diagInL!.subarray(cOff, cOff + PASSAGE_COUNT))),
      upperReturn: Object.freeze(Array.from(this.diagRetU!.subarray(cOff, cOff + PASSAGE_COUNT))),
      lowerReturn: Object.freeze(Array.from(this.diagRetL!.subarray(cOff, cOff + PASSAGE_COUNT))),
      upperLeak: Object.freeze(Array.from(this.diagLeakU!.subarray(cOff, cOff + PASSAGE_COUNT))),
      lowerLeak: Object.freeze(Array.from(this.diagLeakL!.subarray(cOff, cOff + PASSAGE_COUNT))),
      upperDep: Object.freeze(Array.from(this.diagDepU!.subarray(cOff, cOff + PASSAGE_COUNT))),
      lowerDep: Object.freeze(Array.from(this.diagDepL!.subarray(cOff, cOff + PASSAGE_COUNT))),
      horizUpperFlux: Object.freeze(Array.from(this.diagFU!.subarray(iOff, iOff + IFACE_COUNT))),
      horizLowerFlux: Object.freeze(Array.from(this.diagFL!.subarray(iOff, iOff + IFACE_COUNT))),
      vertFlux: Object.freeze(Array.from(this.diagFV!.subarray(cOff, cOff + PASSAGE_COUNT))),
      heatInflow: this.diagHeatIn![t]!,
      heatReturn: this.diagHeatRet![t]!,
      heatCooled: this.diagHeatCool![t]!,
      totalMassStored,
      cumMassInflow,
      cumMassRemoved,
      massResidual: cumMassInflow - (totalMassStored + cumMassRemoved),
      totalHeatStored,
      cumHeatInflow,
      cumHeatRemoved,
      heatResidual: cumHeatInflow - (totalHeatStored + cumHeatRemoved),
    });
  }
}

// Separate WeakMaps: lean hot-path cache (~348 KB <= 0.65 MiB) vs lazy diagnostic cache.
const hotCache = new WeakMap<Run, PassageSeries>();
const diagCache = new WeakMap<Run, PassageSeries>();

function hotSeriesForRun(run: Run): PassageSeries | null {
  if (!run || typeof run !== 'object' || typeof run.at !== 'function') return null;
  let s = hotCache.get(run);
  if (!s) {
    const src = buildRunSource(run);
    if (!src) return null;
    s = new PassageSeries(src, DEFAULT_PASSAGE_PARAMS, LAST_TICK, false);
    hotCache.set(run, s);
  }
  return s;
}

function diagSeriesForRun(run: Run): PassageSeries | null {
  if (!run || typeof run !== 'object' || typeof run.at !== 'function') return null;
  let s = diagCache.get(run);
  if (!s) {
    const src = buildRunSource(run);
    if (!src) return null;
    s = new PassageSeries(src, DEFAULT_PASSAGE_PARAMS, LAST_TICK, true);
    diagCache.set(run, s);
  }
  return s;
}

/**
 * Sample the 12-cell corridor smoke/heat/soot profile in ascending Z order.
 * Writes exactly 48 floats into `out[0..47]`: [upperSmoke, eyeSmoke, heat, soot] × 12.
 * Throws `RangeError` BEFORE writing if `!(out instanceof Float32Array) || out.length < 48`.
 * Never writes past index 47. Zero allocations on warm path. Returns `void`.
 */
export function samplePassage(run: Run, tick: number, out: Float32Array): void {
  if (!(out instanceof Float32Array) || out.length < SAMPLE_FLOATS) {
    throw new RangeError('samplePassage requires a Float32Array of length >= 48');
  }
  const s = hotSeriesForRun(run);
  if (!s) {
    for (let k = 0; k < SAMPLE_FLOATS; k++) out[k] = 0;
    return;
  }
  s.sampleInto(tick, out);
}

/** Diagnostic per-cell mass & heat balance snapshot (separate lazy WeakMap; 0 B on hot path). */
export function passageDiagnostics(run: Run, tick: number): PassageBalanceSnapshot {
  const s = diagSeriesForRun(run);
  if (!s) {
    const z12 = Object.freeze(new Array<number>(PASSAGE_COUNT).fill(0));
    const z11 = Object.freeze(new Array<number>(IFACE_COUNT).fill(0));
    return Object.freeze({
      tick: clampTick(tick, LAST_TICK),
      upperMass: z12,
      lowerMass: z12,
      upperHeat: z12,
      lowerHeat: z12,
      soot: z12,
      upperInflow: z12,
      lowerInflow: z12,
      upperReturn: z12,
      lowerReturn: z12,
      upperLeak: z12,
      lowerLeak: z12,
      upperDep: z12,
      lowerDep: z12,
      horizUpperFlux: z11,
      horizLowerFlux: z11,
      vertFlux: z12,
      heatInflow: 0,
      heatReturn: 0,
      heatCooled: 0,
      totalMassStored: 0,
      cumMassInflow: 0,
      cumMassRemoved: 0,
      massResidual: 0,
      totalHeatStored: 0,
      cumHeatInflow: 0,
      cumHeatRemoved: 0,
      heatResidual: 0,
    });
  }
  return s.balanceAt(tick);
}

/** Standalone synthetic source harness for unit tests & sensitivity checks. */
export function simulatePassageSource(
  source: PassageSource,
  params?: Partial<PassageParams>,
  maxTick = LAST_TICK,
): PassageTestHarness {
  if (typeof source !== 'function') {
    throw new TypeError('simulatePassageSource requires a source function');
  }
  if (!Number.isInteger(maxTick) || !Number.isFinite(maxTick) || maxTick < 0 || maxTick > LAST_TICK * 10) {
    throw new RangeError(`maxTick must be an integer in [0, ${LAST_TICK * 10}], got ${String(maxTick)}`);
  }
  const validated = validatePassageParams(params, maxTick);
  const s = new PassageSeries(source, validated, maxTick, true);
  return {
    sample: (tick: number, out: Float32Array) => {
      if (!(out instanceof Float32Array) || out.length < SAMPLE_FLOATS) {
        throw new RangeError('sample requires a Float32Array of length >= 48');
      }
      s.sampleInto(tick, out);
    },
    balanceAt: (tick: number) => s.balanceAt(tick),
  };
}
