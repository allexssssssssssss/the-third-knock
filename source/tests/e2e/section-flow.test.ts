import test from 'node:test';
import assert from 'node:assert/strict';
import { BASELINE, LAST_TICK, NIGHT, SITE, type Run } from '../../src/contracts';
import { getRunTelemetry, openStageFire, roofExchange, simulate } from '../../src/sim';
import { registerRunTelemetry } from '../../src/sim/telemetry';
import { fractureAt, LAMP_DROP_M } from '../../src/kinetics/fracture';
import { decodeReceipt, encodeReceipt } from '../../src/engineering/receipt';
import { pathSample } from '../../src/engineering/path';
import {
  computeSectionLayout, drawSection, extractSectionMetrics, sectionReadout, SECTION_PALETTE as ink,
} from '../../src/engineering/section';

const modern = simulate(NIGHT);
const legacy = simulate({ ...NIGHT, legacyRoof: true });
const q = getRunTelemetry(modern)!;
const at = (t: number) => modern.at(t).zones;
type Point = [number, number];
type Stroke = { color: string; path: Point[]; dash: number[] };

/** Record only actual drawn geometry. Colour alone would also count damage
 * symbols, the jam wedge or the legend as active transfer arrows. */
function sample(run: Run, tick: number, lang: 'ru' | 'en' = 'ru', w = 620, h = 300) {
  const L = computeSectionLayout(w, h);
  const fills: Stroke[] = [], strokes: Stroke[] = [], labels: string[] = [];
  let path: Point[] = [], dash: number[] = [];
  const stack: {fillStyle:string;strokeStyle:string;dash:number[]}[] = [];
  const recorder = {
    fillStyle: '', strokeStyle: '',
    save() { stack.push({ fillStyle: this.fillStyle, strokeStyle: this.strokeStyle, dash }); },
    restore() { const s = stack.pop()!; this.fillStyle = s.fillStyle; this.strokeStyle = s.strokeStyle; dash = s.dash; },
    setLineDash(d: number[]) { dash = d; },
    beginPath() { path = []; },
    moveTo(x: number, y: number) { path.push([x, y]); },
    lineTo(x: number, y: number) { path.push([x, y]); },
    fill() { fills.push({ color: this.fillStyle, path, dash }); },
    stroke() { strokes.push({ color: this.strokeStyle, path, dash }); },
    fillText(s: string) { labels.push(s); },
    measureText(s: string) { return { width: s.length * 5 }; },
  };
  const ctx = new Proxy(recorder, {get(target,key) { return Reflect.get(target,key) ?? (() => {}); }});
  drawSection(ctx as unknown as CanvasRenderingContext2D, w, h, run, tick, lang);
  assert.equal(stack.length, 0);
  const lamp = fills.find(f => f.path.length === 6 && f.path[0]![0] === L.toX(SITE.lamp[2]));
  const forward = fills.filter(({path:p}) => p.length === 3 && p[0]![0] > p[1]![0] &&
    p[1]![0] === p[2]![0] && p[0]![0] > L.toX(0) && p[0]![0] < L.toX(3.7));
  const up = fills.filter(({path:p,color}) => color === ink.savedGreen && p.length === 3 &&
    p[0]![1] < p[1]![1] && p[1]![1] === p[2]![1] && p[0]![1] < L.toY(SITE.hallHeight));
  return {
    labels, L, strokes, up, lamp,
    smoke: forward.filter(f => f.color === ink.smokeInk),
    heat: forward.filter(f => f.color === ink.oxblood),
    flame: fills.some(f => f.path.length === 3 && f.path[0]![0] === L.toX(SITE.ignition[2])),
  };
}

test('section follows the positive hall heating term and tracer ledger, including the one-step stagger', () => {
  const expected = [
    [0, 0, 0], [1, 1, 1], [400, 1, 1], [900, 2, 2], [1504, 2, 2],
    [1505, 2, 0], [1506, 2, 0], [1535, 2, 0], [1536, 0, 0], [1586, 0, 0], [1800, 0, 0],
  ] as const;
  assert.ok(at(1505).stage.heat > at(1505).hall.heat && at(1505).stage.heat < at(1504).hall.heat);
  assert.ok(at(1800).stage.smoke > 0 && at(1800).stage.heat > 0);
  for (const [w,h] of [[310,175],[620,300],[820,443]] as const) {
    for (const [t,s,hCount] of expected) {
      const graph = sample(modern,t,'ru',w,h);
      assert.equal(graph.smoke.length, s, 'smoke at '+t);
      assert.equal(graph.heat.length, hCount, 'heat at '+t);
      assert.equal(graph.flame, q.fire[t]! > 0.012);
      assert.equal(s > 0, pathSample(modern,t).ratePerSec.stageToHall > 1e-12);
      for (const a of [...graph.smoke, ...graph.heat]) {
        const y = a.path[0]![1];
        const shaft = graph.strokes.find(v => v.color === a.color && v.path.length === 2 &&
          v.path[0]![1] === y && v.path[1]![1] === y && v.path[0]![0] < graph.L.toX(0) && v.path[1]![0] > graph.L.toX(0));
        assert.ok(shaft);
        assert.equal(shaft.dash.length > 0, a.color === ink.oxblood);
        assert.equal(a.dash.length > 0, a.color === ink.oxblood);
      }
    }
  }
  assert.match(sectionReadout(modern,1504,'en'),/receives smoke and heat/);
  assert.match(sectionReadout(modern,1505,'ru'),/поступает дым\./);
  assert.match(sectionReadout(modern,1536,'en'),/No stage-to-hall transfer/);
});

test('the first new breach carries tracer now and can supply heat only on the following step', () => {
  const first = q.breach.findIndex(v => v > 0);
  assert.ok(first > 0);
  const graph = sample(modern,first);
  assert.equal(graph.heat.length, 1);
  assert.equal(graph.smoke.length, 2);
  const open = q.breach.findIndex((v,t) => t > first && v > 0.001);
  assert.equal(sample(modern,open).heat.length,2);
  const shut = simulate({...NIGHT,work:'delay',care:'repair',fabric:'treated'});
  const sealed = sample(shut,600);
  assert.equal(shut.at(600).gapM,0);
  assert.equal(sealed.smoke.length + sealed.heat.length,0);
  const damaged = simulate({...NIGHT,work:'hire',care:'repair',fabric:'ordinary'});
  assert.equal(damaged.at(1200).gapM,0);
  assert.ok(getRunTelemetry(damaged)!.breach[1200]! > 0.001);
  assert.ok(sample(damaged,1200).labels.includes('ПРОГАР'));
  assert.ok(sample(damaged,1200,'en').labels.includes('BREACH'));
});

test('extra exhaust points straight up across the active roof and is absent for the fixed-vent model', () => {
  for (const r of [modern, legacy, simulate(BASELINE), openStageFire()]) {
    for (const [w,h] of [[310,175],[620,300]] as const) {
      for (const t of [0,1561,1585,1586,1618,1648,LAST_TICK,1585,1586]) {
        const {extraPerSec,opening} = roofExchange(r,t);
        const active = r === modern && t >= 1586;
        assert.equal(extraPerSec > 0 && opening > 0, active);
        const graph = sample(r,t,'en',w,h);
        assert.equal(graph.up.length, Number(active));
        assert.equal(graph.labels.includes('outflow'), active);
        assert.equal(graph.labels.includes('smoke') && graph.labels.includes('heat'),true);
        assert.equal(sectionReadout(r,t,'en').includes('vents up'), active);
        assert.equal(sectionReadout(r,t,'ru').includes('дым уходит вверх'), active);
        if (!active) continue;
        const [[x,y],l,rt] = graph.up[0]!.path as [Point,Point,Point];
        assert.equal(l[0] + rt[0], x * 2);
        const ceiling = graph.L.toY(SITE.hallHeight);
        assert.ok(x > graph.L.toX(0) && x < graph.L.toX(SITE.hallDepth));
        assert.ok(y < ceiling && y > graph.L.headerH);
        assert.ok(graph.strokes.some(s => s.color === ink.savedGreen && s.path.length === 2 &&
          s.path[0]![0] === x && s.path[1]![0] === x && s.path[0]![1] > ceiling && s.path[1]![1] < ceiling));
      }
    }
  }
});

test('an open roof without an extra transfer cannot borrow the ordinary vent arrow', () => {
  const empty = Object.freeze({ ...modern });
  registerRunTelemetry(empty, { ...q, roof: { ...q.roof!, extraExhaust: new Float64Array(LAST_TICK + 1) } });
  const exchange = roofExchange(empty, LAST_TICK);
  assert.ok(exchange.opening === 1 && exchange.exhaustPerSec > 0 && exchange.extraPerSec === 0);
  assert.equal(sample(empty, LAST_TICK).up.length, 0);
  assert.ok(!sample(empty, LAST_TICK).labels.includes('отвод'));
  assert.doesNotMatch(sectionReadout(empty, LAST_TICK, 'en'), /vents up/);
});

test('readout keeps the first observation while the reticle follows the current concentration', () => {
  const r=simulate({...NIGHT,portalWidth:13.2,work:'delay',care:'repair',fabric:'treated'});
  assert.equal(r.smokeTick,696);
  assert.ok(extractSectionMetrics(r,1800).boxDetectedNow);
  assert.match(sectionReadout(r,1800,'ru'),/тике 696 .*сейчас ниже порога/);
  assert.match(sectionReadout(r,1800,'en'),/tick 696 .*now below threshold/);
  const reticle = (t:number) => sample(r,t).strokes.some(s => s.color === ink.oxblood && s.path.length===8);
  assert.equal(reticle(695), false);
  assert.equal(reticle(696), true);
  assert.equal(reticle(1800), false);
  assert.equal(reticle(696), true);
});

test('drop and release follow fracture time through non-monotonic seeks on both versions', () => {
  for (const run of [legacy,modern,simulate({...NIGHT,work:'delay',care:'repair',fabric:'treated'})]) {
    for (const t of [0,1573,1574,1586,1618,1800,1592,0,1800]) {
      const g=sample(run,t);
      const fall=fractureAt(run,t).fall.lamp;
      const x=g.L.toX(SITE.lamp[2]);
      assert.equal(g.lamp?.path[3]?.[1], g.L.toY(SITE.lampBottom - LAMP_DROP_M * fall));
      const chain=g.strokes.some(s=>s.path.length===2 && s.path[0]![0]===x && s.path[0]![1]===g.L.toY(SITE.rosette[1]) && s.path[1]![0]===x);
      assert.equal(chain,fall===0);
    }
  }
});

test('receipt version and current tick alone select the extra outlet, including seek after hide', () => {
  const code='ttk3-aio000-2_3-12.6-1873-1800-m-500-';
  for (const version of ['ttk3','ttk4','ttk3','ttk4']) {
    for (const angle of ['house','guide','stage','box','bird','court6']) {
      const raw=code.replace('ttk3',version)+angle;
      const receipt=decodeReceipt(raw)!;
      assert.equal(encodeReceipt(receipt),raw);
      const run=simulate(receipt.input);
      const end=sample(run,1800);
      assert.equal(end.up.length,Number(version==='ttk4'));
      assert.equal(sample(run,0).up.length,0);
      assert.equal(sample(run,1800,'ru',0,0).labels.length,0);
      assert.equal(sample(run,1800,'ru',620,0).labels.length,0);
      assert.deepEqual(sample(run,1800).labels,end.labels);
    }
  }
});
