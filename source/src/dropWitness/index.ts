/**
 * THE THIRD KNOCK · P28 Drop Witness Memory (`src/dropWitness/index.ts`).
 * Contract version: le-peletier/1.
 *
 * Bounded two-mark memory of completed cold mechanical drop tests.
 * - Never duplicates fire simulation, smoke prediction, pricing, or outcome flags.
 * - Remembers at most two distinct completed mechanical stops (`prior` and `latest`)
 *   within the active `(portalWidth, seed)` context.
 * - Incomplete selections, scrubbing, and returning to the latest completed mechanism
 *   never fabricate comparisons or overwrite valid history.
 * - Validates every `.record()` call against the real mechanical stop of that input
 *   (reuse a recorded stop on replay, never run in select/read).
 */
import { dryRun, type Motion } from '../app/gateMotion';
import { LAST_TICK, SITE, type Inputs } from '../contracts/index';
import { computeEstimate } from '../sim/estimate';
import { EMPTY_READING, type DropReading, type Mark } from './types';

export * from './types';
export { paintWitness } from './paint';

function valid(input: Readonly<Inputs>): boolean {
  return !!input && Number.isFinite(input.portalWidth) && input.portalWidth > 0 &&
    Number.isFinite(input.seed) && Number.isFinite(input.initialFit) &&
    input.initialFit >= 0 && input.initialFit <= 1 &&
    (input.work === 'hire' || input.work === 'accept' || input.work === 'delay') &&
    (input.care === 'inspect' || input.care === 'repair' || input.care === 'neglect') &&
    (input.fabric === 'ordinary' || input.fabric === 'treated');
}

// Keep the identity used by DropTest.configure. Even a small width edit
// starts another experiment. Only finalFit is quantized by the model.
function mechKeyOf(input: Readonly<Inputs>) {
  const ctxKey = input.portalWidth + '/' + input.seed;
  return { ctxKey, key: computeEstimate(input).finalFit + '/' + ctxKey };
}

function stopped(m: Readonly<Motion>): boolean {
  if (!m || typeof m.jammed !== 'boolean' || !Number.isInteger(m.tick) ||
      m.tick <= 0 || m.tick > LAST_TICK || !Number.isFinite(m.gapM) ||
      !Number.isFinite(m.closure) || m.closure < 0 || m.closure > 1 ||
      m.gapM !== SITE.portalHeight * (1 - m.closure)) return false;
  return m.jammed ? m.gapM > 0 : m.gapM === 0;
}

export class DropWitness {
  private ctxKey: string | null = null;
  private selected: string | null = null;
  private latest: Mark | null = null;
  private prior: Mark | null = null;

  select(input: Readonly<Inputs>, clear = false): void {
    if (!valid(input)) return;
    const { ctxKey, key } = mechKeyOf(input);
    if (clear || this.ctxKey !== ctxKey) this.latest = this.prior = null;
    this.ctxKey = ctxKey;
    this.selected = key;
  }

  record(input: Readonly<Inputs>, motion: Readonly<Motion>): boolean {
    if (!stopped(motion) || !valid(input)) return false;
    const { ctxKey, key } = mechKeyOf(input);
    if (this.selected !== null && this.selected !== key) return false;

    // The caller supplies raw Motion, never a formatted measurement.
    // Replaying the same data must not rotate the two marks or run the gate.
    const expected = this.latest?.key === key ? this.latest :
      this.prior?.key === key ? this.prior : dryRun(input).at(-1);
    if (!expected || expected.tick !== motion.tick || expected.jammed !== motion.jammed ||
        expected.gapM !== motion.gapM || expected.closure !== motion.closure) return false;
    if (this.latest?.key === key) return true;

    this.prior = this.ctxKey === ctxKey ? this.latest : null;
    this.ctxKey = ctxKey;
    const { gapM, closure, jammed, tick } = expected;
    this.latest = Object.freeze({ gapM, closure, jammed, tick, key });
    return true;
  }

  read(input: Readonly<Inputs>): DropReading {
    if (!this.latest || !valid(input)) return EMPTY_READING;
    const { ctxKey, key } = mechKeyOf(input);
    if (this.ctxKey !== ctxKey) return EMPTY_READING;
    if (this.latest.key !== key) {
      return Object.freeze({ previous: this.latest, current: null, deltaM: null });
    }
    const previous = this.prior, current = this.latest;
    const deltaM = previous ? previous.gapM - current.gapM : null;
    return Object.freeze({ previous, current, deltaM });
  }
}
