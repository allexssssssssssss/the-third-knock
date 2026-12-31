import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASELINE, type Run } from '../../src/contracts/index';
import { simulate } from '../../src/sim/index';
import {
  computeMatrixLayout,
  drawMatrix,
  matrixReadout,
} from '../../src/engineering/index';

interface TextBox {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Op {
  op: string;
  args: readonly unknown[];
}

function fontPx(font: string): number {
  const m = /(\d+(?:\.\d+)?)px/.exec(font);
  return m ? Number(m[1]) : 10;
}

function createMatrixMock() {
  const ops: Op[] = [];
  const textBoxes: TextBox[] = [];
  const fullFills: Op[] = [];
  let saveDepth = 0;

  let state = {
    fillStyle: '#112233',
    strokeStyle: '#445566',
    lineWidth: 1.7,
    font: '11px sans-serif',
    textAlign: 'start' as CanvasTextAlign,
    textBaseline: 'alphabetic' as CanvasTextBaseline,
  };
  const stack: typeof state[] = [];

  const measureText = (text: string) => {
    const px = fontPx(state.font);
    const mono = /mono|courier|consolas/i.test(state.font);
    return { width: text.length * px * (mono ? 0.56 : 0.49) } as TextMetrics;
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
    get fillStyle() { return state.fillStyle; },
    set fillStyle(v: string) { state.fillStyle = v; },
    get strokeStyle() { return state.strokeStyle; },
    set strokeStyle(v: string) { state.strokeStyle = v; },
    get lineWidth() { return state.lineWidth; },
    set lineWidth(v: number) { state.lineWidth = v; },
    get font() { return state.font; },
    set font(v: string) { state.font = v; },
    get textAlign() { return state.textAlign; },
    set textAlign(v: CanvasTextAlign) { state.textAlign = v; },
    get textBaseline() { return state.textBaseline; },
    set textBaseline(v: CanvasTextBaseline) { state.textBaseline = v; },
    save() { saveDepth++; stack.push({ ...state }); ops.push({ op: 'save', args: [] }); },
    restore() { saveDepth--; const p = stack.pop(); if (p) state = p; ops.push({ op: 'restore', args: [] }); },
    clearRect(x: number, y: number, w: number, h: number) { ops.push({ op: 'clearRect', args: [x, y, w, h] }); },
    fillRect(x: number, y: number, w: number, h: number) {
      const r = { op: 'fillRect', args: [x, y, w, h, state.fillStyle] };
      ops.push(r); fullFills.push(r);
    },
    strokeRect(x: number, y: number, w: number, h: number) { ops.push({ op: 'strokeRect', args: [x, y, w, h] }); },
    beginPath() { ops.push({ op: 'beginPath', args: [] }); },
    closePath() { ops.push({ op: 'closePath', args: [] }); },
    clip() { ops.push({ op: 'clip', args: [] }); },
    rect(x: number, y: number, w: number, h: number) { ops.push({ op: 'rect', args: [x, y, w, h] }); },
    moveTo(x: number, y: number) { ops.push({ op: 'moveTo', args: [Math.round(x * 10) / 10, Math.round(y * 10) / 10] }); },
    lineTo(x: number, y: number) { ops.push({ op: 'lineTo', args: [Math.round(x * 10) / 10, Math.round(y * 10) / 10] }); },
    arc(x: number, y: number, r: number, a0: number, a1: number) { ops.push({ op: 'arc', args: [Math.round(x * 10) / 10, Math.round(y * 10) / 10, r, a0, a1] }); },
    fill() { ops.push({ op: 'fill', args: [state.fillStyle] }); },
    stroke() { ops.push({ op: 'stroke', args: [state.strokeStyle, state.lineWidth] }); },
    measureText,
    fillText(t: string, x: number, y: number) { recordText(t, x, y); ops.push({ op: 'fillText', args: [t, Math.round(x * 10) / 10, Math.round(y * 10) / 10] }); },
  };

  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    ops,
    textBoxes,
    fullFills,
    getState: () => ({ ...state }),
    getSaveDepth: () => saveDepth,
  };
}

function overlaps(a: TextBox, b: TextBox, margin = 0.8): boolean {
  return (
    a.x + a.w - margin > b.x &&
    b.x + b.w - margin > a.x &&
    a.y + a.h - margin > b.y &&
    b.y + b.h - margin > a.y
  );
}

test('drawMatrix exact signature, zero side effects, transparent background, and reversibility', () => {
  const fn: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    run: Run,
    lang: 'ru' | 'en',
  ) => void = drawMatrix;
  const ro: (run: Run, lang: 'ru' | 'en') => string = matrixReadout;
  assert.equal(typeof fn, 'function');
  assert.equal(typeof ro, 'function');

  const mixed = simulate({ ...BASELINE, work: 'delay', care: 'repair', fabric: 'treated' });
  const loss = simulate({ ...BASELINE });

  const m1 = createMatrixMock();
  const before = m1.getState();
  fn(m1.ctx, 640, 256, mixed, 'ru');
  assert.equal(m1.getSaveDepth(), 0);
  assert.deepEqual(m1.getState(), before);
  assert.equal(m1.ops[0]?.op, 'save');
  assert.equal(m1.ops[1]?.op, 'clearRect');

  const opaqueFull = m1.fullFills.filter((f) => {
    const [, , w, h, c] = f.args as [number, number, number, number, string];
    return w >= 620 && h >= 240 && !c.startsWith('rgba');
  });
  assert.equal(opaqueFull.length, 0);

  // Reversibility: draw mixed -> loss -> mixed yields identical op stream
  const snap = (r: Run) => {
    const m = createMatrixMock();
    drawMatrix(m.ctx, 640, 256, r, 'ru');
    return JSON.stringify(m.ops);
  };
  const a = snap(mixed);
  snap(loss);
  const b = snap(mixed);
  assert.equal(a, b);
});

test('drawMatrix phone (290x212) and desktop (640x256) RU/EN have zero bounds or overlap errors', () => {
  const cases: readonly [string, Run][] = [
    ['mixed', simulate({ ...BASELINE, work: 'delay', care: 'repair', fabric: 'treated' })],
    ['inv-win', simulate({ ...BASELINE, initialFit: 0.75, work: 'delay', care: 'repair', fabric: 'treated' })],
    ['inv-loss', simulate({ ...BASELINE })],
    ['edge-dedup', simulate({ ...BASELINE, initialFit: 1.0, work: 'hire', care: 'repair', fabric: 'treated' })],
  ];

  for (const [w, h] of [[290, 212], [640, 256]] as const) {
    const layout = computeMatrixLayout(w, h, 3, 3);
    assert.equal(layout.colCount, 3);
    for (const lang of ['ru', 'en'] as const) {
      for (const [name, run] of cases) {
        const m = createMatrixMock();
        drawMatrix(m.ctx, w, h, run, lang);
        assert.equal(m.getSaveDepth(), 0);

        for (const tb of m.textBoxes) {
          assert.ok(
            tb.x >= -1 && tb.y >= -1 && tb.x + tb.w <= w + 1.5 && tb.y + tb.h <= h + 1.5,
            `matrix out of bounds [${w}x${h} ${lang} ${name}]: "${tb.text}" (${tb.x.toFixed(1)},${tb.y.toFixed(1)},${tb.w.toFixed(1)}x${tb.h.toFixed(1)})`,
          );
        }

        for (let i = 0; i < m.textBoxes.length; i++) {
          for (let j = i + 1; j < m.textBoxes.length; j++) {
            const a = m.textBoxes[i]!;
            const b = m.textBoxes[j]!;
            assert.ok(
              !overlaps(a, b, 1.0),
              `matrix text overlap [${w}x${h} ${lang} ${name}]: "${a.text}" vs "${b.text}"`,
            );
          }
        }
      }
    }
  }
});

test('matrixReadout produces localized accessible summaries without NaN/undefined', () => {
  const mixed = simulate({ ...BASELINE, work: 'delay', care: 'repair', fabric: 'treated' });
  const ru = matrixReadout(mixed, 'ru');
  const en = matrixReadout(mixed, 'en');
  assert.match(ru, /не прогноз/i);
  assert.match(ru, /из 9 ячеек/);
  assert.match(en, /not a forecast/i);
  assert.match(en, /of 9 cells saved/);
  assert.doesNotMatch(ru + en, /NaN|undefined/);
});
