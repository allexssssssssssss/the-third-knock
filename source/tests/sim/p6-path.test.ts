import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BASELINE,
  LAST_TICK,
  type Care,
  type Fabric,
  type Run,
  type Work,
} from '../../src/contracts/index';
import {
  BOX_SMOKE_THRESHOLD,
  FPS,
  TELEMETRY_SERIES_COUNT,
  getRunTelemetry,
  simulate,
  telemetryByteSize,
} from '../../src/sim/index';
import { createTracerState, snapshotTracer, stepTracer } from '../../src/sim/tracer';
import {
  PATH_FLOW_SCALE_MAX,
  PATH_MASS_SCALE_MAX,
  drawPath,
  pathReadout,
  pathSample,
} from '../../src/engineering/index';

const WORKS: readonly Work[] = ['accept', 'hire', 'delay'];
const CARES: readonly Care[] = ['neglect', 'inspect', 'repair'];
const FABRICS: readonly Fabric[] = ['ordinary', 'treated'];
const FITS = [0.5, 2 / 3, 1] as const;
const WIDTHS = [12, 12.6, 13.2] as const;

interface TextBox {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function makeMockCtx(width: number, height: number) {
  let saves = 0;
  let restores = 0;
  let fillRectCalls = 0;
  let clipDepth = 0;
  const fullFills: Array<{ x: number; y: number; w: number; h: number }> = [];
  const textBoxes: TextBox[] = [];
  const coords: number[] = [];
  const ops: string[] = [];

  const state = {
    font: '10px monospace',
    textAlign: 'left' as CanvasTextAlign,
    textBaseline: 'alphabetic' as CanvasTextBaseline,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    globalAlpha: 1,
    clipped: false,
  };
  const stack: Array<typeof state> = [];

  const parseFontPx = (font: string): number => {
    const m = /([0-9.]+)px/.exec(font);
    return m ? Number(m[1]) : 10;
  };
  const checkPt = (x: number, y: number, allowClipped = false) => {
    coords.push(x, y);
    assert.ok(Number.isFinite(x) && Number.isFinite(y), `non-finite coord: ${x}, ${y}`);
    if (allowClipped && clipDepth > 0) return;
    assert.ok(x >= -2 && x <= width + 2, `x out of bounds: ${x} not in [0,${width}]`);
    assert.ok(y >= -2 && y <= height + 2, `y out of bounds: ${y} not in [0,${height}]`);
  };

  const ctx = {
    get font() { return state.font; },
    set font(v: string) { state.font = v; },
    get textAlign() { return state.textAlign; },
    set textAlign(v: CanvasTextAlign) { state.textAlign = v; },
    get textBaseline() { return state.textBaseline; },
    set textBaseline(v: CanvasTextBaseline) { state.textBaseline = v; },
    get fillStyle() { return state.fillStyle; },
    set fillStyle(v: string) { state.fillStyle = v; },
    get strokeStyle() { return state.strokeStyle; },
    set strokeStyle(v: string) { state.strokeStyle = v; },
    get lineWidth() { return state.lineWidth; },
    set lineWidth(v: number) { state.lineWidth = v; },
    get globalAlpha() { return state.globalAlpha; },
    set globalAlpha(v: number) { state.globalAlpha = v; },
    save() { saves++; stack.push({ ...state }); },
    restore() {
      restores++;
      const prev = stack.pop();
      if (prev) {
        if (state.clipped && !prev.clipped) clipDepth--;
        Object.assign(state, prev);
      }
    },
    setLineDash() {},
    beginPath() {},
    closePath() {},
    clip() { if (!state.clipped) { state.clipped = true; clipDepth++; } },
    rect(x: number, y: number, w: number, h: number) { checkPt(x, y); checkPt(x + w, y + h); },
    moveTo(x: number, y: number) { checkPt(x, y, true); ops.push(`M${x.toFixed(1)},${y.toFixed(1)}`); },
    lineTo(x: number, y: number) { checkPt(x, y, true); ops.push(`L${x.toFixed(1)},${y.toFixed(1)}`); },
    arc(x: number, y: number, r: number) { checkPt(x - r, y - r); checkPt(x + r, y + r); ops.push(`A${x.toFixed(1)},${y.toFixed(1)},${r.toFixed(1)}`); },
    stroke() { ops.push('S'); },
    fill() { ops.push('F'); },
    strokeRect(x: number, y: number, w: number, h: number) { checkPt(x, y); checkPt(x + w, y + h); ops.push(`SR${x.toFixed(1)},${y.toFixed(1)},${w.toFixed(1)},${h.toFixed(1)}`); },
    fillRect(x: number, y: number, w: number, h: number) {
      fillRectCalls++;
      checkPt(x, y);
      checkPt(x + w, y + h);
      if (w >= width * 0.9 && h >= height * 0.9) fullFills.push({ x, y, w, h });
      ops.push(`FR${x.toFixed(1)},${y.toFixed(1)},${w.toFixed(1)},${h.toFixed(1)}`);
    },
    fillText(text: string, x: number, y: number) {
      checkPt(x, y);
      const px = parseFontPx(state.font);
      const estW = text.length * px * 0.56;
      const x0 = state.textAlign === 'center' ? x - estW / 2 : state.textAlign === 'right' ? x - estW : x;
      const x1 = x0 + estW;
      const y0 = state.textBaseline === 'middle' ? y - px / 2 : state.textBaseline === 'bottom' ? y - px : y;
      const y1 = y0 + px;
      textBoxes.push({ text, x0, y0, x1, y1 });
      ops.push(`T"${text}"@${x.toFixed(1)},${y.toFixed(1)}`);
    },
  };

  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    stats: () => ({ saves, restores, fillRectCalls, fullFills, textBoxes, ops, coords }),
  };
}

test('exact per-zone and total tracer conservation across all 162 combinations × 1801 ticks', () => {
  let maxZoneRes = 0;
  let maxTotalRes = 0;
  let maxRemovalRes = 0;
  let maxInsideRes = 0;
  let totalChecked = 0;
  let sawExhaust = false;
  let sawDeposit = false;

  for (const work of WORKS) {
    for (const care of CARES) {
      for (const fabric of FABRICS) {
        for (const initialFit of FITS) {
          for (const portalWidth of WIDTHS) {
            const run = simulate({ work, care, fabric, initialFit, portalWidth, seed: 1873 });
            const tel = getRunTelemetry(run);
            assert.ok(tel, 'telemetry must exist for real simulate() Run');

            // Tick 0: zero inbound transfer, zero stored mass, zero box signal
            assert.equal(tel.emit[0], 0);
            assert.equal(tel.stageToHall[0], 0);
            assert.equal(tel.hallToRoof[0], 0);
            assert.equal(tel.roofToHall[0], 0);
            assert.equal(tel.exhaustStage[0], 0);
            assert.equal(tel.exhaustRoof[0], 0);
            assert.equal(tel.depositStage[0], 0);
            assert.equal(tel.depositHall[0], 0);
            assert.equal(tel.depositRoof[0], 0);
            assert.equal(tel.massStage[0], 0);
            assert.equal(tel.massHall[0], 0);
            assert.equal(tel.massRoof[0], 0);
            assert.equal(tel.box[0], 0);

            for (let t = 1; t <= LAST_TICK; t++) {
              const f = run.at(t);
              const dS = tel.massStage[t]! - tel.massStage[t - 1]!;
              const dH = tel.massHall[t]! - tel.massHall[t - 1]!;
              const dR = tel.massRoof[t]! - tel.massRoof[t - 1]!;

              const rS = Math.abs(dS - (tel.emit[t]! - tel.stageToHall[t]! - tel.exhaustStage[t]! - tel.depositStage[t]!));
              const rH = Math.abs(dH - (tel.stageToHall[t]! - tel.hallToRoof[t]! + tel.roofToHall[t]! - tel.depositHall[t]!));
              const rR = Math.abs(dR - (tel.hallToRoof[t]! - tel.roofToHall[t]! - tel.exhaustRoof[t]! - tel.depositRoof[t]!));
              const zMax = Math.max(rS, rH, rR);
              if (zMax > maxZoneRes) maxZoneRes = zMax;

              const insideErr = Math.abs(tel.massStage[t]! + tel.massHall[t]! + tel.massRoof[t]! - f.balance.inside);
              if (insideErr > maxInsideRes) maxInsideRes = insideErr;

              const remErr = Math.abs(tel.cumExhaust[t]! + tel.cumDeposit[t]! - f.balance.removed);
              if (remErr > maxRemovalRes) maxRemovalRes = remErr;

              const totErr = Math.abs(f.balance.emitted - (f.balance.inside + f.balance.removed));
              if (totErr > maxTotalRes) maxTotalRes = totErr;

              if (tel.cumExhaust[t]! > 0) sawExhaust = true;
              if (tel.cumDeposit[t]! > 0) sawDeposit = true;
              totalChecked++;
            }

            // Exhaust and deposit are both positive and distinct at end of run
            assert.ok(tel.cumExhaust[LAST_TICK]! > tel.cumDeposit[LAST_TICK]!);
          }
        }
      }
    }
  }

  assert.equal(totalChecked, 162 * LAST_TICK);
  assert.ok(sawExhaust && sawDeposit);
  assert.ok(maxZoneRes < 1e-12, `maxZoneRes too high: ${maxZoneRes}`);
  assert.ok(maxInsideRes < 1e-12, `maxInsideRes too high: ${maxInsideRes}`);
  assert.ok(maxRemovalRes < 1e-12, `maxRemovalRes too high: ${maxRemovalRes}`);
  assert.ok(maxTotalRes < 1e-12, `maxTotalRes too high: ${maxTotalRes}`);
});

test('direct reverse-path (roof -> hall) conservation in stepTracer when cRoof > cHall', () => {
  const st = createTracerState();
  // Seed roof with high mass and hall with zero so cRoof > cHall triggers backflow.
  st.mass.roof = 2.0;
  st.mass.hall = 0.0;
  st.mass.stage = 0.0;
  st.emitted = 2.0;

  const prevStage = st.mass.stage;
  const prevHall = st.mass.hall;
  const prevRoof = st.mass.roof;

  stepTracer(st, {
    openM2: 0,
    breachFrac: 0,
    closure: 1,
    qFire: 0,
    portalWidth: 12.6,
    seed: 1873,
    tick: 10,
  });

  assert.ok(st.flux.roofToHall > 0, 'reverse path roof -> hall must be active');
  assert.equal(st.flux.hallToRoof, 0, 'forward path hall -> roof must stay zero');
  assert.equal(st.flux.emit, 0, 'zero fire must emit zero');

  const rS = (st.mass.stage - prevStage) - (st.flux.emit - st.flux.stageToHall - st.flux.exhaustStage - st.flux.depositStage);
  const rH = (st.mass.hall - prevHall) - (st.flux.stageToHall - st.flux.hallToRoof + st.flux.roofToHall - st.flux.depositHall);
  const rR = (st.mass.roof - prevRoof) - (st.flux.hallToRoof - st.flux.roofToHall - st.flux.exhaustRoof - st.flux.depositRoof);
  assert.ok(Math.abs(rS) < 1e-14);
  assert.ok(Math.abs(rH) < 1e-14);
  assert.ok(Math.abs(rR) < 1e-14);

  const snap = snapshotTracer(st);
  assert.ok(Math.abs(snap.emitted - (snap.inside + snap.removed)) < 1e-14);
});

test('milestones: zero emission, first transfer, detection, A->B->A reversibility, late collapse, and genuine null', () => {
  const orig = simulate(BASELINE);
  const saved = simulate({ ...BASELINE, work: 'delay', care: 'repair', fabric: 'treated' });

  // Zero emission at tick 0
  const s0 = pathSample(orig, 0);
  assert.equal(s0.perTick.emit, 0);
  assert.equal(s0.perTick.stageToHall, 0);
  assert.equal(s0.stored.total, 0);
  assert.equal(s0.observer.detected, false);
  assert.equal(s0.observer.isConservedTransfer, false);

  // First transfer happens at tick 1
  const s1 = pathSample(orig, 1);
  assert.ok(s1.perTick.emit > 0);
  assert.ok(s1.perTick.stageToHall > 0);

  // Detection at smokeTick
  assert.ok(orig.smokeTick !== null);
  const sDet = pathSample(orig, orig.smokeTick);
  assert.equal(sDet.observer.detected, true);
  assert.ok(sDet.observer.boxConc >= BOX_SMOKE_THRESHOLD);
  assert.equal(sDet.observer.isConservedTransfer, false);

  // Late collapse snapshot
  const sLate = pathSample(orig, 1545);
  assert.equal(sLate.thermalSeparate.damage.roof, 'lost');
  assert.ok(Math.abs(sLate.cumulative.residual) < 1e-12);

  // A -> B -> A exact reversibility (data, readout, and draw ops)
  const a1 = pathSample(orig, 900);
  const rA1 = pathReadout(orig, 900, 'ru');
  const mA1 = makeMockCtx(640, 280);
  drawPath(mA1.ctx, 640, 280, orig, 900, 'ru');

  const b1 = pathSample(saved, 900);
  assert.notEqual(b1.cumulative.emitted, a1.cumulative.emitted);
  const mB1 = makeMockCtx(640, 280);
  drawPath(mB1.ctx, 640, 280, saved, 900, 'ru');

  const a2 = pathSample(orig, 900);
  const rA2 = pathReadout(orig, 900, 'ru');
  const mA2 = makeMockCtx(640, 280);
  drawPath(mA2.ctx, 640, 280, orig, 900, 'ru');

  assert.deepEqual(a2, a1);
  assert.equal(rA2, rA1);
  assert.deepEqual(mA2.stats().ops, mA1.stats().ops);

  // Genuine null experiment: initialFit=1, work=hire vs accept
  const nullA = simulate({ ...BASELINE, initialFit: 1, work: 'accept' });
  const nullB = simulate({ ...BASELINE, initialFit: 1, work: 'hire' });
  for (const t of [0, 1, 25, 347, 600, 900, 1200, 1800]) {
    assert.deepEqual(pathSample(nullB, t), pathSample(nullA, t));
  }
});

test('O(1) random sampling speed and exact sidecar byte size', () => {
  const run = simulate(BASELINE);
  const tel = getRunTelemetry(run)!;
  assert.equal(TELEMETRY_SERIES_COUNT, 18);
  assert.equal(telemetryByteSize(tel), 18 * (LAST_TICK + 1) * 8);
  assert.equal(telemetryByteSize(tel), 259344);

  // Warm up
  for (let i = 0; i < 200; i++) pathSample(run, (i * 7) % (LAST_TICK + 1));

  // Check O(1) scaling: tick=1800 must cost roughly the same as tick=1 (never O(tick))
  const n = 5000;
  let sink = 0;
  const tEarly0 = performance.now();
  for (let i = 0; i < n; i++) sink += pathSample(run, 1).perTick.stageToHall;
  const earlyMs = Math.max(0.01, performance.now() - tEarly0);

  const tLate0 = performance.now();
  for (let i = 0; i < n; i++) sink += pathSample(run, LAST_TICK).perTick.stageToHall;
  const lateMs = performance.now() - tLate0;

  assert.ok(sink > 0);
  assert.ok(lateMs / earlyMs < 2.5, `expected O(1) access, got late/early=${(lateMs / earlyMs).toFixed(2)} (${lateMs.toFixed(1)} vs ${earlyMs.toFixed(1)} ms)`);
  assert.ok(lateMs < 400, `5k tick=${LAST_TICK} calls took ${lateMs.toFixed(1)} ms`);

  // Check scale constants accommodate real 162-case range without silent clipping
  assert.equal(PATH_FLOW_SCALE_MAX, 0.25);
  assert.equal(PATH_MASS_SCALE_MAX, 3.0);
});

test('drawPath canvas mock bounds, transparency, balanced save/restore, zero NaN, and bilingual readouts', () => {
  const orig = simulate(BASELINE);
  const saved = simulate({ ...BASELINE, work: 'delay', care: 'repair', fabric: 'treated' });
  const stubRun: Run = {
    input: BASELINE,
    estimate: orig.estimate,
    events: orig.events,
    at: (t) => orig.at(t),
    markTick: orig.markTick,
    smokeTick: orig.smokeTick,
    saved: orig.saved,
  };

  for (const [w, h] of [[320, 215], [640, 280]] as const) {
    for (const lang of ['ru', 'en'] as const) {
      for (const [run, tick] of [[orig, 0], [orig, 1], [orig, orig.smokeTick!], [orig, 900], [saved, 900], [orig, 1800], [stubRun, 900]] as const) {
        const mock = makeMockCtx(w, h);
        drawPath(mock.ctx, w, h, run, tick, lang);
        const st = mock.stats();
        assert.equal(st.saves, st.restores, `unbalanced save/restore at ${w}x${h} ${lang} t=${tick}`);
        assert.equal(st.fullFills.length, 0, `must remain transparent (no full background fill)`);

        const text = pathReadout(run, tick, lang);
        assert.ok(text.length > 80);
        if (lang === 'ru') assert.match(text, /[А-Яа-я]/);
        else assert.match(text, /Tracer path/);
      }
    }
  }
});

test('pathSample ratePerSec matches perTick * FPS', () => {
  const orig = simulate(BASELINE);
  const s = pathSample(orig, 450);
  assert.ok(Math.abs(s.ratePerSec.emit - s.perTick.emit * FPS) < 1e-15);
  assert.ok(Math.abs(s.ratePerSec.stageToHall - s.perTick.stageToHall * FPS) < 1e-15);
  assert.ok(Math.abs(s.ratePerSec.exhaustTotal - (s.ratePerSec.exhaustStage + s.ratePerSec.exhaustRoof)) < 1e-15);
  assert.ok(Math.abs(s.ratePerSec.depositTotal - (s.ratePerSec.depositStage + s.ratePerSec.depositHall + s.ratePerSec.depositRoof)) < 1e-15);
});
