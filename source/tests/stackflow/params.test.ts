import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAST_TICK, NIGHT } from '../../src/contracts/index';
import { openStageFire, simulate } from '../../src/sim/index';
import {
  DEFAULT_STACK_PARAMS,
  sampleStack,
  simulateStackSource,
  stackAt,
  stackDiagnostics,
  stackLevels,
  type StackParams,
} from '../../src/stackflow/index';

const unitSource = () => ({
  vestibuleSmoke: 1,
  vestibuleHeat: 1,
  foyerSmoke: 1,
  foyerHeat: 1,
});

const zeroSource = () => ({
  vestibuleSmoke: 0,
  vestibuleHeat: 0,
  foyerSmoke: 0,
  foyerHeat: 0,
});

test('P12 regression: class/prototype getters and non-enumerable own properties are respected', () => {
  const baseline = simulateStackSource(unitSource, { portalLower: 0.12 }, 8);
  const defaults = simulateStackSource(unitSource, {}, 8);

  class ClassParams {
    get portalLower(): number {
      return 0.12;
    }
  }
  const fromClass = simulateStackSource(unitSource, new ClassParams() as Partial<StackParams>, 8);

  const fromProto = simulateStackSource(
    unitSource,
    Object.create({ portalLower: 0.12 }) as Partial<StackParams>,
    8,
  );

  const nullProto = Object.create(null) as Record<string, unknown>;
  nullProto.portalLower = 0.12;
  const fromNullProto = simulateStackSource(unitSource, nullProto as Partial<StackParams>, 8);

  const nonEnum = Object.defineProperty({}, 'portalLower', {
    value: 0.12,
    enumerable: false,
  }) as Partial<StackParams>;
  const fromNonEnum = simulateStackSource(unitSource, nonEnum, 8);

  const expected = baseline.balanceAt(1).inflow[0]!;
  assert.notEqual(expected, defaults.balanceAt(1).inflow[0]!);
  assert.equal(fromClass.balanceAt(1).inflow[0], expected);
  assert.equal(fromProto.balanceAt(1).inflow[0], expected);
  assert.equal(fromNullProto.balanceAt(1).inflow[0], expected);
  assert.equal(fromNonEnum.balanceAt(1).inflow[0], expected);

  assert.deepEqual(fromClass.balanceAt(8), baseline.balanceAt(8));
  assert.deepEqual(fromProto.balanceAt(8), baseline.balanceAt(8));
  assert.deepEqual(fromNullProto.balanceAt(8), baseline.balanceAt(8));
  assert.deepEqual(fromNonEnum.balanceAt(8), baseline.balanceAt(8));
});

test('P12 regression: literal, prototype, and non-enumerable getters are read strictly once', () => {
  const expected = simulateStackSource(unitSource, { portalLower: 0.12 }, 5).balanceAt(1).inflow[0]!;

  let literalReads = 0;
  const literalObj: Partial<StackParams> = {
    get portalLower() {
      return ++literalReads === 1 ? 0.12 : 0.36;
    },
  };
  const fromLiteral = simulateStackSource(unitSource, literalObj, 5);
  assert.equal(literalReads, 1);
  assert.equal(fromLiteral.balanceAt(1).inflow[0], expected);

  let dyReads = 0;
  const dyObj: Partial<StackParams> = {
    get layerHeightM() {
      return ++dyReads === 1 ? 1.5 : 0;
    },
  };
  const fromDy = simulateStackSource(unitSource, dyObj, 4);
  assert.equal(dyReads, 1);
  assert.ok(Number.isFinite(fromDy.balanceAt(4).totalResidual));

  let badProtoReads = 0;
  class BadProto {
    get portalLower(): number {
      badProtoReads++;
      return Number.NaN;
    }
  }
  assert.throws(
    () => simulateStackSource(unitSource, new BadProto() as Partial<StackParams>, 4),
    RangeError,
  );
  assert.equal(badProtoReads, 1);

  let badNonEnumReads = 0;
  const badNonEnum = Object.defineProperty({}, 'buoyancy', {
    enumerable: false,
    get() {
      badNonEnumReads++;
      return -1;
    },
  });
  assert.throws(() => simulateStackSource(unitSource, badNonEnum as Partial<StackParams>, 4), RangeError);
  assert.equal(badNonEnumReads, 1);

  let undefReads = 0;
  const undefProto = Object.create(
    Object.defineProperty({}, 'portalUpper', {
      get() {
        undefReads++;
        return undefined;
      },
    }),
  );
  assert.throws(() => simulateStackSource(unitSource, undefProto as Partial<StackParams>, 4), RangeError);
  assert.equal(undefReads, 1);
});

test('P12 regression: extreme parameter values and unstable combinations throw RangeError without NaN', () => {
  // Exact P11 review finding: tiny layerHeightM with both unit AND zero source at t=4
  assert.throws(() => simulateStackSource(unitSource, { layerHeightM: 1e-300 }, 4), RangeError);
  assert.throws(() => simulateStackSource(zeroSource, { layerHeightM: 1e-300 }, 4), RangeError);

  const extremes: Partial<StackParams>[] = [
    { layerHeightM: 1e-160 },
    { layerHeightM: 1e-4 },
    { layerHeightM: 1e9 },
    { fluxScale: 1e-320 },
    { fluxScale: 1e-12 },
    { fluxScale: 1e12 },
    { portalLower: Number.MAX_VALUE },
    { portalUpper: Number.MAX_VALUE },
    { diffBase: Number.MAX_VALUE },
    { buoyancy: 1e100 },
    // Coupled overflow combinations of individually valid rates
    { portalLower: 1e6, buoyancy: 1e6, layerHeightM: 1e-3 },
    { diffBase: 1e6, layerHeightM: 1e-3, thermalDiffRatio: 1e6 },
    { portalUpper: 1e6, diffThermal: 1e6, layerHeightM: 1e-3 },
    { portalLower: 1e6, sootHeatGain: 1e6, deposition: 1e6, sootDepGain: 1e6 },
  ];

  for (const params of extremes) {
    assert.throws(
      () => simulateStackSource(zeroSource, params, 4),
      RangeError,
      `expected RangeError for ${JSON.stringify(params)}`,
    );
    assert.throws(
      () => simulateStackSource(unitSource, params, 4),
      RangeError,
      `expected RangeError (unit) for ${JSON.stringify(params)}`,
    );
  }

  // Valid high-stress parameter set still succeeds cleanly with tight residual
  const strong = simulateStackSource(unitSource, { buoyancy: 90, diffBase: 40, layerHeightM: 0.6 }, 60);
  const b = strong.balanceAt(60);
  assert.ok(Number.isFinite(b.totalResidual) && Math.abs(b.totalResidual) < 1e-11);
  assert.ok(b.interfaceFlux.every(Number.isFinite));
  assert.ok(b.layerResidual.every(Number.isFinite));
});

test('P12 regression: real runs stay finite, conserved, and unchanged under default parameters', () => {
  const runs = [simulate(NIGHT), simulate({ ...NIGHT, store: 'depot' }), openStageFire()];
  const vec = new Float32Array(32);

  for (const run of runs) {
    assert.equal(sampleStack(run, LAST_TICK, vec), vec);
    for (let i = 0; i < stackLevels.length; i++) {
      const r = stackAt(run, LAST_TICK, stackLevels[i]!);
      assert.equal(vec[i * 4], Math.fround(r.smoke));
      assert.equal(vec[i * 4 + 1], Math.fround(r.heat));
      assert.equal(vec[i * 4 + 2], Math.fround(r.soot));
      assert.equal(vec[i * 4 + 3], Math.fround(r.upward));
      assert.ok(Number.isFinite(r.smoke) && Number.isFinite(r.heat) && Number.isFinite(r.soot) && Number.isFinite(r.upward));
    }
    const bal = stackDiagnostics(run, LAST_TICK);
    assert.ok(Number.isFinite(bal.totalResidual) && Math.abs(bal.totalResidual) < 1e-12);
    assert.ok(bal.layerResidual.every((x) => Number.isFinite(x) && Math.abs(x) < 1e-12));
  }
  assert.equal(DEFAULT_STACK_PARAMS.portalLower, 0.36);
  assert.equal(DEFAULT_STACK_PARAMS.layerHeightM, 1.5);
});
