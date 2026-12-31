/**
 * Compact verified outcome lookup for standard NIGHT (period '1873') configurations.
 * Zero simulate() import, zero DOM/localization, strict order-independent validation.
 * Data generated deterministically by the P30 engineering study.
 */
import { NIGHT, SITE, type Damage, type Inputs, type Zone } from '../contracts/index';
import { OUTCOME_TABLE } from './data';

export type PlanOutcome = Readonly<{
  saved: boolean;
  damage: Readonly<Record<Zone, Damage>>;
}>;

const ALLOWED = new Set([
  'work',
  'care',
  'fabric',
  'initialFit',
  'portalWidth',
  'seed',
  'period',
  'store',
  'water',
  'attic',
]);
const REQUIRED = ['work', 'care', 'fabric', 'initialFit', 'portalWidth', 'seed', 'period'] as const;
const DMG: readonly Damage[] = ['intact', 'repairable', 'lost'];
const CACHE: Array<PlanOutcome | undefined> = new Array(54);
const hasOwn = Object.prototype.hasOwnProperty;

function decodeChar(code: number): number {
  if (code >= 48 && code <= 57) return code - 48;
  if (code >= 65 && code <= 90) return code - 55;
  if (code >= 97 && code <= 114) return code - 61;
  return -1;
}

function decodeOutcome(val: number): PlanOutcome {
  let hit = CACHE[val];
  if (!hit) {
    const saved = val >= 27;
    const rem = saved ? val - 27 : val;
    const stage = DMG[Math.floor(rem / 9)]!;
    const hall = DMG[Math.floor((rem % 9) / 3)]!;
    const roof = DMG[rem % 3]!;
    hit = Object.freeze({
      saved,
      damage: Object.freeze({ stage, hall, roof }),
    });
    CACHE[val] = hit;
  }
  return hit;
}

export function lookupOutcome(
  i: Readonly<Inputs>,
): { saved: boolean; damage: Readonly<Record<Zone, Damage>> } | null {
  if (!i || typeof i !== 'object' || Array.isArray(i)) return null;

  const keys = Object.keys(i);
  for (let k = 0; k < keys.length; k++) {
    if (!ALLOWED.has(keys[k]!)) return null;
  }
  for (let k = 0; k < REQUIRED.length; k++) {
    if (!hasOwn.call(i, REQUIRED[k]!)) return null;
  }

  if (
    i.period !== '1873' ||
    i.initialFit !== NIGHT.initialFit ||
    i.portalWidth !== SITE.portalWidth ||
    i.seed !== NIGHT.seed
  ) {
    return null;
  }

  const w = i.work === 'accept' ? 0 : i.work === 'hire' ? 1 : i.work === 'delay' ? 2 : -1;
  const c = i.care === 'neglect' ? 0 : i.care === 'inspect' ? 1 : i.care === 'repair' ? 2 : -1;
  const f = i.fabric === 'ordinary' ? 0 : i.fabric === 'treated' ? 1 : -1;
  if (w < 0 || c < 0 || f < 0) return null;

  if (i.store !== undefined && i.store !== 'depot') return null;
  if (i.water !== undefined && i.water !== 'pump') return null;
  if (i.attic !== undefined && i.attic !== 'partition') return null;

  const eq = (i.store === 'depot' ? 4 : 0) + (i.water === 'pump' ? 2 : 0) + (i.attic === 'partition' ? 1 : 0);
  const idx = ((w * 3 + c) * 2 + f) * 8 + eq;
  const val = decodeChar(OUTCOME_TABLE.charCodeAt(idx));
  return val < 0 ? null : decodeOutcome(val);
}
