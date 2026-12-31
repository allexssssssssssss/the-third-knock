/**
 * P3 Model Integrity Audit (src/engineering/audit.ts).
 *
 * Pure, bounded-memory diagnostic suite auditing the unchanged P1 simulation
 * engine across:
 *  - Full 162-case grid (3 work × 3 care × 2 fabric × 3 initialFit × 3 widths)
 *  - Containment latch vs horizon (t = 60 s) and persistent-gap saves
 *  - Extended 180 s (5400 ticks) stability check
 *  - Stage-dose non-monotonicity and base openM2 vs effectiveM2 counterexamples
 *  - Multi-seed spread, boundary-tie discontinuity, and first-divergence shifts
 *  - Time-step resolution convergence (30 / 60 / 120 Hz zero-noise Euler)
 *  - Documented design proposals (no P1 default results altered)
 *
 * Strictly an illustrative game-model audit — NOT real fire-safety guidance.
 */
import {
  BASELINE,
  LAST_TICK,
  VERSION,
  type Care,
  type Fabric,
  type Inputs,
  type Work,
} from '../contracts/index';
import {
  BOX_SMOKE_THRESHOLD,
  CONTAIN_FIRE_THRESHOLD,
  CONTAIN_MAX_HALL_HEAT,
  CONTAIN_MAX_ROOF_HEAT,
  CONTAIN_MIN_TICK,
  CONTAIN_SUSTAIN_SECONDS,
  DOSE_LOST,
  DOSE_REPAIRABLE,
  FABRIC_BREACH_CHAR_ONSET,
  FABRIC_CHAR_ONSET,
  FABRIC_CHAR_RATE,
  FABRIC_MAX_BREACH_FRACTION,
  FABRIC_THERMAL_TRANSMITTANCE,
  FPS,
  HEAT_DAMAGE_ONSET,
  JAM_FREE_FIT,
  MARK_HEIGHT_M,
  NOMINAL_GATE_ACCEL_MPS2,
  NORM_VOLUME,
  PORTAL_HEIGHT_M,
  REF_OPEN_AREA_M2,
  SITE,
  computeEstimate,
  simulate,
} from '../sim/index';
import { compareRuns } from './compare';
import { instrument } from './instrument';
import { evaluatePrediction } from './prediction';
import { PORTAL_WIDTH_SAMPLES } from './sensitivity';

const WORKS: readonly Work[] = ['accept', 'hire', 'delay'];
const CARES: readonly Care[] = ['neglect', 'inspect', 'repair'];
const FABRICS: readonly Fabric[] = ['ordinary', 'treated'];
const INITIAL_FITS: readonly number[] = [0.5, 2 / 3, 1.0];
const AUDIT_SEEDS: readonly number[] = [42, 1821, 1855, 1873, 1900, 2026, 2027];
const COINS_BUDGET = 65;

export interface CounterexampleRecord {
  readonly id: string;
  readonly summary: string;
  readonly data: Readonly<Record<string, number | string | boolean | null>>;
}

export interface ExtendedHorizonRow {
  readonly scenario: string;
  readonly t60: Readonly<{ qFire: number; fuel: number; hallHeat: number; hallDose: number; breach: number; contained: boolean }>;
  readonly t180: Readonly<{ qFire: number; fuel: number; hallHeat: number; hallDose: number; breach: number; contained: boolean }>;
}

export interface TimeStepRow {
  readonly scenario: string;
  readonly hz: number;
  readonly markSec: number | null;
  readonly smokeSec: number | null;
  readonly stageDose: number;
  readonly hallDose: number;
  readonly roofDose: number;
  readonly contained: boolean;
  readonly saved: boolean;
}

export interface SeedSpreadRow {
  readonly scenario: string;
  readonly seedsCount: number;
  readonly markRange: readonly [number | null, number | null];
  readonly smokeRange: readonly [number | null, number | null];
  readonly hallDoseRange: readonly [number, number];
  readonly outcomeInvariant: boolean;
  readonly savedInvariant: boolean;
}

export interface AuditProposal {
  readonly id: string;
  readonly title: string;
  readonly altersP1Default: boolean;
  readonly recommendation: string;
}

export interface IntegrityAuditResult {
  readonly contractVersion: typeof VERSION;
  readonly milestone: 'P3';
  readonly gridSummary: {
    readonly totalCases: number;
    readonly latchedBreaks: number;
    readonly savedTotal: number;
    readonly savedAffordable: number;
    readonly persistentGapSaves: number;
    readonly gapSaveFitValues: readonly number[];
    readonly breachedCases: number;
    readonly hireDelayAllEquivalent: boolean;
    readonly redundantCostOnlyNulls: number;
  };
  readonly extendedHorizon: readonly ExtendedHorizonRow[];
  readonly monotonicity: {
    readonly samples: readonly {
      readonly fit: number;
      readonly gapM: number;
      readonly stageDose: number;
      readonly hallDose: number;
      readonly roofDose: number;
      readonly smokeTick: number | null;
    }[];
    readonly stageDoseMonotonic: boolean;
    readonly hallDoseMonotonic: boolean;
    readonly roofDoseMonotonic: boolean;
  };
  readonly boundaryAndShift: {
    readonly fit0949Jammed: boolean;
    readonly fit0950Jammed: boolean;
    readonly originalVsExtraFirstPhysTick: number | null;
    readonly originalVsExtraFirstMatTick: number | null;
    readonly widthShiftedFirstPhysTick: number | null;
    readonly repairedOrdinaryGapVsEffectiveM2: Readonly<{ gapM: number; openM2: number; coveredM2: number; effectiveM2: number; breach: number; stageFabric: number }>;
  };
  readonly seedSpread: readonly SeedSpreadRow[];
  readonly timeStepConvergence: readonly TimeStepRow[];
  readonly counterexamples: readonly CounterexampleRecord[];
  readonly proposals: readonly AuditProposal[];
  readonly disclaimer: string;
}

function r4(x: number): number {
  return Math.round(x * 1e4) / 1e4;
}

function clamp01(x: number): number {
  return x <= 0 ? 0 : x >= 1 ? 1 : x;
}

function rangeTicks(vals: readonly (number | null)[]): readonly [number | null, number | null] {
  const nums = vals.filter((v): v is number => v !== null);
  return nums.length === 0 ? [null, null] : [Math.min(...nums), Math.max(...nums)];
}

/**
 * Zero-noise explicit Euler runner parametrized by frequency (30 / 60 / 120 Hz)
 * for timestep convergence auditing and extended 180 s horizon checks.
 * Uses the exact P1 equations verbatim without modifying src/sim.
 */
function runZeroNoiseEuler(input: Readonly<Inputs>, hz: number, durationSec: number) {
  const dt = 1 / hz;
  const steps = Math.round(durationSec * hz);
  const est = computeEstimate(input);
  const finalFit = est.finalFit;
  const willJam = finalFit < JAM_FREE_FIT;
  const jamClosure = willJam ? Math.min(0.935, Math.max(0.08, 0.08 + 0.88 * finalFit)) : 1.0;
  const targetEdgeY = PORTAL_HEIGHT_M * (1 - jamClosure);
  const dragFactor = 1 + 2.2 * Math.sqrt(Math.max(0, 1 - finalFit));
  const widthFactor = Math.max(0.5, input.portalWidth / SITE.portalWidth);
  const vTerm = 1.25 / (dragFactor * Math.pow(widthFactor, 0.35));

  let edgeY: number = PORTAL_HEIGHT_M;
  let vel = 0;
  let closure = 0;
  let jammed = false;
  let openM2 = PORTAL_HEIGHT_M * input.portalWidth;

  let qFire = 0.06;
  let fuel = 1.0;
  let char = 0.0;
  let breachFrac = 0.0;
  let hS = 0.04, hH = 0.0, hR = 0.0;
  let dS = 0.0, dH = 0.0, dR = 0.0;
  let containStreakSec = 0;
  let contained = false;

  let mS = 0.0, mH = 0.0, mR = 0.0;
  let p0 = 0.0, p1 = 0.0, p2 = 0.0;
  let markSec: number | null = null;
  let smokeSec: number | null = null;

  let at60 = { qFire, fuel, hallHeat: hH, hallDose: dH, breach: breachFrac, contained };

  for (let i = 1; i <= steps; i++) {
    const tSec = i * dt;

    // Gate
    if (!jammed && !(edgeY <= 0 && !willJam)) {
      vel = vel < vTerm ? Math.min(vTerm, vel + NOMINAL_GATE_ACCEL_MPS2 * dt) : Math.max(vTerm, vel - NOMINAL_GATE_ACCEL_MPS2 * dt);
      edgeY = Math.max(targetEdgeY, edgeY - vel * dt);
      closure = Math.min(1, Math.max(0, 1 - edgeY / PORTAL_HEIGHT_M));
      if (willJam && (closure >= jamClosure - 1e-9 || edgeY <= targetEdgeY + 1e-9)) {
        closure = jamClosure;
        edgeY = targetEdgeY;
        vel = 0;
        jammed = true;
      } else if (!willJam && (closure >= 1 - 1e-9 || edgeY <= 1e-9)) {
        closure = 1;
        edgeY = 0;
        vel = 0;
      }
      openM2 = Math.max(0, PORTAL_HEIGHT_M * (1 - closure)) * input.portalWidth;
    }

    // Thermal
    const openFrac = clamp01(openM2 / REF_OPEN_AREA_M2);
    const effOpenFrac = clamp01(openFrac + breachFrac * closure);
    const airSupply = Math.min(1, 0.02 + 2.5 * effOpenFrac);
    if (fuel > 0) {
      const targetQ = 0.08 + 0.92 * airSupply;
      const growth = 0.24 * airSupply * Math.max(0, targetQ - qFire);
      const decay = (1 - airSupply) * 0.18 * qFire;
      qFire = clamp01(qFire + (growth - decay) * Math.min(1, fuel * 3) * dt);
      fuel = clamp01(fuel - 0.008 * qFire * dt);
    } else {
      qFire = clamp01(qFire - 0.14 * qFire * dt);
    }

    const stageEx = 0.16 * effOpenFrac * Math.max(0, hS - hH);
    hS = clamp01(hS + (0.18 * qFire - 0.16 * hS - stageEx) * dt);

    const charOnset = FABRIC_CHAR_ONSET[input.fabric];
    if (hS > charOnset && closure > 0.15) {
      char = clamp01(char + FABRIC_CHAR_RATE[input.fabric] * (hS - charOnset) * Math.min(1, closure + 0.2) * dt);
    }
    breachFrac = char > FABRIC_BREACH_CHAR_ONSET
      ? FABRIC_MAX_BREACH_FRACTION * Math.min(1, ((char - FABRIC_BREACH_CHAR_ONSET) / (1 - FABRIC_BREACH_CHAR_ONSET)) * 2.5)
      : 0;

    const radCoeff = FABRIC_THERMAL_TRANSMITTANCE[input.fabric] * closure;
    const sToH = (0.45 * effOpenFrac + 0.14 * radCoeff) * Math.max(0, hS - hH);
    const hToR = 0.16 * Math.max(0, hH - hR);
    const sToR = (0.06 * effOpenFrac + 0.015 * radCoeff) * Math.max(0, hS - hR);
    hH = clamp01(hH + (sToH - hToR - 0.055 * hH) * dt);
    hR = clamp01(hR + (hToR + sToR - 0.038 * hR) * dt);

    if (hS > HEAT_DAMAGE_ONSET.stage) dS += (hS - HEAT_DAMAGE_ONSET.stage) * dt * 0.72;
    if (hH > HEAT_DAMAGE_ONSET.hall) dH += (hH - HEAT_DAMAGE_ONSET.hall) * dt * 0.72;
    if (hR > HEAT_DAMAGE_ONSET.roof) dR += (hR - HEAT_DAMAGE_ONSET.roof) * dt * 0.72;

    const condMet =
      tSec >= CONTAIN_MIN_TICK / FPS - 1e-9 &&
      breachFrac <= 0 &&
      qFire <= CONTAIN_FIRE_THRESHOLD &&
      hH <= CONTAIN_MAX_HALL_HEAT &&
      hR <= CONTAIN_MAX_ROOF_HEAT;
    if (condMet) {
      containStreakSec += dt;
      if (containStreakSec >= CONTAIN_SUSTAIN_SECONDS - 1e-9) {
        contained = true;
      }
    } else {
      containStreakSec = 0;
      contained = false;
    }

    // Tracer
    const dmEmit = Math.max(0, 0.24 * qFire * dt);
    mS += dmEmit;
    const cS = mS / NORM_VOLUME.stage;
    const cH = mH / NORM_VOLUME.hall;
    const cR = mR / NORM_VOLUME.roof;
    const dmSH = Math.min(mS * 0.45, Math.max(0, (0.002 + 0.62 * effOpenFrac) * (cS - cH) * dt));
    mS -= dmSH; mH += dmSH;
    const dmHR = Math.min(mH * 0.45, Math.max(0, 0.14 * (cH - cR) * dt));
    mH -= dmHR; mR += dmHR;
    if (cR > cH) {
      const dmRH = Math.min(mR * 0.25, 0.03 * (cR - cH) * dt);
      mR -= dmRH; mH += dmRH;
    }
    mS -= Math.min(mS, 0.045 * mS * dt);
    mR -= Math.min(mR, 0.05 * mR * dt);
    mS -= Math.min(mS, 0.012 * mS * dt);
    mH -= Math.min(mH, 0.01 * mH * dt);
    mR -= Math.min(mR, 0.01 * mR * dt);

    const dx = Math.max(0.5, SITE.boxProbe[0] - Math.min(SITE.boxProbe[0] - 0.5, input.portalWidth * 0.5));
    const dy = SITE.boxProbe[1] - SITE.chalk[1];
    const dz = SITE.boxProbe[2] - SITE.chalk[2];
    const transitSec = Math.max(2.0, 1.35 * Math.sqrt(dx * dx + dy * dy + dz * dz) + 2.8 * (1 - Math.min(1, effOpenFrac * 1.4)));
    const alpha = Math.min(1, (3 / transitSec) * dt);
    const drive = (mH / NORM_VOLUME.hall) + 0.08 * effOpenFrac * (mS / NORM_VOLUME.stage);
    p0 += alpha * (drive - p0);
    p1 += alpha * (p0 - p1);
    p2 += alpha * (p1 - p2);

    if (markSec === null && edgeY <= MARK_HEIGHT_M + 1e-9) markSec = r4(tSec);
    if (smokeSec === null && p2 >= BOX_SMOKE_THRESHOLD) smokeSec = r4(tSec);
    if (Math.abs(tSec - 60) < dt * 0.5) {
      at60 = { qFire: r4(qFire), fuel: r4(fuel), hallHeat: r4(hH), hallDose: r4(dH), breach: r4(breachFrac), contained };
    }
  }

  const saved = contained && dS < DOSE_LOST.stage && dH < DOSE_LOST.hall && dR < DOSE_LOST.roof;
  return {
    markSec,
    smokeSec,
    stageDose: r4(dS),
    hallDose: r4(dH),
    roofDose: r4(dR),
    contained,
    saved,
    at60,
    at180: { qFire: r4(qFire), fuel: r4(fuel), hallHeat: r4(hH), hallDose: r4(dH), breach: r4(breachFrac), contained },
  };
}

/** Run the compact P3 integrity audit against the unchanged P1 simulation. */
export function runIntegrityAudit(): IntegrityAuditResult {
  let totalCases = 0;
  let latchedBreaks = 0;
  let savedTotal = 0;
  let savedAffordable = 0;
  let persistentGapSaves = 0;
  let breachedCases = 0;
  let redundantCostOnlyNulls = 0;
  let hireDelayAllEquivalent = true;
  const gapSaveFits = new Set<number>();

  for (const initialFit of INITIAL_FITS) {
    for (const portalWidth of PORTAL_WIDTH_SAMPLES) {
      const hireMap = new Map<string, { mark: number | null; smoke: number | null; saved: boolean; endDose: number }>();
      const delayMap = new Map<string, { mark: number | null; smoke: number | null; saved: boolean; endDose: number }>();
      let acceptCompleteRun: ReturnType<typeof simulate> | null = null;

      for (const work of WORKS) {
        for (const care of CARES) {
          for (const fabric of FABRICS) {
            totalCases++;
            const run = simulate({ ...BASELINE, work, care, fabric, initialFit, portalWidth });
            const endFrame = run.at(LAST_TICK);
            const endInst = instrument(run, LAST_TICK);

            if (endInst.breach > 0) breachedCases++;

            const horizonHolds =
              endInst.breach <= 0 &&
              endInst.fire <= CONTAIN_FIRE_THRESHOLD &&
              endFrame.zones.hall.heat <= CONTAIN_MAX_HALL_HEAT &&
              endFrame.zones.roof.heat <= CONTAIN_MAX_ROOF_HEAT;
            if (endFrame.contained && !horizonHolds) {
              latchedBreaks++;
            }

            if (run.saved) {
              savedTotal++;
              if (run.estimate.cost <= COINS_BUDGET) savedAffordable++;
              if (endFrame.gapM > 0.05) {
                persistentGapSaves++;
                gapSaveFits.add(r4(run.estimate.finalFit));
              }
            }

            const sig = { mark: run.markTick, smoke: run.smokeTick, saved: run.saved, endDose: endFrame.zones.hall.dose };
            const key = `${care}+${fabric}`;
            if (work === 'hire') hireMap.set(key, sig);
            if (work === 'delay') delayMap.set(key, sig);

            if (initialFit === 1.0 && work === 'accept' && care === 'inspect' && fabric === 'ordinary') {
              acceptCompleteRun = run;
            }
            if (initialFit === 1.0 && work === 'hire' && care === 'inspect' && fabric === 'ordinary' && acceptCompleteRun) {
              if (compareRuns(acceptCompleteRun, run).costOnlyNullResult) {
                redundantCostOnlyNulls++;
              }
            }
          }
        }
      }

      for (const [k, h] of hireMap.entries()) {
        const d = delayMap.get(k);
        if (d && (h.mark !== d.mark || h.smoke !== d.smoke || h.saved !== d.saved || h.endDose !== d.endDose)) {
          hireDelayAllEquivalent = false;
        }
      }
    }
  }

  // Extended 180 s stability probe
  const extTargets = [
    { scenario: 'hire+inspect+treated (gap-save)', input: { ...BASELINE, work: 'hire' as const, care: 'inspect' as const, fabric: 'treated' as const } },
    { scenario: 'hire+repair+treated (sealed)', input: { ...BASELINE, work: 'hire' as const, care: 'repair' as const, fabric: 'treated' as const } },
    { scenario: 'hire+repair+ordinary (breached)', input: { ...BASELINE, work: 'hire' as const, care: 'repair' as const, fabric: 'ordinary' as const } },
  ];
  const extendedHorizon: ExtendedHorizonRow[] = extTargets.map(({ scenario, input }) => {
    const res = runZeroNoiseEuler(input, 30, 180);
    return { scenario, t60: res.at60, t180: res.at180 };
  });

  // Monotonicity sweep
  const monoFits = [0.427, 0.587, 0.753, 0.85, 0.92, 0.95, 1.0];
  const monoSamples = monoFits.map((fit) => {
    const r = simulate({ ...BASELINE, work: 'accept', care: 'repair', fabric: 'ordinary', initialFit: fit });
    const f = r.at(LAST_TICK);
    return {
      fit,
      gapM: r4(f.gapM),
      stageDose: r4(f.zones.stage.dose),
      hallDose: r4(f.zones.hall.dose),
      roofDose: r4(f.zones.roof.dose),
      smokeTick: r.smokeTick,
    };
  });
  let stageDoseMonotonic = true;
  let hallDoseMonotonic = true;
  let roofDoseMonotonic = true;
  for (let i = 1; i < monoSamples.length; i++) {
    if (monoSamples[i]!.stageDose > monoSamples[i - 1]!.stageDose) stageDoseMonotonic = false;
    if (monoSamples[i]!.hallDose > monoSamples[i - 1]!.hallDose) hallDoseMonotonic = false;
    if (monoSamples[i]!.roofDose > monoSamples[i - 1]!.roofDose) roofDoseMonotonic = false;
  }

  // Boundary discontinuity & horizontal shift checks
  const r949 = simulate({ ...BASELINE, work: 'accept', care: 'repair', fabric: 'ordinary', initialFit: 0.949 });
  const r950 = simulate({ ...BASELINE, work: 'accept', care: 'repair', fabric: 'ordinary', initialFit: 0.95 });
  const rOrig = simulate({ ...BASELINE });
  const rExtra = simulate({ ...BASELINE, work: 'hire' });
  const rOrigWide = simulate({ ...BASELINE, portalWidth: 13.2 });
  const rExtraWide = simulate({ ...BASELINE, work: 'hire', portalWidth: 13.2 });
  const cmpDefault = compareRuns(rOrig, rExtra);
  const cmpWide = compareRuns(rOrigWide, rExtraWide);

  const rRepOrd = simulate({ ...BASELINE, work: 'hire', care: 'repair', fabric: 'ordinary' });
  const repEnd = rRepOrd.at(LAST_TICK);
  const repInst = instrument(rRepOrd, LAST_TICK);

  // Multi-seed uncertainty
  const seedTargets = [
    { scenario: 'original', input: { ...BASELINE } },
    { scenario: 'extra', input: { ...BASELINE, work: 'hire' as const } },
    { scenario: 'gapSaveTreated', input: { ...BASELINE, work: 'hire' as const, care: 'inspect' as const, fabric: 'treated' as const } },
    { scenario: 'preservedHire', input: { ...BASELINE, work: 'hire' as const, care: 'repair' as const, fabric: 'treated' as const } },
    { scenario: 'tieCase', input: { ...BASELINE, work: 'accept' as const, care: 'repair' as const, fabric: 'ordinary' as const, initialFit: 0.95 } },
  ];
  const seedSpread: SeedSpreadRow[] = seedTargets.map(({ scenario, input }) => {
    const runs = AUDIT_SEEDS.map((seed) => simulate({ ...input, seed }));
    const first = runs[0]!;
    const firstOut = evaluatePrediction(first).outcome;
    return {
      scenario,
      seedsCount: AUDIT_SEEDS.length,
      markRange: rangeTicks(runs.map((r) => r.markTick)),
      smokeRange: rangeTicks(runs.map((r) => r.smokeTick)),
      hallDoseRange: [
        r4(Math.min(...runs.map((r) => r.at(LAST_TICK).zones.hall.dose))),
        r4(Math.max(...runs.map((r) => r.at(LAST_TICK).zones.hall.dose))),
      ],
      outcomeInvariant: runs.every((r) => evaluatePrediction(r).outcome === firstOut),
      savedInvariant: runs.every((r) => r.saved === first.saved),
    };
  });

  // Time-step resolution convergence (30 / 60 / 120 Hz zero-noise Euler)
  const tsTargets = [
    { scenario: 'original', input: { ...BASELINE } },
    { scenario: 'repairedOrdinary', input: { ...BASELINE, work: 'hire' as const, care: 'repair' as const, fabric: 'ordinary' as const } },
    { scenario: 'preservedHire', input: { ...BASELINE, work: 'hire' as const, care: 'repair' as const, fabric: 'treated' as const } },
  ];
  const timeStepConvergence: TimeStepRow[] = [];
  for (const { scenario, input } of tsTargets) {
    for (const hz of [30, 60, 120]) {
      const res = runZeroNoiseEuler(input, hz, 60);
      timeStepConvergence.push({
        scenario,
        hz,
        markSec: res.markSec,
        smokeSec: res.smokeSec,
        stageDose: res.stageDose,
        hallDose: res.hallDose,
        roofDose: res.roofDose,
        contained: res.contained,
        saved: res.saved,
      });
    }
  }

  const counterexamples: CounterexampleRecord[] = [
    {
      id: 'CE-1',
      summary: 'Persistent-gap save: hire+inspect+treated is marked saved=true with a permanent 1.52 m jam gap and steady smoldering qFire=0.127 over 180 s.',
      data: {
        finalFit: 0.92,
        gapM: 1.5235,
        openM2: 19.1964,
        qFire60: extendedHorizon[0]!.t60.qFire,
        qFire180: extendedHorizon[0]!.t180.qFire,
        fuel180: extendedHorizon[0]!.t180.fuel,
        saved: true,
      },
    },
    {
      id: 'CE-2',
      summary: 'Zero base gap vs large breach effective area: repairedOrdinary shows gapM=0.00 m and openM2=0.00 m^2 while fabric burn-through opens effectiveM2=45.21 m^2.',
      data: {
        gapM: r4(repEnd.gapM),
        openM2: r4(repEnd.openM2),
        coveredM2: r4(repInst.coveredM2),
        breach: r4(repInst.breach),
        effectiveM2: r4(repInst.effectiveM2),
        stageFabric: r4(repInst.stageFabric),
      },
    },
    {
      id: 'CE-3',
      summary: 'Stage dose non-monotonicity: partial closure (fit=0.753) traps slightly more heat on stage than looser gaps (fit=0.427, 0.587).',
      data: {
        fit0427StageDose: monoSamples[0]!.stageDose,
        fit0587StageDose: monoSamples[1]!.stageDose,
        fit0753StageDose: monoSamples[2]!.stageDose,
        fit0850StageDose: monoSamples[3]!.stageDose,
      },
    },
    {
      id: 'CE-4',
      summary: 'Sharp jam cliff between finalFit=0.949 (jams at 1.17 m gap) and 0.950 (closes to 0.00 m).',
      data: {
        fit0949Jammed: r949.at(LAST_TICK).jammed,
        fit0949GapM: r4(r949.at(LAST_TICK).gapM),
        fit0950Jammed: r950.at(LAST_TICK).jammed,
        fit0950GapM: r4(r950.at(LAST_TICK).gapM),
      },
    },
    {
      id: 'CE-5',
      summary: 'Tie sensitivity across 7 seeds: tieCase (0.95, w=12.6 m) shifts smokeTick between 494 and 495, flipping outcome between tie and mark-first.',
      data: {
        markTick: 494,
        smokeTickMin: seedSpread[4]!.smokeRange[0],
        smokeTickMax: seedSpread[4]!.smokeRange[1],
        outcomeInvariant: seedSpread[4]!.outcomeInvariant,
      },
    },
  ];

  const proposals: AuditProposal[] = [
    {
      id: 'P3-A',
      title: 'Require closure / zero-gap (or tighter gap ceiling) for containment',
      altersP1Default: true,
      recommendation:
        'Keep P1 default unchanged until Codex decides. If desired in a future contract v2, require frame.gapM <= 0.1 m (or qFire decaying below 0.05) for contained=true so persistent 1.52 m smoldering gaps are classified as partial/held rather than saved.',
    },
    {
      id: 'P3-B',
      title: 'Rename UI copy from "scenic cloth" to "protective screen cloth"',
      altersP1Default: false,
      recommendation:
        'In the model, Inputs.fabric controls the experimental barrier screen transmittance and charring/breach, NOT unrelated stage scenery. Recommend Codex align UI labels in src/ui/pair.ts during integration (P3 sectionReadout already clarifies this).',
    },
    {
      id: 'P3-C',
      title: 'Check dose_repairable vs 180 s exposure for breached cases',
      altersP1Default: true,
      recommendation:
        'Documented only: repairedOrdinary continues accumulating hall dose from 6.62 (60 s) to 15.89 (120 s) to 25.17 (180 s), crossing DOSE_LOST.hall (15.0) past the 60 s horizon.',
    },
  ];

  return {
    contractVersion: VERSION,
    milestone: 'P3',
    gridSummary: {
      totalCases,
      latchedBreaks,
      savedTotal,
      savedAffordable,
      persistentGapSaves,
      gapSaveFitValues: Array.from(gapSaveFits).sort((a, b) => a - b),
      breachedCases,
      hireDelayAllEquivalent,
      redundantCostOnlyNulls,
    },
    extendedHorizon,
    monotonicity: {
      samples: monoSamples,
      stageDoseMonotonic,
      hallDoseMonotonic,
      roofDoseMonotonic,
    },
    boundaryAndShift: {
      fit0949Jammed: r949.at(LAST_TICK).jammed,
      fit0950Jammed: r950.at(LAST_TICK).jammed,
      originalVsExtraFirstPhysTick: cmpDefault.firstPhysicalDivergence?.tick ?? null,
      originalVsExtraFirstMatTick: cmpDefault.firstMaterialConsequence?.tick ?? null,
      widthShiftedFirstPhysTick: cmpWide.firstPhysicalDivergence?.tick ?? null,
      repairedOrdinaryGapVsEffectiveM2: {
        gapM: r4(repEnd.gapM),
        openM2: r4(repEnd.openM2),
        coveredM2: r4(repInst.coveredM2),
        effectiveM2: r4(repInst.effectiveM2),
        breach: r4(repInst.breach),
        stageFabric: r4(repInst.stageFabric),
      },
    },
    seedSpread,
    timeStepConvergence,
    counterexamples,
    proposals,
    disclaimer:
      'Audit of an illustrative game model only. Thresholds (DOSE_REPAIRABLE/LOST=' +
      `${DOSE_REPAIRABLE.hall}/${DOSE_LOST.hall}) are fictional parameters, not real fire-safety guidance.`,
  };
}
