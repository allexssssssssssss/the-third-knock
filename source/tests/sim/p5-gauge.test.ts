import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASELINE, LAST_TICK } from '../../src/contracts/index';
import { simulate } from '../../src/sim/index';
import {
  computeGaugeLayout,
  drawGauge,
  gaugeReadout,
  gaugeSample,
} from '../../src/engineering/index';

interface TextBox { text: string; x: number; y: number; w: number; h: number }
interface Op { op: string; args: readonly unknown[] }

function fontPx(font: string): number {
  const m = /(\d+(?:\.\d+)?)px/.exec(font);
  return m ? Number(m[1]) : 10;
}

function makeGaugeMock() {
  const ops: Op[] = [];
  const textBoxes: TextBox[] = [];
  const fullFills: Op[] = [];
  let saveDepth = 0;
  let state = {
    fillStyle: '#112233',
    strokeStyle: '#445566',
    lineWidth: 2.0,
    font: '12px sans-serif',
    textAlign: 'start' as CanvasTextAlign,
    textBaseline: 'alphabetic' as CanvasTextBaseline,
  };
  const stack: typeof state[] = [];
  const measureText = (t: string) => {
    const px = fontPx(state.font);
    const mono = /mono|courier|consolas/i.test(state.font);
    return { width: t.length * px * (mono ? 0.56 : 0.49) } as TextMetrics;
  };
  const recordText = (text: string, x: number, y: number) => {
    const px = fontPx(state.font);
    const w = measureText(text).width;
    const h = px * 0.92;
    let x0 = x;
    if (state.textAlign === 'center') x0 = x - w * 0.5;
    else if (state.textAlign === 'right' || state.textAlign === 'end') x0 = x - w;
    let y0 = y;
    if (state.textBaseline === 'middle') y0 = y - h * 0.5;
    else if (state.textBaseline === 'bottom' || state.textBaseline === 'alphabetic') y0 = y - h;
    textBoxes.push({ text, x: x0, y: y0, w, h });
  };
  const ctx = {
    get fillStyle() { return state.fillStyle; }, set fillStyle(v: string) { state.fillStyle = v; },
    get strokeStyle() { return state.strokeStyle; }, set strokeStyle(v: string) { state.strokeStyle = v; },
    get lineWidth() { return state.lineWidth; }, set lineWidth(v: number) { state.lineWidth = v; },
    get font() { return state.font; }, set font(v: string) { state.font = v; },
    get textAlign() { return state.textAlign; }, set textAlign(v: CanvasTextAlign) { state.textAlign = v; },
    get textBaseline() { return state.textBaseline; }, set textBaseline(v: CanvasTextBaseline) { state.textBaseline = v; },
    save() { saveDepth++; stack.push({ ...state }); ops.push({ op: 'save', args: [] }); },
    restore() { saveDepth--; const p = stack.pop(); if (p) state = p; ops.push({ op: 'restore', args: [] }); },
    clearRect(x: number, y: number, w: number, h: number) { ops.push({ op: 'clearRect', args: [x, y, w, h] }); },
    fillRect(x: number, y: number, w: number, h: number) { const r = { op: 'fillRect', args: [x, y, w, h, state.fillStyle] }; ops.push(r); fullFills.push(r); },
    strokeRect(x: number, y: number, w: number, h: number) { ops.push({ op: 'strokeRect', args: [x, y, w, h] }); },
    beginPath() { ops.push({ op: 'beginPath', args: [] }); },
    closePath() { ops.push({ op: 'closePath', args: [] }); },
    clip() { ops.push({ op: 'clip', args: [] }); },
    rect(x: number, y: number, w: number, h: number) { ops.push({ op: 'rect', args: [x, y, w, h] }); },
    moveTo(x: number, y: number) { ops.push({ op: 'moveTo', args: [Math.round(x * 10) / 10, Math.round(y * 10) / 10] }); },
    lineTo(x: number, y: number) { ops.push({ op: 'lineTo', args: [Math.round(x * 10) / 10, Math.round(y * 10) / 10] }); },
    fill() { ops.push({ op: 'fill', args: [state.fillStyle] }); },
    stroke() { ops.push({ op: 'stroke', args: [state.strokeStyle, state.lineWidth] }); },
    setLineDash() {},
    measureText,
    fillText(t: string, x: number, y: number) { recordText(t, x, y); ops.push({ op: 'fillText', args: [t, Math.round(x * 10) / 10, Math.round(y * 10) / 10] }); },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, ops, textBoxes, fullFills, getState: () => ({ ...state }), getSaveDepth: () => saveDepth };
}

function overlaps(a: TextBox, b: TextBox, margin = 0.8): boolean {
  return a.x + a.w - margin > b.x && b.x + b.w - margin > a.x && a.y + a.h - margin > b.y && b.y + b.h - margin > a.y;
}

test('gaugeSample numerical oracle across equal, micro, jam, chalk contact, and perforation regimes', () => {
  const orig = simulate({ ...BASELINE });
  const extra = simulate({ ...BASELINE, work: 'hire' });
  const complete = simulate({ ...BASELINE, initialFit: 1 });
  const redundant = simulate({ ...BASELINE, initialFit: 1, work: 'hire' });
  const repOrd = simulate({ ...BASELINE, work: 'hire', care: 'repair', fabric: 'ordinary' });
  const presDelay = simulate({ ...BASELINE, work: 'delay', care: 'repair', fabric: 'treated' });

  // 1. Equal / cost-only null
  const sEq = gaugeSample(complete, redundant, 600);
  assert.equal(sEq.regime, 'equal');
  assert.equal(sEq.isEqual, true);
  assert.equal(sEq.deltaGapM, 0);

  // 2. First divergence at tick 25 (~0.67 mm)
  const sMicro = gaugeSample(orig, extra, 25);
  assert.equal(sMicro.regime, 'micro');
  assert.equal(sMicro.isEqual, false);
  assert.ok(sMicro.absDeltaGapMm > 0.5 && sMicro.absDeltaGapMm < 1.0, `got ${sMicro.absDeltaGapMm} mm`);
  assert.ok(sMicro.windowSpanM < 0.02, 'micro zoom must magnify sub-mm delta');
  assert.ok(sMicro.base.speedMps > 0 && sMicro.choice.speedMps > sMicro.base.speedMps);

  // 3. Different jam at tick 900
  const sJam = gaugeSample(orig, extra, 900);
  assert.equal(sJam.regime, 'macro');
  assert.equal(sJam.base.jammed, true);
  assert.equal(sJam.choice.jammed, true);
  assert.ok(sJam.deltaGapM < -3.5);

  // 4. Chalk contact at tick 347
  const sContact = gaugeSample(orig, presDelay, 347);
  assert.equal(sContact.regime, 'macro');
  assert.equal(sContact.choice.markCrossed, true);
  assert.equal(sContact.base.markCrossed, false);
  assert.equal(sContact.chalkInWindow, true);

  // 5. Perforation at tick 900 (0 base gap, huge effectiveM2 difference)
  const sBreach = gaugeSample(repOrd, presDelay, 900);
  assert.equal(sBreach.regime, 'macro');
  assert.equal(sBreach.deltaGapM, 0);
  assert.ok(sBreach.base.breach > 0.2 && sBreach.choice.breach === 0);
  assert.ok(sBreach.deltaEffectiveM2 < -40);

  // Clamping edge cases
  assert.equal(gaugeSample(orig, extra, -10).tick, 0);
  assert.equal(gaugeSample(orig, extra, 9999).tick, LAST_TICK);
  assert.equal(gaugeSample(orig, extra, Number.NaN).tick, 0);
});

test('drawGauge transparency, save/restore, seek reversibility, bounds and zero text collisions', () => {
  const orig = simulate({ ...BASELINE });
  const extra = simulate({ ...BASELINE, work: 'hire' });
  const complete = simulate({ ...BASELINE, initialFit: 1 });
  const redundant = simulate({ ...BASELINE, initialFit: 1, work: 'hire' });
  const repOrd = simulate({ ...BASELINE, work: 'hire', care: 'repair', fabric: 'ordinary' });
  const presDelay = simulate({ ...BASELINE, work: 'delay', care: 'repair', fabric: 'treated' });

  const cases = [
    { name: 'equal', a: complete, b: redundant, t: 600 },
    { name: 'micro', a: orig, b: extra, t: 25 },
    { name: 'jam', a: orig, b: extra, t: 900 },
    { name: 'contact', a: orig, b: presDelay, t: 347 },
    { name: 'breach', a: repOrd, b: presDelay, t: 900 },
  ];

  // State preservation + transparency
  const m0 = makeGaugeMock();
  const before = m0.getState();
  drawGauge(m0.ctx, 670, 255, orig, extra, 25, 'ru');
  assert.equal(m0.getSaveDepth(), 0);
  assert.deepEqual(m0.getState(), before);
  assert.equal(m0.ops[0]?.op, 'save');
  assert.equal(m0.ops[1]?.op, 'clearRect');
  assert.equal(m0.fullFills.filter((f) => (f.args[2] as number) >= 650 && !String(f.args[4]).startsWith('rgba')).length, 0);

  for (const [w, h] of [[300, 196], [670, 255]] as const) {
    assert.ok(computeGaugeLayout(w, h).colW > 20);
    for (const lang of ['ru', 'en'] as const) {
      for (const c of cases) {
        const m = makeGaugeMock();
        drawGauge(m.ctx, w, h, c.a, c.b, c.t, lang);
        assert.equal(m.getSaveDepth(), 0);
        for (const tb of m.textBoxes) {
          assert.ok(
            tb.x >= -1 && tb.y >= -1 && tb.x + tb.w <= w + 1.5 && tb.y + tb.h <= h + 1.5,
            `gauge out of bounds [${w}x${h} ${lang} ${c.name}]: "${tb.text}"`,
          );
        }
        for (let i = 0; i < m.textBoxes.length; i++) {
          for (let j = i + 1; j < m.textBoxes.length; j++) {
            assert.ok(
              !overlaps(m.textBoxes[i]!, m.textBoxes[j]!, 1.0),
              `gauge text overlap [${w}x${h} ${lang} ${c.name}]: "${m.textBoxes[i]!.text}" vs "${m.textBoxes[j]!.text}"`,
            );
          }
        }
        const ro = gaugeReadout(c.a, c.b, c.t, lang);
        assert.doesNotMatch(ro, /NaN|undefined/);
        assert.match(ro, lang === 'ru' ? /не валидация/i : /not validated/i);
      }
    }
  }

  // Reversibility after seek sequence
  const snap = (t: number) => {
    const m = makeGaugeMock();
    drawGauge(m.ctx, 670, 255, orig, extra, t, 'en');
    return JSON.stringify(m.ops);
  };
  const a25 = snap(25);
  snap(900); snap(0); snap(347);
  assert.equal(snap(25), a25);
});
