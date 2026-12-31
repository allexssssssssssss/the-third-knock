import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASELINE, LAST_TICK } from '../../src/contracts/index';
import { computeEstimate, simulate } from '../../src/sim/index';
import {
  RECEIPT_BUDGET_LIMIT,
  RECEIPT_MAX_LEN,
  RECEIPT_VERSION,
  decodeReceipt,
  encodeReceipt,
  type Receipt,
  type ReceiptAngle,
  type ReceiptGuess,
} from '../../src/engineering/index';

test('exhaustive legal round-trip across affordable combinations, fits, widths, boundaries and enums', () => {
  const works = ['accept', 'hire', 'delay'] as const;
  const cares = ['neglect', 'inspect', 'repair'] as const;
  const fabrics = ['ordinary', 'treated'] as const;
  const fits = [0.5, 2 / 3, 1];
  const widths = [12, 12.6, 13.2];
  const guesses: readonly ReceiptGuess[] = ['mark-first', 'smoke-first'];
  const angles: readonly ReceiptAngle[] = ['house', 'guide', 'box', 'stage', 'bird'];

  let count = 0;
  for (const work of works) {
    for (const care of cares) {
      for (const fabric of fabrics) {
        const input = { ...BASELINE, work, care, fabric, initialFit: fits[count % 3]!, portalWidth: widths[count % 3]!, seed: count === 0 ? 0 : 4294967295 };
        if (computeEstimate(input).cost > RECEIPT_BUDGET_LIMIT) {
          assert.throws(() => encodeReceipt({ input, tick: 100, guess: 'mark-first', split: 0.5, angle: 'house' }), RangeError);
          continue;
        }
        const rec: Receipt = {
          input,
          tick: count % 2 === 0 ? 0 : LAST_TICK,
          guess: guesses[count % 2]!,
          split: count % 2 === 0 ? 0.025 : 0.975,
          angle: angles[count % angles.length]!,
        };
        const enc = encodeReceipt(rec);
        assert.ok(enc.startsWith(`${RECEIPT_VERSION}-`));
        assert.ok(enc.length <= RECEIPT_MAX_LEN);
        assert.match(enc, /^[A-Za-z0-9._-]+$/);

        const dec = decodeReceipt(enc);
        assert.ok(dec !== null, `failed to decode ${enc}`);
        assert.deepEqual(dec, rec);

        // Verify derived simulation equality
        const rOrig = simulate(rec.input);
        const rDec = simulate(dec.input);
        assert.deepEqual(rDec.events, rOrig.events);
        assert.equal(rDec.saved, rOrig.saved);
        assert.equal(rDec.markTick, rOrig.markTick);
        assert.equal(rDec.smokeTick, rOrig.smokeTick);
        assert.deepEqual(rDec.at(dec.tick), rOrig.at(rec.tick));
        count++;
      }
    }
  }
  assert.ok(count >= 12);
});

test('decodeReceipt strictly rejects wrong version, over-budget, non-finite, non-canonical and malformed inputs', () => {
  const bad = [
    '',
    'ttk2-aio-2_3-12.6-1873-600-m-500-house', // wrong version
    'ttk1-hrt-2_3-12.6-1873-600-m-500-house', // over budget (80 > 65)
    'ttk1-aio-0.75-12.6-1873-600-m-500-house', // illegal fit
    'ttk1-aio-2_3-14.0-1873-600-m-500-house', // illegal width
    'ttk1-aio-2_3-12.6-4294967296-600-m-500-house', // seed overflow
    'ttk1-aio-2_3-12.6-01873-600-m-500-house', // leading zero non-canonical
    'ttk1-aio-2_3-12.6-1873-1801-m-500-house', // tick overflow
    'ttk1-aio-2_3-12.6-1873-600-x-500-house', // illegal guess
    'ttk1-aio-2_3-12.6-1873-600-m-24-house', // split below 0.025
    'ttk1-aio-2_3-12.6-1873-600-m-976-house', // split above 0.975
    'ttk1-aio-2_3-12.6-1873-600-m-500-roof', // illegal angle
    'ttk1-aio-2_3-12.6-1873-600-m-500-house-extra', // extra field
    'ttk1-aio-2_3-12.6-1873-600-m-500-house?x=1', // illegal char
    'ttk1-aio-2_3-12.6-NaN-600-m-500-house',
    'ttk1-' + 'a'.repeat(130), // exceeds RECEIPT_MAX_LEN
  ];
  for (const s of bad) {
    assert.equal(decodeReceipt(s), null, `should reject: ${s}`);
  }

  // encodeReceipt also rejects non-finite / illegal values
  assert.throws(() => encodeReceipt({ input: { ...BASELINE, seed: -1 }, tick: 0, guess: 'mark-first', split: 0.5, angle: 'house' }), RangeError);
  assert.throws(() => encodeReceipt({ input: { ...BASELINE, initialFit: Number.NaN }, tick: 0, guess: 'mark-first', split: 0.5, angle: 'house' }), RangeError);
  assert.throws(() => encodeReceipt({ input: { ...BASELINE }, tick: 1.5, guess: 'mark-first', split: 0.5, angle: 'house' }), RangeError);
  assert.throws(() => encodeReceipt({ input: { ...BASELINE }, tick: 0, guess: 'mark-first', split: 0.01, angle: 'house' }), RangeError);
});

test('P6 regression: strict prototype-key rejection, 1-char forecast token, type guards, and exact dimensions', () => {
  const protoKeys = ['toString', 'constructor', 'valueOf', 'hasOwnProperty', '__proto__'];

  // Reject inherited Object.prototype keys in decodeReceipt
  for (const key of protoKeys) {
    assert.equal(decodeReceipt(`ttk1-aio-2_3-12.6-1873-600-${key}-500-house`), null, `guess proto key: ${key}`);
    assert.equal(decodeReceipt(`ttk1-aio-2_3-12.6-1873-600-m-500-${key}`), null, `angle proto key: ${key}`);
    assert.equal(decodeReceipt(`ttk1-${key}-2_3-12.6-1873-600-m-500-house`), null, `wcf proto key: ${key}`);
  }

  // Reject multi-character / empty forecast tokens
  for (const badGuess of ['', 'mm', 'ms', 'sm', 'M', 'S', 'mark-first', 'smoke-first', 'constructor', 'toString']) {
    assert.equal(decodeReceipt(`ttk1-aio-2_3-12.6-1873-600-${badGuess}-500-house`), null, `bad guess token: ${badGuess}`);
  }

  // Reject non-string values passed to decodeReceipt (undefined, null, arrays, numbers, objects)
  const validStr = encodeReceipt({ input: { ...BASELINE }, tick: 600, guess: 'mark-first', split: 0.5, angle: 'house' });
  for (const badVal of [undefined, null, 123, {}, [validStr], [validStr, 'extra']]) {
    assert.equal(decodeReceipt(badVal as unknown as string), null);
  }

  // Reject inherited prototype names, undefined, and single-element arrays in encodeReceipt
  const baseRec: Receipt = { input: { ...BASELINE }, tick: 600, guess: 'mark-first', split: 0.5, angle: 'house' };
  for (const badEnum of [...protoKeys, undefined, null, 0, ['accept'], ['inspect'], ['ordinary'], ['mark-first'], ['house']]) {
    assert.throws(() => encodeReceipt({ ...baseRec, input: { ...BASELINE, work: badEnum as unknown as Receipt['input']['work'] } }), RangeError);
    assert.throws(() => encodeReceipt({ ...baseRec, input: { ...BASELINE, care: badEnum as unknown as Receipt['input']['care'] } }), RangeError);
    assert.throws(() => encodeReceipt({ ...baseRec, input: { ...BASELINE, fabric: badEnum as unknown as Receipt['input']['fabric'] } }), RangeError);
    assert.throws(() => encodeReceipt({ ...baseRec, guess: badEnum as unknown as ReceiptGuess }), RangeError);
    assert.throws(() => encodeReceipt({ ...baseRec, angle: badEnum as unknown as ReceiptAngle }), RangeError);
  }
  assert.throws(() => encodeReceipt([baseRec] as unknown as Receipt), RangeError);
  assert.throws(() => encodeReceipt({ ...baseRec, input: [BASELINE] as unknown as Receipt['input'] }), RangeError);

  // Reject dimensions that merely round to legal constants (no silent mutation on round-trip)
  const nearFits = [0.5 + 1e-7, 0.5 - 1e-7, 0.6666667, 0.6666666, 2 / 3 + 1e-7, 1 - 1e-7, 1 + 1e-7];
  for (const f of nearFits) {
    assert.throws(() => encodeReceipt({ ...baseRec, input: { ...BASELINE, initialFit: f } }), RangeError, `near fit: ${f}`);
  }
  const nearWidths = [12 + 1e-7, 12 - 1e-7, 12.6 + 1e-7, 12.6 - 1e-7, 13.2 + 1e-7, 13.2 - 1e-7];
  for (const w of nearWidths) {
    assert.throws(() => encodeReceipt({ ...baseRec, input: { ...BASELINE, portalWidth: w } }), RangeError, `near width: ${w}`);
  }

  // Exact legal dimensions round-trip bit-identically
  for (const fit of [0.5, 2 / 3, 1]) {
    for (const width of [12, 12.6, 13.2]) {
      const rec: Receipt = { ...baseRec, input: { ...BASELINE, initialFit: fit, portalWidth: width } };
      const dec = decodeReceipt(encodeReceipt(rec));
      assert.ok(dec !== null);
      assert.equal(dec.input.initialFit, fit);
      assert.equal(dec.input.portalWidth, width);
    }
  }

  // Documented split precision (1/1000 in [0.025, 0.975])
  for (const [s, expected] of [[0.025, 0.025], [0.123, 0.123], [0.5, 0.5], [0.5004, 0.5], [0.975, 0.975]] as const) {
    const dec = decodeReceipt(encodeReceipt({ ...baseRec, split: s }));
    assert.ok(dec !== null);
    assert.equal(dec.split, expected);
  }
  assert.throws(() => encodeReceipt({ ...baseRec, split: 0.025 - 1e-7 }), RangeError);
  assert.throws(() => encodeReceipt({ ...baseRec, split: 0.975 + 1e-7 }), RangeError);
});
