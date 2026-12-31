import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAST_TICK, type Run } from '../../src/contracts/index';
import { simulate } from '../../src/sim/index';
import {
  REPRESENTATIVE_SCENARIOS,
  computeSectionLayout,
  drawSection,
  extractSectionMetrics,
  sectionReadout,
} from '../../src/engineering/index';

interface TextBox {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface RecordedOp {
  op: string;
  args: readonly unknown[];
}

function parseFontPx(font: string): number {
  const m = /(\d+(?:\.\d+)?)px/.exec(font);
  return m ? Number(m[1]) : 10;
}

function createMockCanvasContext() {
  const ops: RecordedOp[] = [];
  const textBoxes: TextBox[] = [];
  const fullFills: RecordedOp[] = [];
  let saveDepth = 0;

  interface State {
    fillStyle: string;
    strokeStyle: string;
    lineWidth: number;
    font: string;
    textAlign: CanvasTextAlign;
    textBaseline: CanvasTextBaseline;
    lineDash: number[];
  }

  let state: State = {
    fillStyle: '#112233',
    strokeStyle: '#445566',
    lineWidth: 2.5,
    font: '14px sans-serif',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    lineDash: [3, 3],
  };
  const stack: State[] = [];

  const measureText = (text: string) => {
    const px = parseFontPx(state.font);
    const isMono = /mono|courier|consolas/i.test(state.font);
    const charW = px * (isMono ? 0.56 : 0.50);
    return { width: text.length * charW } as TextMetrics;
  };

  const recordText = (text: string, x: number, y: number) => {
    const px = parseFontPx(state.font);
    const w = measureText(text).width;
    const h = px * 0.95;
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

    save() {
      saveDepth++;
      stack.push({ ...state, lineDash: [...state.lineDash] });
      ops.push({ op: 'save', args: [] });
    },
    restore() {
      saveDepth--;
      const prev = stack.pop();
      if (prev) state = prev;
      ops.push({ op: 'restore', args: [] });
    },
    clearRect(x: number, y: number, w: number, h: number) {
      ops.push({ op: 'clearRect', args: [x, y, w, h] });
    },
    fillRect(x: number, y: number, w: number, h: number) {
      const rec = { op: 'fillRect', args: [x, y, w, h, state.fillStyle] };
      ops.push(rec);
      fullFills.push(rec);
    },
    strokeRect(x: number, y: number, w: number, h: number) {
      ops.push({ op: 'strokeRect', args: [x, y, w, h, state.strokeStyle, state.lineWidth] });
    },
    beginPath() { ops.push({ op: 'beginPath', args: [] }); },
    closePath() { ops.push({ op: 'closePath', args: [] }); },
    clip() { ops.push({ op: 'clip', args: [] }); },
    rect(x: number, y: number, w: number, h: number) { ops.push({ op: 'rect', args: [x, y, w, h] }); },
    moveTo(x: number, y: number) { ops.push({ op: 'moveTo', args: [Math.round(x * 100) / 100, Math.round(y * 100) / 100] }); },
    lineTo(x: number, y: number) { ops.push({ op: 'lineTo', args: [Math.round(x * 100) / 100, Math.round(y * 100) / 100] }); },
    quadraticCurveTo(cpx: number, cpy: number, x: number, y: number) {
      ops.push({ op: 'quadraticCurveTo', args: [cpx, cpy, x, y] });
    },
    arc(x: number, y: number, r: number, a0: number, a1: number) {
      ops.push({ op: 'arc', args: [Math.round(x * 100) / 100, Math.round(y * 100) / 100, r, a0, a1] });
    },
    fill() { ops.push({ op: 'fill', args: [state.fillStyle] }); },
    stroke() { ops.push({ op: 'stroke', args: [state.strokeStyle, state.lineWidth] }); },
    setLineDash(segments: number[]) {
      state.lineDash = [...segments];
      ops.push({ op: 'setLineDash', args: [...segments] });
    },
    measureText,
    fillText(text: string, x: number, y: number) {
      recordText(text, x, y);
      ops.push({ op: 'fillText', args: [text, Math.round(x * 100) / 100, Math.round(y * 100) / 100, state.font] });
    },
    strokeText(text: string, x: number, y: number) {
      recordText(text, x, y);
      ops.push({ op: 'strokeText', args: [text, x, y] });
    },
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

function boxesOverlap(a: TextBox, b: TextBox, margin = 0.5): boolean {
  return (
    a.x + a.w - margin > b.x &&
    b.x + b.w - margin > a.x &&
    a.y + a.h - margin > b.y &&
    b.y + b.h - margin > a.y
  );
}

test('exact exported API signature and zero side effects on caller context', () => {
  const fn: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    run: Run,
    tick: number,
    lang: 'ru' | 'en',
  ) => void = drawSection;
  const ro: (run: Run, tick: number, lang: 'ru' | 'en') => string = sectionReadout;
  assert.equal(typeof fn, 'function');
  assert.equal(typeof ro, 'function');

  const run = simulate(REPRESENTATIVE_SCENARIOS.original!);
  const mock = createMockCanvasContext();
  const before = mock.getState();

  fn(mock.ctx, 620, 300, run, 900, 'en');

  assert.equal(mock.getSaveDepth(), 0, 'save/restore must stay balanced');
  assert.deepEqual(mock.getState(), before, 'caller context properties must be unchanged');
  assert.equal(mock.ops[0]?.op, 'save');
  assert.equal(mock.ops[1]?.op, 'clearRect');

  // Verify canvas stays transparent (no full-viewport opaque paper fill)
  const opaqueFull = mock.fullFills.filter((rec) => {
    const [, , w, h, color] = rec.args as [number, number, number, number, string];
    return w >= 600 && h >= 280 && !color.startsWith('rgba');
  });
  assert.equal(opaqueFull.length, 0, 'must not paint opaque full-canvas background');
});

test('deterministic seek rendering 0->600->90->240->0->600 and safe tick clamping', () => {
  const run = simulate(REPRESENTATIVE_SCENARIOS.intermediate!);
  const capture = (tick: number) => {
    const m = createMockCanvasContext();
    drawSection(m.ctx, 620, 300, run, tick, 'ru');
    return JSON.stringify(m.ops);
  };

  const seq = [0, 600, 90, 240, 0, 600].map(capture);
  assert.equal(seq[0], seq[4], 'tick 0 after seeking must match initial tick 0');
  assert.equal(seq[1], seq[5], 'tick 600 after seeking must match earlier tick 600');
  assert.equal(capture(599.7), seq[1], 'fractional tick rounds consistently');
  assert.equal(capture(-100), seq[0], 'negative tick clamps to 0');
  assert.equal(capture(99999), capture(LAST_TICK), 'overflow tick clamps to LAST_TICK');
  assert.equal(capture(Number.NaN), seq[0], 'NaN tick clamps to 0');
});

test('tracer and gap-transfer patterns vanish at zero and respect closed portal', () => {
  const orig = simulate(REPRESENTATIVE_SCENARIOS.original!);
  const m0 = createMockCanvasContext();
  drawSection(m0.ctx, 620, 300, orig, 0, 'en');
  // At tick 0 smoke is 0 across all zones; no graphite smoke tint should be drawn
  const smokeFills0 = m0.fullFills.filter((f) => String(f.args[4]).startsWith('rgba(47, 55, 63'));
  assert.equal(smokeFills0.length, 0, 'no tracer stipple wash at tick 0');

  const preserved = simulate(REPRESENTATIVE_SCENARIOS.preservedHire!);
  const mClosed = createMockCanvasContext();
  drawSection(mClosed.ctx, 620, 300, preserved, 600, 'en');
  const metClosed = extractSectionMetrics(preserved, 600);
  assert.equal(metClosed.frame.gapM, 0);
  // No gap dimension readout or open airflow arrows when fully sealed
  const gapTexts = mClosed.textBoxes.filter((tb) => /^\d+\.\d m$/.test(tb.text));
  assert.equal(gapTexts.length, 0, 'gap dimension label must vanish when gap is 0');
});

test('phone (310x175) and desktop (620x300) layouts stay inside bounds without text collisions', () => {
  const sizes: readonly [number, number][] = [
    [310, 175],
    [620, 300],
  ];
  const langs: readonly ('ru' | 'en')[] = ['ru', 'en'];
  const ticks = [0, 347, 494, 600, 1200, 1800];
  const scenarioKeys = ['original', 'extra', 'repairedOrdinary', 'preservedHire', 'tieCase'] as const;

  for (const [w, h] of sizes) {
    const layout = computeSectionLayout(w, h);
    assert.ok(layout.plotW > 100 && layout.plotH > 80);

    for (const lang of langs) {
      for (const key of scenarioKeys) {
        const run = simulate(REPRESENTATIVE_SCENARIOS[key]!);
        for (const tick of ticks) {
          const mock = createMockCanvasContext();
          drawSection(mock.ctx, w, h, run, tick, lang);
          assert.equal(mock.getSaveDepth(), 0);

          for (const tb of mock.textBoxes) {
            assert.ok(
              tb.x >= -1 && tb.y >= -1 && tb.x + tb.w <= w + 1.5 && tb.y + tb.h <= h + 1.5,
              `text out of bounds [${w}x${h} ${lang} ${key}@${tick}]: "${tb.text}" (${tb.x.toFixed(1)},${tb.y.toFixed(1)},${tb.w.toFixed(1)}x${tb.h.toFixed(1)})`,
            );
          }

          for (let i = 0; i < mock.textBoxes.length; i++) {
            for (let j = i + 1; j < mock.textBoxes.length; j++) {
              const a = mock.textBoxes[i]!;
              const b = mock.textBoxes[j]!;
              assert.ok(
                !boxesOverlap(a, b, 1.0),
                `text overlap [${w}x${h} ${lang} ${key}@${tick}]: "${a.text}" vs "${b.text}"`,
              );
            }
          }
        }
      }
    }
  }
});

test('sectionReadout produces localized accessible descriptions distinguishing delayed box probe', () => {
  const orig = simulate(REPRESENTATIVE_SCENARIOS.original!);
  const preserved = simulate(REPRESENTATIVE_SCENARIOS.preservedHire!);

  const ruOrig = sectionReadout(orig, 900, 'ru');
  const enOrig = sectionReadout(orig, 900, 'en');
  assert.match(ruOrig, /наблюдение в ложе.*лаг/i);
  assert.match(ruOrig, /452/);
  assert.match(enOrig, /delayed box probe/i);
  assert.match(enOrig, /452/);
  assert.doesNotMatch(ruOrig + enOrig, /NaN|undefined/);

  // Under P4's conservative containment rule, preservedHire reaches sustained containment at tick 838.
  const ruPres600 = sectionReadout(preserved, 600, 'ru');
  const enPres600 = sectionReadout(preserved, 600, 'en');
  assert.match(ruPres600, /порог не достигнут/i);
  assert.match(ruPres600, /не удержан/i);
  assert.match(enPres600, /unreached/i);
  assert.match(enPres600, /uncontained/i);

  const ruPres900 = sectionReadout(preserved, 900, 'ru');
  const enPres900 = sectionReadout(preserved, 900, 'en');
  assert.match(ruPres900, /удержан/i);
  assert.match(enPres900, /contained/i);
});

test('P1 numerical regression lock: key ticks and outcomes unchanged', () => {
  const original = simulate(REPRESENTATIVE_SCENARIOS.original!);
  const extra = simulate(REPRESENTATIVE_SCENARIOS.extra!);
  const preserved = simulate(REPRESENTATIVE_SCENARIOS.preservedHire!);
  const tie = simulate(REPRESENTATIVE_SCENARIOS.tieCase!);

  assert.equal(original.markTick, null);
  assert.equal(original.smokeTick, 452);
  assert.equal(original.saved, false);

  assert.equal(extra.smokeTick, 484);
  assert.equal(extra.at(LAST_TICK).zones.hall.damage, 'repairable');

  assert.equal(preserved.markTick, 347);
  assert.equal(preserved.smokeTick, null);
  assert.equal(preserved.saved, true);

  assert.equal(tie.markTick, 494);
  assert.equal(tie.smokeTick, 494);
});
