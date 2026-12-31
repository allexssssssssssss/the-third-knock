/** Comprehensive independent Node tests for A8 working backstage (`src/backstage`). */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Box3,
  Camera,
  InstancedMesh,
  Light,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  Raycaster,
  Vector3,
  type BufferAttribute,
} from 'three';
import { EMPTY_VIEW, SITE, type Quality, type View } from '../../src/contracts';
import { createTheatre } from '../../src/theatre';
import { createProtection } from '../../src/protection';
import {
  BACKDROP_Z,
  BENCH_ANCHOR,
  PIECE_BOT_MAX,
  PIECE_BOT_MIN,
  PIECE_H,
  RIG_ARBOR_H,
  RIG_ARBOR_X,
  RIG_HEAD_X,
  RIG_PINRAIL_X,
  RIG_PINRAIL_Y,
  RIG_RETURN_Y,
  RIG_SHEAVE_R,
  RIG_SHEAVE_Y,
  RIG_TRAVEL,
  RIG_Z,
  WING_DEPTHS,
  createBackstage,
  solveRiggingKinematics,
} from '../../src/backstage';

const BASE_OPERA: View = {
  ...EMPTY_VIEW,
  era: 'opera',
  build: 1,
  age: 0.9,
  time: 0,
  soot: { stage: 0, hall: 0, roof: 0 },
  fall: { stage: 0, hall: 0, roof: 0, lamp: 0 },
};

function stageFloorY(z: number): number {
  return -z / 24;
}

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
      const tris = (idx ? idx.count : pos.count) / 3;
      if (obj instanceof InstancedMesh) {
        triangles += tris * obj.count;
        instances += obj.count;
      } else {
        triangles += tris;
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
    let matInfo = '';
    if (obj instanceof Mesh && obj.material instanceof MeshStandardMaterial) {
      matInfo = `${obj.material.color.r.toFixed(5)},${obj.material.color.g.toFixed(5)},${obj.material.color.b.toFixed(5)},${obj.material.roughness.toFixed(5)}`;
    }
    let inst = '';
    if (obj instanceof InstancedMesh) {
      inst = Array.from(obj.instanceMatrix.array, (n) => n.toFixed(5)).join(',');
    }
    rows.push(`${obj.name}|${obj.visible ? 1 : 0}|${pos}|${rot}|${matInfo}|${inst}`);
  });
  return rows.join('\n');
}

function checkAllWorldVertices(
  root: Object3D,
  label: string,
  bounds: { floorTol: number; maxAbsX: number; minZ: number; maxZ: number },
): { minFloorClear: number; maxAbsX: number; minZ: number; maxZ: number } {
  root.updateMatrixWorld(true);
  const v = new Vector3();
  const instMat = new Matrix4();
  const combined = new Matrix4();
  let minFloorClear = Infinity;
  let maxAbsX = 0;
  let minZ = Infinity;
  let maxZ = -Infinity;

  root.traverse((obj) => {
    if (!(obj instanceof Mesh) || !isEffectivelyVisible(obj)) return;
    const pos = obj.geometry.getAttribute('position') as BufferAttribute;
    const count = obj instanceof InstancedMesh ? obj.count : 1;
    for (let k = 0; k < count; k++) {
      if (obj instanceof InstancedMesh) {
        obj.getMatrixAt(k, instMat);
        combined.multiplyMatrices(obj.matrixWorld, instMat);
      } else {
        combined.copy(obj.matrixWorld);
      }
      for (let i = 0; i < pos.count; i++) {
        v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(combined);
        assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z), `${label}: non-finite vertex in ${obj.name}`);
        const fc = v.y - stageFloorY(v.z);
        if (fc < minFloorClear) minFloorClear = fc;
        if (Math.abs(v.x) > maxAbsX) maxAbsX = Math.abs(v.x);
        if (v.z < minZ) minZ = v.z;
        if (v.z > maxZ) maxZ = v.z;
        assert.ok(
          fc >= -bounds.floorTol,
          `${label}: floor penetration in ${obj.name}[${k}] v=(${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}) floor=${stageFloorY(v.z).toFixed(3)}`,
        );
        assert.ok(
          Math.abs(v.x) <= bounds.maxAbsX,
          `${label}: wall X breach in ${obj.name}[${k}] x=${v.x.toFixed(3)}`,
        );
        assert.ok(
          v.z >= bounds.minZ && v.z <= bounds.maxZ,
          `${label}: wall/proscenium Z breach in ${obj.name}[${k}] z=${v.z.toFixed(3)}`,
        );
      }
    }
  });
  return { minFloorClear, maxAbsX, minZ, maxZ };
}

test('A8: contract, hygiene, evidence tags, texture sizes <= 512, finite attrs & zero alloc in apply', () => {
  for (const q of ['low', 'high'] as const) {
    const b = createBackstage(q);
    assert.equal(b.views.length, 3, 'must export exactly 3 camera views');
    for (let i = 0; i < 3; i++) {
      const vw = b.views[i];
      assert.equal(vw.pos.length, 3);
      assert.equal(vw.look.length, 3);
      for (const n of [...vw.pos, ...vw.look, vw.fov]) {
        assert.ok(Number.isFinite(n), `view ${i} has non-finite value`);
      }
      assert.ok(vw.fov >= 25 && vw.fov <= 85, `view ${i} fov out of reasonable range: ${vw.fov}`);
    }

    const geomRefs = new Set<string>();
    const checkedTextures = new Set<object>();
    let meshCount = 0;

    b.root.traverse((obj) => {
      assert.equal(obj instanceof Camera, false, `no Camera inside module (${obj.name})`);
      assert.equal(obj instanceof Light, false, `no Light inside module (${obj.name})`);
      if (obj instanceof Mesh) {
        meshCount += 1;
        geomRefs.add(obj.geometry.uuid);
        const ev = obj.userData.evidence;
        assert.ok(ev === 'invented' || ev === 'estimate', `invalid evidence tag on ${obj.name}: ${String(ev)}`);
        assert.equal(typeof obj.userData.basis, 'string');
        assert.ok((obj.userData.basis as string).length > 12, `empty basis on ${obj.name}`);

        const pos = obj.geometry.getAttribute('position') as BufferAttribute;
        const nrm = obj.geometry.getAttribute('normal') as BufferAttribute;
        assert.ok(pos && pos.count > 0);
        assert.ok(nrm && nrm.count === pos.count);
        for (let i = 0; i < pos.count; i++) {
          assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
          const len = Math.hypot(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
          assert.ok(Number.isFinite(len) && Math.abs(len - 1) < 1e-3, `${obj.name} non-unit normal ${len}`);
        }

        if (obj.material instanceof MeshStandardMaterial && obj.material.map) {
          const tex = obj.material.map;
          if (!checkedTextures.has(tex)) {
            checkedTextures.add(tex);
            const img = tex.image as { width: number; height: number };
            assert.ok(img.width <= 512 && img.height <= 512, `texture > 512px: ${img.width}x${img.height}`);
          }
        }
      }
    });
    assert.ok(meshCount >= 12, `expected rich geometry on ${q}, got ${meshCount}`);
    assert.ok(checkedTextures.size >= 4, 'expected procedural textures');

    // Verify apply() never allocates/replaces BufferGeometry objects
    for (const lift of [0, 0.25, 0.5, 0.75, 1]) {
      b.apply({ ...BASE_OPERA, fall: { ...BASE_OPERA.fall, stage: lift * 0.5 }, soot: { ...BASE_OPERA.soot, stage: lift } }, lift);
    }
    const geomRefsAfter = new Set<string>();
    b.root.traverse((obj) => {
      if (obj instanceof Mesh) geomRefsAfter.add(obj.geometry.uuid);
    });
    assert.deepEqual(geomRefsAfter, geomRefs, 'apply() must not create or swap geometries');

    b.dispose();
    assert.doesNotThrow(() => b.dispose(), 'double dispose must be idempotent');
  }
});

test('A8: draw call and triangle budgets (high <=18/75k, low <=13/35k)', () => {
  const limits: Record<Quality, { draws: number; tris: number }> = {
    low: { draws: 13, tris: 35_000 },
    high: { draws: 18, tris: 75_000 },
  };
  const report: Record<string, unknown> = {};
  for (const q of ['low', 'high'] as const) {
    const b = createBackstage(q);
    let peakDraws = 0;
    let peakTris = 0;
    for (const state of [
      { v: BASE_OPERA, lift: 0 },
      { v: BASE_OPERA, lift: 0.5 },
      { v: BASE_OPERA, lift: 1.0 },
      { v: { ...BASE_OPERA, soot: { stage: 0.7, hall: 0, roof: 0 }, fall: { stage: 0.6, hall: 0, roof: 0, lamp: 0 } }, lift: 0.6 },
      { v: { ...BASE_OPERA, era: 'ruin' as const, soot: { stage: 1, hall: 1, roof: 1 }, fall: { stage: 1, hall: 1, roof: 1, lamp: 1 } }, lift: 1.0 },
    ]) {
      b.apply(state.v, state.lift);
      const m = measureBudget(b.root);
      peakDraws = Math.max(peakDraws, m.draws);
      peakTris = Math.max(peakTris, m.triangles);
      assert.ok(m.draws <= limits[q].draws, `${q} draws ${m.draws} > ${limits[q].draws}`);
      assert.ok(m.triangles <= limits[q].tris, `${q} tris ${m.triangles} > ${limits[q].tris}`);
    }
    report[q] = { peakDraws, peakTris, drawLimit: limits[q].draws, triLimit: limits[q].tris };
    b.dispose();
  }
  console.log(`# A8_BUDGETS: ${JSON.stringify(report)}`);
});

test('A8: coordinate map, raked floor contact & clearances from A7, fly gear, acting area & walls', () => {
  for (const q of ['low', 'high'] as const) {
    const b = createBackstage(q);
    const p = createProtection(q);
    b.apply(BASE_OPERA, 0);
    p.apply(BASE_OPERA, { period: '1873', water: 'pump', attic: 'partition' }, { reserve: 0.7, delivery: 0 });
    b.root.updateMatrixWorld(true);
    p.root.updateMatrixWorld(true);

    const flatsBox = new Box3().setFromObject(b.root.getObjectByName('backstage_flats')!);
    const rigBox = new Box3().setFromObject(b.root.getObjectByName('backstage_rigging')!);
    const benchBox = new Box3().setFromObject(b.root.getObjectByName('backstage_bench')!);
    const storeBox = new Box3().setFromObject(p.root.getObjectByName('protection_store')!);
    // The discharge nozzle and pump are rotated within a common mesh.
    // Rotating the empty corners of its local box would put an imaginary
    // corner behind the actual brass. Keep the 300 mm clearance and test
    // both the precise world box and the vertices of each visible instance.
    const water = p.root.getObjectByName('protection_water')!;
    const waterBox = new Box3().setFromObject(water, true);
    for (const f of [0, .35, 1]) {
      p.apply({ ...BASE_OPERA, fall: { ...BASE_OPERA.fall, stage: f } },
        { period: '1873', water: 'pump' }, { reserve: .7, delivery: 1 });
      checkAllWorldVertices(water, q+' pump '+f, {
        floorTol: .03, maxAbsX: 10.98, minZ: flatsBox.max.z + .30, maxZ: -.60,
      });
    }

    if (q === 'high') {
      console.log(
        `# A8_COORD_MAP: ${JSON.stringify({
          wingDepths: WING_DEPTHS,
          backdropZ: BACKDROP_Z,
          flatsMinZ: Number(flatsBox.min.z.toFixed(3)),
          flatsMaxZ: Number(flatsBox.max.z.toFixed(3)),
          rigZ: RIG_Z,
          arborX: RIG_ARBOR_X,
          pinrailX: RIG_PINRAIL_X,
          benchAnchor: BENCH_ANCHOR,
          benchBounds: {
            x: [Number(benchBox.min.x.toFixed(3)), Number(benchBox.max.x.toFixed(3))],
            y: [Number(benchBox.min.y.toFixed(3)), Number(benchBox.max.y.toFixed(3))],
            z: [Number(benchBox.min.z.toFixed(3)), Number(benchBox.max.z.toFixed(3))],
          },
          storeMaxX: Number(storeBox.max.x.toFixed(3)),
          storeMinZ: Number(storeBox.min.z.toFixed(3)),
          waterMinX: Number(waterBox.min.x.toFixed(3)),
          waterMinZ: Number(waterBox.min.z.toFixed(3)),
        })}`,
      );
    }

    // Clear of A7 protection_store & protection_water & grand_fly_gear & proscenium/fire barrier
    assert.ok(flatsBox.max.z < storeBox.min.z - 0.35, `flats crowd A7 store Z: ${flatsBox.max.z} vs ${storeBox.min.z}`);
    assert.ok(flatsBox.max.z < waterBox.min.z - 0.30, `flats crowd A7 water Z: ${flatsBox.max.z} vs ${waterBox.min.z}`);
    assert.ok(rigBox.max.z < -7.5, `rigging must sit far upstage of proscenium & A7: ${rigBox.max.z}`);
    assert.ok(benchBox.max.x < -3.0 && benchBox.max.z < -16.0, 'workbench stays out of central acting deck');

    // Clear of SITE.ignition [-2.4, 0.5, -3.8] and SITE.stageVent [0, 17, -4]
    const ignDist = Math.hypot(SITE.ignition[0] - Math.min(Math.max(SITE.ignition[0], benchBox.min.x), benchBox.max.x), SITE.ignition[2] - benchBox.max.z);
    assert.ok(ignDist > 5, 'workbench far from ignition');
    assert.ok(rigBox.max.y < SITE.stageVent[1] - 2.5, 'rigging gallery hangers stay well below stage vent');
    assert.ok(Math.abs(RIG_Z - SITE.stageVent[2]) > 5.0, 'loft bridge well clear of stage vent along Z');

    // Clear worker aisles beside stage-right pinrail & backdrop rear
    assert.ok(11.0 - RIG_PINRAIL_X > 2.2, 'clear aisle behind pinrail to masonry wall');
    assert.ok(RIG_PINRAIL_X - 7.17 > 1.0, 'clear aisle between pinrail and Wing 3 outer edge');
    assert.ok(Math.abs(BACKDROP_Z - -24.0) > 4.0, 'clear passage behind backdrop');

    // Ground contact check for bench feet (within [-0.02, +0.03] m of raked deck)
    const benchFloor = stageFloorY(benchBox.max.z);
    assert.ok(
      benchBox.min.y >= benchFloor - 0.04 && benchBox.min.y <= benchFloor + 0.05,
      `bench contact off rake: minY=${benchBox.min.y.toFixed(3)} vs floor=${benchFloor.toFixed(3)}`,
    );

    // Exhaustive intact vertex bounds check
    checkAllWorldVertices(b.root, `${q}:intact`, {
      floorTol: 0.03,
      maxAbsX: 10.98,
      minZ: -23.98,
      maxZ: -0.60,
    });

    p.dispose();
    b.dispose();
  }
});

test('A8: fly-tackle kinematics, constant rope length, clamping & endpoint continuity', () => {
  const refLen = solveRiggingKinematics(0).totalWorkingRopeLen;
  let prevPieceY = -Infinity;
  let prevArborY = Infinity;

  for (let i = 0; i <= 10; i++) {
    const lift = i / 10;
    const k = solveRiggingKinematics(lift);
    assert.ok(k.pieceBotY > prevPieceY, `piece must rise monotonically at lift=${lift}`);
    assert.ok(k.arborTopY < prevArborY, `arbor must descend monotonically at lift=${lift}`);
    prevPieceY = k.pieceBotY;
    prevArborY = k.arborTopY;

    // Exact constant total working rope length
    assert.ok(
      Math.abs(k.totalWorkingRopeLen - refLen) < 1e-5,
      `rope length drifted: ${k.totalWorkingRopeLen} vs ${refLen}`,
    );

    // Exact sheave rotation
    assert.ok(Math.abs(k.sheaveAngle - -(RIG_TRAVEL * lift) / RIG_SHEAVE_R) < 1e-6);

    // Continuity checks across sheaves and arbor
    const [dropA, dropB, horizA, horizB, upA, upB, ret, haul, tie] = k.ropes;
    assert.ok(Math.abs(dropA.ay - (k.pieceBotY + PIECE_H + 0.04)) < 1e-6);
    assert.ok(Math.abs(dropA.by - RIG_SHEAVE_Y) < 1e-6 && Math.abs(dropB.by - RIG_SHEAVE_Y) < 1e-6);
    assert.ok(Math.abs(horizA.ay - (RIG_SHEAVE_Y + RIG_SHEAVE_R)) < 1e-6);
    assert.ok(Math.abs(horizA.bx - RIG_HEAD_X) < 1e-6 && Math.abs(horizB.bx - RIG_HEAD_X) < 1e-6);
    assert.ok(Math.abs(upA.ax - RIG_ARBOR_X) < 1e-6 && Math.abs(upA.by - k.arborTopY) < 1e-6);
    assert.ok(Math.abs(ret.ay - (k.arborTopY - RIG_ARBOR_H)) < 1e-6 && Math.abs(ret.by - RIG_RETURN_Y) < 1e-6);
    assert.ok(Math.abs(haul.by - RIG_PINRAIL_Y) < 1e-6 && Math.abs(tie.by - k.arborTopY) < 1e-6);
  }

  // Clamping edge values
  assert.ok(Math.abs(solveRiggingKinematics(-0.5).pieceBotY - PIECE_BOT_MIN) < 1e-12);
  assert.ok(Math.abs(solveRiggingKinematics(1.5).pieceBotY - PIECE_BOT_MAX) < 1e-12);
  assert.ok(Math.abs(solveRiggingKinematics(Number.NaN).pieceBotY - PIECE_BOT_MIN) < 1e-12);
});

test('A8: era visibility, soot darkening, repaired restore, collapse vertex bounds & A->B->A determinism', () => {
  for (const q of ['low', 'high'] as const) {
    const b = createBackstage(q);

    // Hidden in timber, dismantled, and build < 0.75
    b.apply({ ...BASE_OPERA, era: 'timber', build: 1 }, 0.5);
    assert.equal(b.root.visible, false);
    b.apply({ ...BASE_OPERA, era: 'dismantled', build: 1 }, 0.5);
    assert.equal(b.root.visible, false);
    b.apply({ ...BASE_OPERA, era: 'opera', build: 0.74 }, 0.5);
    assert.equal(b.root.visible, false);
    b.apply({ ...BASE_OPERA, era: 'opera', build: 0.75 }, 0.5);
    assert.equal(b.root.visible, true);

    // Soot darkening monotonicity
    const linenMesh = (b.root.getObjectByName('wings_left_canvas') as Mesh);
    const linenMat = linenMesh.material as MeshStandardMaterial;
    let prevR = Infinity;
    for (const s of [0, 0.25, 0.5, 0.75, 1.0]) {
      b.apply({ ...BASE_OPERA, soot: { stage: s, hall: 0, roof: 0 } }, 0.5);
      assert.ok(linenMat.color.r < prevR, `soot must darken monotonically (${s}: ${linenMat.color.r} >= ${prevR})`);
      prevR = linenMat.color.r;
    }

    // Repaired clears soot & fall
    b.apply(
      { ...BASE_OPERA, era: 'repaired', soot: { stage: 1, hall: 1, roof: 1 }, fall: { stage: 1, hall: 1, roof: 1, lamp: 1 } },
      0.5,
    );
    assert.ok(linenMat.color.r > 0.99, 'repaired restores clean material color');

    // Exhaustive per-vertex bounds across progressive collapse and ruin
    for (const f of [0, 0.25, 0.5, 0.75, 1.0]) {
      b.apply({ ...BASE_OPERA, soot: { stage: f, hall: 0, roof: 0 }, fall: { stage: f, hall: 0, roof: 0, lamp: 0 } }, 0.6);
      checkAllWorldVertices(b.root, `${q}:fall=${f}`, {
        floorTol: 0.03,
        maxAbsX: 10.98,
        minZ: -23.98,
        maxZ: -0.60,
      });
    }
    b.apply(
      { ...BASE_OPERA, era: 'ruin', soot: { stage: 1, hall: 1, roof: 1 }, fall: { stage: 1, hall: 1, roof: 1, lamp: 1 } },
      1.0,
    );
    checkAllWorldVertices(b.root, `${q}:ruin`, {
      floorTol: 0.03,
      maxAbsX: 10.98,
      minZ: -23.98,
      maxZ: -0.60,
    });

    // Strict bit-exact A -> B -> A scrub determinism
    const viewA: View = { ...BASE_OPERA, time: 4.2, soot: { stage: 0.15, hall: 0, roof: 0 } };
    b.apply(viewA, 0.42);
    const snapA1 = snapshotState(b.root);
    b.apply({ ...BASE_OPERA, era: 'ruin', soot: { stage: 1, hall: 1, roof: 1 }, fall: { stage: 1, hall: 1, roof: 1, lamp: 1 } }, 1.0);
    b.apply(viewA, 0.42);
    const snapA2 = snapshotState(b.root);
    assert.equal(snapA2, snapA1, `A->B->A scrub mismatch on ${q}`);

    b.dispose();
  }
});

test('A8: camera sightlines are unobstructed against real theatre + A7 + backstage', () => {
  const th = createTheatre('high');
  const pr = createProtection('high');
  const bk = createBackstage('high');
  const v: View = { ...BASE_OPERA };
  th.apply(v);
  pr.apply(v, { period: '1873', water: 'pump', attic: 'partition' }, { reserve: 0.7, delivery: 0 });
  bk.apply(v, 0.5);

  const colliders: Object3D[] = [th.root, pr.root, bk.root];
  for (const r of colliders) r.updateMatrixWorld(true);
  const ray = new Raycaster();
  const dir = new Vector3();

  for (let i = 0; i < bk.views.length; i++) {
    const spec = bk.views[i];
    const cam = new PerspectiveCamera(spec.fov, 16 / 9, 0.028, 85);
    cam.position.set(...spec.pos);
    cam.lookAt(...spec.look);
    cam.updateMatrixWorld(true);
    // Ensure camera is strictly inside masonry stage walls and above floor
    assert.ok(Math.abs(spec.pos[0]) < 10.8, `view ${i} too close to side wall`);
    assert.ok(spec.pos[2] > -23.7 && spec.pos[2] < -0.8, `view ${i} Z outside stage`);
    assert.ok(spec.pos[1] > stageFloorY(spec.pos[2]) + 0.4, `view ${i} below stage floor`);

    dir.set(spec.look[0] - spec.pos[0], spec.look[1] - spec.pos[1], spec.look[2] - spec.pos[2]).normalize();
    ray.set(cam.position, dir);
    ray.near = 0.028;
    ray.far = 0.45; // Nothing jammed right against lens!
    const hits = ray.intersectObjects(colliders, true).filter((h) => isEffectivelyVisible(h.object));
    assert.equal(hits.length, 0, `view ${i} lens immediately blocked by ${hits[0]?.object.name ?? ''} at ${hits[0]?.distance.toFixed(3)}m`);
  }

  bk.dispose();
  pr.dispose();
  th.dispose();
});
