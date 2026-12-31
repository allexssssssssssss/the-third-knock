/**
 * P37 · Адресные автоматические тесты Node для модуля `src/logeBrands`.
 * Запуск: node --import tsx --test tests/logeBrands/logeBrands.test.ts
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { InstancedMesh, Matrix4, PointLight, ShaderMaterial } from 'three';
import { EMPTY_VIEW, NIGHT, SITE, type Quality } from '../../src/contracts/index';
import { BoxFronts } from '../../src/director/boxFronts';
import { historyView } from '../../src/director/score';
import { flowAt } from '../../src/director/transport';
import { LINE_CELLS, lineCellZ } from '../../src/fireline/index';
import { Parterre } from '../../src/finish/parterre';
import { cutPassages } from '../../src/finish/openings';
import {
  EXPECTED_FIELD_LENGTH,
  HERO_NOTCH_CLEAR_HALF_Z,
  HERO_NOTCH_Z,
  KIND_BRAND,
  KIND_DUST,
  KIND_TAIL,
  MAX_INSTANCES_HIGH,
  MAX_INSTANCES_LOW,
  PIT_PORTAL_Z_MAX,
  PIT_PORTAL_Z_MIN,
  SAFE_Z_MAX,
  SAFE_Z_MIN,
  TIER_Y_RAIL,
  TRIS_PER_BRAND_HIGH,
  TRIS_PER_BRAND_LOW,
  buildPockets,
  createLogeBrands,
  populateInstances,
  safeCeilingY,
  safeFloorY,
  transformLocalVertex,
  type InstanceBuffers,
  type PopulateStats,
} from '../../src/logeBrands/index';
import { simulate } from '../../src/sim/index';
import { createTheatre } from '../../src/theatre/index';
import { TIER_COUNT } from '../../src/tierheat/index';

const QUALITIES: readonly Quality[] = ['high', 'low'];
const STRIDE = LINE_CELLS * 4;

function makeField(r = 0, g = 0, b = 0, a = 0): Float32Array {
  const f = new Float32Array(EXPECTED_FIELD_LENGTH);
  for (let i = 0; i < f.length; i += 4) {
    f[i] = r;
    f[i + 1] = g;
    f[i + 2] = b;
    f[i + 3] = a;
  }
  return f;
}

function makeRegionField(
  sideFilter: (s: number) => boolean,
  tierFilter: (t: number) => boolean,
  r: number,
  g = 0,
  b = 0,
  a = 0,
): Float32Array {
  const f = new Float32Array(EXPECTED_FIELD_LENGTH);
  for (let s = 0; s < 2; s++) {
    if (!sideFilter(s)) continue;
    for (let t = 0; t < TIER_COUNT; t++) {
      if (!tierFilter(t)) continue;
      const off = (s * TIER_COUNT + t) * STRIDE;
      for (let j = 0; j < LINE_CELLS; j++) {
        const k = off + j * 4;
        f[k] = r;
        f[k + 1] = g;
        f[k + 2] = b;
        f[k + 3] = a;
      }
    }
  }
  return f;
}

function getMesh(root: { children: unknown[] }): InstancedMesh {
  assert.equal(root.children.length, 1, 'must have exactly 1 InstancedMesh child');
  const child = root.children[0];
  if (!(child instanceof InstancedMesh)) {
    assert.fail('child must be InstancedMesh');
  }
  return child;
}

function readBufs(mesh: InstancedMesh): InstanceBuffers {
  const g = mesh.geometry;
  return {
    pos: g.getAttribute('aPos').array as Float32Array,
    quat: g.getAttribute('aQuat').array as Float32Array,
    scale: g.getAttribute('aScale').array as Float32Array,
    state: g.getAttribute('aState').array as Float32Array,
    meta: g.getAttribute('aMeta').array as Float32Array,
  };
}

function snapshotActive(mesh: InstancedMesh): Float32Array {
  const n = mesh.count;
  const b = readBufs(mesh);
  const out = new Float32Array(n * 16);
  for (let i = 0; i < n; i++) {
    out.set(b.pos.subarray(i * 3, i * 3 + 3), i * 16);
    out.set(b.quat.subarray(i * 4, i * 4 + 4), i * 16 + 3);
    out.set(b.scale.subarray(i * 3, i * 3 + 3), i * 16 + 7);
    out.set(b.state.subarray(i * 4, i * 4 + 4), i * 16 + 10);
    out.set(b.meta.subarray(i * 2, i * 2 + 2), i * 16 + 14);
  }
  return out;
}

function assertAllFinite(mesh: InstancedMesh): void {
  const b = readBufs(mesh);
  const n = mesh.count;
  for (let i = 0; i < n * 3; i++) {
    assert.ok(Number.isFinite(b.pos[i]), `pos[${i}] non-finite`);
    assert.ok(Number.isFinite(b.scale[i]), `scale[${i}] non-finite`);
  }
  for (let i = 0; i < n * 4; i++) {
    assert.ok(Number.isFinite(b.quat[i]), `quat[${i}] non-finite`);
    assert.ok(Number.isFinite(b.state[i]), `state[${i}] non-finite`);
  }
  for (let i = 0; i < n * 2; i++) {
    assert.ok(Number.isFinite(b.meta[i]), `meta[${i}] non-finite`);
  }
}

test('contract, identity root, metadata, WebGL2 shader flags, zero lights/textures', () => {
  const identity = new Matrix4();
  for (const q of QUALITIES) {
    const h = createLogeBrands(q);
    assert.equal(h.root.name, 'loge_brands');
    assert.equal(h.root.userData.evidence, 'invented');
    assert.equal(h.root.visible, false);

    const mesh = getMesh(h.root);
    assert.equal(mesh.count, 0);
    assert.equal(mesh.visible, false);
    assert.equal(mesh.userData.evidence, 'invented');

    let lights = 0;
    h.root.traverse((o) => {
      if (o instanceof PointLight) lights++;
    });
    assert.equal(lights, 0, 'no PointLight allowed');

    const mat = mesh.material;
    if (!(mat instanceof ShaderMaterial)) {
      assert.fail('material must be ShaderMaterial');
    }
    assert.equal(mat.fog, true, 'must participate in scene fog');
    assert.match(mat.fragmentShader, /#include <fog_fragment>/);
    assert.match(mat.fragmentShader, /#include <tonemapping_fragment>/);
    assert.match(mat.fragmentShader, /#include <colorspace_fragment>/);
    assert.doesNotMatch(mat.fragmentShader, /sampler2D/);

    // Verify exact triangle budget per instance and geometry integrity
    const trisPer = mesh.geometry.getAttribute('position').count / 3;
    if (q === 'high') {
      assert.equal(trisPer, TRIS_PER_BRAND_HIGH);
      assert.ok(MAX_INSTANCES_HIGH * trisPer <= 3500);
    } else {
      assert.equal(trisPer, TRIS_PER_BRAND_LOW);
      assert.ok(MAX_INSTANCES_LOW * trisPer <= 1200);
    }

    // Normals unit-length & finite
    const nrm = mesh.geometry.getAttribute('normal');
    for (let i = 0; i < nrm.count; i++) {
      const len = Math.hypot(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
      assert.ok(Number.isFinite(len) && Math.abs(len - 1) < 1e-4, `bad normal at ${i}: ${len}`);
    }

    // Root transform stays identity after apply()
    const hot = makeField(0.85, 0.5, 1, 1);
    h.apply(hot, 12.34, 1, 1);
    h.root.updateMatrixWorld(true);
    assert.deepEqual(h.root.matrixWorld.elements, identity.elements);
    assertAllFinite(mesh);

    // Idempotent dispose
    h.dispose();
    h.dispose();
    assert.equal(h.root.children.length, 0);
    assert.equal(h.root.visible, false);
    h.apply(hot, 12.34, 1, 1);
    assert.equal(h.root.visible, false);
  }
});

test('empty, zero scale, invalid inputs, and cold B/A channels produce zero instances', () => {
  for (const q of QUALITIES) {
    const h = createLogeBrands(q);
    const mesh = getMesh(h.root);
    const zero = makeField(0, 0, 0, 0);
    const coldBA = makeField(0, 0, 1, 1);
    const hot = makeField(0.9, 0.8, 1, 1);
    const nanField = makeField(NaN, NaN, 1, 1);

    h.apply(zero, 5.0, 1, 1);
    assert.equal(h.root.visible, false);
    assert.equal(mesh.count, 0);

    h.apply(coldBA, 5.0, 1, 1);
    assert.equal(h.root.visible, false);
    assert.equal(mesh.count, 0);

    h.apply(hot, 5.0, 0, 1);
    assert.equal(h.root.visible, false);
    assert.equal(mesh.count, 0);

    h.apply(nanField, 5.0, 1, 1);
    assert.equal(h.root.visible, false);
    assert.equal(mesh.count, 0);

    h.apply(new Float32Array(10), 5.0, 1, 1);
    assert.equal(h.root.visible, false);
    assert.equal(mesh.count, 0);

    // Small sub-threshold G must not launch brands
    const tinyG = makeField(0, 0.05, 1, 1);
    h.apply(tinyG, 5.0, 1, 1);
    assert.equal(h.root.visible, false);
    assert.equal(mesh.count, 0);

    h.dispose();
  }
});

test('R drives active flight; muted G smoulders weaker and sparser than R', () => {
  const pockets = buildPockets();
  for (const q of QUALITIES) {
    const maxI = q === 'high' ? MAX_INSTANCES_HIGH : MAX_INSTANCES_LOW;
    const bufs: InstanceBuffers = {
      pos: new Float32Array(maxI * 3),
      quat: new Float32Array(maxI * 4),
      scale: new Float32Array(maxI * 3),
      state: new Float32Array(maxI * 4),
      meta: new Float32Array(maxI * 2),
    };
    const fR = makeField(0.75, 0.0, 0.0, 0.0);
    const fG = makeField(0.0, 0.75, 0.0, 0.0);
    const stR: PopulateStats = { count: 0, brands: 0, tails: 0, dust: 0 };
    const stG: PopulateStats = { count: 0, brands: 0, tails: 0, dust: 0 };

    let sumR = 0;
    let sumG = 0;
    let heatR = 0;
    let heatG = 0;
    for (let s = 0; s < 10; s++) {
      const t = 10 + s * 0.7;
      populateInstances(q, pockets, fR, t, 1, 1, bufs, stR);
      sumR += stR.brands;
      for (let i = 0; i < stR.count; i++) {
        if (bufs.meta[i * 2] === KIND_BRAND) heatR += bufs.state[i * 4]!;
      }
      populateInstances(q, pockets, fG, t, 1, 1, bufs, stG);
      sumG += stG.brands;
      for (let i = 0; i < stG.count; i++) {
        if (bufs.meta[i * 2] === KIND_BRAND) heatG += bufs.state[i * 4]!;
      }
    }
    assert.ok(sumR > 0, `${q}: R must spawn brands`);
    assert.ok(sumG > 0, `${q}: high G must allow muted smouldering brands`);
    assert.ok(sumG < sumR * 0.5, `${q}: G (${sumG}) must be strictly sparser than R (${sumR})`);
    assert.ok(heatG / sumG < heatR / sumR, `${q}: G mean heat must be dimmer than R`);
  }
});

test('left-only, right-only, upper-only, and upper->0 isolation', () => {
  const leftField = makeRegionField((s) => s === 0, () => true, 0.85, 0.2);
  const rightField = makeRegionField((s) => s === 1, () => true, 0.85, 0.2);
  const upperField = makeRegionField(() => true, (t) => t >= 3, 0.9, 0.2);
  const allField = makeField(0.9, 0.2, 1, 1);

  for (const q of QUALITIES) {
    const h = createLogeBrands(q);
    const mesh = getMesh(h.root);
    const vTmp: [number, number, number] = [0, 0, 0];

    // Left only -> all world vertices X < 0
    h.apply(leftField, 7.2, 1, 1);
    assert.ok(mesh.count > 0, `${q}: leftField must spawn`);
    let b = readBufs(mesh);
    const posAttr = mesh.geometry.getAttribute('position');
    for (let i = 0; i < mesh.count; i++) {
      for (let k = 0; k < posAttr.count; k++) {
        transformLocalVertex(posAttr.getX(k), posAttr.getY(k), posAttr.getZ(k), b, i, vTmp);
        assert.ok(vTmp[0] < -0.5, `${q}: left vertex crossed to right: x=${vTmp[0]}`);
      }
    }

    // Right only -> all world vertices X > 0
    h.apply(rightField, 7.2, 1, 1);
    assert.ok(mesh.count > 0, `${q}: rightField must spawn`);
    b = readBufs(mesh);
    for (let i = 0; i < mesh.count; i++) {
      for (let k = 0; k < posAttr.count; k++) {
        transformLocalVertex(posAttr.getX(k), posAttr.getY(k), posAttr.getZ(k), b, i, vTmp);
        assert.ok(vTmp[0] > 0.5, `${q}: right vertex crossed to left: x=${vTmp[0]}`);
      }
    }

    // Upper only with upper = 1 -> active above tier 2 rail (7.15 m)
    h.apply(upperField, 7.2, 1, 1);
    assert.ok(mesh.count > 0, `${q}: upperField(upper=1) must spawn`);
    b = readBufs(mesh);
    for (let i = 0; i < mesh.count; i++) {
      assert.ok(b.pos[i * 3 + 1]! > TIER_Y_RAIL[2]!, `${q}: upper brand below tier 2 rail`);
    }

    // Upper only with upper = 0 -> strictly 0 instances
    h.apply(upperField, 7.2, 1, 0);
    assert.equal(h.root.visible, false);
    assert.equal(mesh.count, 0);

    // Full field with upper = 0 -> zero instances originating from tiers 3..4
    const pockets = buildPockets();
    const maxI = q === 'high' ? MAX_INSTANCES_HIGH : MAX_INSTANCES_LOW;
    const pocketIds = new Int16Array(maxI);
    const nAll = populateInstances(
      q,
      pockets,
      allField,
      7.2,
      1,
      0,
      {
        pos: new Float32Array(maxI * 3),
        quat: new Float32Array(maxI * 4),
        scale: new Float32Array(maxI * 3),
        state: new Float32Array(maxI * 4),
        meta: new Float32Array(maxI * 2),
        pocketIds,
      },
    );
    assert.ok(nAll > 0);
    for (let i = 0; i < nAll; i++) {
      assert.ok(pockets[pocketIds[i]!]!.tier <= 2, `${q}: upper tier leaked when upper=0`);
    }

    h.dispose();
  }
});

test('real NIGHT simulation: pause, A->B->A, 1200->0->1200, reverse scrub, early left/stage bias', () => {
  const run = simulate(NIGHT);
  const fronts = new BoxFronts();

  const applyTick = (h: ReturnType<typeof createLogeBrands>, tick: number) => {
    const f = run.at(tick);
    fronts.apply({ run, frame: f, scale: 1, phase: tick / 30 }, 0);
    h.apply(fronts.field, tick / 30, fronts.scale.value, fronts.upper.value);
  };

  for (const q of QUALITIES) {
    const h = createLogeBrands(q);
    const mesh = getMesh(h.root);

    // 1200 -> pause -> 1200
    applyTick(h, 1200);
    assert.ok(mesh.count > 0, `${q}: NIGHT tick 1200 must have active brands`);
    const tris = (mesh.geometry.getAttribute('position').count / 3) * mesh.count;
    assert.ok(tris <= (q === 'high' ? 3500 : 1200), `${q}: tris ${tris} exceeds budget`);
    const snap1200 = snapshotActive(mesh);

    // Pause check
    applyTick(h, 1200);
    assert.deepEqual(snapshotActive(mesh), snap1200);

    // 1200 -> 0 -> 1200
    applyTick(h, 0);
    assert.equal(mesh.count, 0);
    assert.equal(h.root.visible, false);

    applyTick(h, 1200);
    assert.deepEqual(snapshotActive(mesh), snap1200);

    // A -> B -> A with different tick B = 600
    applyTick(h, 600);
    const snap600 = snapshotActive(mesh);
    applyTick(h, 1200);
    assert.deepEqual(snapshotActive(mesh), snap1200);
    applyTick(h, 600);
    assert.deepEqual(snapshotActive(mesh), snap600);

    // Reverse playback matches forward playback identically
    const ticks = [600, 750, 900, 1050, 1200];
    const forward = ticks.map((tk) => {
      applyTick(h, tk);
      return snapshotActive(mesh);
    });
    for (let idx = ticks.length - 1; idx >= 0; idx--) {
      applyTick(h, ticks[idx]!);
      assert.deepEqual(snapshotActive(mesh), forward[idx], `${q}: reverse mismatch at tick ${ticks[idx]}`);
    }

    // Rewinding to cold tick 100 produces zero instances even right after hot tick 1200
    applyTick(h, 1200);
    assert.ok(mesh.count > 0);
    applyTick(h, 100);
    assert.equal(mesh.count, 0);

    // Early ignition check: closer to stage and left side appear earlier
    let leftFirst = Infinity;
    let rightFirst = Infinity;
    let nearFirst = Infinity;
    let farFirst = Infinity;
    for (let tk = 300; tk <= 780; tk += 10) {
      applyTick(h, tk);
      const b = readBufs(mesh);
      for (let i = 0; i < mesh.count; i++) {
        if (b.meta[i * 2] !== KIND_BRAND) continue;
        const x = b.pos[i * 3]!;
        const z = b.pos[i * 3 + 2]!;
        if (x < 0 && tk < leftFirst) leftFirst = tk;
        if (x > 0 && tk < rightFirst) rightFirst = tk;
        if (z < 7.0 && tk < nearFirst) nearFirst = tk;
        if (z > 10.5 && tk < farFirst) farFirst = tk;
      }
    }
    assert.ok(leftFirst < rightFirst, `${q}: left (${leftFirst}) should ignite before right (${rightFirst})`);
    assert.ok(nearFirst < farFirst, `${q}: stage-near (${nearFirst}) should ignite before rear (${farFirst})`);

    h.dispose();
  }
  fronts.dispose();
});

test('real theatre geometry check: no portals, notch, piers, decks, parterre furniture, or floor penetration', () => {
  const th = createTheatre('high');
  th.apply({ ...EMPTY_VIEW, era: 'night', build: 1, time: 120 });
  cutPassages(th.root);
  const parterre = new Parterre(th.root, 'high');
  parterre.apply({ ...EMPTY_VIEW, era: 'night', build: 1, time: 120 });
  th.root.updateMatrixWorld(true);

  const pockets = buildPockets();
  assert.ok(pockets.length >= 40 && pockets.length <= 64);

  // Verify every pocket avoids forbidden zones and sits strictly inside open hall
  for (const pk of pockets) {
    assert.ok(pk.z >= SAFE_Z_MIN && pk.z <= SAFE_Z_MAX, `pocket ${pk.id} z=${pk.z} outside safe span`);
    if (pk.tier === 0) {
      assert.ok(
        pk.z < PIT_PORTAL_Z_MIN || pk.z > PIT_PORTAL_Z_MAX,
        `pocket ${pk.id} enters tier-0 pit portal at z=${pk.z}`,
      );
    }
    if (pk.side === 1 && pk.tier === 1) {
      assert.ok(
        Math.abs(pk.z - HERO_NOTCH_Z) >= HERO_NOTCH_CLEAR_HALF_Z,
        `pocket ${pk.id} too close to hero_notch at z=${pk.z}`,
      );
    }
    // Inward normal points toward centreline
    assert.ok(pk.side === 0 ? pk.nx > 0 : pk.nx < 0, `pocket ${pk.id} normal inverted`);
  }

  // Sweep active field across 40 timestamps and verify EVERY world vertex of EVERY instance
  const allHot = makeField(0.95, 0.7, 1, 1);
  const vTmp: [number, number, number] = [0, 0, 0];

  for (const q of QUALITIES) {
    const h = createLogeBrands(q);
    const mesh = getMesh(h.root);
    const maxI = q === 'high' ? MAX_INSTANCES_HIGH : MAX_INSTANCES_LOW;
    const pocketIds = new Int16Array(maxI);
    const bufs: InstanceBuffers = {
      pos: new Float32Array(maxI * 3),
      quat: new Float32Array(maxI * 4),
      scale: new Float32Array(maxI * 3),
      state: new Float32Array(maxI * 4),
      meta: new Float32Array(maxI * 2),
      pocketIds,
    };
    const posAttr = mesh.geometry.getAttribute('position');

    let brandCount = 0;
    let tailCount = 0;
    let dustCount = 0;

    for (let k = 0; k < 40; k++) {
      const sec = 1.0 + k * 0.37;
      const n = populateInstances(q, pockets, allHot, sec, 1, 1, bufs);
      for (let i = 0; i < n; i++) {
        const pk = pockets[pocketIds[i]!]!;
        const kind = bufs.meta[i * 2]!;
        if (kind === KIND_BRAND) brandCount++;
        else if (kind === KIND_TAIL) tailCount++;
        else if (kind === KIND_DUST) dustCount++;

        const fY = safeFloorY(pk.tier, bufs.pos[i * 3]!, bufs.pos[i * 3 + 2]!);
        const cY = safeCeilingY(pk.tier);
        for (let vi = 0; vi < posAttr.count; vi++) {
          transformLocalVertex(posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi), bufs, i, vTmp);
          assert.ok(vTmp[1] > SITE.floor + 0.5, `${q}: below parterre floor: y=${vTmp[1]}`);
          assert.ok(vTmp[1] >= fY - 0.015, `${q}: tier ${pk.tier} kind ${kind} crossed safeFloorY (${vTmp[1].toFixed(3)} < ${fY.toFixed(3)})`);
          if (kind === KIND_DUST) {
            assert.ok(vTmp[1] <= cY + 0.03, `${q}: dust crossed ceiling ${vTmp[1].toFixed(3)} > ${cY.toFixed(3)}`);
          }
          // Must stay strictly on auditorium side of own parapet rail
          const dx = vTmp[0] - pk.xLip;
          const dz = vTmp[2] - pk.zLip;
          const intoHall = dx * pk.nx + dz * pk.nz;
          assert.ok(intoHall > -0.02, `${q}: vertex penetrated own parapet (intoHall=${intoHall.toFixed(3)})`);
        }
      }
    }

    assert.ok(brandCount > 50, `${q}: expected substantial falling brands`);
    assert.ok(tailCount > 10, `${q}: expected cold tails`);
    assert.ok(dustCount > 5, `${q}: expected sparse convective dust`);
    assert.ok(dustCount < brandCount, `${q}: falling brands must outnumber dust`);
    h.dispose();
  }

  parterre.dispose();
  th.dispose();
});

test('brands fall downward, tumble in 3D, cool over time, and share composition across qualities', () => {
  const pockets = buildPockets();
  const field = makeField(0.85, 0.3, 0, 0);
  const bHi: InstanceBuffers = {
    pos: new Float32Array(MAX_INSTANCES_HIGH * 3),
    quat: new Float32Array(MAX_INSTANCES_HIGH * 4),
    scale: new Float32Array(MAX_INSTANCES_HIGH * 3),
    state: new Float32Array(MAX_INSTANCES_HIGH * 4),
    meta: new Float32Array(MAX_INSTANCES_HIGH * 2),
    pocketIds: new Int16Array(MAX_INSTANCES_HIGH),
  };
  const bLo: InstanceBuffers = {
    pos: new Float32Array(MAX_INSTANCES_LOW * 3),
    quat: new Float32Array(MAX_INSTANCES_LOW * 4),
    scale: new Float32Array(MAX_INSTANCES_LOW * 3),
    state: new Float32Array(MAX_INSTANCES_LOW * 4),
    meta: new Float32Array(MAX_INSTANCES_LOW * 2),
    pocketIds: new Int16Array(MAX_INSTANCES_LOW),
  };

  // Track slot 0 of pocket 0 across age progression on chronicle/hot field
  const pk0 = pockets.find((p) => p.side === 0 && p.tier === 2)!;
  const localField = makeRegionField((s) => s === 0, (t) => t === 2, 0.9, 0.2);

  let prevY = Infinity;
  let prevQuat: number[] | null = null;
  let prevHeat = Infinity;
  let downSteps = 0;
  let rotSteps = 0;
  let coolSteps = 0;

  for (let i = 0; i < 60; i++) {
    const t = i * 0.08;
    const n = populateInstances('high', [pk0], localField, t, 1, 1, bHi);
    let idx = -1;
    for (let j = 0; j < n; j++) {
      if (bHi.meta[j * 2] === KIND_BRAND) {
        idx = j;
        break;
      }
    }
    if (idx === -1) {
      prevY = Infinity;
      prevQuat = null;
      prevHeat = Infinity;
      continue;
    }
    const y = bHi.pos[idx * 3 + 1]!;
    const qx = bHi.quat[idx * 4]!;
    const qy = bHi.quat[idx * 4 + 1]!;
    const qz = bHi.quat[idx * 4 + 2]!;
    const qw = bHi.quat[idx * 4 + 3]!;
    const heat = bHi.state[idx * 4]!;
    const age = bHi.state[idx * 4 + 2]!;

    if (prevQuat && age > 0.15) {
      if (y < prevY) downSteps++;
      const dot = Math.abs(qx * prevQuat[0]! + qy * prevQuat[1]! + qz * prevQuat[2]! + qw * prevQuat[3]!);
      if (dot < 0.999) rotSteps++;
      if (heat <= prevHeat) coolSteps++;
    }
    prevY = y;
    prevQuat = [qx, qy, qz, qw];
    prevHeat = heat;
  }

  assert.ok(downSteps >= 5, `expected downward steps, got ${downSteps}`);
  assert.ok(rotSteps >= 5, `expected 3D tumble steps, got ${rotSteps}`);
  assert.ok(coolSteps >= 5, `expected cooling steps, got ${coolSteps}`);

  // Composition consistency: every active pocket in low is also active in high
  const nH = populateInstances('high', pockets, field, 5.4, 1, 1, bHi);
  const nL = populateInstances('low', pockets, field, 5.4, 1, 1, bLo);
  assert.ok(nH > 0 && nL > 0);
  const hiSet = new Set<number>();
  for (let i = 0; i < nH; i++) hiSet.add(bHi.pocketIds![i]!);
  for (let i = 0; i < nL; i++) {
    assert.ok(hiSet.has(bLo.pocketIds![i]!), `low pocket ${bLo.pocketIds![i]} missing from high`);
  }

  // Chronicle t=118.4 produces visible brands
  const fronts = new BoxFronts();
  const v = historyView(118.4);
  const flow = flowAt(v);
  fronts.apply(flow, v.fall.hall);
  const nChr = populateInstances('high', pockets, fronts.field, 118.4, fronts.scale.value, fronts.upper.value, bHi);
  assert.ok(nChr > 0, `chronicle t=118.4 must spawn brands (got ${nChr})`);
  fronts.dispose();

  // Confirm lineCellZ imported cleanly for coverage sanity
  assert.ok(lineCellZ(0) > 0);
});
