/** Comprehensive Node tests for A7 night stage protection equipment (`src/protection`). */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Box3,
  Camera,
  InstancedMesh,
  Light,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Vector3,
  type BufferAttribute,
} from 'three';
import { EMPTY_VIEW, type Measures, type Quality, type View } from '../../src/contracts';
import {
  ATTIC_Z,
  PUMP_GLAND_TOP_Y,
  PUMP_HALF_SPAN_A,
  PUMP_PIVOT_Y,
  PUMP_PLUNGER_LEN,
  PUMP_ROD_LEN_L,
  createProtection,
  solvePumpKinematics,
} from '../../src/protection';

const NIGHT_VIEW: View = {
  ...EMPTY_VIEW,
  era: 'night',
  build: 1,
  time: 0,
  soot: { stage: 0, hall: 0, roof: 0 },
  fall: { stage: 0, hall: 0, roof: 0, lamp: 0 },
};

const ALL_MEASURES: readonly Measures[] = [
  { period: '1873' },
  { period: '1873', store: 'depot' },
  { period: '1873', water: 'pump' },
  { period: '1873', attic: 'partition' },
  { period: '1873', store: 'depot', water: 'pump', attic: 'partition' },
];

function isEffectivelyVisible(obj: Object3D): boolean {
  let cur: Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function measureBudget(root: Object3D): { draws: number; triangles: number; instances: number } {
  let draws = 0;
  let triangles = 0;
  let instances = 0;
  root.traverse((obj) => {
    if (obj instanceof Mesh && isEffectivelyVisible(obj)) {
      draws += 1;
      const pos = obj.geometry.getAttribute('position');
      const idx = obj.geometry.index;
      const perObjTris = (idx ? idx.count : pos.count) / 3;
      if (obj instanceof InstancedMesh) {
        triangles += perObjTris * obj.count;
        instances += obj.count;
      } else {
        triangles += perObjTris;
      }
    }
  });
  return { draws, triangles, instances };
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

function stageFloorY(z: number): number {
  return -z / 24;
}

test('A7: hygiene, evidence tagging, zero cameras/lights, finite attributes & unit normals', () => {
  for (const q of ['low', 'high'] as const) {
    const p = createProtection(q);
    p.apply(NIGHT_VIEW, { period: '1873', water: 'pump', attic: 'partition' }, { reserve: 0.7, delivery: 0.5 });

    let meshCount = 0;
    p.root.traverse((obj) => {
      assert.equal(obj instanceof Camera, false, `no Camera allowed inside module (${obj.name})`);
      assert.equal(obj instanceof Light, false, `no Light allowed inside module (${obj.name})`);
      if (obj !== p.root) {
        assert.equal(obj.userData.evidence, 'invented', `missing evidence='invented' on ${obj.name}`);
        assert.equal(typeof obj.userData.basis, 'string', `missing basis string on ${obj.name}`);
        assert.ok((obj.userData.basis as string).length > 10, `empty basis on ${obj.name}`);
      }
      if (obj instanceof Mesh) {
        meshCount += 1;
        const pos = obj.geometry.getAttribute('position') as BufferAttribute;
        const nrm = obj.geometry.getAttribute('normal') as BufferAttribute;
        assert.ok(pos && pos.count > 0, `${obj.name} has positions`);
        assert.ok(nrm && nrm.count === pos.count, `${obj.name} has matching normals`);
        for (let i = 0; i < pos.count; i++) {
          assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)), `${obj.name} finite pos`);
          const len = Math.hypot(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
          assert.ok(Number.isFinite(len) && Math.abs(len - 1) < 1e-3, `${obj.name} unit normal (${len})`);
        }
      }
    });
    assert.ok(meshCount >= 10, `expected substantial geometry in ${q}`);
    p.dispose();
    // Double dispose must be safe and idempotent
    assert.doesNotThrow(() => p.dispose());
  }
});

test('A7: world clearances, raked floor grounding & zero intrusion into |x|<6.3 stage opening', () => {
  for (const q of ['low', 'high'] as const) {
    const p = createProtection(q);
    p.root.updateMatrixWorld(true);

    // Check store with stock & water with pump + attic with partition
    p.apply(NIGHT_VIEW, { period: '1873', water: 'pump', attic: 'partition' }, { reserve: 0.85, delivery: 0 });
    p.root.updateMatrixWorld(true);

    const storeObj = p.root.getObjectByName('protection_store')!;
    const waterObj = p.root.getObjectByName('protection_water')!;
    const atticObj = p.root.getObjectByName('protection_attic')!;
    assert.ok(storeObj && waterObj && atticObj);

    const storeBox = new Box3().setFromObject(storeObj);
    const waterBox = new Box3().setFromObject(waterObj);
    const atticBox = new Box3().setFromObject(atticObj);

    // Clear of |x| < 6.30 proscenium opening
    assert.ok(storeBox.max.x < -6.30, `store encroaches opening: max.x=${storeBox.max.x.toFixed(3)}`);
    assert.ok(waterBox.min.x > 6.30, `water encroaches opening: min.x=${waterBox.min.x.toFixed(3)}`);

    // Clear of Wing 0 (z=-3.2) and proscenium stone back (z=-0.625)
    assert.ok(storeBox.min.z > -3.15 && storeBox.max.z < -0.68, `store Z bounds [${storeBox.min.z.toFixed(3)}, ${storeBox.max.z.toFixed(3)}]`);
    assert.ok(waterBox.min.z > -3.15 && waterBox.max.z < -0.68, `water Z bounds [${waterBox.min.z.toFixed(3)}, ${waterBox.max.z.toFixed(3)}]`);

    // Grounded flush to raked stage deck y = -z/24 across every footprint corner
    const storeFloorLow = stageFloorY(storeBox.max.z);
    const waterFloorLow = stageFloorY(waterBox.max.z);
    assert.ok(storeBox.min.y >= storeFloorLow - 0.02 && storeBox.min.y <= storeFloorLow + 0.04, `store minY=${storeBox.min.y.toFixed(3)} vs raked floor=${storeFloorLow.toFixed(3)}`);
    assert.ok(waterBox.min.y >= waterFloorLow - 0.02 && waterBox.min.y <= waterFloorLow + 0.04, `water minY=${waterBox.min.y.toFixed(3)} vs raked floor=${waterFloorLow.toFixed(3)}`);

    // Attic sits cleanly above proscenium, clear of curtain (z=-0.35), device (z=0.08), first rafter (z=-1.5), chandelier (z=10.3)
    assert.ok(atticBox.min.y >= 16.20 && atticBox.max.y <= 23.0, `attic Y bounds [${atticBox.min.y.toFixed(2)}, ${atticBox.max.y.toFixed(2)}]`);
    assert.ok(atticBox.min.z > -1.35 && atticBox.max.z < -0.60, `attic Z bounds [${atticBox.min.z.toFixed(3)}, ${atticBox.max.z.toFixed(3)}]`);
    assert.ok(Math.abs(ATTIC_Z - -0.92) < 1e-6);

    // Also verify default watch station grounding & clear opening
    p.apply(NIGHT_VIEW, { period: '1873' }, { reserve: 0.5, delivery: 0 });
    p.root.updateMatrixWorld(true);
    const watchBox = new Box3().setFromObject(p.root.getObjectByName('water_watch_group')!);
    const watchFloorLow = stageFloorY(watchBox.max.z);
    assert.ok(watchBox.min.x > 6.30, `watch rack encroaches opening: min.x=${watchBox.min.x.toFixed(3)}`);
    assert.ok(watchBox.min.y >= watchFloorLow - 0.02 && watchBox.min.y <= watchFloorLow + 0.04, `watch minY=${watchBox.min.y.toFixed(3)} vs raked floor=${watchFloorLow.toFixed(3)}`);

    p.dispose();
  }
});

test('A7: exact independent measure toggles & zero-drift pump kinematics', () => {
  const p = createProtection('high');

  // Toggle matrix
  p.apply(NIGHT_VIEW, { period: '1873' }, { reserve: 0.6, delivery: 0.5 });
  assert.equal(p.root.getObjectByName('store_stock_group')!.visible, true);
  assert.equal(p.root.getObjectByName('water_watch_group')!.visible, true);
  assert.equal(p.root.getObjectByName('water_pump_group')!.visible, false);
  assert.equal(p.root.getObjectByName('attic_open_group')!.visible, true);
  assert.equal(p.root.getObjectByName('attic_wall_group')!.visible, false);

  p.apply(NIGHT_VIEW, { period: '1873', store: 'depot', water: 'pump', attic: 'partition' }, { reserve: 0.6, delivery: 0.5 });
  assert.equal(p.root.getObjectByName('store_rack_group')!.visible, true, 'empty rack remains visible');
  assert.equal(p.root.getObjectByName('store_stock_group')!.visible, false, 'stock removed in depot');
  assert.equal(p.root.getObjectByName('water_watch_group')!.visible, false);
  assert.equal(p.root.getObjectByName('water_pump_group')!.visible, true);
  assert.equal(p.root.getObjectByName('attic_open_group')!.visible, false);
  assert.equal(p.root.getObjectByName('attic_wall_group')!.visible, true);

  // Zero delivery -> strictly frozen for ALL time
  const rocker = p.root.getObjectByName('water_pump_rocker')!;
  for (const t of [0, 0.23, 1.7, 9.4, 42.1]) {
    p.apply({ ...NIGHT_VIEW, time: t }, { period: '1873', water: 'pump' }, { reserve: 0.5, delivery: 0 });
    assert.equal(rocker.rotation.z, 0, `pump must stay frozen at zero delivery (t=${t})`);
  }

  // Exact kinematics invariants across full phase & delivery sweep
  let maxThetaLow = 0;
  let maxThetaHigh = 0;
  for (let i = 0; i < 64; i++) {
    const t = i * 0.04;
    const kLow = solvePumpKinematics(t, 0.2);
    const kHigh = solvePumpKinematics(t, 1.0);
    maxThetaLow = Math.max(maxThetaLow, Math.abs(kLow.theta));
    maxThetaHigh = Math.max(maxThetaHigh, Math.abs(kHigh.theta));

    for (const side of [kHigh.left, kHigh.right]) {
      assert.ok(Math.abs(side.rodLength - PUMP_ROD_LEN_L) < 1e-6, `rod length drift ${side.rodLength}`);
      assert.ok(Math.abs(Math.abs(side.wristX) - PUMP_HALF_SPAN_A) < 1e-6, 'wrist must stay on cylinder axis');
      assert.ok(side.plungerTopY > PUMP_GLAND_TOP_Y, 'wrist pin must remain above gland');
      assert.ok(side.plungerBotY < PUMP_GLAND_TOP_Y, 'plunger must stay seated inside cylinder');
      assert.ok(Math.abs(side.plungerTopY - side.plungerBotY - PUMP_PLUNGER_LEN) < 1e-6);
      assert.ok(side.rockerPinY > side.wristY, 'rocker pin above wrist pin');
      assert.ok(PUMP_PIVOT_Y > PUMP_GLAND_TOP_Y);
    }
  }
  assert.ok(maxThetaHigh > maxThetaLow, 'stroke amplitude increases monotonically with delivery');

  // Water surface strictly tracks reserve inside tank height
  const waterMesh = p.root.getObjectByName('water_tank_water')!;
  p.apply(NIGHT_VIEW, { period: '1873', water: 'pump' }, { reserve: 0.1, delivery: 0 });
  const yLow = waterMesh.position.y;
  p.apply(NIGHT_VIEW, { period: '1873', water: 'pump' }, { reserve: 0.9, delivery: 0 });
  const yHigh = waterMesh.position.y;
  assert.ok(yHigh > yLow + 0.7, `water height rises with reserve (${yLow.toFixed(3)} -> ${yHigh.toFixed(3)})`);
  p.apply(NIGHT_VIEW, { period: '1873', water: 'pump' }, { reserve: 0, delivery: 0 });
  assert.equal(waterMesh.visible, false, 'empty tank hides water disk');

  p.dispose();
});

test('A7: hidden eras, soot/fall destruction, surviving firewall in ruin, repaired restore & A->B->A determinism', () => {
  for (const q of ['low', 'high'] as const) {
    const p = createProtection(q);

    // Hidden in timber, dismantled, and build < 0.85
    p.apply({ ...NIGHT_VIEW, era: 'timber', build: 1 }, { period: '1873', water: 'pump', attic: 'partition' }, { reserve: 1, delivery: 1 });
    assert.equal(p.root.visible, false);
    p.apply({ ...NIGHT_VIEW, era: 'dismantled', build: 1 }, { period: '1873', water: 'pump', attic: 'partition' }, { reserve: 1, delivery: 1 });
    assert.equal(p.root.visible, false);
    p.apply({ ...NIGHT_VIEW, era: 'night', build: 0.84 }, { period: '1873', water: 'pump', attic: 'partition' }, { reserve: 1, delivery: 1 });
    assert.equal(p.root.visible, false);
    p.apply({ ...NIGHT_VIEW, era: 'night', build: 0.85 }, { period: '1873', water: 'pump', attic: 'partition' }, { reserve: 1, delivery: 1 });
    assert.equal(p.root.visible, true);

    // Snapshot state A (intact pumping)
    const viewA: View = { ...NIGHT_VIEW, time: 1.37 };
    const measA: Measures = { period: '1873', water: 'pump', attic: 'partition' };
    p.apply(viewA, measA, { reserve: 0.72, delivery: 0.85 });
    const snapA = snapshotState(p.root);

    // Switch to heavy ruin state B
    p.apply(
      { ...NIGHT_VIEW, era: 'ruin', time: 145.0, soot: { stage: 1, hall: 1, roof: 1 }, fall: { stage: 1, hall: 1, roof: 1, lamp: 1 } },
      measA,
      { reserve: 0.8, delivery: 1 },
    );
    assert.equal(p.root.getObjectByName('attic_wall_surviving')!.visible, true, 'lower masonry firewall survives fire');
    assert.equal(p.root.getObjectByName('attic_wall_breach_crown')!.visible, false, 'upper breach crown collapses in ruin');
    assert.equal(p.root.getObjectByName('water_pump_rocker')!.rotation.z, 0, 'pump halts in ruin');
    assert.equal(p.root.getObjectByName('water_tank_water')!.visible, false, 'tank empties in ruin');

    // Repaired restores clean geometry & brightness
    p.apply(
      { ...NIGHT_VIEW, era: 'repaired', soot: { stage: 1, hall: 1, roof: 1 }, fall: { stage: 1, hall: 1, roof: 1, lamp: 1 } },
      measA,
      { reserve: 0.9, delivery: 0 },
    );
    assert.equal(p.root.getObjectByName('attic_wall_breach_crown')!.visible, true, 'firewall restored in repaired');
    const oakMat = (p.root.getObjectByName('store_rack_timber') as Mesh).material as MeshStandardMaterial;
    assert.ok(oakMat.color.r > 0.99, `repaired clears soot (r=${oakMat.color.r})`);

    // Scrub back to exact state A -> bit-exact match
    p.apply(viewA, measA, { reserve: 0.72, delivery: 0.85 });
    const snapA2 = snapshotState(p.root);
    assert.equal(snapA2, snapA, `A->B->A scrub mismatch on ${q}`);

    // Soot.stage and soot.roof independently darken materials
    p.apply({ ...NIGHT_VIEW, soot: { stage: 0.9, hall: 0, roof: 0 } }, measA, { reserve: 0.5, delivery: 0 });
    const stageDark = ((p.root.getObjectByName('store_rack_timber') as Mesh).material as MeshStandardMaterial).color.r;
    const roofClean = ((p.root.getObjectByName('attic_wall_surviving') as Mesh).material as MeshStandardMaterial).color.r;
    assert.ok(stageDark < 0.45 && roofClean > 0.98, `independent stage/roof soot failed (${stageDark}, ${roofClean})`);

    p.dispose();
  }
});

test('A7: draw call and triangle budgets (high <=27/100k, low <=15/42k) across all variants', () => {
  const limits: Record<Quality, { draws: number; tris: number }> = {
    low: { draws: 15, tris: 42_000 },
    high: { draws: 27, tris: 100_000 },
  };
  const report: Record<string, unknown> = {};
  for (const q of ['low', 'high'] as const) {
    const p = createProtection(q);
    const lim = limits[q];
    let peakDraws = 0;
    let peakTris = 0;
    for (const m of ALL_MEASURES) {
      p.apply({ ...NIGHT_VIEW, time: 0.5 }, m, { reserve: 0.65, delivery: 0.75 });
      const b = measureBudget(p.root);
      peakDraws = Math.max(peakDraws, b.draws);
      peakTris = Math.max(peakTris, b.triangles);
      assert.ok(b.draws <= lim.draws, `${q} draws ${b.draws} > ${lim.draws} for ${JSON.stringify(m)}`);
      assert.ok(b.triangles <= lim.tris, `${q} tris ${b.triangles} > ${lim.tris} for ${JSON.stringify(m)}`);
    }
    report[q] = { peakDraws, peakTris, drawLimit: lim.draws, triLimit: lim.tris };
    p.dispose();
  }
  console.log(`# A7_BUDGETS: ${JSON.stringify(report)}`);
});
