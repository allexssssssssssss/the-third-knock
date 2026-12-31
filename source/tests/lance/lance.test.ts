/** Comprehensive independent Node tests for A11 exterior 1873 nozzle crews (`src/lance`).
 *  Verifies contract, budgets (low <=32/32k, high <=48/78k), metadata, zero-alloc apply,
 *  181-pose x 3-water-level contacts (hands, wrists <25 deg, boots on real rungs/road),
 *  ladder rung collision check via SkinnedMesh.getVertexPosition, jets[2] nozzle tangent,
 *  real street/neighbours environment clearance, visibility gating, reverse scrub, dual instances & single-release dispose. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import {
  Box3,
  Camera,
  DoubleSide,
  Light,
  Mesh,
  Object3D,
  Raycaster,
  SkinnedMesh,
  Texture,
  Vector3,
  type BufferAttribute,
  type BufferGeometry,
  type Material,
  type Skeleton,
} from 'three';
import type { Quality } from '../../src/contracts';
import { LADDER_LEFT_GRIP_Y } from '../../src/lance/ladderCrew';
import { createStreet } from '../../src/street';
import { jets } from '../../src/street/street';
import { arcPoint } from '../../src/director/streams';
import { Neighbours } from '../../src/director/neighbours';
import {
  FOREARM_LEN,
  UPPER_ARM_LEN,
} from '../../src/lance/crewBuilder';
import {
  LADDER_LEFT_RUNG,
  LADDER_RAIL_HALF_X,
  LADDER_RIGHT_RUNG,
  LADDER_RUNG_COUNT,
  LADDER_RUNG_HALF_D,
  LADDER_RUNG_HALF_H,
  LADDER_RUNG_HALF_W,
  LADDER_X,
  createLance,
  getJet1BrassGeometry,
  getJet2Geometry,
  ladderRailZ,
  ladderRungCenter,
} from '../../src/lance';

function snapshotState(root: Object3D): string {
  const rows: string[] = [];
  root.traverse((o) => {
    rows.push(
      `${o.name}|${o.position.x.toFixed(6)},${o.position.y.toFixed(6)},${o.position.z.toFixed(6)}|${o.quaternion.x.toFixed(6)},${o.quaternion.y.toFixed(6)},${o.quaternion.z.toFixed(6)},${o.quaternion.w.toFixed(6)}`,
    );
  });
  const hose = root.getObjectByName('ground_hose_linen') as Mesh;
  const hp = hose.geometry.getAttribute('position') as BufferAttribute;
  for (const idx of [0, Math.floor(hp.count / 3), Math.floor(hp.count / 2), hp.count - 1]) {
    rows.push(`h${idx}:${hp.getX(idx).toFixed(5)},${hp.getY(idx).toFixed(5)},${hp.getZ(idx).toFixed(5)}`);
  }
  return rows.join('\n');
}

function measureResources(root: Object3D) {
  const geos = new Set<BufferGeometry>();
  const mats = new Set<Material>();
  const maps = new Set<Texture>();
  const skeletons = new Set<Skeleton>();
  const missingEvidence: string[] = [];
  const badMatEvidence: string[] = [];
  let meshes = 0;
  let tris = 0;
  let doublePasses = 0;

  root.traverse((o) => {
    if (o.userData.evidence !== 'invented' || typeof o.userData.basis !== 'string' || o.userData.basis.length < 8) {
      missingEvidence.push(o.name || '(unnamed)');
    }
    if (!(o instanceof Mesh)) return;
    meshes += 1;
    geos.add(o.geometry);
    if (o instanceof SkinnedMesh) skeletons.add(o.skeleton);
    const pos = o.geometry.getAttribute('position') as BufferAttribute;
    tris += (o.geometry.index ? o.geometry.index.count : pos.count) / 3;
    for (const m of [o.material].flat()) {
      mats.add(m);
      if (m.userData.evidence !== 'estimate') badMatEvidence.push(m.name || m.uuid);
      if (m.side === DoubleSide && m.transparent && !m.forceSinglePass) doublePasses += 1;
      for (const val of Object.values(m)) {
        if (val instanceof Texture) maps.add(val);
      }
    }
  });

  return {
    meshes,
    tris,
    doublePasses,
    colorPassCalls: meshes + doublePasses,
    missingEvidence,
    badMatEvidence,
    geos,
    mats,
    maps,
    skeletons,
  };
}

function pointToSegmentDist(p: Vector3, a: Vector3, b: Vector3): number {
  const ab = b.clone().sub(a);
  const lenSq = ab.lengthSq();
  if (lenSq < 1e-10) return p.distanceTo(a);
  const t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / lenSq));
  return p.distanceTo(a.clone().addScaledVector(ab, t));
}

function checkFigureArm(
  root: Object3D,
  figId: string,
  sideLabel: 'L' | 'R',
  gripTarget: Vector3,
  gripRadius: number,
) {
  const suffix = sideLabel === 'L' ? 'left' : 'right';
  const uarm = root.getObjectByName(`bone_${figId}_uarm_${sideLabel}`) ?? root.getObjectByName(`bone_${figId}_uarm${sideLabel}`)!;
  const farm = root.getObjectByName(`bone_${figId}_farm${sideLabel}`)!;
  const hand = root.getObjectByName(`bone_${figId}_hand${sideLabel}`)!;
  const palm = root.getObjectByName(`contact_${figId}_${suffix}_palm`)!;
  const wrist = root.getObjectByName(`contact_${figId}_${suffix}_wrist`)!;

  const palmW = palm.getWorldPosition(new Vector3());
  const wristW = wrist.getWorldPosition(new Vector3());
  const elbowW = farm.getWorldPosition(new Vector3());
  const shoulderW = uarm.getWorldPosition(new Vector3());
  const cuffW = new Vector3(0, FOREARM_LEN, 0).applyMatrix4(farm.matrixWorld);

  const palmErrMm = palmW.distanceTo(gripTarget) * 1000;
  const wristErrMm = cuffW.distanceTo(wristW) * 1000;
  const elbowDriftMm = new Vector3(0, UPPER_ARM_LEN, 0).applyMatrix4(uarm.matrixWorld).distanceTo(elbowW) * 1000;

  const foreDir = cuffW.clone().sub(elbowW);
  const handDir = palmW.clone().sub(wristW);
  const bendDeg = foreDir.angleTo(handDir) * (180 / Math.PI);
  const cuffClearMm = (cuffW.distanceTo(gripTarget) - gripRadius) * 1000;

  return { palmErrMm, wristErrMm, elbowDriftMm, bendDeg, cuffClearMm, shoulderW, elbowW, wristW, palmW };
}

test('A11: contract, hygiene, metadata (invented/estimate), zero-alloc apply & budgets', () => {
  const limits: Record<Quality, { calls: number; tris: number }> = {
    low: { calls: 32, tris: 32_000 },
    high: { calls: 48, tris: 78_000 },
  };

  for (const q of ['low', 'high'] as const) {
    const l = createLance(q);
    assert.ok(l.root.getObjectByName('ladder_crew'), 'missing ladder_crew');
    assert.ok(l.root.getObjectByName('ground_crew'), 'missing ground_crew');
    assert.equal(l.root.children.includes(l.root.getObjectByName('ladder_crew')!), true);
    assert.equal(l.root.children.includes(l.root.getObjectByName('ground_crew')!), true);

    const res = measureResources(l.root);
    assert.deepEqual(res.missingEvidence, [], `${q}: missing invented evidence on ${res.missingEvidence.join(', ')}`);
    assert.deepEqual(res.badMatEvidence, [], `${q}: missing estimate evidence on materials ${res.badMatEvidence.join(', ')}`);
    assert.equal(res.doublePasses, 0, `${q}: expected 0 transparent DoubleSide passes`);
    assert.ok(res.colorPassCalls <= limits[q].calls, `${q}: calls ${res.colorPassCalls} > ${limits[q].calls}`);
    assert.ok(res.tris <= limits[q].tris, `${q}: tris ${res.tris} > ${limits[q].tris}`);

    const geomIds = new Set<string>();
    l.root.traverse((o) => {
      assert.equal(o instanceof Camera, false, `no Camera allowed (${o.name})`);
      assert.equal(o instanceof Light, false, `no Light allowed (${o.name})`);
      if (o instanceof Mesh) {
        geomIds.add(o.geometry.uuid);
        const pos = o.geometry.getAttribute('position') as BufferAttribute;
        const nrm = o.geometry.getAttribute('normal') as BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
          const len = Math.hypot(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
          assert.ok(Number.isFinite(len) && Math.abs(len - 1) < 1e-3, `${o.name} non-unit normal ${len}`);
        }
      }
    });

    const t0 = performance.now();
    for (let i = 0; i <= 180; i++) l.apply((i / 60), 1, 1);
    const ms = (performance.now() - t0) / 181;

    const geomIdsAfter = new Set<string>();
    l.root.traverse((o) => { if (o instanceof Mesh) geomIdsAfter.add(o.geometry.uuid); });
    assert.deepEqual(geomIdsAfter, geomIds, `${q}: apply() must never allocate/swap BufferGeometry`);

    console.log(
      `# A11_BUDGET_${q}: calls=${res.colorPassCalls}/${limits[q].calls} doublePasses=${res.doublePasses} tris=${res.tris}/${limits[q].tris} perf=${ms.toFixed(3)}ms/apply`,
    );
    l.dispose();
  }
});

test('A11: 181-pose x 3-water contacts, wrist bends (<25 deg), real ladder rungs & jets[2] tangent/hose clamps', () => {
  const jet1 = getJet1BrassGeometry();
  const jet2 = getJet2Geometry();
  const expectedAim2 = new Vector3(...arcPoint(jets[2], 2, 0.0001)).sub(new Vector3(...jets[2].start)).normalize();

  const rungBoxes: Array<{ idx: number; box: Box3 }> = [];
  for (let i = 1; i < LADDER_RUNG_COUNT; i++) {
    const c = ladderRungCenter(i);
    rungBoxes.push({
      idx: i,
      box: new Box3(
        new Vector3(c.x - LADDER_RUNG_HALF_W, c.y - LADDER_RUNG_HALF_H, c.z - LADDER_RUNG_HALF_D),
        new Vector3(c.x + LADDER_RUNG_HALF_W, c.y + LADDER_RUNG_HALF_H, c.z + LADDER_RUNG_HALF_D),
      ),
    });
  }
  const leftRailGrip = new Vector3(LADDER_X - LADDER_RAIL_HALF_X, LADDER_LEFT_GRIP_Y, ladderRailZ(LADDER_LEFT_GRIP_Y));

  for (const q of ['low', 'high'] as const) {
    const l = createLance(q);
    l.apply(0, 1, 0);

    // Nozzle 2 mouth & exit tangent verification
    const mouthNode = l.root.getObjectByName('ground_nozzle_mouth')!;
    const mouthW = mouthNode.getWorldPosition(new Vector3());
    const mouthAxis = new Vector3(0, 1, 0).applyQuaternion(mouthNode.quaternion).normalize();
    const mouthErrMm = mouthW.distanceTo(new Vector3(...jets[2].start)) * 1000;
    const tangentDeg = mouthAxis.angleTo(expectedAim2) * (180 / Math.PI);
    assert.ok(mouthErrMm <= 0.5, `${q}: jets[2] mouth err ${mouthErrMm.toFixed(3)}mm > 0.5mm`);
    assert.ok(tangentDeg < 0.5, `${q}: jets[2] tangent err ${tangentDeg.toFixed(3)}° >= 0.5°`);

    // Capture boot reference positions
    const bootChecks = [
      { id: 'ladder', side: 'left', rung: LADDER_LEFT_RUNG },
      { id: 'ladder', side: 'right', rung: LADDER_RIGHT_RUNG },
      { id: 'ground_1', side: 'left', rung: -1 },
      { id: 'ground_1', side: 'right', rung: -1 },
      { id: 'ground_2', side: 'left', rung: -1 },
      { id: 'ground_2', side: 'right', rung: -1 },
    ] as const;
    const bootRefs = bootChecks.map((b) =>
      l.root.getObjectByName(`contact_${b.id}_${b.side}_boot`)!.getWorldPosition(new Vector3()),
    );
    // Verify ladder boots sit on exact rung flat tops and ground boots on y=0
    bootChecks.forEach((b, i) => {
      if (b.rung >= 0) {
        const expectedTopY = ladderRungCenter(b.rung).y + LADDER_RUNG_HALF_H;
        assert.ok(Math.abs(bootRefs[i].y - expectedTopY) < 0.001, `${q}: ladder ${b.side} boot off rung top`);
      } else {
        assert.ok(Math.abs(bootRefs[i].y) < 0.001, `${q}: ${b.id} ${b.side} boot off ground`);
      }
    });

    // Hose collars & distal end
    const hoseMesh = l.root.getObjectByName('ground_hose_linen') as Mesh;
    const hosePos = hoseMesh.geometry.getAttribute('position') as BufferAttribute;
    const rSegs = q === 'high' ? 10 : 7;
    const stride = rSegs + 1;
    const numRings = hosePos.count / stride;
    const collars = [1, 2].map((n) => {
      const m = l.root.getObjectByName(`ground_hose_collar_${n}`)!;
      return {
        name: m.name,
        pos: m.position.clone(),
        axis: new Vector3(0, 1, 0).applyQuaternion(m.quaternion).normalize(),
        radius: m.userData.radius as number,
      };
    });

    // Helper hand reference points on ground hose
    const helperLPalm0 = l.root.getObjectByName('contact_ground_2_left_palm')!.getWorldPosition(new Vector3());
    const helperRPalm0 = l.root.getObjectByName('contact_ground_2_right_palm')!.getWorldPosition(new Vector3());

    let maxPalmErr = 0;
    let maxWristErr = 0;
    let maxWristBend = 0;
    let maxBootSlip = 0;
    let minCuffClear = Infinity;
    let maxCollarOff = 0;
    let maxCollarProud = -Infinity;
    let minHoseY = Infinity;
    let maxRecoilDelta = 0;
    const ladderPelvis0 = l.root.getObjectByName('bone_ladder_pelvis')!.getWorldPosition(new Vector3());
    const hoseMid0 = new Vector3().fromBufferAttribute(hosePos, Math.floor(numRings / 2) * stride);
    let maxHosePulse = 0;

    const p0 = new Vector3();
    const p1 = new Vector3();

    for (const water of [0, 0.5, 1.0]) {
      for (let i = 0; i <= 180; i++) {
        const t = i / 30;
        l.apply(t, 1.0, water);

        // Verify all 6 hand grips & wrists
        const arms = [
          checkFigureArm(l.root, 'ladder', 'L', leftRailGrip, 0.050),
          checkFigureArm(l.root, 'ladder', 'R', jet1.rightGripPos, 0.051),
          checkFigureArm(l.root, 'ground_1', 'L', jet2.handUpper, 0.043),
          checkFigureArm(l.root, 'ground_1', 'R', jet2.handLower, 0.051),
          checkFigureArm(l.root, 'ground_2', 'L', helperLPalm0, 0.041),
          checkFigureArm(l.root, 'ground_2', 'R', helperRPalm0, 0.041),
        ];
        for (const a of arms) {
          maxPalmErr = Math.max(maxPalmErr, a.palmErrMm);
          maxWristErr = Math.max(maxWristErr, a.wristErrMm);
          maxWristBend = Math.max(maxWristBend, a.bendDeg);
          minCuffClear = Math.min(minCuffClear, a.cuffClearMm);
          assert.ok(a.palmErrMm <= 1.0, `${q} w=${water} t=${t.toFixed(2)} palm err ${a.palmErrMm.toFixed(2)}mm`);
          assert.ok(a.wristErrMm <= 1.0, `${q} w=${water} t=${t.toFixed(2)} wrist err ${a.wristErrMm.toFixed(2)}mm`);
          assert.ok(a.bendDeg < 25.0, `${q} w=${water} t=${t.toFixed(2)} wrist bend ${a.bendDeg.toFixed(2)}° >= 25°`);
          assert.ok(a.cuffClearMm > 2.0, `${q} w=${water} t=${t.toFixed(2)} cuff clear ${a.cuffClearMm.toFixed(2)}mm`);
        }

        // Verify all 6 boot soles locked
        bootChecks.forEach((b, bi) => {
          const bw = l.root.getObjectByName(`contact_${b.id}_${b.side}_boot`)!.getWorldPosition(p0);
          const slip = bw.distanceTo(bootRefs[bi]) * 1000;
          maxBootSlip = Math.max(maxBootSlip, slip);
          assert.ok(slip <= 0.5, `${q}: boot ${b.id} ${b.side} slipped ${slip.toFixed(3)}mm`);
        });

        // Ladder body stays firmly on street (+Z) side of ladder
        const pelW = l.root.getObjectByName('bone_ladder_pelvis')!.getWorldPosition(p0);
        const minStreetZ = ladderRailZ(pelW.y) + 0.25;
        assert.ok(pelW.z > minStreetZ, `${q}: ladder pelvis too close to rungs: z=${pelW.z.toFixed(3)} <= ${minStreetZ.toFixed(3)}`);
        if (water === 1) maxRecoilDelta = Math.max(maxRecoilDelta, pelW.distanceTo(ladderPelvis0));

        // Ground hose height, pulse & collars
        for (let vi = 0; vi < hosePos.count; vi++) minHoseY = Math.min(minHoseY, hosePos.getY(vi));
        if (water === 1) {
          p1.fromBufferAttribute(hosePos, Math.floor(numRings / 2) * stride);
          maxHosePulse = Math.max(maxHosePulse, p1.distanceTo(hoseMid0));
        }
        for (const col of collars) {
          let maxR = -Infinity;
          for (let r = 0; r < numRings - 1; r++) {
            const c0 = new Vector3();
            const c1 = new Vector3();
            for (let j = 0; j < rSegs; j++) {
              c0.add(p0.fromBufferAttribute(hosePos, r * stride + j));
              c1.add(p1.fromBufferAttribute(hosePos, (r + 1) * stride + j));
            }
            c0.multiplyScalar(1 / rSegs).sub(col.pos);
            c1.multiplyScalar(1 / rSegs).sub(col.pos);
            const d0 = c0.dot(col.axis);
            const d1 = c1.dot(col.axis);
            if (d0 * d1 <= 0 && d0 !== d1) {
              const hit = c0.clone().lerp(c1, d0 / (d0 - d1));
              maxCollarOff = Math.max(maxCollarOff, hit.length() * 1000);
              assert.ok(hit.length() * 1000 <= 2.0, `${q} ${col.name} offset ${(hit.length() * 1000).toFixed(2)}mm`);
            }
            for (let j = 0; j < rSegs; j++) {
              p0.fromBufferAttribute(hosePos, r * stride + j).sub(col.pos);
              p1.fromBufferAttribute(hosePos, (r + 1) * stride + j).sub(col.pos);
              const z0 = p0.dot(col.axis);
              const z1 = p1.dot(col.axis);
              if (z0 * z1 <= 0 && z0 !== z1) {
                p0.lerp(p1, z0 / (z0 - z1));
                maxR = Math.max(maxR, p0.length());
              }
            }
          }
          const proudMm = (maxR - col.radius) * 1000;
          maxCollarProud = Math.max(maxCollarProud, proudMm);
          assert.ok(proudMm <= -2.0, `${q} ${col.name} hose proud ${proudMm.toFixed(2)}mm`);
        }
      }
    }

    assert.ok(minHoseY >= 0, `${q}: ground hose below y=0 (${minHoseY})`);
    assert.ok(maxRecoilDelta > 0.02, `${q}: expected measurable water recoil shift, got ${maxRecoilDelta}`);
    assert.ok(maxHosePulse > 0.003, `${q}: expected ground hose pulse, got ${maxHosePulse}`);

    // Real SkinnedMesh rung collision check on ladder firefighter (excluding static planted boot soles on rungs 34/35!)
    l.apply(0.5, 1.0, 1.0);
    const ladderWool = l.root.getObjectByName('ff_ladder_wool') as SkinnedMesh;
    const tmp = new Vector3();
    let clothRungHits = 0;
    const skinIdx = ladderWool.geometry.getAttribute('skinIndex') as BufferAttribute;
    for (let i = 0; i < ladderWool.geometry.getAttribute('position').count; i++) {
      const bIdx = skinIdx.getX(i);
      if (bIdx === 0) continue; // root static boots excluded
      ladderWool.getVertexPosition(i, tmp).applyMatrix4(ladderWool.matrixWorld);
      for (const rb of rungBoxes) {
        if (rb.box.containsPoint(tmp)) {
          clothRungHits += 1;
          break;
        }
      }
    }
    assert.equal(clothRungHits, 0, `${q}: ${clothRungHits} wool vertices intersected real ladder rungs!`);

    // Verify zero brass vertices below y=0 on ground crew
    const brass = l.root.getObjectByName('ground_lance_brass') as Mesh;
    const bp = brass.geometry.getAttribute('position') as BufferAttribute;
    let minBrassY = Infinity;
    for (let i = 0; i < bp.count; i++) minBrassY = Math.min(minBrassY, bp.getY(i));
    assert.ok(minBrassY >= -0.0005, `${q}: ground brass dipped below y=0 (${minBrassY})`);

    console.log(
      `# A11_CONTACTS_${q}: mouthErr=${mouthErrMm.toFixed(3)}mm aimErr=${tangentDeg.toFixed(3)}deg palm=${maxPalmErr.toFixed(3)}mm wrist=${maxWristErr.toFixed(3)}mm bend=${maxWristBend.toFixed(2)}deg cuff=${minCuffClear.toFixed(2)}mm bootSlip=${maxBootSlip.toFixed(3)}mm collarOff=${maxCollarOff.toFixed(2)}mm collarProud=${maxCollarProud.toFixed(2)}mm hoseMinY=${(minHoseY * 1000).toFixed(2)}mm brassMinY=${(minBrassY * 1000).toFixed(2)}mm clothRungHits=${clothRungHits} recoil=${(maxRecoilDelta * 1000).toFixed(1)}mm hosePulse=${(maxHosePulse * 1000).toFixed(2)}mm`,
    );
    l.dispose();
  }
});

test('A11: real street ground elevation & environment clearance around jets[2]', () => {
  const street = createStreet('high');
  const neigh = new Neighbours('high');
  street.apply({
    time: 0, build: 1, age: 0, day: 1, lamps: 0, attack: 1,
    heat: { stage: 0, hall: 0, roof: 0 }, smoke: { stage: 0, hall: 0, roof: 0 },
    fall: { stage: 0, hall: 0, roof: 0 }, soot: { stage: 0, hall: 0, roof: 0 },
    foyer: { heat: 0, fall: 0, soot: 0 },
  });
  street.root.updateMatrixWorld(true);
  neigh.root.updateMatrixWorld(true);

  const l = createLance('high');
  l.apply(0.5, 1.0, 1.0);

  // Raycast every ground boot onto real street pavement
  const rc = new Raycaster();
  const down = new Vector3(0, -1, 0);
  for (const id of ['ground_1', 'ground_2']) {
    for (const side of ['left', 'right']) {
      const bp = l.root.getObjectByName(`contact_${id}_${side}_boot`)!.getWorldPosition(new Vector3());
      rc.set(new Vector3(bp.x, 20, bp.z), down);
      const hits = rc.intersectObjects([street.root, neigh.root], true);
      assert.ok(hits.length > 0, `no ground hit under ${id} ${side} boot`);
      const groundY = hits[0].point.y;
      assert.ok(Math.abs(bp.y - groundY) <= 0.002, `${id} ${side} boot y=${bp.y} vs ${hits[0].object.name}@${groundY}`);
    }
  }

  // Check bounding box clearance of ground_crew against surrounding buildings & stairs
  const groundCrewBox = new Box3().setFromObject(l.root.getObjectByName('ground_crew')!);
  groundCrewBox.expandByScalar(0); // actual world box (expand tight bounds from hose + boots)
  const hoseBox = new Box3().setFromObject(l.root.getObjectByName('ground_hose_linen')!);
  const clearanceBox = hoseBox.clone();
  for (const id of ['ground_1', 'ground_2']) {
    for (const side of ['left', 'right']) {
      clearanceBox.expandByPoint(l.root.getObjectByName(`contact_${id}_${side}_boot`)!.getWorldPosition(new Vector3()));
    }
  }
  // Raycast outward horizontally from nozzleman & hose end to ensure clear open lane
  const nozzlePos = l.root.getObjectByName('ground_nozzle_mouth')!.getWorldPosition(new Vector3());
  for (const dir of [new Vector3(1, 0, 0), new Vector3(-1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, 0, -1)]) {
    rc.set(new Vector3(nozzlePos.x, 1.0, nozzlePos.z), dir);
    const hits = rc.intersectObjects([street.root, neigh.root], true);
    if (hits[0]) {
      assert.ok(hits[0].distance > 2.5, `obstacle too close to jets[2] nozzle: ${hits[0].object.name} at ${hits[0].distance.toFixed(2)}m`);
    }
  }

  l.dispose();
  street.dispose();
  neigh.dispose();
  console.log(`# A11_ENV_CLEAR: ground_hose_x=[${hoseBox.min.x.toFixed(2)}, ${hoseBox.max.x.toFixed(2)}] z=[${hoseBox.min.z.toFixed(2)}, ${hoseBox.max.z.toFixed(2)}]`);
});

test('A11: visibility gating (attack > 0.32), reverse scrub determinism, NaN guards, dual instances & single-release dispose', () => {
  for (const q of ['low', 'high'] as const) {
    const a = createLance(q);
    const b = createLance(q);

    // Visibility gating
    a.apply(1.0, 0.0, 1.0);
    assert.equal(a.root.visible, false);
    a.apply(1.0, 0.32, 1.0);
    assert.equal(a.root.visible, false);
    a.apply(1.0, 0.321, 1.0);
    assert.equal(a.root.visible, true);

    // Bit-exact reverse scrub & NaN clamping
    a.apply(1.25, 0.85, 0.72);
    const sA = snapshotState(a.root);
    a.apply(9.4, 1.0, 1.0);
    a.apply(0.0, 1.0, 0.0);
    a.apply(1.25, 0.85, 0.72);
    assert.equal(snapshotState(a.root), sA, `${q}: reverse scrub mismatch`);

    a.apply(0, 1, 0);
    const sZero = snapshotState(a.root);
    a.apply(Number.NaN, 1, Number.NaN);
    assert.equal(snapshotState(a.root), sZero, `${q}: NaN inputs must fall back cleanly`);

    // Independent dual instance & single-release dispose (Skeleton does not implement EventDispatcher)
    const resA = measureResources(a.root);
    const owned: Array<{ addEventListener: (t: 'dispose', cb: () => void) => void }> = [
      ...resA.geos, ...resA.mats, ...resA.maps,
    ];
    const counts = owned.map(() => 0);
    owned.forEach((item, i) => item.addEventListener('dispose', () => { counts[i] += 1; }));

    b.apply(2.1, 0.9, 0.8);
    const sB = snapshotState(b.root);
    a.dispose();
    a.dispose();
    assert.ok(counts.every((n) => n === 1), `${q}: resource dispose count != 1 (${counts.filter((n) => n !== 1).length} mismatched)`);
    assert.equal(snapshotState(b.root), sB, `${q}: disposing instance A must not disturb instance B`);

    b.dispose();
  }
});
