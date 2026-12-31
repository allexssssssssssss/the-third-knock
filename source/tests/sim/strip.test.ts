import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAST_TICK, type Run } from '../../src/contracts/index';
import { simulate } from '../../src/sim/index';
import {
  REPRESENTATIVE_SCENARIOS,
  computeStripLayout,
  drawStrip,
  stripReadout,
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

function createStripMock() {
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
    lineDash: [1, 2],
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
    save() { saveDepth++; stack.push({ ...state, lineDash: [...state.lineDash] }); ops.push({ op: 'save', args: [] }); },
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
    setLineDash(d: number[]) { state.lineDash = [...d]; ops.push({ op: 'setLineDash', args: [...d] }); },
    measureText,
    fillText(t: string, x: number, y: number) { recordText(t, x, y); ops.push({ op: 'fillText', args: [t, Math.round(x * 10) / 10, Math.round(y * 10) / 10] }); },
    strokeText(t: string, x: number, y: number) { recordText(t, x, y); ops.push({ op: 'strokeText', args: [t, x, y] }); },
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

test('drawStrip exact API signature, zero caller side effects, and transparent canvas', () => {
  const fn: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    base: Run,
    choice: Run,
    tick: number,
    lang: 'ru' | 'en',
  ) => void = drawStrip;

  const base = simulate(REPRESENTATIVE_SCENARIOS.original!);
  const choice = simulate(REPRESENTATIVE_SCENARIOS.preservedHire!);
  const m = createStripMock();
  const before = m.getState();

  fn(m.ctx, 600, 250, base, choice, 600, 'en');
  assert.equal(m.getSaveDepth(), 0);
  assert.deepEqual(m.getState(), before);
  assert.equal(m.ops[0]?.op, 'save');
  assert.equal(m.ops[1]?.op, 'clearRect');

  const opaqueFull = m.fullFills.filter((f) => {
    const [, , w, h, c] = f.args as [number, number, number, number, string];
    return w >= 580 && h >= 230 && !c.startsWith('rgba');
  });
  assert.equal(opaqueFull.length, 0);
});

test('drawStrip deterministic scrub 0->600->90->240->0->600 and safe edge clamping', () => {
  const base = simulate(REPRESENTATIVE_SCENARIOS.repairedOrdinary!);
  const choice = simulate(REPRESENTATIVE_SCENARIOS.preservedHire!);
  const grab = (t: number) => {
    const m = createStripMock();
    drawStrip(m.ctx, 600, 250, base, choice, t, 'ru');
    return JSON.stringify(m.ops);
  };

  const seq = [0, 600, 90, 240, 0, 600].map(grab);
  assert.equal(seq[0], seq[4]);
  assert.equal(seq[1], seq[5]);
  assert.equal(grab(-20), seq[0]);
  assert.equal(grab(9999), grab(LAST_TICK));
  assert.equal(grab(Number.NaN), seq[0]);
});

test('drawStrip phone (310x180) and desktop (600x250) layouts stay bounded with zero text collisions', () => {
  const orig = simulate(REPRESENTATIVE_SCENARIOS.original!);
  const preserved = simulate(REPRESENTATIVE_SCENARIOS.preservedHire!);
  const repOrd = simulate(REPRESENTATIVE_SCENARIOS.repairedOrdinary!);
  const complete = simulate(REPRESENTATIVE_SCENARIOS.complete!);
  const redundant = simulate(REPRESENTATIVE_SCENARIOS.redundant!);
  const tie = simulate(REPRESENTATIVE_SCENARIOS.tieCase!);
  const noEvStub: Run = { ...orig, events: [], markTick: null, smokeTick: null };

  const pairs: readonly [string, Run, Run][] = [
    ['orig-vs-preserved', orig, preserved],
    ['ord-vs-preserved', repOrd, preserved],
    ['identical', complete, redundant],
    ['tie', orig, tie],
    ['no-events', noEvStub, noEvStub],
  ];

  for (const [w, h] of [[310, 180], [600, 250]] as const) {
    const layout = computeStripLayout(w, h);
    assert.equal(layout.tracks.length, 3);
    for (const lang of ['ru', 'en'] as const) {
      for (const [name, b, c] of pairs) {
        const m = createStripMock();
        drawStrip(m.ctx, w, h, b, c, name === 'tie' ? 494 : 600, lang);
        assert.equal(m.getSaveDepth(), 0);

        for (const tb of m.textBoxes) {
          assert.ok(
            tb.x >= -1 && tb.y >= -1 && tb.x + tb.w <= w + 1.5 && tb.y + tb.h <= h + 1.5,
            `strip text out of bounds [${w}x${h} ${lang} ${name}]: "${tb.text}" (${tb.x.toFixed(1)},${tb.y.toFixed(1)},${tb.w.toFixed(1)}x${tb.h.toFixed(1)})`,
          );
        }

        for (let i = 0; i < m.textBoxes.length; i++) {
          for (let j = i + 1; j < m.textBoxes.length; j++) {
            const a = m.textBoxes[i]!;
            const bBox = m.textBoxes[j]!;
            assert.ok(
              !overlaps(a, bBox, 1.0),
              `strip text overlap [${w}x${h} ${lang} ${name}]: "${a.text}" vs "${bBox.text}"`,
            );
          }
        }

        if (name === 'identical') {
          assert.ok(m.textBoxes.some((tb) => /IDENTICAL|СОВПАДАЮТ/.test(tb.text)));
        }
      }
    }
  }
});

test('stripReadout localized RU/EN descriptions have no NaN or undefined', () => {
  const base = simulate(REPRESENTATIVE_SCENARIOS.original!);
  const choice = simulate(REPRESENTATIVE_SCENARIOS.repairedOrdinary!);
  const ru = stripReadout(base, choice, 900, 'ru');
  const en = stripReadout(base, choice, 900, 'en');
  assert.match(ru, /Синхронная лента/);
  assert.match(ru, /прогар/);
  assert.match(en, /Twin strip chart/);
  assert.match(en, /breach/);
  assert.doesNotMatch(ru + en, /NaN|undefined/);
});
