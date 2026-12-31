import test from 'node:test';
import assert from 'node:assert/strict';
import { Mesh } from 'three';
import { createLance } from '../../src/lance';
import { review } from '../../tools/lance-review';

// This calls the live geometric probe. No saved measurements or renderer
// are needed. A contact is an actual inward depth on a face, in millimetres,
// rather than the distance from an IK marker to the handle centre.
for (const quality of ['low', 'high'] as const) {
  test(`A11 ${quality} • actual grip surfaces, boots, belt, sight lines and street fittings`, () => {
    const { feet, rig, scene, jet1, jet2, route } = review(quality);
    const { gapMm: gap, tether, anglesDeg: angles, gazeDeg: gaze } = rig;
    assert.equal(rig.samples, 543);
    assert.equal(rig.surfaceSamples, 63);
    assert.ok(rig.boneErrorMm.ankle <= 0.5 && rig.boneErrorMm.wrist <= 0.5);
    assert.ok(rig.maxBend < 25);
    assert.equal(Object.keys(rig.contactMm).length, 6);
    for (const [arm, [deepest, lightest]] of Object.entries(rig.contactMm)) {
      assert.ok(deepest >= -1 && lightest <= 0, arm + ' glove must close against the surface within 1 mm');
      assert.ok(angles[arm + 'Elbow'][0] > 60 && angles[arm + 'Elbow'][1] < 160, arm + ' elbow');
      assert.ok(angles[arm + 'Knee'][0] > 50 && angles[arm + 'Knee'][1] < 165, arm + ' knee');
    }
    assert.ok(gap.ladderLGloveRung > 50 && gap.ladderRGloveRung > 50);
    assert.ok(gap.ladderGarmentsRails > 10 && gap.ladderGarmentsRungs > 10);
    for (const [name, d] of Object.entries(gap)) {
      if (name.includes('Forearm')) assert.ok(d > 8, name);
      if (name.endsWith('GripAxis')) assert.ok(Math.abs(d) < 0.1, name);
    }
    for (const { id, neck } of rig.positions) {
      assert.ok(neck.neckBelowCollarMm >= 16 && neck.neckRingSamples > 8);
      assert.ok(Math.abs(gap[id + 'SkullPivotError']) < 0.1);
      assert.equal(neck.buttonXGapMm.length, 8);
      assert.ok(neck.buttonXGapMm.every(d => d <= -1 && d > -5), id + ' button seating');
    }
    assert.ok(gaze.ladder[1] < 10 && gaze.ground_1[1] < 16 && gaze.ground_2[1] < 10);
    for (const jet of [jet1, jet2]) assert.ok(jet.angle < 0.1 && jet.errorMm < 0.1);
    assert.deepEqual(route.gearAsLoaded, {}, 'neither clamps nor hose should cut a tread');
    assert.ok(route.coreRungGapMm > 60);
    const riser = route.tests[0];
    assert.deepEqual(riser.nominalRungIntersections, {});
    assert.deepEqual(riser.maximumRungIntersections, {});
    assert.equal(riser.railCrossings, 0);
    assert.ok(riser.maximumClearanceRungMm > 20 && riser.maximumClearanceRailMm > 35);
    assert.ok(tether.loopRailMm >= -0.2 && tether.loopRailMm < 0.5);
    assert.ok(tether.ropeWoodGapMm[0] > 5 && tether.ropeStepGapMm[0] > 10);
    assert.ok(tether.eyeErrorMm[1] < 0.1);
    assert.ok(tether.spanMm[1] - tether.spanMm[0] > 25, 'body must take the load');
    assert.ok(tether.lineLengthMm[1] - tether.lineLengthMm[0] < 0.1);
    assert.ok(tether.lineLengthMm[0] >= tether.spanMm[1]);
    for (const step of feet) {
      assert.ok(Math.abs(step.soleErrorMm) < 0.1);
      assert.ok(step.supportedCm2 > 72 && step.contactFraction > 0.26);
    }
    assert.ok(gap.ladderLAnkleSupport >= 10 && gap.ladderRAnkleSupport >= 10);
    assert.equal(scene.boots.length, 4);
    assert.ok(scene.boots.every(b => b.surface === 'paves' && Math.abs(b.heightMm) < 1));
    assert.ok(scene.bodies.every(b => Math.abs(b.base) < 0.1));
    assert.ok(scene.obstacles.dMm > 3000 && scene.pipe.dMm > 1000);
  });

  test(`A11 ${quality} • the tether, linen and head poses survive a rewind`, () => {
    const crew = createLance(quality);
    try {
      const read = () => {
        const data: number[] = [];
        crew.root.traverse(o => {
          if (o.name.endsWith('_head')) data.push(...o.matrixWorld.elements);
          if (o instanceof Mesh && (o.name === 'ladder_safety_tether' || o.name === 'ground_hose_linen')) {
            data.push(...o.matrixWorld.elements);
            for (const a of ['position', 'normal']) data.push(...o.geometry.getAttribute(a).array);
          }
        });
        assert.ok(data.length > 1000 && data.every(Number.isFinite));
        return data;
      };
      crew.apply(1.7, 1, 1);
      const a = read();
      crew.apply(9.4, 1, 0);
      assert.notDeepEqual(read(), a);
      crew.apply(0, 0, 0);
      crew.apply(1.7, 1, 1);
      assert.deepEqual(read(), a);
    } finally {
      crew.dispose();
    }
  });
}
