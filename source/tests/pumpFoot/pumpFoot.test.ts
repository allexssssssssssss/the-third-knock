/** P36 real-vertex ramp-contact, collapse slide, water-horizon and aim-point test suite.
 *  Runs on both 'low' (expanding InstancedMesh) and 'high' qualities.
 *  Zero Box3 slope measurements; zero browser/Vite/build/network. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  InstancedMesh,
  Matrix3,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Vector3,
  type BufferAttribute,
} from 'three';
import { viewFor } from '../../src/app/experiment.ts';
import { EMPTY_VIEW, NIGHT, type Measures, type Quality, type View } from '../../src/contracts/index.ts';
import { WATER_ANCHOR, createProtection } from '../../src/protection/index.ts';
import { getRunTelemetry, simulate } from '../../src/sim/index.ts';

const QUALITIES: readonly Quality[] = ['low', 'high'];
const CONTROVERSIAL_TICKS = [921, 926, 927, 928, 1255, 1800] as const;
const CONTACT_TOL_M = 0.0001; // 0.1 mm target from brief
const SINK_TOL_M = 1e-7; // strictly no vertex below ramp plane
const A38_BOUNDARY_X = 9.52;
const TANK_X = 0.72;
const TANK_Z = 0.26;
const TANK_FLOOR_Y = 0.16;
const TANK_RIM_Y = 1.34;
const INNER_APOTHEM = 0.5075;

const NIGHT_VIEW: View = {
  ...EMPTY_VIEW,
  era: 'night',
  build: 1,
  time: 0,
  soot: { stage: 0, hall: 0, roof: 0 },
  fall: { stage: 0, hall: 0, roof: 0, lamp: 0 },
};

const RIG_TO_GROUP = new Matrix4().compose(
  new Vector3(-0.34, 0, -0.10),
  new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.34),
  new Vector3(1, 1, 1),
);
const GROUP_TO_RIG = RIG_TO_GROUP.clone().invert();

function isEffectivelyVisible(obj: Object3D): boolean {
  let cur: Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function scanVertices(topRoot: Object3D, subRoot: Object3D) {
  topRoot.updateMatrixWorld(true);
  const v = new Vector3();
  const m = new Matrix4();
  const instMat = new Matrix4();
  let minH = Infinity;
  let belowZero = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let expandedInstances = 0;

  subRoot.traverse((obj) => {
    if (!(obj instanceof Mesh) || !isEffectivelyVisible(obj)) return;
    const pos = obj.geometry.getAttribute('position') as BufferAttribute;
    const instances = obj instanceof InstancedMesh ? obj.count : 1;
    if (obj instanceof InstancedMesh) expandedInstances += instances;
    for (let inst = 0; inst < instances; inst++) {
      if (obj instanceof InstancedMesh) {
        obj.getMatrixAt(inst, instMat);
        m.multiplyMatrices(obj.matrixWorld, instMat);
      } else {
        m.copy(obj.matrixWorld);
      }
      for (let i = 0; i < pos.count; i++) {
        v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(m);
        const h = v.y + v.z / 24;
        if (h < -SINK_TOL_M) belowZero += 1;
        if (h < minH) minH = h;
        if (v.x < minX) minX = v.x;
        if (v.x > maxX) maxX = v.x;
        if (v.z < minZ) minZ = v.z;
        if (v.z > maxZ) maxZ = v.z;
      }
    }
  });
  return { minH, belowZero, minX, maxX, minZ, maxZ, expandedInstances };
}

function worldNormalFromMatrix(water: Mesh): Vector3 {
  const nm = new Matrix3().getNormalMatrix(water.matrixWorld);
  return new Vector3(0, 1, 0).applyMatrix3(nm).normalize();
}

function pointToMeshDistanceM(mesh: Mesh, pt: readonly [number, number, number]): number {
  const pos = mesh.geometry.getAttribute('position') as BufferAttribute;
  const P = new Vector3(pt[0], pt[1], pt[2]);
  const A = new Vector3();
  const B = new Vector3();
  const C = new Vector3();
  const AB = new Vector3();
  const AC = new Vector3();
  const AP = new Vector3();
  const N = new Vector3();
  let minD = Infinity;
  for (let i = 0; i < pos.count; i += 3) {
    A.fromBufferAttribute(pos, i);
    B.fromBufferAttribute(pos, i + 1);
    C.fromBufferAttribute(pos, i + 2);
    AB.subVectors(B, A);
    AC.subVectors(C, A);
    N.crossVectors(AB, AC);
    const len = N.length();
    if (len < 1e-10) continue;
    N.divideScalar(len);
    AP.subVectors(P, A);
    const planeDist = AP.dot(N);
    const proj = AP.addScaledVector(N, -planeDist);
    const d00 = AC.dot(AC);
    const d01 = AC.dot(AB);
    const d02 = AC.dot(proj);
    const d11 = AB.dot(AB);
    const d12 = AB.dot(proj);
    const denom = d00 * d11 - d01 * d01;
    if (Math.abs(denom) < 1e-12) continue;
    const u = (d11 * d02 - d01 * d12) / denom;
    const v = (d00 * d12 - d01 * d02) / denom;
    if (u >= -1e-4 && v >= -1e-4 && u + v <= 1 + 1e-4) {
      minD = Math.min(minD, Math.abs(planeDist));
    }
  }
  return minD;
}

function snapshotState(root: Object3D): string {
  const rows: string[] = [];
  root.traverse((obj) => {
    const pos = `${obj.position.x.toFixed(6)},${obj.position.y.toFixed(6)},${obj.position.z.toFixed(6)}`;
    const rot = `${obj.rotation.x.toFixed(6)},${obj.rotation.y.toFixed(6)},${obj.rotation.z.toFixed(6)}`;
    let matHex = '';
    if (obj instanceof Mesh && obj.material instanceof MeshStandardMaterial) {
      matHex = `${obj.material.color.r.toFixed(5)},${obj.material.color.g.toFixed(5)},${obj.material.color.b.toFixed(5)}`;
    }
    let inst = '';
    if (obj instanceof InstancedMesh) {
      inst = Array.from(obj.instanceMatrix.array, (n) => n.toFixed(5)).join(',');
    }
    rows.push(`${obj.name}|${obj.visible ? 1 : 0}|${pos}|${rot}|${matHex}|${inst}`);
  });
  return rows.join('\n');
}

test('P36: 101-step collapse sweep keeps every real vertex (incl. Low InstancedMesh) on the raked plane', () => {
  assert.deepEqual(WATER_ANCHOR, { x: 7.84, z: -1.94 });
  for (const q of QUALITIES) {
    const p = createProtection(q);
    for (const mode of ['watch', 'pump'] as const) {
      const measures: Measures = mode === 'pump' ? { period: '1873', water: 'pump' } : { period: '1873' };
      const group = p.root.getObjectByName(mode === 'pump' ? 'water_pump_group' : 'water_watch_group')!;
      const slide = mode === 'pump' ? -0.10 : -0.08;

      for (let i = 0; i <= 100; i++) {
        const f = i / 100;
        const s = f <= 0.001 ? 0 : f * f * (3 - 2 * f);
        p.apply(
          { ...NIGHT_VIEW, fall: { stage: f, hall: 0, roof: 0, lamp: 0 } },
          measures,
          { reserve: 0.2, delivery: f <= 0.35 ? 0.5 : 0 },
        );

        assert.ok(Math.abs(group.position.x - slide * s) < 1e-12, `${q} ${mode} f=${f} x slide mismatch`);
        assert.equal(group.position.y, 0, `${q} ${mode} f=${f} parent y must stay 0`);
        assert.equal(group.position.z, 0, `${q} ${mode} f=${f} parent z must stay 0`);
        assert.equal(group.rotation.x, 0, `${q} ${mode} f=${f} parent rx must stay 0`);
        assert.equal(group.rotation.y, 0, `${q} ${mode} f=${f} parent ry must stay 0`);
        assert.equal(group.rotation.z, 0, `${q} ${mode} f=${f} parent rz must stay 0`);

        const scan = scanVertices(p.root, group);
        if (q === 'low' && mode === 'pump') {
          assert.equal(scan.expandedInstances, 4, 'Low pump must expand all 4 InstancedMesh instances');
        }
        assert.equal(scan.belowZero, 0, `${q} ${mode} f=${f} has ${scan.belowZero} vertices below deck (minH=${(scan.minH * 1000).toFixed(4)} mm)`);
        assert.ok(scan.minH >= -SINK_TOL_M && scan.minH <= CONTACT_TOL_M, `${q} ${mode} f=${f} contact out of 0.1 mm target: ${(scan.minH * 1000).toFixed(4)} mm`);
        assert.ok(scan.minX > 6.30, `${q} ${mode} f=${f} intrudes opening: minX=${scan.minX}`);
        assert.ok(scan.maxX < A38_BOUNDARY_X, `${q} ${mode} f=${f} intrudes A38: maxX=${scan.maxX}`);
        assert.ok(scan.minZ > -3.15 && scan.maxZ < -0.68, `${q} ${mode} f=${f} Z out of wing/proscenium bounds`);
      }
    }
    p.dispose();
  }
});

test('P36: every individual grounded sub-assembly touches ramp within 0.1 mm (no hidden error in merged meshes)', () => {
  for (const q of QUALITIES) {
    const p = createProtection(q);
    for (const f of [0, 1]) {
      // Watch sub-assemblies
      p.apply({ ...NIGHT_VIEW, fall: { stage: f, hall: 0, roof: 0, lamp: 0 } }, { period: '1873' }, { reserve: 0, delivery: 0 });
      p.root.updateMatrixWorld(true);
      const wg = p.root.getObjectByName('water_watch_group')!;
      const wgInv = wg.matrixWorld.clone().invert();
      const wWood = p.root.getObjectByName('water_watch_wood') as Mesh;
      const wPos = wWood.geometry.getAttribute('position') as BufferAttribute;
      const wMin = new Map<string, number>();
      const v = new Vector3();
      const vl = new Vector3();
      for (let i = 0; i < wPos.count; i++) {
        v.set(wPos.getX(i), wPos.getY(i), wPos.getZ(i)).applyMatrix4(wWood.matrixWorld);
        vl.copy(v).applyMatrix4(wgInv);
        const h = v.y + v.z / 24;
        assert.ok(h >= -SINK_TOL_M, `${q} watch f=${f} vertex below deck: ${(h * 1000).toFixed(4)} mm`);
        const key =
          vl.x > 0.14 && vl.z < -0.58
            ? 'pike'
            : vl.x < -0.05 && vl.z < -0.25 && vl.y < 0.48
              ? 'bucket_back'
              : vl.x < -0.05 && Math.abs(vl.z + 0.02) < 0.20 && vl.y < 0.48
                ? 'bucket_mid'
                : vl.x < -0.05 && vl.z > 0.20 && vl.y < 0.48
                  ? 'bucket_front'
                  : 'rack';
        wMin.set(key, Math.min(wMin.get(key) ?? Infinity, h));
      }
      for (const [k, minH] of wMin.entries()) {
        assert.ok(minH >= -SINK_TOL_M && minH <= CONTACT_TOL_M, `${q} watch f=${f} sub-assembly ${k} minH=${(minH * 1000).toFixed(4)} mm`);
      }

      // Pump sub-assemblies
      p.apply({ ...NIGHT_VIEW, fall: { stage: f, hall: 0, roof: 0, lamp: 0 } }, { period: '1873', water: 'pump' }, { reserve: 0.2, delivery: 0 });
      p.root.updateMatrixWorld(true);
      const pg = p.root.getObjectByName('water_pump_group')!;
      const pgInv = pg.matrixWorld.clone().invert();
      const pMin = new Map<string, number>();
      const vRig = new Vector3();
      const woodNames = q === 'high' ? ['water_tank_wood', 'water_pump_base_wood'] : ['water_base_wood'];
      for (const name of woodNames) {
        const mesh = p.root.getObjectByName(name) as Mesh;
        const pos = mesh.geometry.getAttribute('position') as BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mesh.matrixWorld);
          vl.copy(v).applyMatrix4(pgInv);
          vRig.copy(vl).applyMatrix4(GROUP_TO_RIG);
          const h = v.y + v.z / 24;
          assert.ok(h >= -SINK_TOL_M, `${q} pump f=${f} ${name} vertex below deck: ${(h * 1000).toFixed(4)} mm`);
          const key =
            q === 'high' && vl.x > 1.08 && vl.z < -0.28
              ? 'tank_pike'
              : q === 'high' && vl.x > 0.80 && vl.z < -0.28 && vl.y < 0.48
                ? 'tank_bucket'
                : vRig.x > -0.50 && vRig.x < -0.22 && vRig.z > -0.86 && vRig.z < -0.60 && vl.y < 0.15
                  ? 'nozzle_chock'
                  : vl.x > 0.16 && vl.z > -0.35 && vl.z < 0.90
                    ? 'tank_skids'
                    : vRig.x > -0.56 && vRig.x < 0.56 && vRig.z > -0.32 && vRig.z < 0.32
                      ? 'pump_sled'
                      : 'other';
          pMin.set(key, Math.min(pMin.get(key) ?? Infinity, h));
        }
      }
      for (const required of ['tank_skids', 'pump_sled', 'nozzle_chock', ...(q === 'high' ? ['tank_bucket', 'tank_pike'] : [])]) {
        const minH = pMin.get(required);
        assert.ok(minH !== undefined && minH >= -SINK_TOL_M && minH <= CONTACT_TOL_M, `${q} pump f=${f} sub-assembly ${required} minH=${minH === undefined ? 'MISSING' : (minH * 1000).toFixed(4) + ' mm'}`);
      }
    }
    p.dispose();
  }
});

test('P36: water surface normal from matrixWorld stays world +Y across intact and synthetic collapse states', () => {
  for (const q of QUALITIES) {
    const p = createProtection(q);
    const water = p.root.getObjectByName('water_tank_water') as Mesh;
    const pumpGroup = p.root.getObjectByName('water_pump_group')!;
    const pos = water.geometry.getAttribute('position') as BufferAttribute;

    const verifyHorizontal = (f: number, reserve: number, delivery: number, era: View['era'], label: string) => {
      p.apply(
        { ...NIGHT_VIEW, era, fall: { stage: f, hall: 0, roof: 0, lamp: 0 } },
        { period: '1873', water: 'pump' },
        { reserve, delivery },
      );
      p.root.updateMatrixWorld(true);
      if (reserve === 0 || era === 'ruin') {
        assert.equal(isEffectivelyVisible(water), false, `${q} ${label} must hide water`);
        return;
      }
      assert.equal(isEffectivelyVisible(water), true, `${q} ${label} must show water`);
      const wn = worldNormalFromMatrix(water);
      assert.ok(Math.abs(wn.x) < 1e-12 && Math.abs(wn.y - 1) < 1e-12 && Math.abs(wn.z) < 1e-12, `${q} ${label} worldNormal=${wn.toArray()}`);

      const pumpInv = pumpGroup.matrixWorld.clone().invert();
      const vw = new Vector3();
      const vg = new Vector3();
      let topMinW = Infinity;
      let topMaxW = -Infinity;
      for (let i = 0; i < pos.count; i++) {
        const ly = pos.getY(i);
        vw.set(pos.getX(i), ly, pos.getZ(i)).applyMatrix4(water.matrixWorld);
        vg.copy(vw).applyMatrix4(pumpInv);
        assert.ok(Math.hypot(vg.x - TANK_X, vg.z - TANK_Z) < INNER_APOTHEM - 0.002);
        assert.ok(vg.y > TANK_FLOOR_Y + 0.005 && vg.y < TANK_RIM_Y - 0.05);
        if (ly > 0) {
          topMinW = Math.min(topMinW, vw.y);
          topMaxW = Math.max(topMaxW, vw.y);
        }
      }
      assert.ok(topMaxW - topMinW < 1e-12, `${q} ${label} top world-Y spread=${topMaxW - topMinW}`);
    };

    // Exact synthetic brief stress case
    verifyHorizontal(1.0, 0.2, 0, 'night', 'synthetic f=1 r=0.2 d=0 night');
    // Sweep f & positive/zero reserve
    for (const f of [0, 0.25, 0.35, 0.5, 1.0]) {
      verifyHorizontal(f, 0, 0, 'night', `f=${f} r=0`);
      verifyHorizontal(f, 1e-6, 0, 'night', `f=${f} r=1e-6`);
      verifyHorizontal(f, 0.2, 0, 'night', `f=${f} r=0.2`);
      verifyHorizontal(f, 1.0, 0, 'night', `f=${f} r=1.0`);
    }
    verifyHorizontal(1.0, 0.5, 0, 'ruin', 'ruin hides water');

    // Ripple active only for f <= 0.35 && delivery > 1e-4
    p.apply({ ...NIGHT_VIEW, time: 0.5 }, { period: '1873', water: 'pump' }, { reserve: 0.2, delivery: 1.0 });
    p.root.updateMatrixWorld(true);
    const wnRip = worldNormalFromMatrix(water);
    assert.ok(Math.abs(wnRip.y - 1) > 1e-6, `${q} delivery=1 at f=0 should ripple`);
    verifyHorizontal(0.3501, 0.2, 1.0, 'night', 'f=0.3501 stops ripple');

    p.dispose();
  }
});

test('P36: real simulate() controversial ticks 921/926/927/928/1255/1800 on High and Low', () => {
  const run = simulate({ ...NIGHT, water: 'pump' });
  const tel = getRunTelemetry(run)!.service!;

  for (const q of QUALITIES) {
    const p = createProtection(q);
    for (const tick of CONTROVERSIAL_TICKS) {
      const view = viewFor(run, tick);
      const reserve = tel.reserve[tick]!;
      const deliveryNorm = Math.min(1, tel.delivery[tick]! / 0.054);

      p.apply(view, { period: '1873', water: 'pump' }, { reserve, delivery: deliveryNorm });
      const pumpGroup = p.root.getObjectByName('water_pump_group')!;
      const water = p.root.getObjectByName('water_tank_water') as Mesh;
      const rocker = p.root.getObjectByName('water_pump_rocker')!;
      const pumpScan = scanVertices(p.root, pumpGroup);
      assert.equal(pumpScan.belowZero, 0, `${q} tick ${tick} pump vertices below deck`);
      assert.ok(pumpScan.minH >= -SINK_TOL_M && pumpScan.minH <= CONTACT_TOL_M, `${q} tick ${tick} pump contact=${(pumpScan.minH * 1000).toFixed(4)} mm`);

      const expectVisible = tick <= 926;
      assert.equal(isEffectivelyVisible(water), expectVisible, `${q} tick ${tick} water visibility mismatch`);
      if (tick >= 928) {
        assert.equal(rocker.rotation.z, 0, `${q} tick ${tick} pump must be frozen`);
      }

      const f = view.era === 'ruin' ? 1 : Math.max(0, Math.min(1, view.fall.stage));
      const s = f <= 0.001 ? 0 : f * f * (3 - 2 * f);
      assert.ok(Math.abs(pumpGroup.position.x - -0.10 * s) < 1e-12);
      assert.equal(pumpGroup.position.y, 0);
      assert.equal(pumpGroup.position.z, 0);

      // Watch mode on same real view
      p.apply(view, { period: '1873' }, { reserve: 0, delivery: 0 });
      const watchGroup = p.root.getObjectByName('water_watch_group')!;
      const watchScan = scanVertices(p.root, watchGroup);
      assert.equal(watchScan.belowZero, 0, `${q} tick ${tick} watch vertices below deck`);
      assert.ok(watchScan.minH >= -SINK_TOL_M && watchScan.minH <= CONTACT_TOL_M);
      assert.ok(Math.abs(watchGroup.position.x - -0.08 * s) < 1e-12);
    }
    p.dispose();
  }
});

test('P36: player aim points stay on wooden faces, entry/exit, A->B->A determinism, zero allocs & budgets', () => {
  for (const q of QUALITIES) {
    const p = createProtection(q);

    // Player aim points in protection_water local space (intact f=0)
    p.apply(NIGHT_VIEW, { period: '1873' }, { reserve: 0, delivery: 0 });
    const watchDist = pointToMeshDistanceM(p.root.getObjectByName('water_watch_wood') as Mesh, [0.18, 0.93, -0.665]);
    assert.ok(watchDist < CONTACT_TOL_M, `${q} watch aim point off wood face: ${(watchDist * 1000).toFixed(4)} mm`);
    // Passage access to watch rack kept open even at full collapse
    p.apply({ ...NIGHT_VIEW, fall: { stage: 1, hall: 0, roof: 0, lamp: 0 } }, { period: '1873' }, { reserve: 0, delivery: 0 });
    const watchEndScan = scanVertices(p.root, p.root.getObjectByName('water_watch_group')!);
    assert.ok(watchEndScan.minX > 7.30 && watchEndScan.maxX < A38_BOUNDARY_X);

    p.apply(NIGHT_VIEW, { period: '1873', water: 'pump' }, { reserve: 0.7, delivery: 0 });
    const tankMesh = p.root.getObjectByName(q === 'high' ? 'water_tank_wood' : 'water_base_wood') as Mesh;
    const tankDist = pointToMeshDistanceM(tankMesh, [0.72, 0.74, -0.3025]);
    assert.ok(tankDist < CONTACT_TOL_M, `${q} tank aim point off wood face: ${(tankDist * 1000).toFixed(4)} mm`);

    // Enter / exit hidden states
    p.apply({ ...NIGHT_VIEW, era: 'timber' }, { period: '1873', water: 'pump' }, { reserve: 0.8, delivery: 0.8 });
    assert.equal(isEffectivelyVisible(p.root), false);
    p.apply({ ...NIGHT_VIEW, era: 'dismantled' }, { period: '1873', water: 'pump' }, { reserve: 0.8, delivery: 0.8 });
    assert.equal(isEffectivelyVisible(p.root), false);
    p.apply({ ...NIGHT_VIEW, build: 0.84 }, { period: '1873', water: 'pump' }, { reserve: 0.8, delivery: 0.8 });
    assert.equal(isEffectivelyVisible(p.root), false);

    // A -> B (watch & ruin) -> repaired -> A bit-exact determinism
    const viewA: View = { ...NIGHT_VIEW, time: 1.85, fall: { stage: 0.28, hall: 0, roof: 0, lamp: 0 } };
    const measA: Measures = { period: '1873', water: 'pump' };
    p.apply(viewA, measA, { reserve: 0.52, delivery: 0.72 });
    const snapA = snapshotState(p.root);

    p.apply({ ...NIGHT_VIEW, era: 'night', fall: { stage: 1, hall: 0, roof: 0, lamp: 0 } }, { period: '1873' }, { reserve: 0, delivery: 0 });
    p.apply({ ...NIGHT_VIEW, era: 'ruin', fall: { stage: 1, hall: 1, roof: 1, lamp: 1 } }, measA, { reserve: 0.5, delivery: 1 });
    p.apply({ ...NIGHT_VIEW, era: 'repaired' }, measA, { reserve: 0.9, delivery: 0 });
    p.apply(viewA, measA, { reserve: 0.52, delivery: 0.72 });
    assert.equal(snapshotState(p.root), snapA, `${q} A->B->A scrub mismatch`);

    // Draw call parity (low <= 12, high <= 22)
    let draws = 0;
    p.root.traverse((obj) => {
      if (obj instanceof Mesh && isEffectivelyVisible(obj)) draws += 1;
    });
    assert.ok(draws <= (q === 'low' ? 12 : 22), `${q} draws=${draws} exceeded baseline`);

    p.dispose();
    assert.doesNotThrow(() => p.dispose());
    assert.doesNotThrow(() => p.apply(viewA, measA, { reserve: 0.5, delivery: 0.5 }));
  }

  // Zero THREE allocations inside apply() / updateKinematics()
  const src = readFileSync(resolve('src/protection/water.ts'), 'utf8');
  const dynStart = src.indexOf('const updateKinematics =');
  const dynEnd = src.indexOf('const _zAxis =', dynStart);
  assert.ok(dynStart > 0 && dynEnd > dynStart);
  assert.equal(/\bnew\s+(Vector[23]|Matrix[34]|Quaternion|Euler|Color|Box3|Sphere)\b/.test(src.slice(dynStart, dynEnd)), false);
});
