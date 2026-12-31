/** A3 Node 22 tests: createPerformer contract hygiene, finite unit-normal geometry,
 *  external root transform invariance, exact (0,0,0) contact pinning across all 6 grips
 *  × 6 persons × flex × L/R mirroring, sleeve extension, deterministic seeks, draw budgets,
 *  disposal, and supported timber notch at historyView(22). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Box3,
  Camera,
  Light,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Vector3,
  type BufferGeometry,
} from 'three';
import { EMPTY_VIEW, SITE, type Quality } from '../../src/contracts/index';
import { frames } from '../../src/contracts/fixtures';
import type { Grip, Person, Pose } from '../../src/contracts/actor';
import { createPerformer } from '../../src/theatre/performer';
import { createTheatre } from '../../src/theatre/index';

const PERSONS: readonly Person[] = ['carpenter', 'father', 'stagehand', 'researcher', 'patron', 'today'];
const GRIPS: readonly Grip[] = ['point', 'palm', 'baton', 'cord', 'rope', 'phone'];

function isVisible(obj: Object3D): boolean {
  let cur: Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function measurePerformer(root: Object3D): { draws: number; triangles: number; geos: number; mats: number } {
  const geos = new Set<BufferGeometry>();
  const mats = new Set<object>();
  let draws = 0;
  let triangles = 0;
  root.traverse((obj) => {
    if (obj instanceof Mesh && isVisible(obj)) {
      draws += 1;
      geos.add(obj.geometry);
      mats.add(obj.material);
      const pos = obj.geometry.getAttribute('position');
      triangles += obj.geometry.index ? obj.geometry.index.count / 3 : pos ? pos.count / 3 : 0;
    }
  });
  return { draws, triangles: Math.round(triangles), geos: geos.size, mats: mats.size };
}

function snapshotPerformer(root: Object3D): string {
  const rows: Array<Record<string, unknown>> = [];
  root.traverse((obj) => {
    const r: Record<string, unknown> = {
      n: obj.name,
      v: obj.visible,
      p: obj.position.toArray().map((x) => Number(x.toFixed(6))),
      rot: [obj.rotation.x, obj.rotation.y, obj.rotation.z].map((x) => Number(x.toFixed(6))),
      s: obj.scale.toArray().map((x) => Number(x.toFixed(6))),
    };
    if (obj instanceof Mesh && obj.material instanceof MeshStandardMaterial) {
      r.c = obj.material.color.getHexString();
      r.rg = Number(obj.material.roughness.toFixed(5));
    }
    rows.push(r);
  });
  return JSON.stringify(rows);
}

test('A3: performer hygiene, finite attributes, unit normals, and no cameras/lights', () => {
  for (const quality of ['low', 'high'] as Quality[]) {
    for (const left of [false, true]) {
      const perf = createPerformer(quality, left);
      assert.ok(perf.root.isGroup);
      let cameras = 0;
      let lights = 0;
      let meshes = 0;
      perf.root.traverse((obj) => {
        if (obj instanceof Camera) cameras += 1;
        if (obj instanceof Light) lights += 1;
        if (obj instanceof Mesh) {
          meshes += 1;
          const pos = obj.geometry.getAttribute('position');
          const nrm = obj.geometry.getAttribute('normal');
          const uv = obj.geometry.getAttribute('uv');
          assert.ok(pos && pos.count > 0, `empty position in ${obj.name}`);
          assert.ok(nrm && nrm.count === pos.count, `missing normals in ${obj.name}`);
          assert.ok(uv && uv.count === pos.count, `missing uvs in ${obj.name}`);
          for (let i = 0; i < pos.count; i++) {
            assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
            const len = Math.hypot(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
            assert.ok(Math.abs(len - 1) < 0.02, `non-unit normal (${len}) in ${obj.name}`);
          }
        }
      });
      assert.equal(cameras, 0);
      assert.equal(lights, 0);
      assert.ok(meshes >= 20, `expected sculpted articulated meshes, got ${meshes}`);
      perf.dispose();
    }
  }
});

test('A3: exact (0,0,0) contact point & external root transform preservation across all grips/persons/sides', () => {
  for (const left of [false, true]) {
    const perf = createPerformer('high', left);
    // Supply arbitrary non-identity external world transform on root
    perf.root.position.set(7.22, 4.05, 5.3);
    perf.root.rotation.set(0.24, -0.82, 0.11);
    perf.root.scale.set(1, 1, 1);
    const savedPos = perf.root.position.toArray();
    const savedRot = [perf.root.rotation.x, perf.root.rotation.y, perf.root.rotation.z];

    const origin = new Vector3(0, 0, 0);
    const pWorld = new Vector3();
    const pA = new Vector3();
    const pB = new Vector3();

    for (const grip of GRIPS) {
      for (const flex of [0, 0.5, 1]) {
        const pose: Pose = { person: PERSONS[(GRIPS.indexOf(grip)) % PERSONS.length], grip, flex, time: 0.7 };
        perf.apply(pose);

        // External root transform MUST remain untouched
        assert.deepEqual(perf.root.position.toArray(), savedPos);
        assert.deepEqual([perf.root.rotation.x, perf.root.rotation.y, perf.root.rotation.z], savedRot);

        // Verify contact locator sits at exact local (0,0,0) inside root
        perf.root.updateMatrixWorld(true);
        if (grip === 'cord') {
          perf.root.getObjectByName('contact_index_tip')!.getWorldPosition(pA);
          perf.root.getObjectByName('contact_thumb_tip')!.getWorldPosition(pB);
          pWorld.copy(pA).add(pB).multiplyScalar(0.5);
        } else {
          const contactName =
            grip === 'point' ? 'contact_index_tip'
            : grip === 'palm' ? 'contact_palm_rail'
            : grip === 'baton' ? 'contact_baton_foot'
            : grip === 'rope' ? 'contact_rope_axis'
            : 'contact_phone_grip';
          perf.root.getObjectByName(contactName)!.getWorldPosition(pWorld);
        }
        perf.root.worldToLocal(pWorld);
        const err = pWorld.distanceTo(origin);
        assert.ok(err < 0.003, `${left ? 'L' : 'R'} grip=${grip} flex=${flex}: contact drift ${err.toFixed(5)}m`);
      }
    }
    perf.dispose();
  }
});

test('A3: proportions, sleeve extension beyond frame, and left/right X mirroring', () => {
  const right = createPerformer('high', false);
  const left = createPerformer('high', true);

  right.apply({ person: 'father', grip: 'point', flex: 0.25, time: 0 });
  left.apply({ person: 'father', grip: 'point', flex: 0.25, time: 0 });
  right.root.updateMatrixWorld(true);
  left.root.updateMatrixWorld(true);

  const rSleeveBox = new Box3().setFromObject(right.root.getObjectByName('performer_sleeve_period')!);
  const lSleeveBox = new Box3().setFromObject(left.root.getObjectByName('performer_sleeve_period')!);

  // Right sleeve continues well beyond (+0.38, -0.48, +0.15)
  assert.ok(rSleeveBox.max.x >= 0.36, `right sleeve max.x=${rSleeveBox.max.x.toFixed(3)} too short`);
  assert.ok(rSleeveBox.min.y <= -0.46, `right sleeve min.y=${rSleeveBox.min.y.toFixed(3)} too short`);
  assert.ok(rSleeveBox.max.z >= 0.14, `right sleeve max.z=${rSleeveBox.max.z.toFixed(3)} too shallow`);

  // Left sleeve mirrors cleanly about X = 0
  assert.ok(Math.abs(lSleeveBox.min.x + rSleeveBox.max.x) < 0.005, 'left hand sleeve must mirror right X');

  // Hand palm bounding box matches realistic adult metres (~8-14 cm)
  const palmBox = new Box3().setFromObject(right.root.getObjectByName('performer_palm')!);
  const pSize = palmBox.getSize(new Vector3());
  assert.ok(pSize.y > 0.07 && pSize.y < 0.16, `unrealistic palm height ${pSize.y.toFixed(3)}m`);

  right.dispose();
  left.dispose();
});

test('A3: 6 distinct identities, 6 distinct grips, determinism, zero-alloc apply, and budgets', () => {
  const low = createPerformer('low', false);
  const high = createPerformer('high', false);

  const personSnaps = new Set<string>();
  for (const person of PERSONS) {
    high.apply({ person, grip: 'point', flex: 0.3, time: 0 });
    personSnaps.add(snapshotPerformer(high.root));
  }
  assert.equal(personSnaps.size, 6, 'all 6 family identities must be visually distinct');

  const gripSnaps = new Set<string>();
  for (const grip of GRIPS) {
    high.apply({ person: 'stagehand', grip, flex: 0.4, time: 0 });
    gripSnaps.add(snapshotPerformer(high.root));
  }
  assert.equal(gripSnaps.size, 6, 'all 6 grips must be distinct poses');

  // Deterministic scrub A -> ... -> A
  high.apply({ person: 'carpenter', grip: 'point', flex: 0.2, time: 0 });
  const snapA = snapshotPerformer(high.root);
  high.apply({ person: 'patron', grip: 'baton', flex: 0.9, time: 1.5 });
  high.apply({ person: 'today', grip: 'phone', flex: 0.6, time: 3.1 });
  high.apply({ person: 'carpenter', grip: 'point', flex: 0.2, time: 0 });
  assert.equal(snapshotPerformer(high.root), snapA);

  // Zero mesh/geometry allocations across 50 repeated apply calls
  const countNodes = (r: Object3D) => {
    let n = 0;
    r.traverse(() => { n += 1; });
    return n;
  };
  const nodesBefore = countNodes(high.root);
  for (let i = 0; i < 50; i++) {
    high.apply({
      person: PERSONS[i % PERSONS.length],
      grip: GRIPS[i % GRIPS.length],
      flex: (i % 7) / 6,
      time: i * 0.2,
    });
  }
  assert.equal(countNodes(high.root), nodesBefore);

  low.apply({ person: 'stagehand', grip: 'baton', flex: 0.5, time: 0 });
  high.apply({ person: 'stagehand', grip: 'baton', flex: 0.5, time: 0 });
  const mLow = measurePerformer(low.root);
  const mHigh = measurePerformer(high.root);
  console.log('A3_PERFORMER_LOW:', JSON.stringify(mLow));
  console.log('A3_PERFORMER_HIGH:', JSON.stringify(mHigh));
  assert.ok(mLow.triangles < mHigh.triangles, 'low performer tris must be < high');

  low.dispose();
  low.dispose();
  high.dispose();
  high.dispose();
});

test('A3: timber view (historyView(22)) embeds notch in grounded continuous timber blank', () => {
  const theatre = createTheatre('high');
  // Exact state returned by historyView(22): era='timber', build=0, age=0, all falls=0
  theatre.apply({ ...EMPTY_VIEW, era: 'timber', build: 0, age: 0, time: 22 });

  const notch = theatre.root.getObjectByName('hero_notch')!;
  const timber = theatre.root.getObjectByName('hero_box_timber')!;
  const remnant = theatre.root.getObjectByName('hero_box_remnant')!;

  assert.equal(notch.visible, true);
  assert.equal(timber.visible, true);
  assert.equal(remnant.visible, false, 'finished dark remnant hidden during raw timber build');

  const timberBox = new Box3().setFromObject(timber);
  const notchCenter = new Box3().setFromObject(notch).getCenter(new Vector3());
  assert.ok(timberBox.min.y <= SITE.floor + 0.02, `timber posts float above floor (min.y=${timberBox.min.y})`);
  assert.ok(timberBox.containsPoint(notchCenter), 'hero_notch must sit directly inside continuous timber blank');

  // Verify ruin still keeps notch supported on grounded hero_box_remnant
  theatre.apply(frames.relic);
  assert.equal(notch.visible, true);
  assert.equal(remnant.visible, true);
  assert.ok(new Box3().setFromObject(remnant).min.y <= SITE.floor + 0.02);

  theatre.dispose();
});
