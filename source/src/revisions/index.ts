/**
 * THE THIRD KNOCK · P16 Exact Incremental Minimum Revision Search (src/revisions/index.ts).
 * Contract version: le-peletier/1.
 *
 * Given a completed modern (`period: '1873'`) estimate, searches all admissible
 * combinations of the 6 studio decision groups (`work`, `care`, `fabric`, `store`,
 * `water`, `attic`) within the 65-coin budget while keeping `seed`, `initialFit`,
 * and `portalWidth` strictly fixed.
 *
 * Optimality guarantee:
 *   Candidates are sorted strictly by:
 *     1. `changedKeys.length` ascending (fewest modified groups)
 *     2. `estimate.cost` ascending (fewest abstract coins)
 *     3. `estimate.delayDays` ascending (fewest schedule days)
 *     4. Fixed canonical lexical order
 *   The base input is simulated first. Thereafter each `step(limit)` runs at most
 *   `limit` NEW real `simulate()` calls without retaining any `Run` object. The first
 *   candidate yielding `run.saved === true` is mathematically guaranteed optimal, so
 *   search stops early and releases the remaining candidate queue.
 *
 * Pure TypeScript: ZERO DOM, timers, background tasks, Math.random(), or lookup tables.
 * Game mechanic only — NOT fire-safety engineering recommendations.
 */
import type { Care, Fabric, Inputs, Work } from '../contracts/index';
import { computeEstimate, simulate } from '../sim/index';

export const REVISION_KEYS = ['work', 'care', 'fabric', 'store', 'water', 'attic'] as const;
export type RevisionKey = (typeof REVISION_KEYS)[number];
export const REVISION_BUDGET_LIMIT = 65;

export type RevisionStatus = 'pending' | 'saved' | 'found' | 'none' | 'unsupported';
export type RevisionStepReason = 'date' | 'budget' | 'work';

export interface RevisionStep {
  readonly key: RevisionKey;
  readonly command: string;
  readonly cost: number;
  readonly days: number;
  readonly reason: RevisionStepReason;
}

export interface RevisionOptions {
  /** Hold one decision group strictly equal to its value in the original input. */
  readonly lock?: RevisionKey;
  /** Forbid postponing the premiere beyond the original input's `delayDays`. */
  readonly keepDate?: boolean;
  /** Require strictly on-time opening (`estimate.delayDays === 0`). */
  readonly onTime?: boolean;
}

export interface RevisionResult {
  readonly status: RevisionStatus;
  readonly done: boolean;
  readonly reason?: string;
  readonly baseInput: Readonly<Inputs>;
  readonly revisedInput: Readonly<Inputs> | null;
  readonly changedKeys: readonly RevisionKey[];
  /** Shortest affordable one-action causal chain from baseInput to revisedInput. */
  readonly path: readonly RevisionStep[];
  /** One meaningful group to reconsider without revealing the target option/answer. */
  readonly hintKey: RevisionKey | null;
  readonly costBefore: number | null;
  readonly costAfter: number | null;
  readonly daysBefore: number | null;
  readonly daysAfter: number | null;
  readonly totalCandidates: number;
  readonly evaluatedCandidates: number;
  readonly simulationsRun: number;
  readonly skippedByEarlyStop: number;
  readonly options: Readonly<{ lock: RevisionKey | null; keepDate: boolean; onTime: boolean }>;
}

export interface RevisionSearch {
  readonly done: boolean;
  readonly totalCandidates: number;
  readonly evaluatedCandidates: number;
  readonly simulationsRun: number;
  /** Advance by at most `limit` NEW real `simulate()` calls. Returns `true` when finished. */
  step(limit: number): boolean;
  /** Immutable snapshot of the current/final search state. */
  result(): RevisionResult;
  /** Single area hint when `status === 'found'`, without disclosing the answer. */
  hint(): RevisionKey | null;
  /** Safely abort search and release the remaining candidate queue. */
  cancel(): void;
}

const WORK_VALUES: readonly Work[] = Object.freeze(['accept', 'hire', 'delay']);
const CARE_VALUES: readonly Care[] = Object.freeze(['neglect', 'inspect', 'repair']);
const FABRIC_VALUES: readonly Fabric[] = Object.freeze(['ordinary', 'treated']);
const STORE_VALUES: readonly ('depot' | undefined)[] = Object.freeze([undefined, 'depot']);
const WATER_VALUES: readonly ('pump' | undefined)[] = Object.freeze([undefined, 'pump']);
const ATTIC_VALUES: readonly ('partition' | undefined)[] = Object.freeze([undefined, 'partition']);

const HINT_PRIORITY: readonly RevisionKey[] = Object.freeze([
  'fabric',
  'work',
  'care',
  'water',
  'store',
  'attic',
]);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isOneOf<T extends string>(v: unknown, items: readonly T[]): v is T {
  return typeof v === 'string' && items.some((x) => x === v);
}

function freezeInput(
  work: Work,
  care: Care,
  fabric: Fabric,
  initialFit: number,
  portalWidth: number,
  seed: number,
  store: 'depot' | undefined,
  water: 'pump' | undefined,
  attic: 'partition' | undefined,
): Readonly<Inputs> {
  const out: Inputs = {
    period: '1873',
    work,
    care,
    fabric,
    initialFit,
    portalWidth,
    seed,
  };
  if (store !== undefined) out.store = store;
  if (water !== undefined) out.water = water;
  if (attic !== undefined) out.attic = attic;
  return Object.freeze(out);
}

function pickHintKey(changedKeys: readonly RevisionKey[]): RevisionKey | null {
  for (const k of HINT_PRIORITY) {
    if (changedKeys.includes(k)) return k;
  }
  return changedKeys[0] ?? null;
}

interface Candidate {
  readonly input: Readonly<Inputs>;
  readonly changedKeys: readonly RevisionKey[];
  readonly cost: number;
  readonly delayDays: number;
  readonly orderId: number;
}

interface ValidationOk {
  readonly ok: true;
  readonly baseInput: Readonly<Inputs>;
  readonly costBefore: number;
  readonly daysBefore: number;
  readonly lock: RevisionKey | null;
  readonly keepDate: boolean;
  readonly onTime: boolean;
}

interface ValidationErr {
  readonly ok: false;
  readonly reason: string;
  readonly baseInput: Readonly<Inputs>;
  readonly costBefore: number | null;
  readonly daysBefore: number | null;
  readonly lock: RevisionKey | null;
  readonly keepDate: boolean;
  readonly onTime: boolean;
}

function validateInput(
  rawInput: Readonly<Inputs>,
  options: RevisionOptions | undefined,
): ValidationOk | ValidationErr {
  const safeBase = isPlainObject(rawInput)
    ? (Object.freeze({ ...rawInput }) as Readonly<Inputs>)
    : (Object.freeze({}) as Readonly<Inputs>);

  let lock: RevisionKey | null = null;
  let keepDate = false;
  let onTime = false;
  if (options !== undefined) {
    if (!isPlainObject(options)) {
      return { ok: false, reason: 'options must be a plain object', baseInput: safeBase, costBefore: null, daysBefore: null, lock: null, keepDate: false, onTime: false };
    }
    if (options.lock !== undefined) {
      if (!isOneOf(options.lock, REVISION_KEYS)) {
        return { ok: false, reason: `unknown lock key: ${String(options.lock)}`, baseInput: safeBase, costBefore: null, daysBefore: null, lock: null, keepDate: false, onTime: false };
      }
      lock = options.lock;
    }
    if (options.keepDate !== undefined) {
      if (typeof options.keepDate !== 'boolean') {
        return { ok: false, reason: 'options.keepDate must be a boolean', baseInput: safeBase, costBefore: null, daysBefore: null, lock, keepDate: false, onTime: false };
      }
      keepDate = options.keepDate;
    }
    if (options.onTime !== undefined) {
      if (typeof options.onTime !== 'boolean') {
        return { ok: false, reason: 'options.onTime must be a boolean', baseInput: safeBase, costBefore: null, daysBefore: null, lock, keepDate, onTime: false };
      }
      onTime = options.onTime;
    }
  }

  if (!isPlainObject(rawInput)) {
    return { ok: false, reason: 'input must be a plain object', baseInput: safeBase, costBefore: null, daysBefore: null, lock, keepDate, onTime };
  }
  if (rawInput.period !== '1873') {
    return { ok: false, reason: 'only modern period "1873" inputs are supported', baseInput: safeBase, costBefore: null, daysBefore: null, lock, keepDate, onTime };
  }
  if (rawInput.legacyRoof !== undefined) {
    return { ok: false, reason: 'legacyRoof (ttk3) inputs are not supported', baseInput: safeBase, costBefore: null, daysBefore: null, lock, keepDate, onTime };
  }
  if (rawInput.seating !== undefined || rawInput.aisles !== undefined || rawInput.drape !== undefined) {
    return { ok: false, reason: 'legacy room layout (ttk2) inputs are not supported', baseInput: safeBase, costBefore: null, daysBefore: null, lock, keepDate, onTime };
  }

  const { work, care, fabric, store, water, attic, initialFit, portalWidth, seed } = rawInput;
  if (!isOneOf(work, WORK_VALUES)) {
    return { ok: false, reason: `invalid work: ${String(work)}`, baseInput: safeBase, costBefore: null, daysBefore: null, lock, keepDate, onTime };
  }
  if (!isOneOf(care, CARE_VALUES)) {
    return { ok: false, reason: `invalid care: ${String(care)}`, baseInput: safeBase, costBefore: null, daysBefore: null, lock, keepDate, onTime };
  }
  if (!isOneOf(fabric, FABRIC_VALUES)) {
    return { ok: false, reason: `invalid fabric: ${String(fabric)}`, baseInput: safeBase, costBefore: null, daysBefore: null, lock, keepDate, onTime };
  }
  if (store !== undefined && store !== 'depot') {
    return { ok: false, reason: `invalid store: ${String(store)}`, baseInput: safeBase, costBefore: null, daysBefore: null, lock, keepDate, onTime };
  }
  if (water !== undefined && water !== 'pump') {
    return { ok: false, reason: `invalid water: ${String(water)}`, baseInput: safeBase, costBefore: null, daysBefore: null, lock, keepDate, onTime };
  }
  if (attic !== undefined && attic !== 'partition') {
    return { ok: false, reason: `invalid attic: ${String(attic)}`, baseInput: safeBase, costBefore: null, daysBefore: null, lock, keepDate, onTime };
  }
  if (typeof initialFit !== 'number' || !Number.isFinite(initialFit) || initialFit < 0 || initialFit > 1) {
    return { ok: false, reason: `invalid initialFit: ${String(initialFit)}`, baseInput: safeBase, costBefore: null, daysBefore: null, lock, keepDate, onTime };
  }
  if (typeof portalWidth !== 'number' || !Number.isFinite(portalWidth) || portalWidth < 4 || portalWidth > 24) {
    return { ok: false, reason: `invalid portalWidth: ${String(portalWidth)}`, baseInput: safeBase, costBefore: null, daysBefore: null, lock, keepDate, onTime };
  }
  if (typeof seed !== 'number' || !Number.isFinite(seed) || !Number.isInteger(seed) || seed < 0 || seed > 4294967295) {
    return { ok: false, reason: `invalid seed: ${String(seed)}`, baseInput: safeBase, costBefore: null, daysBefore: null, lock, keepDate, onTime };
  }

  const baseInput = freezeInput(work, care, fabric, initialFit, portalWidth, seed, store, water, attic);
  const est = computeEstimate(baseInput);
  if (est.cost > REVISION_BUDGET_LIMIT) {
    return {
      ok: false,
      reason: `base estimate exceeds budget limit (${est.cost} > ${REVISION_BUDGET_LIMIT})`,
      baseInput,
      costBefore: est.cost,
      daysBefore: est.delayDays,
      lock,
      keepDate,
      onTime,
    };
  }

  return {
    ok: true,
    baseInput,
    costBefore: est.cost,
    daysBefore: est.delayDays,
    lock,
    keepDate,
    onTime,
  };
}

function buildCandidates(v: ValidationOk): Candidate[] {
  const b = v.baseInput;
  const works = v.lock === 'work' ? [b.work] : WORK_VALUES;
  const cares = v.lock === 'care' ? [b.care] : CARE_VALUES;
  const fabrics = v.lock === 'fabric' ? [b.fabric] : FABRIC_VALUES;
  const stores = v.lock === 'store' ? [b.store] : STORE_VALUES;
  const waters = v.lock === 'water' ? [b.water] : WATER_VALUES;
  const attics = v.lock === 'attic' ? [b.attic] : ATTIC_VALUES;

  const list: Candidate[] = [];
  let orderId = 0;
  for (const work of works) {
    for (const care of cares) {
      for (const fabric of fabrics) {
        for (const store of stores) {
          for (const water of waters) {
            for (const attic of attics) {
              const id = orderId++;
              const changed: RevisionKey[] = [];
              if (work !== b.work) changed.push('work');
              if (care !== b.care) changed.push('care');
              if (fabric !== b.fabric) changed.push('fabric');
              if (store !== b.store) changed.push('store');
              if (water !== b.water) changed.push('water');
              if (attic !== b.attic) changed.push('attic');
              if (changed.length === 0) continue;

              const candInput = freezeInput(
                work,
                care,
                fabric,
                b.initialFit,
                b.portalWidth,
                b.seed,
                store,
                water,
                attic,
              );
              const est = computeEstimate(candInput);
              if (est.cost > REVISION_BUDGET_LIMIT) continue;
              if (v.keepDate && est.delayDays > v.daysBefore) continue;
              if (v.onTime && est.delayDays !== 0) continue;

              list.push({
                input: candInput,
                changedKeys: Object.freeze(changed),
                cost: est.cost,
                delayDays: est.delayDays,
                orderId: id,
              });
            }
          }
        }
      }
    }
  }

  list.sort((a, c) => {
    if (a.changedKeys.length !== c.changedKeys.length) return a.changedKeys.length - c.changedKeys.length;
    if (a.cost !== c.cost) return a.cost - c.cost;
    if (a.delayDays !== c.delayDays) return a.delayDays - c.delayDays;
    return a.orderId - c.orderId;
  });
  return list;
}

const EMPTY_KEYS: readonly RevisionKey[] = Object.freeze([]);
const EMPTY_PATH: readonly RevisionStep[] = Object.freeze([]);

function commandFor(key: RevisionKey, target: Readonly<Inputs>): string {
  switch (key) {
    case 'store':
      return `store:${target.store ?? 'keep'}`;
    case 'water':
      return `water:${target.water ?? 'keep'}`;
    case 'attic':
      return `attic:${target.attic ?? 'keep'}`;
    case 'work':
      return `work:${target.work}`;
    case 'care':
      return `care:${target.care}`;
    case 'fabric':
      return `fabric:${target.fabric}`;
  }
}

function buildStateFromMask(
  base: Readonly<Inputs>,
  target: Readonly<Inputs>,
  changedKeys: readonly RevisionKey[],
  mask: number,
): Readonly<Inputs> {
  let work = base.work;
  let care = base.care;
  let fabric = base.fabric;
  let store = base.store;
  let water = base.water;
  let attic = base.attic;

  for (let i = 0; i < changedKeys.length; i++) {
    if ((mask & (1 << i)) === 0) continue;
    const key = changedKeys[i]!;
    if (key === 'work') work = target.work;
    else if (key === 'care') care = target.care;
    else if (key === 'fabric') fabric = target.fabric;
    else if (key === 'store') store = target.store;
    else if (key === 'water') water = target.water;
    else if (key === 'attic') attic = target.attic;
  }

  return freezeInput(
    work,
    care,
    fabric,
    base.initialFit,
    base.portalWidth,
    base.seed,
    store,
    water,
    attic,
  );
}

/**
 * Pure subset search over the 2^k subsets of `changedKeys` (k <= 6, zero simulate() calls).
 * Finds a shortest direct one-action chain where every intermediate state satisfies
 * `cost <= REVISION_BUDGET_LIMIT` and `delayDays <= Math.max(daysBefore, daysAfter)`.
 */
function buildRevisionPath(
  base: Readonly<Inputs>,
  target: Readonly<Inputs>,
  changedKeys: readonly RevisionKey[],
  daysBefore: number,
  daysAfter: number,
): readonly RevisionStep[] | null {
  const k = changedKeys.length;
  if (k === 0) return EMPTY_PATH;

  const size = 1 << k;
  const full = size - 1;
  const maxDays = Math.max(daysBefore, daysAfter);
  const costOf = new Int32Array(size);
  const daysOf = new Int32Array(size);
  const admissible = new Uint8Array(size);

  for (let mask = 0; mask < size; mask++) {
    const state = buildStateFromMask(base, target, changedKeys, mask);
    const est = computeEstimate(state);
    costOf[mask] = est.cost;
    daysOf[mask] = est.delayDays;
    if (est.cost <= REVISION_BUDGET_LIMIT && est.delayDays <= maxDays) {
      admissible[mask] = 1;
    }
  }

  const canReach = new Uint8Array(size);
  canReach[full] = admissible[full]!;
  for (let mask = full - 1; mask >= 0; mask--) {
    if (!admissible[mask]) continue;
    for (let i = 0; i < k; i++) {
      if ((mask & (1 << i)) !== 0) continue;
      if (canReach[mask | (1 << i)]) {
        canReach[mask] = 1;
        break;
      }
    }
  }
  if (!canReach[0]) return null;

  const steps: RevisionStep[] = [];
  let mask = 0;
  while (mask !== full) {
    const curCost = costOf[mask]!;
    const curDays = daysOf[mask]!;
    let remainingPositive = 0;
    for (let j = 0; j < k; j++) {
      if ((mask & (1 << j)) !== 0) continue;
      const delta = costOf[mask | (1 << j)]! - curCost;
      if (delta > 0) remainingPositive += delta;
    }
    const budgetTight = curCost + remainingPositive > REVISION_BUDGET_LIMIT;

    const options: {
      readonly bit: number;
      readonly key: RevisionKey;
      readonly nCost: number;
      readonly nDays: number;
      readonly reason: RevisionStepReason;
      readonly tier: number;
      readonly prio: number;
    }[] = [];

    for (let i = 0; i < k; i++) {
      if ((mask & (1 << i)) !== 0) continue;
      const nextMask = mask | (1 << i);
      if (!canReach[nextMask]) continue;
      const key = changedKeys[i]!;
      const nCost = costOf[nextMask]!;
      const nDays = daysOf[nextMask]!;
      let reason: RevisionStepReason;
      let tier: number;
      if (nDays < curDays) {
        reason = 'date';
        tier = 0;
      } else if (nCost < curCost) {
        reason = 'budget';
        tier = budgetTight ? 1 : 3;
      } else {
        reason = 'work';
        tier = 2;
      }
      options.push({
        bit: i,
        key,
        nCost,
        nDays,
        reason,
        tier,
        prio: HINT_PRIORITY.indexOf(key),
      });
    }

    options.sort((a, b) => {
      if (a.tier !== b.tier) return a.tier - b.tier;
      if (a.tier === 0) {
        if (a.nDays !== b.nDays) return a.nDays - b.nDays;
        if (a.nCost !== b.nCost) return a.nCost - b.nCost;
        return a.prio - b.prio;
      }
      if (a.tier === 1 || a.tier === 3) {
        if (a.nCost !== b.nCost) return a.nCost - b.nCost;
        return a.prio - b.prio;
      }
      return a.prio - b.prio;
    });

    const chosen = options[0]!;
    steps.push(
      Object.freeze({
        key: chosen.key,
        command: commandFor(chosen.key, target),
        cost: chosen.nCost,
        days: chosen.nDays,
        reason: chosen.reason,
      }),
    );
    mask |= 1 << chosen.bit;
  }

  return Object.freeze(steps);
}

export function createRevisionSearch(
  input: Readonly<Inputs>,
  options?: RevisionOptions,
): RevisionSearch {
  const v = validateInput(input, options);
  const frozenOpts = Object.freeze({ lock: v.lock, keepDate: v.keepDate, onTime: v.onTime });

  if (!v.ok) {
    const finalRes: RevisionResult = Object.freeze({
      status: 'unsupported',
      done: true,
      reason: v.reason,
      baseInput: v.baseInput,
      revisedInput: null,
      changedKeys: EMPTY_KEYS,
      path: EMPTY_PATH,
      hintKey: null,
      costBefore: v.costBefore,
      costAfter: null,
      daysBefore: v.daysBefore,
      daysAfter: null,
      totalCandidates: 0,
      evaluatedCandidates: 0,
      simulationsRun: 0,
      skippedByEarlyStop: 0,
      options: frozenOpts,
    });
    return {
      get done() {
        return true;
      },
      get totalCandidates() {
        return 0;
      },
      get evaluatedCandidates() {
        return 0;
      },
      get simulationsRun() {
        return 0;
      },
      step(limit: number): boolean {
        if (!Number.isInteger(limit) || !Number.isFinite(limit) || limit < 0) {
          throw new RangeError(`step(limit) requires a non-negative integer, got ${String(limit)}`);
        }
        return true;
      },
      result: () => finalRes,
      hint: () => null,
      cancel: () => {},
    };
  }

  let queue: Candidate[] = buildCandidates(v);
  const totalCandidates = queue.length;
  let baseChecked = false;
  let cursor = 0;
  let evaluatedCandidates = 0;
  let simulationsRun = 0;
  let skippedByEarlyStop = 0;
  let done = false;
  let status: RevisionStatus = 'pending';
  let reason: string | undefined;
  let revisedInput: Readonly<Inputs> | null = null;
  let changedKeys: readonly RevisionKey[] = EMPTY_KEYS;
  let path: readonly RevisionStep[] = EMPTY_PATH;
  let hintKey: RevisionKey | null = null;
  let costAfter: number | null = null;
  let daysAfter: number | null = null;
  let cachedSnapshot: RevisionResult | null = null;

  function releaseQueue(): void {
    queue.length = 0;
    queue = [];
  }

  function snapshot(): RevisionResult {
    if (done && cachedSnapshot) return cachedSnapshot;
    const res: RevisionResult = Object.freeze({
      status,
      done,
      ...(reason !== undefined ? { reason } : {}),
      baseInput: v.baseInput,
      revisedInput,
      changedKeys,
      path,
      hintKey,
      costBefore: v.costBefore,
      costAfter,
      daysBefore: v.daysBefore,
      daysAfter,
      totalCandidates,
      evaluatedCandidates,
      simulationsRun,
      skippedByEarlyStop,
      options: frozenOpts,
    });
    if (done) cachedSnapshot = res;
    return res;
  }

  return {
    get done() {
      return done;
    },
    get totalCandidates() {
      return totalCandidates;
    },
    get evaluatedCandidates() {
      return evaluatedCandidates;
    },
    get simulationsRun() {
      return simulationsRun;
    },
    step(limit: number): boolean {
      if (!Number.isInteger(limit) || !Number.isFinite(limit) || limit < 0) {
        throw new RangeError(`step(limit) requires a non-negative integer, got ${String(limit)}`);
      }
      if (done || limit === 0) return done;

      let ran = 0;
      if (!baseChecked && ran < limit) {
        const baseRun = simulate(v.baseInput);
        simulationsRun++;
        ran++;
        baseChecked = true;
        if (baseRun.saved && (!v.onTime || v.daysBefore === 0)) {
          status = 'saved';
          done = true;
          skippedByEarlyStop = queue.length;
          revisedInput = v.baseInput;
          changedKeys = EMPTY_KEYS;
          path = EMPTY_PATH;
          hintKey = null;
          costAfter = v.costBefore;
          daysAfter = v.daysBefore;
          releaseQueue();
          return true;
        }
      }

      while (!done && cursor < queue.length && ran < limit) {
        const cand = queue[cursor++]!;
        evaluatedCandidates++;
        const run = simulate(cand.input);
        simulationsRun++;
        ran++;
        if (run.saved) {
          const builtPath = buildRevisionPath(
            v.baseInput,
            cand.input,
            cand.changedKeys,
            v.daysBefore,
            cand.delayDays,
          );
          if (builtPath === null) continue;
          status = 'found';
          done = true;
          skippedByEarlyStop = queue.length - cursor;
          revisedInput = cand.input;
          changedKeys = cand.changedKeys;
          path = builtPath;
          hintKey = pickHintKey(cand.changedKeys);
          costAfter = cand.cost;
          daysAfter = cand.delayDays;
          releaseQueue();
          return true;
        }
      }

      if (!done && baseChecked && cursor >= queue.length) {
        status = 'none';
        done = true;
        skippedByEarlyStop = 0;
        reason = 'no admissible revision within constraints saves all zones';
        releaseQueue();
        return true;
      }

      return done;
    },
    result: snapshot,
    hint: () => (status === 'found' ? hintKey : null),
    cancel(): void {
      if (done) return;
      status = 'none';
      done = true;
      reason = 'cancelled';
      skippedByEarlyStop = queue.length - cursor;
      releaseQueue();
    },
  };
}
