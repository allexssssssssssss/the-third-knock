/** P35 comprehensive Node test suite for pump internal clearance and world-horizontal tank water.
 *  Runs on both 'low' and 'high' qualities. Zero browser, zero build, zero network. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  Box3,
  Camera,
  CatmullRomCurve3,
  CubicBezierCurve3,
  Euler,
  InstancedMesh,
  Light,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Vector3,
  type BufferAttribute,
  type BufferGeometry,
} from 'three';
import { EMPTY_VIEW, NIGHT, type Measures, type Quality, type View } from '../../src/contracts/index.ts';
import { buildCooperage } from '../../src/cooperage/index.ts';
import { RAKE_ANGLE } from '../../src/protection/geom.ts';
import {
  PUMP_GLAND_TOP_Y,
  PUMP_HALF_SPAN_A,
  PUMP_PIVOT_Y,
  PUMP_PLUNGER_LEN,
  PUMP_ROD_LEN_L,
  PUMP_STROKE_FREQ_HZ,
  WATER_ANCHOR,
  createProtection,
  solvePumpKinematics,
} from '../../src/protection/index.ts';
import { getRunTelemetry, simulate } from '../../src/sim/index.ts';

const QUALITIES: readonly Quality[] = ['low', 'high'];

const TANK_X = 0.72;
const TANK_Z = 0.26;
const TANK_R = 0.56;
const TANK_SKID_H = 0.10;
const TANK_H = 1.24;
const TANK_FLOOR_Y = TANK_SKID_H + 0.06; // 0.16
const TANK_RIM_Y = TANK_SKID_H + TANK_H; // 1.34
const INNER_APOTHEM = TANK_R - 0.025 - 0.0275; // 0.5075
const THETA_MAX = 0.25;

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

function isEffectivelyVisible(obj: Object3D): boolean {
  let cur: Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function measureDraws(root: Object3D): number {
  let draws = 0;
  root.traverse((obj) => {
    if (obj instanceof Mesh && isEffectivelyVisible(obj)) draws += 1;
  });
  return draws;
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

// A cylinder through the outermost pin would be conservative but loose near a
// polygonal corner. Build an outer envelope from the actual staves, hoops and
// rivets. Every triangle is inside every supporting plane, so the positive
// distance to any one plane is a lower bound for the clearance at that sample.
function tankEnvelope(q: Quality) {
  const wood: BufferGeometry[] = [], iron: BufferGeometry[] = [];
  buildCooperage(q, wood, iron);
  assert.ok(wood.length && iron.length);
  const planes = Array.from({length: 120}, (_, i) => {
    const a = i * Math.PI / 60;
    return { x: Math.cos(a), z: Math.sin(a), offset: -Infinity };
  });
  for (const g of [...wood, ...iron]) {
    const v = g.getAttribute('position');
    for (let i = 0; i < v.count; i++) {
      const x = v.getX(i) - TANK_X, z = v.getZ(i) - TANK_Z;
      for (const d of planes) d.offset = Math.max(d.offset, x*d.x + z*d.z);
    }
    g.dispose();
  }
  assert.ok(planes.every(d => d.offset > 0.565));
  return (p: Vector3) => {
    const x = p.x - TANK_X, z = p.z - TANK_Z;
    let distance = -Infinity;
    for (const d of planes) distance = Math.max(distance, x*d.x + z*d.z - d.offset);
    return distance;
  };
}

function sampleCylinder(cx: number, cy: number, cz: number, r: number, len: number): Vector3[] {
  const pts: Vector3[] = [];
  const hz = len * 0.5;
  for (let zi = 0; zi <= 16; zi++) {
    const z = cz - hz + (len * zi) / 16;
    for (let ai = 0; ai < 12; ai++) {
      const a = (ai / 12) * Math.PI * 2;
      pts.push(new Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z));
    }
  }
  for (const s of [-1, 1]) {
    pts.push(new Vector3(cx, cy, cz + s * hz));
  }
  return pts;
}

function rotRockerToRig(pLocal: Vector3, theta: number, out: Vector3): Vector3 {
  const ct = Math.cos(theta);
  const st = Math.sin(theta);
  return out.set(pLocal.x * ct - pLocal.y * st, PUMP_PIVOT_Y + pLocal.x * st + pLocal.y * ct, pLocal.z);
}

test('P35: anchor, pose, exported kinematic constants and handle symmetry remain exact', () => {
  assert.deepEqual(WATER_ANCHOR, { x: 7.84, z: -1.94 });
  assert.equal(PUMP_HALF_SPAN_A, 0.24);
  assert.equal(PUMP_ROD_LEN_L, 0.36);
  assert.equal(PUMP_PIVOT_Y, 1.06);
  assert.equal(PUMP_GLAND_TOP_Y, 0.58);
  assert.equal(PUMP_PLUNGER_LEN, 0.30);
  assert.equal(PUMP_STROKE_FREQ_HZ, 1.15);

  for (const q of QUALITIES) {
    const p = createProtection(q);
    const rig = p.root.getObjectByName('water_pump_rig')!;
    assert.ok(Math.abs(rig.position.x - -0.34) < 1e-9);
    assert.ok(Math.abs(rig.position.y) < 1e-9);
    assert.ok(Math.abs(rig.position.z - -0.10) < 1e-9);
    assert.ok(Math.abs(rig.rotation.y - 0.34) < 1e-9);

    // Pre-apply start pose neutrality: theta === 0, water disk already horizontal
    const rocker = p.root.getObjectByName('water_pump_rocker')!;
    const water = p.root.getObjectByName('water_tank_water') as Mesh;
    assert.equal(rocker.rotation.z, 0, `${q} initial rocker angle must be 0`);
    p.root.updateMatrixWorld(true);
    const initNormal = new Vector3(0, 1, 0).applyQuaternion(water.getWorldQuaternion(new Quaternion())).normalize();
    assert.ok(Math.abs(initNormal.y - 1) < 1e-12, `${q} pre-apply water normal must be world-up`);

    // Check right grip bounding span around its central T-hub (z ∈ [-0.33, +0.03], symmetric around -0.15)
    const beam = p.root.getObjectByName('water_pump_rocker_beam') as Mesh;
    const pos = beam.geometry.getAttribute('position') as BufferAttribute;
    let rMinZ = Infinity;
    let rMaxZ = -Infinity;
    let lMinZ = Infinity;
    let lMaxZ = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      if (x > 0.85) {
        rMinZ = Math.min(rMinZ, z);
        rMaxZ = Math.max(rMaxZ, z);
      } else if (x < -0.85) {
        lMinZ = Math.min(lMinZ, z);
        lMaxZ = Math.max(lMaxZ, z);
      }
    }
    assert.ok(Math.abs(rMinZ - -0.33) < 0.005 && Math.abs(rMaxZ - 0.03) < 0.005, `${q} right grip span [${rMinZ}, ${rMaxZ}]`);
    assert.ok(Math.abs(0.5 * (rMinZ + rMaxZ) - -0.15) < 0.002, `${q} right grip symmetric about hub z=-0.15`);
    assert.ok(Math.abs(lMinZ - -0.22) < 0.005 && Math.abs(lMaxZ - 0.22) < 0.005, `${q} left grip span [${lMinZ}, ${lMaxZ}]`);
    p.dispose();
  }
});

test('P35: full-cycle clearance of both handles & joints against tank, hoops, rivets, hoses, pike, bucket and standards (High/Low)', () => {
  // Independent centreline template, including both ends in their seats.
  const deliveryPts = [
    [-.476,.31,-.06],[-.54,.31,-.06],[-.62,.276,-.073],[-.695,.193,-.112],
    [-.726,.093,-.194],[-.699,.046,-.293],[-.617,.0365,-.379],
    [-.506,.0365,-.408],[-.362,.0365,-.412],[-.227,.0365,-.438],
    [-.155,.054,-.51],[-.159,.076,-.60],[-.213,.093,-.658],
    [-.285096338,.093158071,-.691604557],[-.331800974,.100541862,-.715545245],
  ].map(([x, y, z]) => new Vector3(x, y, z).applyMatrix4(RIG_TO_GROUP));
  const suctionPts = new CubicBezierCurve3(
    new Vector3(.103,.26,.125),new Vector3(-.002,.26,.125),
    new Vector3(.17,.314,.33).applyMatrix4(RIG_TO_GROUP),
    new Vector3(.17,.314,.215).applyMatrix4(RIG_TO_GROUP),
  ).getPoints(12);
  const dSamples = new CatmullRomCurve3(deliveryPts, false, 'centripetal').getPoints(48);
  const sSamples = new CatmullRomCurve3(suctionPts, false, 'centripetal').getPoints(24);
  const pikeBase = new Vector3(TANK_X + 0.44, 0, TANK_Z - 0.62);
  const pikeDir = new Vector3(0, 1, 0).applyEuler(new Euler(-0.04, 0, 0.03, 'XYZ')).normalize();

  for (const q of QUALITIES) {
    const high = q === 'high';
    const p = createProtection(q);
    p.apply(NIGHT_VIEW, { period: '1873', water: 'pump' }, { reserve: 0.8, delivery: 1 });
    p.root.updateMatrixWorld(true);

    const beam = p.root.getObjectByName('water_pump_rocker_beam') as Mesh;
    const pos = beam.geometry.getAttribute('position') as BufferAttribute;
    const meshVerts: Vector3[] = [];
    for (let i = 0; i < pos.count; i++) {
      const v = new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
      if (Math.abs(v.x) > 0.31) meshVerts.push(v);
    }
    const clearance = tankEnvelope(q);
    const rightAnalytic = sampleCylinder(0.88, 0.06, -0.15, 0.026, 0.36);
    const leftAnalytic = sampleCylinder(-0.88, 0.06, 0, 0.026, 0.44);

    const tmpRig = new Vector3();
    const tmpGrp = new Vector3();
    let minTankClear = Infinity;
    let minRightTankClear = Infinity;
    let minHoseClear = Infinity;
    let minPikeClear = Infinity;
    let minBucketClear = Infinity;
    let minAFrameClear = Infinity;

    for (let i = 0; i <= 100; i++) {
      const theta = -THETA_MAX + (2 * THETA_MAX * i) / 100;
      const checkVert = (v: Vector3, isRight: boolean) => {
        rotRockerToRig(v, theta, tmpRig);
        // Check A-frame standards (z = ±0.145, strut span x in [±0.02, ±0.18], y in [0.38, 1.06])
        for (const sz of [-0.145, 0.145]) {
          const zGap = Math.abs(tmpRig.z - sz) - 0.022;
          if (Math.abs(tmpRig.x) < 0.25 && tmpRig.y > 0.35 && tmpRig.y < 1.12) {
            minAFrameClear = Math.min(minAFrameClear, zGap);
          }
        }
        tmpGrp.copy(tmpRig).applyMatrix4(RIG_TO_GROUP);
        const distance = clearance(tmpGrp);
        minTankClear = Math.min(minTankClear, distance);
        if (isRight) minRightTankClear = Math.min(minRightTankClear, distance);
        for (const h of dSamples) minHoseClear = Math.min(minHoseClear, tmpGrp.distanceTo(h) - 0.036);
        for (const h of sSamples) minHoseClear = Math.min(minHoseClear, tmpGrp.distanceTo(h) - 0.044);
        if (high && isRight) {
          const rel = tmpGrp.clone().sub(pikeBase);
          const s = Math.max(0, Math.min(2.69, rel.dot(pikeDir)));
          const closest = pikeBase.clone().addScaledVector(pikeDir, s);
          minPikeClear = Math.min(minPikeClear, tmpGrp.distanceTo(closest) - (s > 2.28 ? 0.14 : 0.025));
          const br = Math.hypot(tmpGrp.x - (TANK_X + 0.26), tmpGrp.z - (TANK_Z - 0.72)) - 0.137;
          const by = tmpGrp.y > 0.46 ? tmpGrp.y - 0.46 : 0;
          minBucketClear = Math.min(minBucketClear, Math.hypot(Math.max(0, br), Math.max(0, by)));
        }
      };

      for (const v of meshVerts) checkVert(v, v.x > 0);
      for (const v of rightAnalytic) checkVert(v, true);
      for (const v of leftAnalytic) checkVert(v, false);
    }

    assert.ok(minTankClear > 0.06, `${q} tank clearance too small: ${minTankClear.toFixed(4)} m`);
    assert.ok(minRightTankClear > 0.06, `${q} right handle tank clearance too small: ${minRightTankClear.toFixed(4)} m`);
    assert.ok(minHoseClear > 0.30, `${q} hose clearance too small: ${minHoseClear.toFixed(4)} m`);
    assert.ok(minAFrameClear > 0.05, `${q} A-frame clearance too small: ${minAFrameClear.toFixed(4)} m`);
    if (high) {
      assert.ok(minPikeClear > 0.30, `high pike clearance too small: ${minPikeClear.toFixed(4)} m`);
      assert.ok(minBucketClear > 0.30, `high bucket clearance too small: ${minBucketClear.toFixed(4)} m`);
    }

    // Kinematics zero-drift & piston/gland check
    for (let i = 0; i <= 64; i++) {
      const k = solvePumpKinematics((i / 64) / PUMP_STROKE_FREQ_HZ, 1.0);
      for (const s of [k.left, k.right]) {
        assert.ok(Math.abs(s.rodLength - PUMP_ROD_LEN_L) < 1e-6);
        assert.ok(Math.abs(Math.abs(s.wristX) - PUMP_HALF_SPAN_A) < 1e-6);
        assert.ok(s.plungerTopY > PUMP_GLAND_TOP_Y);
        assert.ok(s.plungerBotY < PUMP_GLAND_TOP_Y);
        assert.ok(Math.abs(s.plungerTopY - s.plungerBotY - PUMP_PLUNGER_LEN) < 1e-6);
      }
    }

    // Opening clearance & world bounds
    const waterBox = new Box3().setFromObject(p.root.getObjectByName('protection_water')!);
    assert.ok(waterBox.min.x > 6.30, `${q} min.x=${waterBox.min.x}`);
    assert.ok(waterBox.min.z > -3.15 && waterBox.max.z < -0.68, `${q} Z=[${waterBox.min.z}, ${waterBox.max.z}]`);
    p.dispose();
  }
});

test('P35: world-horizontal rest water, bottom margin, freeboard, bounded ripple and wall containment (High/Low)', () => {
  for (const q of QUALITIES) {
    const p = createProtection(q);
    const water = p.root.getObjectByName('water_tank_water') as Mesh;
    const pos = water.geometry.getAttribute('position') as BufferAttribute;
    const localToGroup = new Matrix4();
    const vg = new Vector3();
    const vw = new Vector3();

    const inspect = (reserve: number, delivery: number, time: number, fallStage = 0, isRuin = false) => {
      p.apply(
        { ...NIGHT_VIEW, time, era: isRuin ? 'ruin' : 'night', fall: { stage: fallStage, hall: 0, roof: 0, lamp: 0 } },
        { period: '1873', water: 'pump' },
        { reserve, delivery },
      );
      p.root.updateMatrixWorld(true);
      localToGroup.compose(water.position, water.quaternion, water.scale);
      const wn = new Vector3(0, 1, 0).applyQuaternion(water.getWorldQuaternion(new Quaternion())).normalize();
      let maxR = 0;
      let minY = Infinity;
      let maxY = -Infinity;
      let topMinW = Infinity;
      let topMaxW = -Infinity;
      for (let i = 0; i < pos.count; i++) {
        const lx = pos.getX(i);
        const ly = pos.getY(i);
        const lz = pos.getZ(i);
        vg.set(lx, ly, lz).applyMatrix4(localToGroup);
        vw.set(lx, ly, lz).applyMatrix4(water.matrixWorld);
        assert.ok(Number.isFinite(vg.x) && Number.isFinite(vg.y) && Number.isFinite(vg.z), `${q} non-finite water vertex`);
        assert.ok(Number.isFinite(vw.x) && Number.isFinite(vw.y) && Number.isFinite(vw.z), `${q} non-finite water world vertex`);
        maxR = Math.max(maxR, Math.hypot(vg.x - TANK_X, vg.z - TANK_Z));
        minY = Math.min(minY, vg.y);
        maxY = Math.max(maxY, vg.y);
        if (ly > 0) {
          topMinW = Math.min(topMinW, vw.y);
          topMaxW = Math.max(topMaxW, vw.y);
        }
      }
      return { visible: water.visible, wn, maxR, minY, maxY, spreadW: topMaxW - topMinW };
    };

    // At rest (delivery=0) across reserve levels: strictly horizontal in world -Y gravity frame
    for (const r of [1e-6, 0.001216, 0.008895, 0.25, 0.5, 0.9, 1.0]) {
      const s = inspect(r, 0, 1.23);
      assert.equal(s.visible, true, `${q} positive reserve ${r} must be visible`);
      assert.ok(Math.abs(s.wn.x) < 1e-12 && Math.abs(s.wn.y - 1) < 1e-12 && Math.abs(s.wn.z) < 1e-12, `${q} rest normal not world-up at r=${r}: ${s.wn.toArray()}`);
      assert.ok(s.spreadW < 1e-12, `${q} rest water not flat at r=${r}: spread=${s.spreadW}`);
      assert.ok(s.maxR < INNER_APOTHEM - 0.002, `${q} water touches wall at r=${r}: maxR=${s.maxR}`);
      assert.ok(s.minY > TANK_FLOOR_Y + 0.005, `${q} water dips into floor at r=${r}: minY=${s.minY}`);
      assert.ok(s.maxY < TANK_RIM_Y - 0.05, `${q} insufficient freeboard at r=${r}: maxY=${s.maxY}`);
    }

    // Delivery <= 1e-4 must produce zero ripple
    const tinyDel = inspect(0.5, 1e-4, 2.5);
    assert.ok(Math.abs(tinyDel.wn.y - 1) < 1e-12 && tinyDel.spreadW < 1e-12);

    // Active delivery produces subtle non-zero ripple strictly contained inside tank
    let sawRipple = false;
    for (let i = 0; i < 48; i++) {
      const t = i * 0.13;
      const sLow = inspect(1e-6, 1.0, t);
      const sHigh = inspect(1.0, 1.0, t);
      if (sHigh.spreadW > 1e-4) sawRipple = true;
      assert.ok(sLow.maxR < INNER_APOTHEM - 0.002 && sLow.minY > TANK_FLOOR_Y + 0.005);
      assert.ok(sHigh.maxR < INNER_APOTHEM - 0.002 && sHigh.maxY < TANK_RIM_Y - 0.05);
    }
    assert.equal(sawRipple, true, `${q} active delivery should show subtle ripple`);

    // Zero reserve hides water disk completely
    assert.equal(inspect(0, 0, 0).visible, false);
    assert.equal(inspect(0, 1, 1.5).visible, false);

    // Stress arbitrary reserve/fallStage/delivery/time inputs -> finite & contained inside tank walls
    for (const r of [1e-6, 0.5, 1.0, -1, 5, Number.NaN]) {
      for (const fs of [0, 0.35, 0.3501, 0.5, 1.0, Number.NaN]) {
        for (const d of [0, 1, Number.NaN]) {
          for (const tm of [0, 7.7, Number.NaN, Number.POSITIVE_INFINITY]) {
            const st = inspect(r, d, tm, fs, false);
            if (st.visible) {
              assert.ok(st.maxR < INNER_APOTHEM - 0.002);
              assert.ok(st.minY > TANK_FLOOR_Y + 0.005);
              assert.ok(st.maxY < TANK_RIM_Y - 0.05);
            }
          }
        }
      }
    }

    // One-sided limit at fallStage = 0.35 vs 0.3501: pump halts & ripple stops above 0.35
    const rocker = p.root.getObjectByName('water_pump_rocker')!;
    inspect(0.6, 1.0, 0.25, 0.35, false);
    assert.ok(Math.abs(rocker.rotation.z) > 0, `${q} pump still runs at fallStage === 0.35`);
    const stStop = inspect(0.6, 1.0, 0.25, 0.3501, false);
    assert.equal(rocker.rotation.z, 0, `${q} pump must halt for fallStage > 0.35`);
    assert.equal(stStop.visible, true);
    assert.ok(Math.abs(water.rotation.x + RAKE_ANGLE) < 1e-12 && Math.abs(water.rotation.z) < 1e-12, `${q} ripple must stop when pump halts (local rot=[${water.rotation.x}, ${water.rotation.z}])`);

    p.dispose();
  }
});

test('P35: real simulate() reserve threshold at t921, last positive t926 and empty t927 (High/Low)', () => {
  const run = simulate({ ...NIGHT, water: 'pump' });
  const tel = getRunTelemetry(run)!.service!;
  let lastPos = -1;
  let firstZero = -1;
  for (let t = 0; t < tel.reserve.length; t++) {
    if (tel.reserve[t]! > 0) lastPos = t;
    else if (firstZero === -1) firstZero = t;
  }
  assert.ok(tel.reserve[921]! > 0.008 && tel.reserve[921]! < 0.0095, `unexpected t921 reserve=${tel.reserve[921]}`);
  assert.equal(lastPos, 926);
  assert.equal(firstZero, 927);

  for (const q of QUALITIES) {
    const p = createProtection(q);
    const water = p.root.getObjectByName('water_tank_water')!;
    const checkTick = (tick: number, expectedVisible: boolean) => {
      const reserve = tel.reserve[tick]!;
      const delivery = Math.min(1, tel.delivery[tick]! / 0.054);
      p.apply({ ...NIGHT_VIEW, time: tick / 30 }, { period: '1873', water: 'pump' }, { reserve, delivery });
      assert.equal(water.visible, expectedVisible, `${q} tick ${tick} (reserve=${reserve}) visible mismatch`);
    };
    checkTick(921, true);
    checkTick(lastPos, true);
    checkTick(firstZero, false);
    p.dispose();
  }
});

test('P35: hidden pump states, reverse scrubbing, A->B->A determinism, ruin & disposal (High/Low)', () => {
  for (const q of QUALITIES) {
    const p = createProtection(q);
    const pumpGroup = p.root.getObjectByName('water_pump_group')!;
    const water = p.root.getObjectByName('water_tank_water')!;

    // Hidden pump states
    p.apply(NIGHT_VIEW, { period: '1873' }, { reserve: 0.8, delivery: 0.8 });
    assert.equal(isEffectivelyVisible(pumpGroup), false);
    assert.equal(isEffectivelyVisible(water), false);

    p.apply({ ...NIGHT_VIEW, era: 'timber' }, { period: '1873', water: 'pump' }, { reserve: 0.8, delivery: 0.8 });
    assert.equal(isEffectivelyVisible(p.root), false);
    p.apply({ ...NIGHT_VIEW, era: 'dismantled' }, { period: '1873', water: 'pump' }, { reserve: 0.8, delivery: 0.8 });
    assert.equal(isEffectivelyVisible(p.root), false);
    p.apply({ ...NIGHT_VIEW, build: 0.84 }, { period: '1873', water: 'pump' }, { reserve: 0.8, delivery: 0.8 });
    assert.equal(isEffectivelyVisible(p.root), false);

    // State A -> forward -> reverse -> ruin (B) -> repaired -> A determinism
    const viewA: View = { ...NIGHT_VIEW, time: 1.42 };
    const measA: Measures = { period: '1873', water: 'pump' };
    p.apply(viewA, measA, { reserve: 0.64, delivery: 0.78 });
    const snapA = snapshotState(p.root);

    // Reverse scrubbing sequence
    p.apply({ ...NIGHT_VIEW, time: 8.5 }, measA, { reserve: 0.2, delivery: 0.4 });
    p.apply({ ...NIGHT_VIEW, time: 3.1 }, measA, { reserve: 0.9, delivery: 0.95 });
    p.apply(
      { ...NIGHT_VIEW, era: 'ruin', time: 150, soot: { stage: 1, hall: 1, roof: 1 }, fall: { stage: 1, hall: 1, roof: 1, lamp: 1 } },
      measA,
      { reserve: 0.5, delivery: 1 },
    );
    assert.equal(water.visible, false, `${q} ruin must hide water`);
    assert.equal(p.root.getObjectByName('water_pump_rocker')!.rotation.z, 0, `${q} ruin must halt pump`);

    p.apply({ ...NIGHT_VIEW, era: 'repaired' }, measA, { reserve: 0.9, delivery: 0 });
    p.apply(viewA, measA, { reserve: 0.64, delivery: 0.78 });
    assert.equal(snapshotState(p.root), snapA, `${q} A->B->A scrub mismatch`);

    // Check budgets & no lights/cameras
    const expectedDraws = q === 'low' ? 12 : 22;
    assert.ok(measureDraws(p.root) <= expectedDraws, `${q} draws exceeded baseline ${expectedDraws}`);
    p.root.traverse((obj) => {
      assert.equal(obj instanceof Camera, false);
      assert.equal(obj instanceof Light, false);
    });

    // Idempotent disposal & safe post-dispose apply
    p.dispose();
    assert.doesNotThrow(() => p.dispose());
    assert.doesNotThrow(() => p.apply(viewA, measA, { reserve: 0.5, delivery: 0.5 }));
  }

  // Static check: zero THREE allocations inside apply() and updateKinematics()
  const src = readFileSync(resolve('src/protection/water.ts'), 'utf8');
  const dynStart = src.indexOf('const updateKinematics =');
  const dynEnd = src.indexOf('const _zAxis =', dynStart);
  assert.ok(dynStart > 0 && dynEnd > dynStart);
  const dynSection = src.slice(dynStart, dynEnd);
  assert.equal(/\bnew\s+(Vector[23]|Matrix[34]|Quaternion|Euler|Color|Box3|Sphere)\b/.test(dynSection), false);
});
