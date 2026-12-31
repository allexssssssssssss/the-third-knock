/**
 * THE THIRD KNOCK · P5 Compact Versioned Experiment Receipt (src/engineering/receipt.ts).
 *
 * Pure browser-safe ASCII serializer/parser (<= 120 chars, [A-Za-z0-9._-] only).
 * Zero dependencies, zero storage, zero network, zero verdicts/unlocks/PII/paths.
 * Decoded inputs must always be executed via the real simulate().
 *
 * Grammar:
 *   ttk1-<w><c><f>-<fit>-<width>-<seed>-<tick>-<g>-<splitMillis>-<angle>
 */
import { LAST_TICK, type Care, type Fabric, type Inputs, type Work } from '../contracts/index';
import { computeEstimate } from '../sim/index';

import {validView,type Viewpoint} from '../contracts/views';
import {nightCode,parseEquipment} from '../contracts/night';
import {roomCode,readRoomCode} from '../contracts/room';
export const RECEIPT_VERSION = 'ttk1' as const;
// The two night formats use the same three equipment bits. The prefix
// selects the roof model for both halves of the entire replay.
export const LEGACY_NIGHT_VERSION = 'ttk3' as const;
export const NIGHT_VERSION = 'ttk4' as const;
export const ROOM_VERSION = 'ttk2' as const;
export const RECEIPT_MAX_LEN = 120;
export const RECEIPT_BUDGET_LIMIT = 65;

export type ReceiptGuess = 'mark-first' | 'smoke-first';
export type ReceiptAngle=Viewpoint;

export interface Receipt {
  readonly input: Inputs;
  readonly tick: number;
  readonly guess: ReceiptGuess;
  readonly split: number;
  readonly angle: ReceiptAngle;
}

const WORK_ENC = new Map<string, string>([
  ['accept', 'a'],
  ['hire', 'h'],
  ['delay', 'd'],
]);
const WORK_DEC = new Map<string, Work>([
  ['a', 'accept'],
  ['h', 'hire'],
  ['d', 'delay'],
]);

const CARE_ENC = new Map<string, string>([
  ['neglect', 'n'],
  ['inspect', 'i'],
  ['repair', 'r'],
]);
const CARE_DEC = new Map<string, Care>([
  ['n', 'neglect'],
  ['i', 'inspect'],
  ['r', 'repair'],
]);

const FAB_ENC = new Map<string, string>([
  ['ordinary', 'o'],
  ['treated', 't'],
]);
const FAB_DEC = new Map<string, Fabric>([
  ['o', 'ordinary'],
  ['t', 'treated'],
]);

const GUESS_ENC = new Map<string, string>([
  ['mark-first', 'm'],
  ['smoke-first', 's'],
]);
const GUESS_DEC = new Map<string, ReceiptGuess>([
  ['m', 'mark-first'],
  ['s', 'smoke-first'],
]);


const ALLOWED_WIDTHS = new Map<string, number>([
  ['12', 12.0],
  ['12.6', 12.6],
  ['13.2', 13.2],
]);
const ALLOWED_CHARS_RE = /^[A-Za-z0-9._-]+$/;
const CANON_UINT_RE = /^(?:0|[1-9][0-9]*)$/;

function encodeFit(fit: number): string {
  if (typeof fit !== 'number' || !Number.isFinite(fit)) {
    throw new RangeError('initialFit must be finite');
  }
  if (fit === 0.5) return '1_2';
  if (fit === 2 / 3) return '2_3';
  if (fit === 1) return '1';
  throw new RangeError(`illegal initialFit: ${fit}`);
}

function decodeFit(tok: string): number | null {
  if (tok === '1_2') return 0.5;
  if (tok === '2_3') return 2 / 3;
  if (tok === '1') return 1;
  return null;
}

function encodeWidth(width: number): string {
  if (typeof width !== 'number' || !Number.isFinite(width)) {
    throw new RangeError('portalWidth must be finite');
  }
  if (width === 12) return '12';
  if (width === 12.6) return '12.6';
  if (width === 13.2) return '13.2';
  throw new RangeError(`illegal portalWidth: ${width}`);
}

function isUintInRange(n: number, min: number, max: number): boolean {
  return typeof n === 'number' && Number.isInteger(n) && Number.isFinite(n) && n >= min && n <= max;
}

function isPlainRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Encode a strictly validated game-legal Receipt into a compact versioned ASCII string.
 * Throws RangeError on any invalid, out-of-range, non-finite, or over-budget value.
 */
export function encodeReceipt(r: Receipt): string {
  if (!isPlainRecord(r) || !isPlainRecord(r.input)) {
    throw new RangeError('receipt input required');
  }
  const { input, tick, guess, split, angle } = r;

  if (typeof input.work !== 'string' || typeof input.care !== 'string' || typeof input.fabric !== 'string') {
    throw new RangeError('illegal work/care/fabric type');
  }
  const wTok = WORK_ENC.get(input.work);
  const cTok = CARE_ENC.get(input.care);
  const fTok = FAB_ENC.get(input.fabric);
  if (wTok === undefined || cTok === undefined || fTok === undefined) {
    throw new RangeError('illegal work/care/fabric');
  }

  const fitTok = encodeFit(input.initialFit);
  const widthTok = encodeWidth(input.portalWidth);

  if (!isUintInRange(input.seed, 0, 4294967295)) {
    throw new RangeError(`illegal seed: ${input.seed}`);
  }
  if (!isUintInRange(tick, 0, LAST_TICK)) {
    throw new RangeError(`illegal tick: ${tick}`);
  }

  if (typeof guess !== 'string') {
    throw new RangeError(`illegal guess type: ${typeof guess}`);
  }
  const gTok = GUESS_ENC.get(guess);
  if (gTok === undefined) {
    throw new RangeError(`illegal guess: ${guess}`);
  }

  if (typeof split !== 'number' || !Number.isFinite(split) || split < 0.025 || split > 0.975) {
    throw new RangeError(`illegal split: ${String(split)}`);
  }
  const splitMillis = Math.round(split * 1000);
  if (!isUintInRange(splitMillis, 25, 975)) {
    throw new RangeError(`illegal splitMillis: ${splitMillis}`);
  }

  if (typeof angle !== 'string' || !validView(angle,!!input.period)) {
    throw new RangeError(`illegal angle: ${String(angle)}`);
  }

  // Enforce game budget (<= 65 coins)
  const est = computeEstimate(input);
  if (est.cost > RECEIPT_BUDGET_LIMIT) {
    throw new RangeError(`receipt exceeds budget: ${est.cost} > ${RECEIPT_BUDGET_LIMIT}`);
  }

  const room=roomCode(input),night=nightCode(input);
  if(night&&room)throw new RangeError('Cannot mix receipt generations');
  if(input.legacyRoof!==undefined && (input.legacyRoof!==true || !night)){
    throw new RangeError('The legacy roof belongs only to a ttk3 night trial');
  }
  const version = night ? (input.legacyRoof ? LEGACY_NIGHT_VERSION : NIGHT_VERSION)
    : room ? ROOM_VERSION : RECEIPT_VERSION;
  const out = `${version}-${wTok}${cTok}${fTok}${night||room}-${fitTok}-${widthTok}-${input.seed}-${tick}-${gTok}-${splitMillis}-${angle}`;
  if (out.length > RECEIPT_MAX_LEN || !ALLOWED_CHARS_RE.test(out)) {
    throw new RangeError('encoded receipt violated grammar bounds');
  }
  return out;
}

/**
 * Strictly parse and validate a versioned ASCII receipt string.
 * Returns null for any malformed, wrong-version, oversized, non-canonical, or over-budget input.
 */
export function decodeReceipt(text: string): Receipt | null {
  if (typeof text !== 'string' || text.length === 0 || text.length > RECEIPT_MAX_LEN) {
    return null;
  }
  if (!ALLOWED_CHARS_RE.test(text)) {
    return null;
  }

  const parts = text.split('-');
  if (parts.length !== 9) return null;

  const [ver, wcf, fitTok, widthTok, seedTok, tickTok, gTok, splitTok, angleTok] = parts;
  const night = ver === NIGHT_VERSION || ver === LEGACY_NIGHT_VERSION;
  if (ver !== RECEIPT_VERSION && ver !== ROOM_VERSION && !night) return null;
  if (typeof wcf !== 'string' || wcf.length !== (ver===RECEIPT_VERSION?3:6)) return null;
  const room=night?parseEquipment(wcf.slice(3)):ver===ROOM_VERSION?readRoomCode(wcf.slice(3)):{};
  if(!room)return null;

  const work = WORK_DEC.get(wcf[0]!);
  const care = CARE_DEC.get(wcf[1]!);
  const fabric = FAB_DEC.get(wcf[2]!);
  if (work === undefined || care === undefined || fabric === undefined) return null;

  if (typeof fitTok !== 'string') return null;
  const initialFit = decodeFit(fitTok);
  if (initialFit === null) return null;

  if (typeof widthTok !== 'string') return null;
  const portalWidth = ALLOWED_WIDTHS.get(widthTok);
  if (portalWidth === undefined) return null;

  if (typeof seedTok !== 'string' || !CANON_UINT_RE.test(seedTok)) return null;
  const seed = Number(seedTok);
  if (!isUintInRange(seed, 0, 4294967295)) return null;

  if (typeof tickTok !== 'string' || !CANON_UINT_RE.test(tickTok)) return null;
  const tick = Number(tickTok);
  if (!isUintInRange(tick, 0, LAST_TICK)) return null;

  // Validate exact one-character forecast token before lookup.
  if (typeof gTok !== 'string' || gTok.length !== 1 || (gTok !== 'm' && gTok !== 's')) {
    return null;
  }
  const guess = GUESS_DEC.get(gTok);
  if (guess === undefined) return null;

  if (typeof splitTok !== 'string' || !CANON_UINT_RE.test(splitTok)) return null;
  const splitMillis = Number(splitTok);
  if (!isUintInRange(splitMillis, 25, 975)) return null;
  const split = splitMillis / 1000;

  if (typeof angleTok !== 'string' || !validView(angleTok,night)) return null;
  const angle = angleTok as ReceiptAngle;

  const input: Inputs = Object.freeze({
    ...room,
    ...(ver === LEGACY_NIGHT_VERSION ? {legacyRoof:true as const} : {}),
    work,
    care,
    fabric,
    initialFit,
    portalWidth,
    seed,
  });

  if (computeEstimate(input).cost > RECEIPT_BUDGET_LIMIT) {
    return null;
  }

  return Object.freeze({
    input,
    tick,
    guess,
    split,
    angle,
  });
}
