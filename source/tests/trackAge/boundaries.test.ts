import assert from 'node:assert/strict';
import test from 'node:test';
import { DropTest } from '../../src/app/dropTest';
import { dryRun } from '../../src/app/gateMotion';
import { LAST_TICK, NIGHT, type Inputs } from '../../src/contracts/index';
import { JAM_FREE_FIT } from '../../src/sim/constants';
import { simulate } from '../../src/sim/index';
import { trackAge } from '../../src/trackAge/index';

test('threshold 0.95 +/- 1e-6, exact 0.95, 1e-9 quantization, and rounding insufficiency', () => {
  const below1e6: Inputs = { ...NIGHT, work: 'accept', care: 'repair', initialFit: JAM_FREE_FIT - 1e-6 };
  const exact: Inputs = { ...NIGHT, work: 'accept', care: 'repair', initialFit: JAM_FREE_FIT };
  const above1e6: Inputs = { ...NIGHT, work: 'accept', care: 'repair', initialFit: JAM_FREE_FIT + 1e-6 };
  const below1e9: Inputs = { ...NIGHT, work: 'accept', care: 'repair', initialFit: JAM_FREE_FIT - 1e-9 };
  const below4e10: Inputs = { ...NIGHT, work: 'accept', care: 'repair', initialFit: JAM_FREE_FIT - 4e-10 };

  const taBelow1e6 = trackAge(below1e6);
  assert.equal(taBelow1e6.afterService.jammed, true);
  assert.ok(taBelow1e6.afterService.gapM > 1.15);
  assert.equal(Math.round(taBelow1e6.afterService.fit * 100), 95);
  assert.equal(taBelow1e6.afterService.fit.toFixed(5), '0.95000');
  assert.equal(taBelow1e6.afterService.gapM, dryRun(below1e6).at(-1)!.gapM);
  assert.equal(taBelow1e6.afterService.gapM, simulate(below1e6).at(LAST_TICK).gapM);

  const taExact = trackAge(exact);
  assert.equal(taExact.afterService.fit, JAM_FREE_FIT);
  assert.equal(taExact.afterService.jammed, false);
  assert.equal(taExact.afterService.gapM, 0);
  assert.equal(taExact.afterService.stopTick, dryRun(exact).at(-1)!.tick);
  assert.equal(taExact.afterService.gapM, simulate(exact).at(LAST_TICK).gapM);

  const taAbove1e6 = trackAge(above1e6);
  assert.equal(taAbove1e6.afterService.jammed, false);
  assert.equal(taAbove1e6.afterService.gapM, 0);
  assert.equal(taAbove1e6.afterService.stopTick, dryRun(above1e6).at(-1)!.tick);
  assert.equal(taAbove1e6.afterService.gapM, simulate(above1e6).at(LAST_TICK).gapM);

  const taBelow1e9 = trackAge(below1e9);
  assert.equal(taBelow1e9.afterService.fit, 0.949999999);
  assert.equal(taBelow1e9.afterService.jammed, true);
  assert.ok(taBelow1e9.afterService.gapM > 1.15);

  // clampUnit quantizes to 1e-9, so 0.95 - 4e-10 snaps to exactly 0.95 and does NOT jam
  const taBelow4e10 = trackAge(below4e10);
  assert.equal(taBelow4e10.afterService.fit, JAM_FREE_FIT);
  assert.equal(taBelow4e10.afterService.jammed, false);
  assert.equal(taBelow4e10.afterService.gapM, 0);

  // Wear crossing threshold: built 0.95 (free) -> afterService 0.87 (jammed)
  const cross: Inputs = { ...NIGHT, work: 'accept', care: 'inspect', initialFit: JAM_FREE_FIT };
  const taCross = trackAge(cross);
  assert.equal(taCross.opening.fit, JAM_FREE_FIT);
  assert.equal(taCross.opening.jammed, false);
  assert.equal(taCross.opening.gapM, 0);
  assert.equal(taCross.afterService.fit, 0.87);
  assert.equal(taCross.afterService.jammed, true);
  assert.ok(taCross.afterService.gapM > 2.1);
});

test('out-of-bounds and invalid ticks match Run.at clamping on shared tick scale', () => {
  const inp: Inputs = { ...NIGHT, work: 'hire', care: 'inspect' };
  const ta = trackAge(inp);
  const run = simulate(inp);
  const s = ta.afterService.stopTick;

  const ticks = [
    Number.NEGATIVE_INFINITY,
    -1000,
    -1,
    -0.6,
    -0.4,
    -0,
    0,
    0.4,
    0.5,
    0.6,
    10.4,
    10.5,
    s - 0.4,
    s + 0.4,
    s + 1,
    LAST_TICK,
    LAST_TICK + 1,
    1e6,
    Number.POSITIVE_INFINITY,
    Number.NaN,
  ];

  for (const t of ticks) {
    const a = ta.opening.at(t);
    const b = ta.afterService.at(t);
    const f = run.at(t);

    assert.equal(b.tick, f.tick, `afterService.at(${String(t)}): tick`);
    assert.ok(Object.is(b.tick, f.tick), `afterService.at(${String(t)}): Object.is(tick)`);
    assert.equal(b.closure, f.closure, `afterService.at(${String(t)}): closure`);
    assert.equal(b.gapM, f.gapM, `afterService.at(${String(t)}): gapM`);
    assert.equal(b.jammed, f.jammed, `afterService.at(${String(t)}): jammed`);
    assert.equal(a.tick, b.tick, `shared tick scale for ${String(t)}`);
  }
});

test('shared host input handling: out-of-range portalWidth and DropTest.seek(Infinity)', () => {
  for (const portalWidth of [30, 0, -5, Number.NaN]) {
    const inp: Inputs = { ...NIGHT, work: 'hire', care: 'inspect', portalWidth };
    const ta = trackAge(inp);
    const run = simulate(inp);

    // trackAge follows simulate's sanitizePortalWidth across all ticks
    for (let t = 0; t <= LAST_TICK; t++) {
      const s = ta.afterService.at(t);
      const f = run.at(t);
      assert.equal(s.tick, f.tick, `width=${portalWidth}@${t}: tick`);
      assert.equal(s.closure, f.closure, `width=${portalWidth}@${t}: closure`);
      assert.equal(s.gapM, f.gapM, `width=${portalWidth}@${t}: gapM`);
      assert.equal(s.jammed, f.jammed, `width=${portalWidth}@${t}: jammed`);
    }

    const dr = dryRun(inp);
    assert.equal(dr.length, ta.afterService.stopTick + 1);
    for(const frame of dr)assert.deepEqual(frame,ta.afterService.at(frame.tick));
    const host=new DropTest();
    host.configure(inp,true);host.pull(1);
    assert.equal(host.value.tick,ta.afterService.stopTick);
    assert.equal(host.comparison?.afterService.gapM,host.value.gapM)
  }

  // Every reading treats non-finite queries as the start of the test.
  const inp: Inputs = { ...NIGHT, work: 'hire', care: 'inspect' };
  const dt = new DropTest();
  dt.configure(inp, true);
  dt.seek(Number.POSITIVE_INFINITY);
  const ta = trackAge(inp);
  const run = simulate(inp);

  assert.equal(dt.value.tick, 0);
  assert.equal(run.at(Number.POSITIVE_INFINITY).tick, 0);
  assert.equal(ta.afterService.at(Number.POSITIVE_INFINITY).tick, 0);
});
