import assert from 'node:assert/strict';
import test from 'node:test';
import { InstancedMesh, Matrix4, Mesh, Vector3 } from 'three';
import { NIGHT, type View } from '../../src/contracts';
import { simulate } from '../../src/sim';
import { viewFor } from '../../src/app/experiment';
import { fractureAt } from '../../src/kinetics';
import { historyView } from '../../src/director/score';
import { createBackstage } from '../../src/backstage';
import { solveRiggingKinematics, RIG_ARBOR_H } from '../../src/backstage/rigging';
import { flySeconds } from '../../src/backstage/flyMotion';

const a = simulate(NIGHT);
const b = simulate({ ...NIGHT, store: 'depot' });
const later = simulate({ ...NIGHT, water: 'pump' });
const saved = simulate({ ...NIGHT, work: 'hire', fabric: 'treated' });
const loss = a.events.find(e => e.kind === 'lost' && e.zone === 'stage')!.tick;
const near = (x: number, y: number, tol = 2e-6) => assert.ok(Math.abs(x - y) <= tol, x + ' vs ' + y);
const V = Vector3;
const zero = new V();
const end = (o: InstancedMesh, i: number, high: boolean) => {
  const m = new Matrix4();
  o.getMatrixAt(i, m);
  return new V(0, high ? 0.5 : -0.5, 0).applyMatrix4(m);
};

test('The mechanism uses the existing stage envelope, including its fractional joins', () => {
  assert.equal(loss, 795);
  for (const i of [0, 0.05, 0.18, 0.35, 0.3501, 0.42, 0.674, 1, 1.22, 1.4, 2.0499, 2.05, 2.051, 3.19, 3.2, 4]) {
    const f = fractureAt(a, loss + 30 * i).fall.stage;
    near(flySeconds(f), Math.min(i, 3.2), 1e-8);
  }
  assert.equal(viewFor(later, 1223).fall.stage, 0);
  assert.equal(viewFor(saved, 1800).fall.stage, 0);
});

for (const quality of ['low', 'high'] as const) {
  test(quality + ' fly tackle holds its eyes, changes support twice and seats on the raked deck', () => {
    const stage = createBackstage(quality);
    const p = stage.root.getObjectByName('rig_piece_group')!;
    const rope = stage.root.getObjectByName('rig_ropes') as InstancedMesh;
    const sheaves = stage.root.getObjectByName('rig_sheaves') as InstancedMesh;
    const arbor = stage.root.getObjectByName('rig_arbor') as Mesh;
    const back = stage.root.getObjectByName(quality === 'low' ? 'rig_piece_back' : 'rig_piece_frame') as Mesh;
    const pos = back.geometry.getAttribute('position');
    const norm = back.geometry.getAttribute('normal');
    function show(view: View, lift = 1) {
      stage.apply(view, lift);
      p.updateMatrixWorld(true);
      arbor.updateMatrixWorld(true);
    }
    function want(tick: number, lift = 1) { show(viewFor(a, tick), lift); }
    function signature() {
      return [
        ...p.matrixWorld.elements, ...arbor.matrixWorld.elements, rope.count, ...rope.instanceMatrix.array,
        ...sheaves.instanceMatrix.array, ...pos.array, ...norm.array,
      ];
    }
    function eye(i: number) {
      return new V(i ? 1.35 : -1.35, 2.09, i ? 0.0275 : -0.0275).applyMatrix4(p.matrixWorld);
    }
    function checkLine(i: number, links: number) {
      let top = new V(i ? 1.90 : -0.80, 11.15, i ? -9.245 : -9.30);
      let len = 0;
      for (let j = 0; j < links; ++j) {
        const k = j === 0 ? i : (i ? 8 : 15) + j;
        const upper = end(rope, k, true), lower = end(rope, k, false);
        near(upper.distanceTo(top), 0);
        len += lower.distanceTo(upper);
        top = lower;
      }
      const toHead = end(rope, i + 2, false).distanceTo(end(rope, i + 2, true));
      const counter = end(rope, i + 4, true);
      near(counter.y, arbor.position.y);
      // Independent dimensions of the two straight runs, excluding constant quarter wraps.
      near(len + toHead + end(rope, i + 4, false).distanceTo(counter), i ? 17.84 : 20.54, 6e-6);
      if (links === 1) near(top.distanceTo(eye(i)), 0);
      return top;
    }
    function deck() {
      const pt = new V();
      let low = Infinity;
      const feet = new Set<number>();
      p.traverse(o => {
        if (!(o instanceof Mesh)) return;
        const v = o.geometry.getAttribute('position');
        for (let j = 0; j < v.count; ++j) {
          pt.fromBufferAttribute(v, j).applyMatrix4(o.matrixWorld);
          const gap = pt.y + pt.z / 24;
          low = Math.min(low, gap);
          if (gap < 1e-6) feet.add((pt.z < -10 ? 2 : 1) * Math.sign(pt.x - p.position.x));
        }
      });
      assert.ok(low > -1e-6, 'piece below deck ' + low);
      return { low, feet };
    }
    try {
      want(795);
      const intact = signature();
      // Check the physical endpoint on either side of each change in mesh
      // subdivision. A cleared instance bank alone cannot prove continuity.
      for (const [tick, side] of [[800.4, 1], [807.6, 0]]) {
        const before = fractureAt(a, tick - 1e-5).fall;
        const after = fractureAt(a, tick + 1e-5).fall;
        show({ ...viewFor(a, 795), fall: before });
        const tied = checkLine(side, 1);
        const pose = p.matrixWorld.clone();
        show({ ...viewFor(a, 795), fall: after });
        near(checkLine(side, 8).distanceTo(tied), 0, 4e-6);
        pose.elements.forEach((v, i) => near(p.matrixWorld.elements[i], v));
      }
      const centreY = [825, 826, 827].map(t => {
        want(t);
        return new V(0, 1.025, 0).applyMatrix4(p.matrixWorld).y;
      });
      near(900 * (centreY[2] - 2 * centreY[1] + centreY[0]), -9.81, 1e-8);
      for (const lift of [0, 0.43, 1]) {
        const k = solveRiggingKinematics(lift);
        show(historyView(106.21), lift);
        assert.equal(p.position.y, k.pieceBotY);
        assert.equal(arbor.position.y, k.arborTopY);
        for (let i = 0; i < k.ropes.length; ++i) {
          const s = k.ropes[i];
          near(end(rope, i, false).distanceTo(new V(s.ax, s.ay, s.az)), 0);
          near(end(rope, i, true).distanceTo(new V(s.bx, s.by, s.bz)), 0);
        }
        let oldA = zero, oldB = zero;
        for (let t = 795; t <= 891; ++t) {
          want(t, lift);
          assert.equal(rope.count, t <= 800 ? 9 : t <= 807 ? 16 : 23);
          const tipA = checkLine(0, t <= 807 ? 1 : 8);
          const tipB = checkLine(1, t <= 800 ? 1 : 8);
          if (t > 795) {
            assert.ok(oldA.distanceTo(tipA) < 0.34);
            assert.ok(oldB.distanceTo(tipB) < 0.34);
          }
          if (t === 807) assert.ok(tipB.distanceTo(eye(1)) > 0.09 && p.rotation.z < -0.06);
          if (t === 891) {
            near(tipA.y, 8.85);
            near(tipB.y, 8.85);
            near(arbor.position.y - RIG_ARBOR_H, 0.94);
          }
          oldA = tipA;
          oldB = tipB;
          assert.ok(arbor.position.y - RIG_ARBOR_H >= 0.94 - 1e-7);
          const { low, feet } = deck();
          if (t === 891) assert.deepEqual(feet, new Set([1, -1, 2, -2]));
          if (lift === 1 && t === 837) assert.ok(low > 0.04 && low < 0.06);
          if (lift === 1 && t === 843) near(low, 0);
        }
      }
      want(1378);
      const settled = signature();
      assert.ok(p.rotation.x < -0.5);
      show(viewFor(b, 1378));
      assert.deepEqual(signature(), settled);
      show(viewFor(saved, 1378));
      assert.deepEqual(signature(), intact);
      show(viewFor(later, 835));
      assert.deepEqual(signature(), intact);
      for (const t of [799, 805, 808, 821, 836, 844, 859, 869, 875, 890]) {
        want(t);
        const mid = signature();
        show(viewFor(later, 1224 + t - loss));
        assert.deepEqual(signature(), mid);
        show(viewFor(saved, 1800));
        assert.deepEqual(signature(), intact);
        show(viewFor(a, 1800), 0);
        show(viewFor(b, t));
        assert.deepEqual(signature(), mid);
      }
      show({ ...viewFor(b, 1800), era: 'repaired' });
      assert.deepEqual(signature(), intact);
      show({ ...viewFor(saved, 1800), era: 'ruin' });
      assert.deepEqual(signature(), settled);
      want(0);
      assert.deepEqual(signature(), intact);
    } finally { stage.dispose(); }
  });
}
