import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { BASELINE, LAST_TICK, NIGHT, type Inputs } from '../../src/contracts/index';
import { simulate } from '../../src/sim/index';
import { encodeReceipt, RECEIPT_BUDGET_LIMIT } from '../../src/engineering/receipt';
import { historyView } from '../../src/director/score';
import { streetAt, type StreetReading } from '../../src/director/streetTime';
import { createCondensate, evaluateCondensate } from '../../src/condensate/index';

// Exact G8 jet routes & verified static hits from src/street/street.ts and the C36 high-detail stream measurements
const JETS = [
  { start: [-20.86, 7.69, 6.78], target: [-6.93, 13.14, -1.66] },
  { start: [13, 10.61, 3.42], target: [5.95, 15.42, -4.7] },
  { start: [-22.89, 1.28, -12.4], target: [-13.79, 20.66, -20.7] },
] as const;

const REAL_HITS = [
  new T.Vector4(0, 0, 1, 0.731754), // Jet 0 -> cornice [-10.67, 13.99, 0.60]
  new T.Vector4(0, 0, 0, 2.0), // Jet 1 -> miss (u > 1)
  new T.Vector4(-1, 0, 0, 0.910989), // Jet 2 -> hall wall [-14.60, 19.53, -19.96]
];

function makeReading(overrides: Partial<StreetReading> = {}): StreetReading {
  const zero = { stage: 0, hall: 0, roof: 0 };
  return {
    time: 120,
    build: 1,
    age: 1,
    day: 0,
    twilight: 0,
    lamps: 0.3,
    attack: 1,
    water: 1,
    heat: zero,
    smoke: zero,
    soot: zero,
    fall: zero,
    foyer: { heat: 0, fall: 0, soot: 0 },
    sideSmoke: 0,
    strain: { stage: 0, hall: 0 },
    embers: { stage: 0, hall: 0 },
    release: { stage: -1, hall: -1 },
    ...overrides,
  };
}

test('contract, triangle/draw-call budgets, material flags, userData, and safe dispose', () => {
  for (const [quality, maxTris] of [
    ['low', 1300],
    ['high', 3600],
  ] as const) {
    const layer = createCondensate(JETS, quality);
    assert.ok(layer.root instanceof T.Group);
    assert.equal(layer.root.userData.evidence, 'invented');
    assert.ok(typeof layer.root.userData.basis === 'string' && layer.root.userData.basis.length > 0);
    assert.equal(layer.root.visible, false);

    const meshes: T.Mesh[] = [];
    layer.root.traverse((o) => {
      if (o instanceof T.Mesh) meshes.push(o);
    });
    assert.equal(meshes.length, 1);
    const mesh = meshes[0]!;
    const mat = mesh.material as T.ShaderMaterial;
    const tris = mesh.geometry.index!.count / 3;
    assert.ok(tris <= maxTris, `${quality} tris=${tris} > ${maxTris}`);
    assert.equal(mat.depthTest, true);
    assert.equal(mat.depthWrite, false);
    assert.equal(mat.transparent, true);

    const geoRef = mesh.geometry;
    const matRef = mesh.material;
    const hot = streetAt({ view: historyView(123.25) });
    layer.apply(hot, REAL_HITS, 1.6);
    assert.equal(layer.root.visible, true);
    assert.equal(mesh.geometry, geoRef);
    assert.equal(mesh.material, matRef);

    layer.dispose();
    assert.equal(layer.root.visible, false);
    assert.equal(layer.root.children.length, 0);
    // Repeated apply after dispose is a safe no-op
    layer.apply(hot, REAL_HITS, 1.6);
    assert.equal(layer.root.visible, false);
  }
});

test('real hot impacts, short reach, miss, cold stone, weak/strong monotonicity, and off-facade gating', () => {
  // Real hot chronicle frame t = 123.25: foyer=0.945, hall=1.0, roof=0.758, embH=1.0
  const hot = streetAt({ view: historyView(123.25) });
  const hotSamples = evaluateCondensate(JETS, hot, REAL_HITS, 1.6);
  assert.equal(hotSamples[0]!.active, true);
  assert.equal(hotSamples[0]!.zone, 'foyer');
  assert.ok(hotSamples[0]!.intensity > 0.7, `expected strong foyer steam, got ${hotSamples[0]!.intensity}`);

  assert.equal(hotSamples[1]!.active, false);
  assert.equal(hotSamples[1]!.intensity, 0); // miss u > 1

  assert.equal(hotSamples[2]!.active, true);
  assert.equal(hotSamples[2]!.zone, 'hall');
  assert.ok(hotSamples[2]!.intensity > 0.7, `expected strong hall steam, got ${hotSamples[2]!.intensity}`);

  // Short reach (water still in flight before hitting cornice/wall)
  const shortSamples = evaluateCondensate(JETS, hot, REAL_HITS, 0.8);
  assert.ok(shortSamples.every((x) => !x.active && x.intensity === 0));

  // Water off / near-zero valve
  const offSamples = evaluateCondensate(JETS, { ...hot, water: 0 }, REAL_HITS, 1.6);
  const trickleSamples = evaluateCondensate(JETS, { ...hot, water: 0.015 }, REAL_HITS, 1.6);
  assert.ok(offSamples.every((x) => !x.active && x.intensity === 0));
  assert.ok(trickleSamples.every((x) => !x.active && x.intensity === 0));

  // Cold stone despite intense distant stage fire (t = 114.61: stage=0.972, foyer=0, hall=0.004, embH=0)
  const coldStone = streetAt({ view: historyView(114.61) });
  const coldSamples = evaluateCondensate(JETS, coldStone, REAL_HITS, 1.6);
  assert.ok(coldSamples.every((x) => !x.active && x.intensity === 0));

  // Weak heat vs strong heat at real contact
  const weak = evaluateCondensate(
    JETS,
    makeReading({ foyer: { heat: 0.22, fall: 0, soot: 0 } }),
    REAL_HITS,
    1.6,
  )[0]!.intensity;
  const strong = evaluateCondensate(
    JETS,
    makeReading({ foyer: { heat: 0.92, fall: 0, soot: 0 } }),
    REAL_HITS,
    1.6,
  )[0]!.intensity;
  assert.ok(weak > 0 && weak < 0.25 && strong > 0.8 && weak < strong);

  // Far/pavement impact must stay strictly zero even under max heat
  const pavementRoute = [{ start: [-10, 5, 10], target: [-10, 0.1, 12] }];
  const pavementHit = [new T.Vector4(0, 1, 0, 0.8)];
  const pavementRes = evaluateCondensate(
    pavementRoute,
    makeReading({ foyer: { heat: 1, fall: 0, soot: 0 }, heat: { stage: 1, hall: 1, roof: 1 } }),
    pavementHit,
    1.6,
  );
  assert.equal(pavementRes[0]!.active, false);
  assert.equal(pavementRes[0]!.intensity, 0);
});

test('pause freeze, A->B->A determinism, invalid/boundary inputs, and zero mutation of Run/hits', () => {
  const layer = createCondensate(JETS, 'high');
  const mesh = layer.root.children[0] as T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  const hitCopy = REAL_HITS.map((v) => v.clone());
  const hotA = streetAt({ view: historyView(123.25) });
  const coldB = streetAt({ view: historyView(114.61) });
  const snapA = structuredClone(hotA);

  layer.apply(hotA, REAL_HITS, 1.6);
  const pos1 = (mesh.material.uniforms.hitPos!.value as T.Vector4[]).map((v) => v.clone());
  const t1 = mesh.material.uniforms.uTime!.value as number;

  // Pause hold: identical state yields bit-identical uniforms
  layer.apply(hotA, REAL_HITS, 1.6);
  assert.equal(mesh.material.uniforms.uTime!.value, t1);
  assert.deepEqual(mesh.material.uniforms.hitPos!.value, pos1);

  // A -> B -> A reversibility
  layer.apply(coldB, REAL_HITS, 1.6);
  assert.equal(layer.root.visible, false);
  layer.apply(hotA, REAL_HITS, 1.6);
  assert.equal(layer.root.visible, true);
  assert.equal(mesh.material.uniforms.uTime!.value, t1);
  assert.deepEqual(mesh.material.uniforms.hitPos!.value, pos1);

  // Inputs untouched
  assert.deepEqual(hotA, snapA);
  for (let i = 0; i < REAL_HITS.length; i++) assert.deepEqual(REAL_HITS[i], hitCopy[i]);

  // Boundary & invalid inputs never throw and safely hide
  for (const badTime of [Number.NaN, Number.POSITIVE_INFINITY, -100, 1e6]) {
    layer.apply({ ...hotA, time: badTime }, REAL_HITS, 1.6);
    assert.ok(Number.isFinite(mesh.material.uniforms.uTime!.value as number));
  }
  layer.apply(hotA, [new T.Vector4(Number.NaN, 0, 1, 0.5)], Number.NaN);
  assert.equal(layer.root.visible, false);
  layer.apply(hotA, [], 1.6);
  assert.equal(layer.root.visible, false);
  layer.dispose();
});

test('24+ admissible projects and split comparisons leave simulation untouched and stay clean on saved/baseline', () => {
  const inputs: Inputs[] = [
    NIGHT,
    { ...NIGHT, store: 'depot' },
    { ...NIGHT, water: 'pump' },
    { ...NIGHT, attic: 'partition' },
    { ...NIGHT, store: 'depot', water: 'pump' },
    { ...NIGHT, store: 'depot', attic: 'partition' },
    { ...NIGHT, water: 'pump', attic: 'partition' },
    { ...NIGHT, store: 'depot', water: 'pump', attic: 'partition' },
    { ...NIGHT, work: 'hire' },
    { ...NIGHT, work: 'delay' },
    { ...NIGHT, care: 'repair' },
    { ...NIGHT, fabric: 'treated' },
    { ...NIGHT, work: 'delay', fabric: 'treated', portalWidth: 12 },
    { ...NIGHT, work: 'delay', care: 'repair', fabric: 'ordinary' },
    { ...NIGHT, work: 'delay', care: 'repair', fabric: 'treated' },
    { ...NIGHT, work: 'delay', care: 'repair', fabric: 'treated', portalWidth: 12 },
    { ...NIGHT, work: 'delay', care: 'repair', fabric: 'treated', portalWidth: 13.2 },
    { ...NIGHT, initialFit: 1, care: 'repair', fabric: 'treated' },
    { ...NIGHT, care: 'neglect', portalWidth: 12 },
    { ...NIGHT, care: 'neglect', portalWidth: 12, legacyRoof: true },
    { ...NIGHT, seed: 1821 },
    { ...NIGHT, seed: 2026 },
    BASELINE,
    { ...BASELINE, seating: 'cane', aisles: 'side' },
  ];

  const codes = new Set<string>();
  for (const input of inputs) {
    const code = encodeReceipt({ input, tick: 976, angle: 'house', guess: 'mark-first', split: 0.5 });
    codes.add(code);
    const run = simulate(input);
    assert.ok(run.estimate.cost <= RECEIPT_BUDGET_LIMIT);
    const savedBefore = run.saved;
    const eventsBefore = structuredClone(run.events);

    let maxInt = 0;
    for (let t = 0; t <= LAST_TICK; t += 15) {
      const s = streetAt({ view: { ...historyView(114), time: t / 30 }, run, frame: run.at(t) });
      const res = evaluateCondensate(JETS, s, REAL_HITS, s.water > 0.01 ? 1.6 : 0);
      for (const item of res) maxInt = Math.max(maxInt, item.intensity);
    }

    if (input.period !== '1873' || (input.work === 'delay' && input.care === 'repair' && input.fabric === 'treated')) {
      assert.equal(maxInt, 0, `expected zero condensate for saved/baseline run`);
    }
    assert.equal(run.saved, savedBefore);
    assert.deepEqual(run.events, eventsBefore);
  }
  assert.ok(codes.size >= 24);
});
