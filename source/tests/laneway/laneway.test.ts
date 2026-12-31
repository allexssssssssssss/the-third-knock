/** Independent automated Node tests for A12 1873 Parisian service lane (`src/laneway`).
 *  Verifies contract, named groups, metadata, zero THREE.Light/Camera, procedural textures <=512,
 *  budgets (low <=12/22k, high <=20/52k), wall seating on real `adjoining_houses`, ground contact on `paves`,
 *  zero collisions with A11 `ground_crew`/`jets[2]`, day/night & attack/water gating, reverse scrub, dual instances & dispose. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import {
  Box3,
  Camera,
  DataTexture,
  DoubleSide,
  Light,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Raycaster,
  ShaderMaterial,
  Texture,
  Vector3,
  type BufferAttribute,
  type BufferGeometry,
  type Material,
} from 'three';
import type { Quality } from '../../src/contracts';
import { createStreet } from '../../src/street';
import { jets } from '../../src/street/street';
import { arcPoint } from '../../src/director/streams';
import { Neighbours } from '../../src/director/neighbours';
import { createLance } from '../../src/lance';
import {
  CORNER_Z,
  DOOR_Z,
  LANE_BUILD_GATE,
  LANTERN_POS,
  WALL_X,
  createLaneway,
} from '../../src/laneway';

function inspectResources(root: Object3D) {
  const geos = new Set<BufferGeometry>();
  const mats = new Set<Material>();
  const maps = new Set<Texture>();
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

  return { meshes, tris, doublePasses, colorPassCalls: meshes + doublePasses, missingEvidence, badMatEvidence, geos, mats, maps };
}

test('A12: contract, named groups, metadata, zero lights/cameras, texture limits, unit normals & budgets', () => {
  const limits: Record<Quality, { calls: number; tris: number; texMax: number }> = {
    low: { calls: 12, tris: 22_000, texMax: 256 },
    high: { calls: 20, tris: 52_000, texMax: 512 },
  };
  const requiredGroups = ['laneway_masonry', 'laneway_joinery', 'laneway_ironwork', 'laneway_lantern', 'laneway_wet_paving'];

  for (const q of ['low', 'high'] as const) {
    const lane = createLaneway(q);
    for (const gName of requiredGroups) {
      assert.ok(lane.root.getObjectByName(gName), `${q}: missing group ${gName}`);
    }

    const res = inspectResources(lane.root);
    assert.deepEqual(res.missingEvidence, [], `${q}: missing invented evidence on ${res.missingEvidence.join(', ')}`);
    assert.deepEqual(res.badMatEvidence, [], `${q}: missing estimate evidence on materials`);
    assert.equal(res.doublePasses, 0, `${q}: expected 0 double-pass transparent DoubleSide materials`);
    assert.ok(res.colorPassCalls <= limits[q].calls, `${q}: calls ${res.colorPassCalls} > ${limits[q].calls}`);
    assert.ok(res.tris <= limits[q].tris, `${q}: tris ${res.tris} > ${limits[q].tris}`);

    for (const tex of res.maps) {
      assert.ok(tex instanceof DataTexture, `${q}: only procedural DataTextures allowed`);
      const img = tex.image as { width: number; height: number };
      assert.ok(img.width <= limits[q].texMax && img.height <= limits[q].texMax, `${q}: texture ${img.width}x${img.height} > ${limits[q].texMax}`);
    }

    const geomIds = new Set<string>();
    lane.root.traverse((o) => {
      assert.equal(o instanceof Camera, false, `no Camera allowed (${o.name})`);
      assert.equal(o instanceof Light, false, `no THREE.Light allowed (${o.name})`);
      if (o instanceof Mesh) {
        geomIds.add(o.geometry.uuid);
        const pos = o.geometry.getAttribute('position') as BufferAttribute;
        const nrm = o.geometry.getAttribute('normal') as BufferAttribute;
        assert.ok(pos && nrm && pos.count === nrm.count);
        for (let i = 0; i < pos.count; i++) {
          assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
          const len = Math.hypot(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
          assert.ok(Number.isFinite(len) && Math.abs(len - 1) < 1e-3, `${o.name} non-unit normal ${len}`);
        }
      }
    });

    // Ensure wet runoff ribbon normals point strictly UP (+Y) for FrontSide visibility
    const wetMesh = lane.root.getObjectByName('laneway_wet_runoff') as Mesh;
    const wn = wetMesh.geometry.getAttribute('normal') as BufferAttribute;
    for (let i = 0; i < wn.count; i++) {
      assert.ok(wn.getY(i) > 0.99, `${q}: wet runoff normal not facing +Y (${wn.getY(i)})`);
    }

    const t0 = performance.now();
    for (let i = 0; i < 180; i++) lane.apply({ time: i / 30, day: i / 180, build: 1, attack: 1, water: 0.8 });
    const ms = (performance.now() - t0) / 180;
    const geomIdsAfter = new Set<string>();
    lane.root.traverse((o) => { if (o instanceof Mesh) geomIdsAfter.add(o.geometry.uuid); });
    assert.deepEqual(geomIdsAfter, geomIds, `${q}: apply() must not allocate/swap geometries`);

    console.log(
      `# A12_BUDGET_${q}: calls=${res.colorPassCalls}/${limits[q].calls} doublePasses=${res.doublePasses} tris=${res.tris}/${limits[q].tris} maps=${res.maps.size} perf=${ms.toFixed(4)}ms/apply`,
    );
    lane.dispose();
  }
});

test('A12: real wall seating (adjoining_houses), ground contact (paves) & zero collision with A11/jets[2]', () => {
  const street = createStreet('high');
  const neigh = new Neighbours('high');
  const lance = createLance('high');
  street.apply({
    time: 0, build: 1, age: 0, day: 0, lamps: 1, attack: 1,
    heat: { stage: 0, hall: 0, roof: 0 }, smoke: { stage: 0, hall: 0, roof: 0 },
    fall: { stage: 0, hall: 0, roof: 0 }, soot: { stage: 0, hall: 0, roof: 0 },
    foyer: { heat: 0, fall: 0, soot: 0 },
  });
  lance.apply(0, 1, 1);
  street.root.updateMatrixWorld(true);
  neigh.root.updateMatrixWorld(true);

  // Confirm actual wall plane exists at WALL_X = -28.187 around doorway
  const rc = new Raycaster();
  rc.set(new Vector3(-25, 2.0, DOOR_Z), new Vector3(-1, 0, 0));
  const wallHit = rc.intersectObjects([street.root], true)[0];
  assert.ok(wallHit && wallHit.object.name === 'adjoining_houses');
  assert.ok(Math.abs(wallHit.point.x - WALL_X) < 0.002, `wall plane drifted: ${wallHit.point.x}`);

  // Confirm ground plane at doorway threshold is y = 0
  rc.set(new Vector3(-27.8, 10, DOOR_Z), new Vector3(0, -1, 0));
  const gndHit = rc.intersectObjects([street.root], true)[0];
  assert.ok(gndHit && Math.abs(gndHit.point.y) < 0.002, `ground y=${gndHit?.point.y}`);

  for (const q of ['low', 'high'] as const) {
    const lane = createLaneway(q);
    lane.apply({ time: 1.0, day: 0.0, build: 1.0, attack: 1.0, water: 1.0 });
    lane.root.updateMatrixWorld(true);

    // Every solid mesh must seat flush onto/into the real wall and stay above y = -0.005
    const solidMeshes = [
      'laneway_ashlar_stone', 'laneway_granite_base',
      'laneway_timber_doors', 'laneway_transom_glass',
      'laneway_forged_iron', 'laneway_lantern_glass',
    ].map((n) => lane.root.getObjectByName(n) as Mesh);

    const combinedSolid = new Box3();
    for (const m of solidMeshes) {
      const b = new Box3().setFromObject(m);
      combinedSolid.union(b);
      assert.ok(b.min.y >= -0.005, `${q}: ${m.name} sank below y=0 (${b.min.y.toFixed(4)})`);
      assert.ok(b.min.x >= -29.45, `${q}: ${m.name} poked through rear of building (${b.min.x.toFixed(3)})`);
    }
    assert.ok(combinedSolid.max.x <= -27.20, `${q}: solid facade projects too far into alley (${combinedSolid.max.x.toFixed(3)})`);
    assert.ok(combinedSolid.min.y <= 0.002, `${q}: granite plinth/threshold not grounded (${combinedSolid.min.y.toFixed(4)})`);

    // Zero intersection with A11 ground hose and ground firefighters
    const hoseBox = new Box3().setFromObject(lance.root.getObjectByName('ground_hose_linen')!);
    const clearZ = hoseBox.min.z - CORNER_Z;
    assert.ok(clearZ > 1.2, `${q}: hose too close to south corner quoins: ${clearZ.toFixed(2)}m`);

    for (const id of ['ground_1', 'ground_2']) {
      for (const side of ['left', 'right']) {
        const bp = lance.root.getObjectByName(`contact_${id}_${side}_boot`)!.getWorldPosition(new Vector3());
        assert.ok(bp.x - combinedSolid.max.x > 3.0, `${q}: ${id} ${side} too close to laneway facade`);
      }
    }

    // Zero intersection with jets[2] water arc
    for (let i = 0; i <= 40; i++) {
      const p = new Vector3(...arcPoint(jets[2], 2, i / 40));
      assert.equal(combinedSolid.containsPoint(p), false, `${q}: jets[2] intersected laneway at u=${i / 40}`);
    }

    // Lantern seated off the east face of the wall
    assert.ok(LANTERN_POS[0] > WALL_X + 0.35 && LANTERN_POS[0] < -27.4);

    console.log(
      `# A12_FIT_${q}: x=[${combinedSolid.min.x.toFixed(3)}, ${combinedSolid.max.x.toFixed(3)}] y=[${combinedSolid.min.y.toFixed(3)}, ${combinedSolid.max.y.toFixed(3)}] z=[${combinedSolid.min.z.toFixed(3)}, ${combinedSolid.max.z.toFixed(3)}] hoseClearZ=${clearZ.toFixed(2)}m`,
    );
    lane.dispose();
  }

  lance.dispose();
  street.dispose();
  neigh.dispose();
});

test('A12: state gating (build/day/attack/water), reverse scrub determinism, dual instances & single-release dispose', () => {
  for (const q of ['low', 'high'] as const) {
    const a = createLaneway(q);
    const b = createLaneway(q);

    // Build gating
    a.apply({ time: 0, day: 0, build: 0.939, attack: 1, water: 1 });
    assert.equal(a.root.visible, false);
    a.apply({ time: 0, day: 0, build: LANE_BUILD_GATE, attack: 1, water: 1 });
    assert.equal(a.root.visible, true);

    // Day/night lantern modulation
    const halo = a.root.getObjectByName('laneway_lantern_halo')!;
    const glass = a.root.getObjectByName('laneway_lantern_glass') as Mesh;
    const wet = a.root.getObjectByName('laneway_wet_runoff') as Mesh;
    const wetMat = wet.material as ShaderMaterial;

    a.apply({ time: 1.5, day: 0.0, build: 1, attack: 1, water: 1 });
    assert.equal(halo.visible, true);
    assert.ok((glass.material as MeshStandardMaterial).emissiveIntensity > 2.5);
    assert.equal(wetMat.uniforms.laneCue.value.x, 1);

    a.apply({ time: 1.5, day: 1.0, build: 1, attack: 0, water: 0 });
    assert.equal(halo.visible, false);
    assert.equal((glass.material as MeshStandardMaterial).emissiveIntensity, 0);
    assert.equal(wetMat.uniforms.laneCue.value.x, 0);
    assert.equal(wetMat.uniforms.laneCue.value.z, 0);
    assert.equal(wetMat.uniforms.laneCue.value.w, 0);

    // Reverse scrub determinism & NaN safety
    a.apply({ time: 4.2, day: 0.2, build: 1, attack: 0.85, water: 0.65 });
    const cueRef = wetMat.uniforms.laneCue.value.toArray().join(',');
    a.apply({ time: 19.7, day: 1, build: 1, attack: 0, water: 0 });
    a.apply({ time: 4.2, day: 0.2, build: 1, attack: 0.85, water: 0.65 });
    assert.equal(wetMat.uniforms.laneCue.value.toArray().join(','), cueRef, `${q}: reverse scrub mismatch`);

    a.apply({ time: Number.NaN, day: Number.NaN, build: 1, attack: Number.NaN, water: Number.NaN });
    assert.ok(wetMat.uniforms.laneCue.value.toArray().every(Number.isFinite));

    // Dual instances & single-release dispose
    const resA = inspectResources(a.root);
    const owned: Array<{ addEventListener: (t: 'dispose', cb: () => void) => void }> = [
      ...resA.geos, ...resA.mats, ...resA.maps,
    ];
    const counts = owned.map(() => 0);
    owned.forEach((item, i) => item.addEventListener('dispose', () => { counts[i] += 1; }));

    b.apply({ time: 2.0, day: 0.0, build: 1, attack: 1, water: 1 });
    a.dispose();
    a.dispose();
    assert.ok(counts.every((n) => n === 1), `${q}: resource dispose count != 1`);
    assert.equal(b.root.visible, true);
    assert.equal((b.root.getObjectByName('laneway_lantern_halo')!).visible, true);
    b.dispose();
  }
});
