/**
 * THE THIRD KNOCK · P22/P23 Deterministic Curved-Parterre Bench Heat Profile (`src/benchheat/index.ts`).
 * Contract version: le-peletier/1.
 *
 * Purely illustrative, renderer-independent spatial heat, live burning edge,
 * cooling ember, and irreversible char trace mapped strictly to `seats` from
 * `src/finish/survey.ts` (indexed by `Cell.id * 4`).
 *
 * Public API:
 *   - `sampleBenchHeat(run, tick, out): Float32Array`
 *       R (`out[id*4 + 0]`): local live burning edge [0, 1]
 *       G (`out[id*4 + 1]`): short cooling ember [0, 1]
 *       B (`out[id*4 + 2]`): irreversible char trace [0, 1] (non-decreasing across ticks)
 *       A (`out[id*4 + 3]`): current thermal warming [0, 1]
 *   - `primeBenchHeat(run, targetTick, maxSteps): boolean`
 *       Bounded idle checkpoint preparation (`1 step = 10 ticks`, `4 steps = 1 checkpoint`).
 *
 * Zero Three.js, DOM, browser, Date, Math.random(), or timers.
 * Artistic/illustrative game model only — NOT fire-safety engineering or historical timing.
 */
import type { Run } from '../contracts/index';
import { BenchHeatSeries, SAMPLE_FLOATS } from './model';

const cacheByRun = new WeakMap<Run, BenchHeatSeries>();

function seriesForRun(run: Run): BenchHeatSeries | null {
  if (!run || typeof run !== 'object' || typeof run.at !== 'function') return null;
  let s = cacheByRun.get(run);
  if (!s) {
    s = new BenchHeatSeries(run);
    cacheByRun.set(run, s);
  }
  return s;
}

/**
 * Sample the curved-parterre bench heat profile at `tick` into `out[0..seats.length*4-1]`.
 *
 * - Writes strictly `[0 .. seats.length * 4 - 1]`, leaving any tail elements untouched.
 * - Throws `RangeError` BEFORE writing if `!(out instanceof Float32Array) || out.length < seats.length * 4`.
 * - Clamps/rounds `tick` identically to `Run.at`.
 * - Never mutates `run` or `survey`, and never exposes internal arrays.
 * - Returns `out`.
 */
export function sampleBenchHeat(run: Run, tick: number, out: Float32Array): Float32Array {
  if (!(out instanceof Float32Array) || out.length < SAMPLE_FLOATS) {
    throw new RangeError(
      `sampleBenchHeat requires a Float32Array of length >= ${SAMPLE_FLOATS}`,
    );
  }
  const s = seriesForRun(run);
  if (!s) {
    for (let i = 0; i < SAMPLE_FLOATS; i++) out[i] = 0;
    return out;
  }
  s.sampleInto(tick, out);
  return out;
}

/**
 * Incrementally warm checkpoint cache for `run` up to the last checkpoint needed
 * for a fast `sampleBenchHeat(run, targetTick, out)` query:
 *   `targetCp = Math.floor(clampTick(targetTick) / 40)` (matching `Run.at` clamping).
 *
 * - Runs at most `maxSteps` internal macro integration steps per call
 *   (`1 step = 10 ticks`; `4 steps = 1 checkpoint` of `40` ticks).
 * - `maxSteps <= 0`, `< 1`, or `NaN` performs `0` steps and returns `true` iff
 *   `targetCp` is already reached (otherwise `false`).
 * - Fractional remainder `t - targetCp * 40` is NOT pre-stored and never reads past
 *   `targetCp * 40 <= clampTick(targetTick)`; `sampleBenchHeat` evaluates it on demand.
 * - `targetTick < 40` (or non-finite) returns `true` immediately with `0` steps.
 * - Repeat calls after returning `true` perform `0` steps and return `true`.
 * - Interleaving with `sampleBenchHeat` (including abandoning preparation mid-checkpoint)
 *   or with other `Run` instances produces bit-identical results and frees transient
 *   mid-checkpoint state as soon as the checkpoint aligns.
 */
export function primeBenchHeat(run: Run, targetTick: number, maxSteps: number): boolean {
  const s = seriesForRun(run);
  if (!s) return true;
  return s.primeInto(targetTick, maxSteps);
}
