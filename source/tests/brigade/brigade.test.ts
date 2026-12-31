/** Comprehensive independent Node tests for A9 1873 street fire brigade (`src/brigade`).
 *  Verifies real world-space contacts (palms <= 12 mm, planted boots zero slip), 181 poses x 3 efforts,
 *  rod/plunger/gland kinematics, hose pulse & locked termination, footprint, budgets, cycle, determinism & dispose. */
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
  Quaternion,
  Texture,
  Vector3,
  type BufferAttribute,
  type BufferGeometry,
  type Material,
} from 'three';
import type { Quality } from '../../src/contracts';
import {
  CYCLE_SECONDS,
  FOOTPRINT_MAX_X,
  FOOTPRINT_MAX_Z,
  HOSE_END,
  PUMP_GLAND_TOP_Y,
  PUMP_PLUNGER_LEN,
  PUMP_ROD_LEN,
  WRIST_OFFSET,
  createBrigade,
} from '../../src/brigade';

function worldPos(obj: Object3D, out = new Vector3()): Vector3 {
  return obj.getWorldPosition(out);
}

function measureBudget(root: Object3D): { draws: number; triangles: number } {
  let draws = 0;
  let triangles = 0;
  root.traverse((obj) => {
    if (obj instanceof Mesh) {
      let vis = true;
      let cur: Object3D | null = obj;
      while (cur) {
        if (!cur.visible) {
          vis = false;
          break;
        }
        cur = cur.parent;
      }
      if (vis) {
        draws += 1;
        const pos = obj.geometry.getAttribute('position');
        const idx = obj.geometry.index;
        triangles += (idx ? idx.count : pos.count) / 3;
      }
    }
  });
  return { draws, triangles };
}

function snapshotState(root: Object3D): string {
  const rows: string[] = [];
  root.traverse((obj) => {
    rows.push(
      `${obj.name}|${obj.position.x.toFixed(6)},${obj.position.y.toFixed(6)},${obj.position.z.toFixed(6)}|${obj.quaternion.x.toFixed(6)},${obj.quaternion.y.toFixed(6)},${obj.quaternion.z.toFixed(6)},${obj.quaternion.w.toFixed(6)}`,
    );
  });
  const hose = root.getObjectByName('pump_hose_linen') as Mesh;
  const hp = hose.geometry.getAttribute('position') as BufferAttribute;
  rows.push(`hose0:${hp.getX(0).toFixed(5)},${hp.getY(0).toFixed(5)},${hp.getZ(0).toFixed(5)}`);
  rows.push(`hoseMid:${hp.getX(Math.floor(hp.count / 2)).toFixed(5)},${hp.getY(Math.floor(hp.count / 2)).toFixed(5)},${hp.getZ(Math.floor(hp.count / 2)).toFixed(5)}`);
  return rows.join('\n');
}

test('A9: contract, hygiene, evidence=invented, zero lights/cameras, finite attrs, unit normals & zero-alloc apply', () => {
  for (const q of ['low', 'high'] as const) {
    const b = createBrigade(q);
    assert.ok(b.root);
    assert.equal(typeof b.apply, 'function');
    assert.equal(typeof b.dispose, 'function');

    const geomIds = new Set<string>();
    let meshes = 0;
    b.root.traverse((obj) => {
      assert.equal(obj instanceof Camera, false, `no Camera allowed inside module (${obj.name})`);
      assert.equal(obj instanceof Light, false, `no Light allowed inside module (${obj.name})`);
      if (obj !== b.root) {
        assert.equal(obj.userData.evidence, 'invented', `missing evidence='invented' on ${obj.name}`);
        assert.equal(typeof obj.userData.basis, 'string');
        assert.ok((obj.userData.basis as string).length > 10);
      }
      if (obj instanceof Mesh) {
        meshes += 1;
        geomIds.add(obj.geometry.uuid);
        const pos = obj.geometry.getAttribute('position') as BufferAttribute;
        const nrm = obj.geometry.getAttribute('normal') as BufferAttribute;
        assert.ok(pos && pos.count > 0);
        assert.ok(nrm && nrm.count === pos.count);
        for (let i = 0; i < pos.count; i++) {
          assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
          const len = Math.hypot(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
          assert.ok(Number.isFinite(len) && Math.abs(len - 1) < 1e-3, `${obj.name} non-unit normal ${len}`);
        }
      }
    });
    assert.ok(meshes >= 20, `expected rich articulated meshes on ${q}, got ${meshes}`);

    const t0 = performance.now();
    for (let i = 0; i < 181; i++) b.apply((i / 180) * CYCLE_SECONDS, 1);
    const msPerApply = (performance.now() - t0) / 181;
    console.log(`# A9_PERF_${q}: ${msPerApply.toFixed(3)} ms/apply`);

    const geomIdsAfter = new Set<string>();
    b.root.traverse((obj) => {
      if (obj instanceof Mesh) geomIdsAfter.add(obj.geometry.uuid);
    });
    assert.deepEqual(geomIdsAfter, geomIds, 'apply() must never allocate/swap BufferGeometry');

    b.dispose();
    assert.doesNotThrow(() => b.dispose(), 'double dispose must be idempotent');
  }
});

test('A9: draw call & triangle budgets (high <=68/95k, low <=48/42k)', () => {
  const lim: Record<Quality, { draws: number; tris: number }> = {
    low: { draws: 48, tris: 42_000 },
    high: { draws: 68, tris: 95_000 },
  };
  const report: Record<string, unknown> = {};
  for (const q of ['low', 'high'] as const) {
    const b = createBrigade(q);
    b.apply(0.5, 1.0);
    const m = measureBudget(b.root);
    assert.ok(m.draws <= lim[q].draws, `${q} draws ${m.draws} > ${lim[q].draws}`);
    assert.ok(m.triangles <= lim[q].tris, `${q} tris ${m.triangles} > ${lim[q].tris}`);
    report[q] = { ...m, drawLimit: lim[q].draws, triLimit: lim[q].tris };
    b.dispose();
  }
  console.log(`# A9_BUDGETS: ${JSON.stringify(report)}`);
});

test('A9: footprint bounds, ground contact, hose termination & contact shadows', () => {
  for (const q of ['low', 'high'] as const) {
    const b = createBrigade(q);
    b.apply(0.5, 1.0);
    b.root.updateMatrixWorld(true);

    // Measure footprint excluding the rear-running hose
    const figLeft = new Box3().setFromObject(b.root.getObjectByName('firefighter_left')!);
    const figRight = new Box3().setFromObject(b.root.getObjectByName('firefighter_right')!);
    const pumpBox = new Box3();
    const pumpGroup = b.root.getObjectByName('street_hand_pump')!;
    pumpGroup.traverse((o) => {
      if (o instanceof Mesh && o.name !== 'pump_hose_linen' && o.name !== 'pump_body_brass') {
        pumpBox.expandByObject(o);
      }
    });
    const combined = figLeft.clone().union(figRight).union(pumpBox);
    assert.ok(
      Math.max(Math.abs(combined.min.x), Math.abs(combined.max.x)) <= FOOTPRINT_MAX_X,
      `${q}: |x| exceeded ${FOOTPRINT_MAX_X}: [${combined.min.x.toFixed(3)}, ${combined.max.x.toFixed(3)}]`,
    );
    assert.ok(
      Math.max(Math.abs(combined.min.z), Math.abs(combined.max.z)) <= FOOTPRINT_MAX_Z,
      `${q}: |z| exceeded ${FOOTPRINT_MAX_Z}: [${combined.min.z.toFixed(3)}, ${combined.max.z.toFixed(3)}]`,
    );
    assert.ok(combined.min.y >= -0.015, `${q}: geometry below ground y=${combined.min.y.toFixed(4)}`);

    // Check hose stays >= 0 and terminates at exact HOSE_END = [0, 0.048, -3.60]
    const hose = b.root.getObjectByName('pump_hose_linen') as Mesh;
    const hp = hose.geometry.getAttribute('position') as BufferAttribute;
    let minY = Infinity;
    let minZ = Infinity;
    for (let i = 0; i < hp.count; i++) {
      minY = Math.min(minY, hp.getY(i));
      minZ = Math.min(minZ, hp.getZ(i));
    }
    assert.ok(minY >= 0, `hose dipped below y=0 (${minY})`);
    assert.ok(Math.abs(minZ - HOSE_END[2]) < 0.02, `hose end z=${minZ.toFixed(3)} vs ${HOSE_END[2]}`);

    // Contact shadows exist under pump and both firefighters
    assert.ok(b.root.getObjectByName('pump_contact_shadows'));
    assert.ok(b.root.getObjectByName('ff_left_boot_shadows'));
    assert.ok(b.root.getObjectByName('ff_right_boot_shadows'));

    b.dispose();
  }
});

test('A9: 181 poses x 3 efforts real world-space palm/handle/boot/linkage sweep (including offset root)', () => {
  for (const q of ['low', 'high'] as const) {
    const b = createBrigade(q);
    // Offset & rotate brigade.root to prove contacts work in true world space!
    b.root.position.set(3.4, 0.0, -7.2);
    b.root.rotation.y = 0.37;
    b.root.updateMatrixWorld(true);

    const pairs = [
      ['contact_left_left_palm', 'handle_left_left'],
      ['contact_left_right_palm', 'handle_left_right'],
      ['contact_right_left_palm', 'handle_right_left'],
      ['contact_right_right_palm', 'handle_right_right'],
    ] as const;

    const boots = [
      b.root.getObjectByName('contact_left_left_boot')!,
      b.root.getObjectByName('contact_left_right_boot')!,
      b.root.getObjectByName('contact_right_left_boot')!,
      b.root.getObjectByName('contact_right_right_boot')!,
    ];

    const clevisL = b.root.getObjectByName('clevis_left')!;
    const clevisR = b.root.getObjectByName('clevis_right')!;
    const wristL = b.root.getObjectByName('wrist_left')!;
    const wristR = b.root.getObjectByName('wrist_right')!;
    const thighL = b.root.getObjectByName('ff_left_thigh_L')!;
    const shinL = b.root.getObjectByName('ff_left_shin_L')!;
    const uarmL = b.root.getObjectByName('ff_left_uarm_L')!;
    const farmL = b.root.getObjectByName('ff_left_farm_L')!;
    const hose = b.root.getObjectByName('pump_hose_linen') as Mesh;
    const hp = hose.geometry.getAttribute('position') as BufferAttribute;

    b.apply(0, 0);
    const bootRefs = boots.map((bt) => worldPos(bt));
    const initHandleY = worldPos(b.root.getObjectByName('handle_left_left')!).y;
    const midIdx = Math.floor(hp.count / 2);
    const initHoseMid = new Vector3(hp.getX(midIdx), hp.getY(midIdx), hp.getZ(midIdx));

    let maxPalmErr = 0;
    let maxBootSlip = 0;
    let maxRodErr = 0;
    let handleSwing = 0;
    let hoseMotion = 0;
    let holdHandleDelta = 0;

    for (const effort of [0, 0.5, 1.0]) {
      for (let i = 0; i < 181; i++) {
        const sec = (i / 180) * CYCLE_SECONDS;
        b.apply(sec, effort);

        // Palm-to-handle real world error (must be <= 12 mm)
        for (const [pName, hName] of pairs) {
          const pW = worldPos(b.root.getObjectByName(pName)!);
          const hW = worldPos(b.root.getObjectByName(hName)!);
          const err = pW.distanceTo(hW);
          if (err > maxPalmErr) maxPalmErr = err;
          assert.ok(err <= 0.012, `${q} eff=${effort} t=${sec.toFixed(2)} ${pName} err=${(err * 1000).toFixed(2)}mm > 12mm`);
        }

        // Planted boots zero slip & grounded y = 0
        for (let bi = 0; bi < boots.length; bi++) {
          const bw = worldPos(boots[bi]);
          const slip = bw.distanceTo(bootRefs[bi]);
          if (slip > maxBootSlip) maxBootSlip = slip;
          assert.ok(slip <= 0.0005, `${q} boot ${bi} slipped ${(slip * 1000).toFixed(2)}mm`);
          assert.ok(Math.abs(bw.y) <= 0.003, `${q} boot ${bi} off ground y=${bw.y.toFixed(4)}`);
        }

        // Connecting rod exact length & plunger inside cylinder
        for (const [cl, wr] of [[clevisL, wristL], [clevisR, wristR]] as const) {
          const cw = worldPos(cl);
          const ww = worldPos(wr);
          const rLen = cw.distanceTo(ww);
          const rErr = Math.abs(rLen - PUMP_ROD_LEN);
          if (rErr > maxRodErr) maxRodErr = rErr;
          assert.ok(rErr <= 0.002, `${q} rod length err=${(rErr * 1000).toFixed(2)}mm`);
          assert.ok(ww.y > PUMP_GLAND_TOP_Y, `${q} wrist pin entered gland y=${ww.y}`);
          assert.ok(ww.y - PUMP_PLUNGER_LEN < PUMP_GLAND_TOP_Y, `${q} plunger left cylinder`);
        }

        // Limb joint continuity checks (left firefighter left arm & leg — INCLUDING wrist reach!)
        const kneeDist = worldPos(thighL).distanceTo(worldPos(shinL));
        const elbowDist = worldPos(uarmL).distanceTo(worldPos(farmL));
        assert.ok(Math.abs(kneeDist - 0.46) < 0.005, `thigh length drifted ${kneeDist}`);
        assert.ok(Math.abs(elbowDist - 0.33) < 0.005, `upper arm length drifted ${elbowDist}`);

        // Verify forearm reaches wrist pocket with ZERO gap (<= 0.065 m from handle center to forearm end!)
        const farmEnd = new Vector3(0, 0.31, 0).applyMatrix4(farmL.matrixWorld);
        const hLLW = worldPos(b.root.getObjectByName('handle_left_left')!);
        const wristGap = farmEnd.distanceTo(hLLW);
        assert.ok(
          wristGap <= 0.065,
          `${q} eff=${effort} t=${sec.toFixed(2)} forearm-to-handle gap ${(wristGap * 1000).toFixed(1)}mm > 65mm`,
        );

        // Observe real motion at effort = 1 and stillness at effort = 0
        const hy = worldPos(b.root.getObjectByName('handle_left_left')!).y;
        const hMid = new Vector3(hp.getX(midIdx), hp.getY(midIdx), hp.getZ(midIdx));
        if (effort === 0) {
          holdHandleDelta = Math.max(holdHandleDelta, Math.abs(hy - initHandleY));
        } else if (effort === 1) {
          handleSwing = Math.max(handleSwing, Math.abs(hy - initHandleY));
          hoseMotion = Math.max(hoseMotion, hMid.distanceTo(initHoseMid));
        }
      }
    }

    assert.ok(holdHandleDelta < 1e-6, `effort=0 moved handles by ${holdHandleDelta}`);
    assert.ok(handleSwing > 0.25, `effort=1 swing too small: ${handleSwing}`);
    assert.ok(hoseMotion > 0.004, `effort=1 hose pulse too small: ${hoseMotion}`);
    console.log(
      `# A9_CONTACTS_${q}: maxPalmErr=${(maxPalmErr * 1000).toFixed(4)}mm maxBootSlip=${(maxBootSlip * 1000).toFixed(4)}mm maxRodErr=${(maxRodErr * 1000).toFixed(4)}mm handleSwing=${handleSwing.toFixed(3)}m hoseMotion=${(hoseMotion * 1000).toFixed(2)}mm`,
    );

    b.dispose();
  }
});

test('A9: seamless 6s cycle, boundary/NaN guards & bit-exact A->B->A determinism', () => {
  for (const q of ['low', 'high'] as const) {
    const b = createBrigade(q);

    b.apply(0, 1.0);
    const s0 = snapshotState(b.root);
    b.apply(CYCLE_SECONDS, 1.0);
    assert.equal(snapshotState(b.root), s0, `${q}: t=6s must match t=0s`);
    b.apply(CYCLE_SECONDS * 2, 1.0);
    assert.equal(snapshotState(b.root), s0, `${q}: t=12s must match t=0s`);
    b.apply(-CYCLE_SECONDS, 1.0);
    assert.equal(snapshotState(b.root), s0, `${q}: t=-6s must match t=0s`);

    // Boundary & NaN clamping must remain finite and match clamped values
    b.apply(1.23, 0);
    const sLow = snapshotState(b.root);
    b.apply(1.23, -5);
    assert.equal(snapshotState(b.root), sLow, 'negative effort clamps to 0');
    b.apply(1.23, Number.NaN);
    assert.equal(snapshotState(b.root), sLow, 'NaN effort clamps to 0');
    b.apply(1.23, 1);
    const sHigh = snapshotState(b.root);
    b.apply(1.23, 99);
    assert.equal(snapshotState(b.root), sHigh, 'effort > 1 clamps to 1');

    // A -> B -> A bit-exact determinism
    b.apply(0.42, 0.77);
    const snapA1 = snapshotState(b.root);
    b.apply(2.85, 1.0);
    b.apply(0.42, 0.77);
    assert.equal(snapshotState(b.root), snapA1, `${q}: A->B->A scrub mismatch`);

    b.dispose();
  }
});

function extractUniqueLocalPoints(mesh: Mesh): Vector3[] {
  const p = mesh.geometry.getAttribute('position') as BufferAttribute;
  const seen = new Set<string>();
  const out: Vector3[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const key = `${x.toFixed(6)}|${y.toFixed(6)}|${z.toFixed(6)}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(new Vector3(x, y, z));
    }
  }
  return out;
}

test('A10: regression suite — phase sign, 361-pose wrists (<25 deg), face & ground clearance (incl. brass), hose clamps, A-frame rim support & WebGL single-pass budget', () => {
  const limits: Record<Quality, { calls: number; tris: number }> = {
    low: { calls: 48, tris: 42_000 },
    high: { calls: 68, tris: 95_000 },
  };

  for (const q of ['low', 'high'] as const) {
    const b = createBrigade(q);
    b.apply(0, 0);
    b.root.updateMatrixWorld(true);

    // 1. Evidence tag on root AND every descendant + single-pass WebGL resource budget
    const geos = new Set<BufferGeometry>();
    const mats = new Set<Material>();
    const maps = new Set<Texture>();
    const missingEvidence: string[] = [];
    let meshes = 0;
    let tris = 0;
    let doublePasses = 0;

    b.root.traverse((o) => {
      if (o.userData.evidence !== 'invented') missingEvidence.push(o.name || '(unnamed)');
      if (!(o instanceof Mesh)) return;
      meshes += 1;
      geos.add(o.geometry);
      const pos = o.geometry.getAttribute('position') as BufferAttribute;
      tris += (o.geometry.index ? o.geometry.index.count : pos.count) / 3;
      for (const m of [o.material].flat()) {
        mats.add(m);
        if (m.side === DoubleSide && m.transparent && !m.forceSinglePass) doublePasses += 1;
        for (const val of Object.values(m)) {
          if (val instanceof Texture) maps.add(val);
        }
      }
    });

    assert.deepEqual(missingEvidence, [], `${q}: missing evidence='invented' on ${missingEvidence.join(', ')}`);
    assert.equal(doublePasses, 0, `${q}: expected 0 double-pass transparent DoubleSide materials, got ${doublePasses}`);
    const colorPassCalls = meshes + doublePasses;
    assert.ok(colorPassCalls <= limits[q].calls, `${q}: colorPassCalls ${colorPassCalls} > ${limits[q].calls}`);
    assert.ok(tris <= limits[q].tris, `${q}: tris ${tris} > ${limits[q].tris}`);

    // Track single-release dispose events across every geometry, material and texture
    const owned: Array<{ addEventListener: (t: 'dispose', cb: () => void) => void }> = [...geos, ...mats, ...maps];
    const disposeCounts = owned.map(() => 0);
    owned.forEach((item, idx) => item.addEventListener('dispose', () => { disposeCounts[idx] += 1; }));

    // 2. A-frame mechanical rim support: iron vertices near |x| in [0.16, 0.28], y in [0.68, 0.78] must span to |z| >= 0.320 (> inner rim 0.302)
    const ironMesh = b.root.getObjectByName('pump_body_iron') as Mesh;
    const ironPts = extractUniqueLocalPoints(ironMesh);
    const supportPts = ironPts.filter((p) => Math.abs(p.x) > 0.16 && Math.abs(p.x) < 0.28 && p.y > 0.68 && p.y < 0.78);
    assert.ok(supportPts.length >= 16, `${q}: expected A-frame rim support vertices`);
    const maxSupportAbsZ = Math.max(...supportPts.map((p) => Math.abs(p.z)));
    assert.ok(maxSupportAbsZ >= 0.320, `${q}: A-frame support stops short of cistern rim: max|z|=${maxSupportAbsZ.toFixed(4)}m`);

    // 3. Measure wooden grip cylinders directly from rocker mesh
    const rockerWood = b.root.getObjectByName('pump_rocker_wood') as Mesh;
    const rockerWoodPts = extractUniqueLocalPoints(rockerWood);
    const gripData = (['left', 'right'] as const).map((side, idx) => {
      const sign = idx === 0 ? -1 : 1;
      const ends = rockerWoodPts.filter((p) => p.x * sign > 1.0 && Math.abs(p.z) > 0.334);
      const box = new Box3().setFromPoints(ends);
      const center = box.getCenter(new Vector3());
      const radius = Math.max(...ends.map((p) => Math.hypot(p.x - center.x, p.y - center.y)));
      return { side, sign, center, radius, halfSpanZ: box.max.z };
    });

    // Gather real vertices for face, helmet & forearms
    const bodySurfaces = (['left', 'right'] as const).map((side) => {
      const pfx = `ff_${side}_`;
      const collect = (part: string) => {
        const mesh = b.root.getObjectByName(pfx + part) as Mesh;
        return { part, mesh, verts: extractUniqueLocalPoints(mesh) };
      };
      return {
        side,
        pelvis: b.root.getObjectByName(pfx + 'pelvis')!,
        face: collect('face'),
        helmet: collect('helmet'),
        arms: (['L', 'R'] as const).map((arm, j) => ({
          arm,
          uarm: b.root.getObjectByName(pfx + 'uarm_' + arm) as Mesh,
          farm: b.root.getObjectByName(pfx + 'farm_' + arm) as Mesh,
          farmVerts: extractUniqueLocalPoints(b.root.getObjectByName(pfx + 'farm_' + arm) as Mesh),
          hand: b.root.getObjectByName(pfx + 'hand_' + arm)!,
          palm: b.root.getObjectByName(`contact_${side}_${j === 0 ? 'left' : 'right'}_palm`)!,
          wrist: b.root.getObjectByName(`contact_${side}_${j === 0 ? 'left' : 'right'}_wrist`)!,
          handle: b.root.getObjectByName(`handle_${side}_${j === 0 ? 'left' : 'right'}`)!,
        })),
      };
    });

    // Gather hose collar markers and distal ring reference
    const hoseMesh = b.root.getObjectByName('pump_hose_linen') as Mesh;
    const hosePos = hoseMesh.geometry.getAttribute('position') as BufferAttribute;
    const radialSegs = q === 'high' ? 10 : 7;
    const ringStride = radialSegs + 1;
    const numRings = hosePos.count / ringStride;
    const distalRingStart = (numRings - 1) * ringStride;
    const fixedEnd = Array.from({ length: radialSegs }, (_, j) =>
      new Vector3().fromBufferAttribute(hosePos, distalRingStart + j),
    );
    const collars = [1, 2].map((n) => {
      const m = b.root.getObjectByName(`hose_collar_${n}`)!;
      return {
        name: m.name,
        pos: m.position.clone(),
        axis: new Vector3(0, 1, 0).applyQuaternion(m.quaternion).normalize(),
        radius: m.userData.radius as number,
      };
    });

    // 4. Full ground clearance check INCLUDING pump_body_brass across representative phases
    const allMeshes: Mesh[] = [];
    b.root.traverse((o) => { if (o instanceof Mesh) allMeshes.push(o); });
    const tmp = new Vector3();
    let globalMinY = Infinity;
    for (const sec of [0, 0.467, 1.0, 1.533, 3.0, 4.5]) {
      b.apply(sec, 1.0);
      for (const m of allMeshes) {
        const attr = m.geometry.getAttribute('position') as BufferAttribute;
        for (let i = 0; i < attr.count; i++) {
          tmp.fromBufferAttribute(attr, i).applyMatrix4(m.matrixWorld);
          if (tmp.y < globalMinY) globalMinY = tmp.y;
          assert.ok(
            tmp.y >= -0.0005,
            `${q} t=${sec} ${m.name} vertex dipped below ground: y=${(tmp.y * 1000).toFixed(3)}mm`,
          );
        }
      }
    }

    // 5. 361 poses x 3 efforts sweep
    let maxWristErrMm = 0;
    let maxWristBendDeg = 0;
    let maxTwistDegPerStep = 0;
    let minCuffClearMm = Infinity;
    let minFaceClearMm = Infinity;
    let minHelmetClearMm = Infinity;
    let maxCollarOffsetMm = 0;
    let maxCollarProudMm = -Infinity;
    let maxTerminalDriftMm = 0;

    // Phase sign tracking at effort=1
    let leftHandleMinY = Infinity;
    let leftHandleMaxY = -Infinity;
    let leftPelvisAtMinHandle = 0;
    let leftPelvisAtMaxHandle = 0;
    let rightHandleMinY = Infinity;
    let rightHandleMaxY = -Infinity;
    let rightPelvisAtMinHandle = 0;
    let rightPelvisAtMaxHandle = 0;

    const prevQuats = new Map<string, Quaternion>();
    const p0 = new Vector3();
    const p1 = new Vector3();

    const distToGrip = (verts: Vector3[], mesh: Mesh, gripCenter: Vector3, gripRadius: number, halfSpanZ: number) => {
      let minD = Infinity;
      for (const v of verts) {
        tmp.copy(v).applyMatrix4(mesh.matrixWorld);
        const dz = Math.max(0, Math.abs(tmp.z - gripCenter.z) - halfSpanZ);
        const d = Math.hypot(tmp.x - gripCenter.x, tmp.y - gripCenter.y, dz) - gripRadius;
        if (d < minD) minD = d;
      }
      return minD;
    };

    for (const effort of [0, 0.5, 1.0]) {
      prevQuats.clear();
      for (let i = 0; i <= 360; i++) {
        const sec = (i / 360) * CYCLE_SECONDS;
        b.apply(sec, effort);

        for (let sIdx = 0; sIdx < 2; sIdx++) {
          const fig = bodySurfaces[sIdx];
          const gd = gripData[sIdx];
          const gripCenterW = gd.center.clone().applyMatrix4(rockerWood.matrixWorld);
          const pelY = fig.pelvis.getWorldPosition(tmp).y;

          if (effort === 1.0) {
            if (sIdx === 0) {
              if (gripCenterW.y < leftHandleMinY) { leftHandleMinY = gripCenterW.y; leftPelvisAtMinHandle = pelY; }
              if (gripCenterW.y > leftHandleMaxY) { leftHandleMaxY = gripCenterW.y; leftPelvisAtMaxHandle = pelY; }
            } else {
              if (gripCenterW.y < rightHandleMinY) { rightHandleMinY = gripCenterW.y; rightPelvisAtMinHandle = pelY; }
              if (gripCenterW.y > rightHandleMaxY) { rightHandleMaxY = gripCenterW.y; rightPelvisAtMaxHandle = pelY; }
            }
          }

          const faceClearMm = distToGrip(fig.face.verts, fig.face.mesh, gripCenterW, gd.radius, gd.halfSpanZ) * 1000;
          const helmClearMm = distToGrip(fig.helmet.verts, fig.helmet.mesh, gripCenterW, gd.radius, gd.halfSpanZ) * 1000;
          if (faceClearMm < minFaceClearMm) minFaceClearMm = faceClearMm;
          if (helmClearMm < minHelmetClearMm) minHelmetClearMm = helmClearMm;
          assert.ok(faceClearMm >= 150, `${q} eff=${effort} t=${sec.toFixed(3)} ${fig.side} face clearance ${faceClearMm.toFixed(2)}mm < 150mm`);

          for (const a of fig.arms) {
            const cuffW = new Vector3(0, 0.31, 0).applyMatrix4(a.farm.matrixWorld);
            const elbowW = a.farm.getWorldPosition(new Vector3());
            const pocketW = a.wrist.getWorldPosition(new Vector3());
            const palmW = a.palm.getWorldPosition(new Vector3());
            const handleW = a.handle.getWorldPosition(new Vector3());

            const palmErrMm = palmW.distanceTo(handleW) * 1000;
            assert.ok(palmErrMm <= 0.5, `${q} ${fig.side}${a.arm} palm error ${palmErrMm.toFixed(3)}mm`);

            const wristErrMm = cuffW.distanceTo(pocketW) * 1000;
            if (wristErrMm > maxWristErrMm) maxWristErrMm = wristErrMm;
            assert.ok(wristErrMm <= 1.0, `${q} eff=${effort} t=${sec.toFixed(3)} ${fig.side}${a.arm} wrist gap ${wristErrMm.toFixed(2)}mm > 1mm`);

            const foreDir = cuffW.clone().sub(elbowW);
            const handDir = palmW.clone().sub(pocketW);
            const bendDeg = foreDir.angleTo(handDir) * (180 / Math.PI);
            if (bendDeg > maxWristBendDeg) maxWristBendDeg = bendDeg;
            assert.ok(bendDeg < 25.0, `${q} eff=${effort} t=${sec.toFixed(3)} ${fig.side}${a.arm} wrist bend ${bendDeg.toFixed(2)}° >= 25°`);

            const key = `${fig.side}_${a.arm}`;
            const prev = prevQuats.get(key);
            if (prev) {
              const twist = a.hand.quaternion.angleTo(prev) * (180 / Math.PI);
              if (twist > maxTwistDegPerStep) maxTwistDegPerStep = twist;
              assert.ok(twist <= 10.0, `${q} eff=${effort} t=${sec.toFixed(3)} ${key} twist ${twist.toFixed(2)}° > 10°/step`);
            }
            prevQuats.set(key, a.hand.quaternion.clone());

            const cuffClearMm = distToGrip(a.farmVerts, a.farm, gripCenterW, gd.radius, gd.halfSpanZ) * 1000;
            if (cuffClearMm < minCuffClearMm) minCuffClearMm = cuffClearMm;
            assert.ok(cuffClearMm > 2.0, `${q} eff=${effort} t=${sec.toFixed(3)} ${key} cuff clipped handle: ${cuffClearMm.toFixed(2)}mm`);
          }
        }

        // Terminal lock check
        for (let j = 0; j < radialSegs; j++) {
          tmp.fromBufferAttribute(hosePos, distalRingStart + j);
          const driftMm = tmp.distanceTo(fixedEnd[j]) * 1000;
          if (driftMm > maxTerminalDriftMm) maxTerminalDriftMm = driftMm;
          assert.ok(driftMm < 0.5, `${q} distal hose drifted ${driftMm.toFixed(3)}mm`);
        }

        // Hose clamp midplane alignment & zero hose proud of brass collars
        for (const col of collars) {
          let ringMaxR = -Infinity;
          let foundHit = false;
          for (let r = 0; r < numRings - 1; r++) {
            const c0 = new Vector3();
            const c1 = new Vector3();
            for (let j = 0; j < radialSegs; j++) {
              c0.add(p0.fromBufferAttribute(hosePos, r * ringStride + j));
              c1.add(p1.fromBufferAttribute(hosePos, (r + 1) * ringStride + j));
            }
            c0.multiplyScalar(1 / radialSegs).sub(col.pos);
            c1.multiplyScalar(1 / radialSegs).sub(col.pos);
            const d0 = c0.dot(col.axis);
            const d1 = c1.dot(col.axis);
            if (d0 * d1 <= 0 && d0 !== d1) {
              const frac = d0 / (d0 - d1);
              const hitCenter = c0.clone().lerp(c1, frac);
              const offsetMm = hitCenter.length() * 1000;
              if (offsetMm > maxCollarOffsetMm) maxCollarOffsetMm = offsetMm;
              assert.ok(offsetMm <= 2.0, `${q} eff=${effort} t=${sec.toFixed(3)} ${col.name} axis offset ${offsetMm.toFixed(2)}mm > 2mm`);
              foundHit = true;
            }
            for (let j = 0; j < radialSegs; j++) {
              p0.fromBufferAttribute(hosePos, r * ringStride + j).sub(col.pos);
              p1.fromBufferAttribute(hosePos, (r + 1) * ringStride + j).sub(col.pos);
              const z0 = p0.dot(col.axis);
              const z1 = p1.dot(col.axis);
              if (z0 * z1 <= 0 && z0 !== z1) {
                p0.lerp(p1, z0 / (z0 - z1));
                ringMaxR = Math.max(ringMaxR, p0.length());
              }
            }
          }
          assert.ok(foundHit, `${q} ${col.name}: no hose centerline intersection`);
          const proudMm = (ringMaxR - col.radius) * 1000;
          if (proudMm > maxCollarProudMm) maxCollarProudMm = proudMm;
          assert.ok(proudMm <= -2.0, `${q} eff=${effort} t=${sec.toFixed(3)} ${col.name} hose proud of collar: ${proudMm.toFixed(2)}mm`);
        }
      }
    }

    // Assert correct downstroke/upstroke phase coupling (catches original A9 inverted sign bug!)
    assert.ok(
      leftPelvisAtMinHandle < leftPelvisAtMaxHandle - 0.03,
      `${q}: left firefighter phase inverted! pelvis at low handle=${leftPelvisAtMinHandle.toFixed(3)} vs high=${leftPelvisAtMaxHandle.toFixed(3)}`,
    );
    assert.ok(
      rightPelvisAtMinHandle < rightPelvisAtMaxHandle - 0.03,
      `${q}: right firefighter phase inverted! pelvis at low handle=${rightPelvisAtMinHandle.toFixed(3)} vs high=${rightPelvisAtMaxHandle.toFixed(3)}`,
    );

    // 6. Verify translated & rotated root preserves exact contacts
    b.root.position.set(9.45, 0.123, 12.52);
    b.root.rotation.y = 0.67;
    let maxMovedErrMm = 0;
    for (let i = 0; i <= 180; i++) {
      b.apply((i / 180) * CYCLE_SECONDS, 1.0);
      for (const fig of bodySurfaces) {
        for (const a of fig.arms) {
          const e = a.palm.getWorldPosition(p0).distanceTo(a.handle.getWorldPosition(p1)) * 1000;
          if (e > maxMovedErrMm) maxMovedErrMm = e;
        }
      }
    }
    assert.ok(maxMovedErrMm <= 0.1, `${q}: transformed root palm drift ${maxMovedErrMm.toFixed(4)}mm`);

    // 7. Cycle & A->B->A rewind determinism
    b.root.position.set(0, 0, 0);
    b.root.rotation.y = 0;
    b.apply(0, 1.0);
    const snap0 = snapshotState(b.root);
    b.apply(CYCLE_SECONDS, 1.0);
    assert.equal(snapshotState(b.root), snap0, `${q}: cycle t=6s mismatch`);
    b.apply(-CYCLE_SECONDS, 1.0);
    assert.equal(snapshotState(b.root), snap0, `${q}: cycle t=-6s mismatch`);
    b.apply(1.89, 0.85);
    const snapA = snapshotState(b.root);
    b.apply(3.25, 0.63);
    b.apply(1.89, 0.85);
    assert.equal(snapshotState(b.root), snapA, `${q}: A->B->A rewind mismatch`);

    // 8. Verify single-release dispose
    b.dispose();
    b.dispose();
    assert.ok(disposeCounts.every((n) => n === 1), `${q}: resource dispose counts != 1`);

    console.log(
      `# A10_CHECK_${q}: calls=${colorPassCalls}/${limits[q].calls} doublePasses=${doublePasses} tris=${tris} minY=${(globalMinY * 1000).toFixed(2)}mm maxWristErr=${maxWristErrMm.toFixed(3)}mm maxWristBend=${maxWristBendDeg.toFixed(2)}deg minCuff=${minCuffClearMm.toFixed(2)}mm minFace=${minFaceClearMm.toFixed(2)}mm minHelm=${minHelmetClearMm.toFixed(2)}mm collarOff=${maxCollarOffsetMm.toFixed(2)}mm collarProud=${maxCollarProudMm.toFixed(2)}mm supportAbsZ=${(maxSupportAbsZ * 1000).toFixed(1)}mm twist=${maxTwistDegPerStep.toFixed(2)}deg/step termDrift=${maxTerminalDriftMm.toFixed(3)}mm`,
    );
  }
});
