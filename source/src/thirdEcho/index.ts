/**
 * THE THIRD KNOCK · P27 Post-Run Third Echo (`src/thirdEcho/index.ts`).
 * Contract version: le-peletier/1.
 *
 * Pure, deterministic, illustrative post-run room response built exclusively
 * over the existing dry wooden strike `impulse('relic', listener, lining)`.
 *
 * - Never modifies `impulse()` buffers, `Run`, or simulation state.
 * - Never imports `Game`, `Desk`, DOM, Three.js, audio devices, or `Math.random()`.
 * - Reads ONLY final physical zone damage, thermal doses, effective portal opening,
 *   fabric char/breach, and roof opening at `LAST_TICK` (never `saved`, `cost`, or `delayDays`).
 * - Cached lazily in a `WeakMap<Run, Map<string, ThirdEcho>>` for stable object identity
 *   without strongly retaining finished `Run` instances.
 */
import {
  SAMPLE_RATE,
  SPAN,
  TRANSDUCER_GAIN,
  impulse,
  type Lining,
  type Listener,
} from '../audio/impulse';
import { LAST_TICK, SITE, type Run } from '../contracts/index';
import { seeded } from '../director/math';
import { DOSE_LOST, getRunTelemetry, roofOpening } from '../sim/index';
import {
  AUDIBLE_THRESHOLD_RATIO,
  FIRST_REFLECTION_MS,
  TAIL_FADE_MS,
  type DominantDamping,
  type EchoKind,
  type ThirdEcho,
} from './types';

export * from './types';

const TOTAL_SAMPLES = Math.round(SPAN * SAMPLE_RATE);
const TAIL_FADE_SAMPLES = Math.round((TAIL_FADE_MS / 1000) * SAMPLE_RATE);

// Illustrative auditorium envelope geometry (m^3 and m^2) derived from SITE proportions.
const HALL_VOLUME_M3 = 6838;
const WALL_FLOOR_AREA_M2 = 1802;
const ROOF_AREA_M2 = 370;
const SABINE_CONST = 0.161;

const echoCache = new WeakMap<Run, Map<string, ThirdEcho>>();

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clamp01(v: number): number {
  return clamp(Number.isFinite(v) ? v : 0, 0, 1);
}

function makeReflectionKernel(dry: Float32Array, dryLen: number, lpAlpha: number): Float32Array {
  const k = new Float32Array(dryLen);
  let y = 0;
  for (let i = 0; i < dryLen; i++) {
    y += lpAlpha * (dry[i]! - y);
    k[i] = y;
  }
  return k;
}

function addTap(
  out: Float32Array,
  kernel: Float32Array,
  firstReflSample: number,
  delaySec: number,
  gain: number,
): void {
  const start = Math.max(firstReflSample, Math.round(delaySec * SAMPLE_RATE));
  const limit = Math.min(kernel.length, out.length - start);
  for (let i = 0; i < limit; i++) {
    out[start + i] += kernel[i]! * gain;
  }
}

function applyTailFade(samples: Float32Array): void {
  const n = samples.length;
  const start = n - TAIL_FADE_SAMPLES;
  const denom = TAIL_FADE_SAMPLES - 1;
  for (let i = start; i < n; i++) {
    const w = 0.5 * (1 + Math.cos((Math.PI * (i - start)) / denom));
    samples[i] *= w;
  }
  samples[n - 1] = 0;
}

function computeEcho(run: Run, listener: Listener, lining: Lining): ThirdEcho {
  const frame = run.at(LAST_TICK);
  const tel = getRunTelemetry(run);

  const hall = frame.zones.hall.damage;
  const roof = frame.zones.roof.damage;
  const stage = frame.zones.stage.damage;

  const hWear = clamp01(frame.zones.hall.dose / DOSE_LOST.hall);
  const rWear = clamp01(frame.zones.roof.dose / DOSE_LOST.roof);
  const sWear = clamp01(frame.zones.stage.dose / DOSE_LOST.stage);

  const portalWidth =
    tel?.portalWidth ??
    (Number.isFinite(run.input.portalWidth) && run.input.portalWidth > 0
      ? run.input.portalWidth
      : SITE.portalWidth);
  const portalArea = portalWidth * SITE.portalHeight;
  const breach = tel ? clamp01(tel.breach[LAST_TICK]!) : 0;
  const fabricChar = tel ? clamp01(tel.stageFabric[LAST_TICK]!) : 0;
  const portalOpenFrac = clamp01(frame.openM2 / portalArea + breach * frame.closure);
  const roofOpenModel = clamp01(roofOpening(run, LAST_TICK));
  const roofOpenFrac = roof === 'lost' ? 1 : roofOpenModel;

  const dry = impulse('relic', listener, lining);
  const samples = new Float32Array(dry);
  if (samples.length !== TOTAL_SAMPLES) {
    throw new Error(`Unexpected relic impulse length: ${samples.length}`);
  }

  let dryPeak = 0;
  let dryEnergy = 0;
  let dryLastNz = 0;
  for (let i = 0; i < dry.length; i++) {
    const v = dry[i]!;
    const a = Math.abs(v);
    if (a > dryPeak) dryPeak = a;
    dryEnergy += v * v;
    if (a > 0) dryLastNz = i;
  }
  const dryLen = dryLastNz + 1;
  const firstReflSample = Math.round((FIRST_REFLECTION_MS[listener] / 1000) * SAMPLE_RATE);

  const hard = lining === 'timber';
  const ceiling = listener === 'rose';
  const baseLp = hard ? 0.84 : 0.56;

  let kind: EchoKind;
  let dominantDamping: DominantDamping;
  let firstReflectionMs: number | null = null;
  let decaySeconds = 0;

  if (hall === 'lost' && roof === 'lost') {
    // Open ruin: exact dry wooden strike verbatim, zero added reflections.
    kind = 'open';
    dominantDamping = 'open_ruin';
    firstReflectionMs = null;
    decaySeconds = 0;
  } else if (hall === 'lost' && roof !== 'lost') {
    // Hall lost, overhead roof truss remains: faint single early overhead scatter only.
    kind = 'open';
    dominantDamping = 'hall_lost';
    decaySeconds = 0;
    const delay = ceiling ? 0.009 : 0.0265;
    firstReflectionMs = +(delay * 1000).toFixed(1);
    const aRoof = Math.min(0.88, (hard ? 0.22 : 0.30) + 0.24 * rWear + (roof === 'repairable' ? 0.05 : 0));
    const rRoof = Math.sqrt(Math.max(0.05, 1 - aRoof));
    const kernel = makeReflectionKernel(dry, dryLen, clamp(baseLp - 0.28 * rWear, 0.22, 0.92));
    addTap(samples, kernel, firstReflSample, delay, (ceiling ? 0.14 : 0.095) * rRoof);
    applyTailFade(samples);
  } else if (hall !== 'lost' && roof === 'lost') {
    // Walls survive without roof (open sky): weak early wall-only return, no ceiling or long tail.
    kind = 'partial';
    dominantDamping = 'roof_lost';
    decaySeconds = 0.14;
    const aWall = Math.min(0.88, (hard ? 0.25 : 0.40) + 0.22 * hWear + (hall === 'repairable' ? 0.05 : 0));
    const rWall = Math.sqrt(Math.max(0.08, 1 - aWall));
    const portalAtten = 1 - 0.25 * portalOpenFrac;
    const kernel = makeReflectionKernel(dry, dryLen, clamp(baseLp - 0.28 * hWear, 0.22, 0.92));
    const delays = ceiling ? [0.024, 0.046, 0.078] : [0.015, 0.041, 0.072];
    const gains = ceiling ? [0.12, -0.085, 0.045] : [0.16, -0.11, 0.06];
    firstReflectionMs = +(delays[0]! * 1000).toFixed(1);
    for (let i = 0; i < delays.length; i++) {
      addTap(samples, kernel, firstReflSample, delays[i]!, gains[i]! * rWall * portalAtten);
    }
    const rng = seeded(187303);
    for (let i = 0; i < 18; i++) {
      const t = 0.045 + Math.pow(rng(), 1.2) * 0.135;
      const g = (rng() - 0.5) * 0.07 * rWall * portalAtten * Math.exp((-t * 6.9) / decaySeconds);
      addTap(samples, kernel, firstReflSample, t, g);
    }
    applyTailFade(samples);
  } else {
    // Hall and roof both intact/repairable: illustrative Sabine enclosure.
    kind = stage === 'lost' ? 'partial' : 'enclosed';

    const aWallBase = hard ? 0.25 : 0.40;
    const aRoofBase = hard ? 0.22 : 0.30;
    const aWall = Math.min(0.88, aWallBase + 0.20 * hWear + (hall === 'repairable' ? 0.04 : 0));
    const aRoof = Math.min(0.88, aRoofBase + 0.22 * rWear + (roof === 'repairable' ? 0.04 : 0));
    const aCurtain = Math.min(0.80, 0.26 + 0.14 * fabricChar);

    let aPortal: number;
    let rPortal: number;
    if (stage === 'lost') {
      aPortal =
        (1 - portalOpenFrac) * portalArea * aCurtain +
        (0.35 + 2.25 * portalOpenFrac) * portalArea;
      rPortal = (1 - portalOpenFrac) * 0.52;
    } else {
      const aStage = Math.min(0.85, 0.26 + 0.26 * sWear + (stage === 'repairable' ? 0.04 : 0));
      aPortal =
        (1 - portalOpenFrac) * portalArea * aCurtain +
        portalOpenFrac * portalArea * aStage;
      rPortal = Math.sqrt(Math.max(0.05, 1 - aStage));
    }

    const aVent = roofOpenModel * 180;
    const aEff = WALL_FLOOR_AREA_M2 * aWall + ROOF_AREA_M2 * aRoof + aPortal + aVent;
    decaySeconds = clamp((SABINE_CONST * HALL_VOLUME_M3) / aEff, 0.24, 1.96);

    const thermalAdded =
      WALL_FLOOR_AREA_M2 * (aWall - aWallBase) + ROOF_AREA_M2 * (aRoof - aRoofBase);
    if (stage === 'lost' && aPortal >= thermalAdded) {
      dominantDamping = 'stage_portal_sink';
    } else if (thermalAdded >= 240) {
      dominantDamping = 'thermal_damage';
    } else {
      dominantDamping = hard ? 'timber_lining' : 'velvet_lining';
    }

    const rWall = Math.sqrt(Math.max(0.05, 1 - aWall));
    const rRoof = Math.sqrt(Math.max(0.05, 1 - aRoof));
    const meanWear = 0.55 * hWear + 0.30 * rWear + 0.15 * sWear;
    const kernel = makeReflectionKernel(dry, dryLen, clamp(baseLp - 0.28 * meanWear, 0.22, 0.92));

    const early: ReadonlyArray<readonly [number, number]> = ceiling
      ? [
          [0.009, 0.26 * rRoof],
          [0.024, -0.20 * rWall],
          [0.046, 0.18 * rWall],
          [0.070, -0.15 * rWall * rRoof],
          [0.094, 0.14 * rPortal],
          [0.120, -0.12 * rWall * rRoof],
        ]
      : [
          [0.015, 0.25 * rWall],
          [0.032, -0.19 * rRoof],
          [0.056, 0.17 * rWall],
          [0.076, -0.14 * rWall * rRoof],
          [0.092, 0.14 * rPortal],
          [0.114, -0.11 * rWall * rRoof],
        ];
    firstReflectionMs = +(early[0]![0] * 1000).toFixed(1);
    for (const [d, g] of early) {
      addTap(samples, kernel, firstReflSample, d, g * Math.exp(-d * 4.2));
    }

    const rng = seeded(187303);
    const fieldGain = clamp(
      (decaySeconds / 1.96) * (stage === 'lost' ? 0.68 : 0.96) * (ceiling ? 1.08 : 0.98),
      0.14,
      1.05,
    );
    const lateRate = 6.9 / decaySeconds;
    for (let i = 0; i < 240; i++) {
      const t = 0.052 + Math.pow(rng(), 1.42) * 2.08;
      const g = (rng() - 0.5) * 0.26 * fieldGain * Math.exp(-t * lateRate);
      addTap(samples, kernel, firstReflSample, t, g);
    }

    const diffuseStart = Math.max(firstReflSample, Math.round(0.038 * SAMPLE_RATE));
    const lpPink = hard ? 0.88 : 0.925;
    const lpOneMinus = 1 - lpPink;
    let pink = 0;
    for (let i = diffuseStart; i < samples.length; i++) {
      const t = i / SAMPLE_RATE;
      pink = lpPink * pink + lpOneMinus * (rng() * 2 - 1);
      const env = Math.min(1, (t - 0.038) * 22) * Math.exp(-t * lateRate);
      samples[i] += pink * 0.44 * fieldGain * env;
    }

    applyTailFade(samples);
  }

  // Exact metrics computed over the final mono waveform.
  const threshold = AUDIBLE_THRESHOLD_RATIO * dryPeak;
  let diffEnergy = 0;
  let peak = 0;
  let lastIdx = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]!;
    const a = Math.abs(s);
    if (a > peak) peak = a;
    if (a >= threshold) lastIdx = i;
    const d = s - dry[i]!;
    diffEnergy += d * d;
  }

  const returnEnergy = dryEnergy > 0 ? diffEnergy / dryEnergy : 0;
  const lastMs = +((lastIdx * 1000) / SAMPLE_RATE).toFixed(2);
  const paths = Object.freeze({
    firstReflectionMs,
    portalOpenFrac,
    roofOpenFrac,
    decaySeconds,
    dryPeak,
    peak,
    transducerPeak: peak * TRANSDUCER_GAIN,
    dominantDamping,
  });

  return Object.freeze({
    samples,
    kind,
    lastMs,
    returnEnergy,
    hall,
    roof,
    stage,
    paths,
  });
}

/**
 * Compute (or retrieve from WeakMap cache) the illustrative mono acoustic response
 * of the same dry wooden third strike (`impulse('relic', listener, lining)`) inside
 * the theatre left at `LAST_TICK` of `run`.
 */
export function thirdEcho(run: Run, listener: Listener, lining: Lining): ThirdEcho {
  let byVariant = echoCache.get(run);
  if (!byVariant) {
    byVariant = new Map<string, ThirdEcho>();
    echoCache.set(run, byVariant);
  }
  const key = `${listener}:${lining}`;
  const cached = byVariant.get(key);
  if (cached) return cached;
  const built = computeEcho(run, listener, lining);
  byVariant.set(key, built);
  return built;
}
