/** Comprehensive Node 22 geometry, anchor, clearance, sightline, state-scrubbing,
 *  draw-budget, and disposal tests for src/theatre/ (Contract v1: le-peletier/1). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Box3,
  Camera,
  InstancedMesh,
  Light,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Raycaster,
  Sphere,
  Triangle,
  Vector3,
  type BufferGeometry,
} from 'three';
import { EMPTY_VIEW, SITE, type Era, type Quality, type View } from '../../src/contracts/index';
import { frames } from '../../src/contracts/fixtures';
import { createTheatre } from '../../src/theatre/index';

function isObjectVisible(obj: Object3D): boolean {
  let cur: Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function collectMeshes(root: Object3D, visibleOnly = false): Mesh[] {
  const out: Mesh[] = [];
  root.traverse((obj) => {
    if (obj instanceof Mesh) {
      if (!visibleOnly || isObjectVisible(obj)) out.push(obj);
    }
  });
  return out;
}

function measureBudget(root: Object3D): {
  visibleDraws: number;
  instancedMeshes: number;
  totalInstances: number;
  uniqueGeometries: number;
  uniqueMaterials: number;
  triangles: number;
} {
  const visible = collectMeshes(root, true);
  const geos = new Set<BufferGeometry>();
  const mats = new Set<object>();
  let instancedMeshes = 0;
  let totalInstances = 0;
  let triangles = 0;

  for (const m of visible) {
    geos.add(m.geometry);
    if (Array.isArray(m.material)) {
      for (const mat of m.material) mats.add(mat);
    } else {
      mats.add(m.material);
    }
    const pos = m.geometry.getAttribute('position');
    const triPerMesh = m.geometry.index
      ? m.geometry.index.count / 3
      : pos
        ? pos.count / 3
        : 0;
    if (m instanceof InstancedMesh) {
      instancedMeshes += 1;
      totalInstances += m.count;
      triangles += triPerMesh * m.count;
    } else {
      triangles += triPerMesh;
    }
  }
  return {
    visibleDraws: visible.length,
    instancedMeshes,
    totalInstances,
    uniqueGeometries: geos.size,
    uniqueMaterials: mats.size,
    triangles: Math.round(triangles),
  };
}

function checkSphereClearOfMeshes(
  center: Vector3,
  radius: number,
  meshes: Mesh[],
): { hitName: string | null; minDist: number } {
  const sphere = new Sphere(center, radius);
  const tri = new Triangle();
  const closest = new Vector3();
  let minDist = Infinity;
  let hitName: string | null = null;
  const worldBox = new Box3();

  for (const m of meshes) {
    if (m instanceof InstancedMesh) continue;
    const pos = m.geometry.getAttribute('position');
    if (!pos) continue;
    worldBox.setFromObject(m);
    if (!worldBox.intersectsSphere(sphere)) continue;

    const index = m.geometry.index;
    const count = index ? index.count : pos.count;
    const matW = m.matrixWorld;
    for (let i = 0; i < count; i += 3) {
      const i0 = index ? index.getX(i) : i;
      const i1 = index ? index.getX(i + 1) : i + 1;
      const i2 = index ? index.getX(i + 2) : i + 2;
      tri.a.fromBufferAttribute(pos, i0).applyMatrix4(matW);
      tri.b.fromBufferAttribute(pos, i1).applyMatrix4(matW);
      tri.c.fromBufferAttribute(pos, i2).applyMatrix4(matW);
      tri.closestPointToPoint(center, closest);
      const d = closest.distanceTo(center);
      if (d < minDist) {
        minDist = d;
        if (d < radius && hitName === null) {
          hitName = m.name || 'unnamed';
        }
      }
    }
  }
  return { hitName, minDist };
}

function snapshotScene(root: Object3D): string {
  const entries: Array<Record<string, unknown>> = [];
  root.traverse((obj) => {
    const entry: Record<string, unknown> = {
      name: obj.name,
      vis: obj.visible,
      pos: obj.position.toArray().map((n) => Number(n.toFixed(6))),
      rot: [obj.rotation.x, obj.rotation.y, obj.rotation.z].map((n) => Number(n.toFixed(6))),
      scl: obj.scale.toArray().map((n) => Number(n.toFixed(6))),
    };
    if (obj instanceof Mesh && obj.material instanceof MeshStandardMaterial) {
      entry.col = obj.material.color.getHexString();
      entry.rough = Number(obj.material.roughness.toFixed(5));
      entry.ei = Number(obj.material.emissiveIntensity.toFixed(5));
    }
    entries.push(entry);
  });
  return JSON.stringify(entries);
}

test('scene hygiene, finite attributes, unit normals, and no cameras/lights/sky', () => {
  for (const quality of ['low', 'high'] as Quality[]) {
    const theatre = createTheatre(quality);
    assert.ok(theatre.root.isGroup, 'root must be a THREE.Group');

    let cameraCount = 0;
    let lightCount = 0;
    let meshCount = 0;
    theatre.root.traverse((obj) => {
      if (obj instanceof Camera) cameraCount += 1;
      if (obj instanceof Light) lightCount += 1;
      if (obj instanceof Mesh) {
        meshCount += 1;
        const geo = obj.geometry;
        const pos = geo.getAttribute('position');
        const nrm = geo.getAttribute('normal');
        const uv = geo.getAttribute('uv');
        assert.ok(pos && pos.count > 0, `mesh ${obj.name} has empty position`);
        assert.ok(nrm && nrm.count === pos.count, `mesh ${obj.name} missing/mismatched normals`);
        assert.ok(uv && uv.count === pos.count, `mesh ${obj.name} missing/mismatched uvs`);

        for (let i = 0; i < pos.count; i++) {
          assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)),
            `non-finite vertex in ${obj.name}`);
          const len = Math.hypot(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
          assert.ok(Math.abs(len - 1) < 0.02, `non-unit normal (${len}) in ${obj.name}`);
        }
      }
    });
    assert.equal(cameraCount, 0, 'root must contain zero cameras');
    assert.equal(lightCount, 0, 'root must contain zero lights');
    assert.ok(meshCount > 20, `expected rich geometry mesh hierarchy, got ${meshCount}`);
    theatre.dispose();
  }
});

test('exact world anchors and absolute chandelier displacement with vertical chains', () => {
  const theatre = createTheatre('high');
  const root = theatre.root;
  root.updateMatrixWorld(true);

  const notch = root.getObjectByName('hero_notch')!;
  const chalk = root.getObjectByName('chalk_mark')!;
  const promptBox = root.getObjectByName('prompt_box')!;
  const rosette = root.getObjectByName('rosette_hub')!;
  const lampBody = root.getObjectByName('lamp_body')!;
  const lampChains = root.getObjectByName('lamp_chains')!;
  const scattered = root.getObjectByName('lamp_scattered_crystals')!;

  assert.ok(notch && chalk && promptBox && rosette && lampBody && lampChains && scattered);

  const notchCenter = new Box3().setFromObject(notch).getCenter(new Vector3());
  assert.ok(notchCenter.distanceTo(new Vector3(...SITE.notch)) < 0.06,
    `notch center ${notchCenter.toArray()} drifted from SITE.notch ${SITE.notch}`);

  // Chalk horizontal bar at exact y = 0.55 on right portal face x = 6.30
  const chalkBox = new Box3().setFromObject(chalk);
  assert.ok(chalkBox.min.y <= SITE.chalk[1] && chalkBox.max.y >= SITE.chalk[1],
    `chalk box Y [${chalkBox.min.y}, ${chalkBox.max.y}] does not span y=${SITE.chalk[1]}`);
  assert.ok(Math.abs(chalkBox.min.x - (SITE.chalk[0] - 0.016)) < 0.04,
    `chalk X ${chalkBox.min.x} drifted from portal jamb ${SITE.chalk[0]}`);

  const promptCenter = new Box3().setFromObject(promptBox).getCenter(new Vector3());
  assert.ok(promptCenter.distanceTo(new Vector3(...SITE.promptBox)) < 0.16,
    `promptBox center ${promptCenter.toArray()} drifted from SITE.promptBox ${SITE.promptBox}`);

  const rosetteCenter = new Box3().setFromObject(rosette).getCenter(new Vector3());
  assert.ok(rosetteCenter.distanceTo(new Vector3(...SITE.rosette)) < 0.12,
    `rosette center ${rosetteCenter.toArray()} drifted from SITE.rosette ${SITE.rosette}`);

  // Check absolute lamp displacement at f = 0, 0.5, 1.0 (zero sway using era: 'timber' or exact bottom check)
  for (const f of [0, 0.5, 1]) {
    theatre.apply({ ...EMPTY_VIEW, era: 'opera', time: 0, fall: { ...EMPTY_VIEW.fall, lamp: f } });
    // Inspect frame mesh lowest point (prism anchor at local y=0)
    const expectedBottom = SITE.lampBottom + (SITE.lampStopBottom - SITE.lampBottom) * f;
    assert.ok(Math.abs(lampBody.position.y - expectedBottom) < 0.002,
      `lampBody.position.y=${lampBody.position.y} != expected ${expectedBottom} at f=${f}`);

    // Verify vertical chains connect rosette hub down to lamp crown (staying centered on lamp X/Z)
    const chainsBox = new Box3().setFromObject(lampChains);
    const chainsCenter = chainsBox.getCenter(new Vector3());
    assert.ok(Math.abs(chainsBox.max.y - SITE.rosette[1]) < 0.05,
      `chain top ${chainsBox.max.y} detached from rosette ${SITE.rosette[1]}`);
    assert.ok(Math.abs(chainsCenter.x - SITE.lamp[0]) < 0.01 &&
              Math.abs(chainsCenter.z - SITE.lamp[2]) < 0.01 &&
              (chainsBox.max.x - chainsBox.min.x) < 0.55,
      'lamp chains must remain strictly vertical');

    if (f === 1) {
      assert.ok(lampBody.position.y > SITE.floor && lampBody.position.y - SITE.floor < 0.2,
        'fallen lamp must hover slightly above floor');
      assert.equal(scattered.visible, true, 'scattered crystals must show at fall.lamp=1');
    } else if (f === 0) {
      assert.equal(scattered.visible, false, 'scattered crystals hidden at fall.lamp=0');
    }
  }

  theatre.dispose();
});

test('unobstructed anchor clearances and key raycast sightlines', () => {
  const theatre = createTheatre('high');
  theatre.apply(EMPTY_VIEW);
  const visible = collectMeshes(theatre.root, true);

  const clearances: Array<{ label: string; pos: readonly [number, number, number]; r: number }> = [
    { label: 'boxEye', pos: SITE.boxEye, r: 0.22 },
    { label: 'boxProbe', pos: SITE.boxProbe, r: 0.15 },
    { label: 'orchestra', pos: SITE.orchestra, r: 0.25 },
    { label: 'balcony', pos: SITE.balcony, r: 0.28 },
    { label: 'ignition', pos: SITE.ignition, r: 0.25 },
  ];

  for (const c of clearances) {
    const res = checkSphereClearOfMeshes(new Vector3(...c.pos), c.r, visible);
    assert.equal(res.hitName, null,
      `${c.label} at ${c.pos} intersected mesh "${res.hitName}" (dist=${res.minDist.toFixed(3)}m < ${c.r}m)`);
  }

  // Verify raycast lines of sight from boxEye and boxProbe
  const raycaster = new Raycaster();
  const checkLineOfSight = (
    from: readonly [number, number, number],
    to: readonly [number, number, number],
    allowedNames: string[],
    label: string,
  ) => {
    const origin = new Vector3(...from);
    const target = new Vector3(...to);
    const dir = target.clone().sub(origin);
    const dist = dir.length();
    dir.normalize();
    raycaster.set(origin, dir);
    raycaster.near = 0.05;
    raycaster.far = dist + 0.3;
    const hits = raycaster.intersectObjects(visible, false);
    if (hits.length > 0) {
      const first = hits[0];
      if (first.distance < dist - 0.15 && !allowedNames.includes(first.object.name)) {
        assert.fail(`sightline ${label} blocked by "${first.object.name}" at ${first.distance.toFixed(2)}m (target ${dist.toFixed(2)}m)`);
      }
    }
  };

  checkLineOfSight(SITE.boxEye, SITE.notch, ['hero_notch', 'hero_box_wood'], 'boxEye->notch');
  checkLineOfSight(SITE.boxEye, SITE.promptBox, ['prompt_box', 'auditorium_orchestra_wood'], 'boxEye->promptBox');
  checkLineOfSight(SITE.boxEye, SITE.lamp, ['lamp_brass_frame', 'lamp_crystal_prisms', 'lamp_gas_globes'], 'boxEye->lamp');
  checkLineOfSight(SITE.boxEye, SITE.rosette, ['rosette_hub', 'lamp_chains'], 'boxEye->rosette');
  checkLineOfSight(SITE.boxProbe, SITE.chalk, ['chalk_mark', 'proscenium_frame'], 'boxProbe->chalk');

  theatre.dispose();
});

test('alternative protection device visibility, closure gap, defect proportionality, and jam state', () => {
  const theatre = createTheatre('low');
  const devGroup = theatre.root.getObjectByName('protection_device')!;
  const rightGuide = theatre.root.getObjectByName('device_right_guide')!;
  const defectBar = theatre.root.getObjectByName('device_right_defect_marker')!;
  const bottomBeam = theatre.root.getObjectByName('device_bottom_beam')!;
  const sheet = theatre.root.getObjectByName('device_sheet')!;
  const wedge = theatre.root.getObjectByName('device_jam_wedge')!;

  // Null device hidden
  theatre.apply({ ...EMPTY_VIEW, device: null });
  assert.equal(devGroup.visible, false);

  // Closure gap matches (1 - closure) * SITE.portalHeight
  const closures = [0, 0.25, 0.5, (SITE.portalHeight - 0.55) / SITE.portalHeight, 1.0];
  for (const c of closures) {
    theatre.apply({ ...EMPTY_VIEW, device: { fit: 1, closure: c, jammed: false } });
    assert.equal(devGroup.visible, true);
    const expectedGap = (1 - c) * SITE.portalHeight;
    assert.ok(Math.abs(bottomBeam.position.y - expectedGap) < 0.002,
      `closure=${c}: bottomBeam.y=${bottomBeam.position.y} != expected ${expectedGap}`);
    assert.equal(sheet.visible, c >= 0.001);
    assert.equal(wedge.visible, false);
    assert.equal(bottomBeam.rotation.z, 0);
  }

  // Right guide defect grows strictly monotonically as fit decreases (1 -> 0.66 -> 0.33 -> 0)
  const fits = [1.0, 0.66, 0.33, 0.0];
  let prevX = -Infinity;
  let prevRotAbs = -1;
  let prevWidth = -1;
  for (const fit of fits) {
    theatre.apply({ ...EMPTY_VIEW, device: { fit, closure: 0.5, jammed: false } });
    assert.ok(rightGuide.position.x > prevX, `guide X must grow as fit drops (fit=${fit})`);
    assert.ok(Math.abs(rightGuide.rotation.z) > prevRotAbs, `guide tilt must grow as fit drops (fit=${fit})`);
    assert.ok(defectBar.scale.x > prevWidth, `defect marker width must grow as fit drops (fit=${fit})`);
    prevX = rightGuide.position.x;
    prevRotAbs = Math.abs(rightGuide.rotation.z);
    prevWidth = defectBar.scale.x;
  }

  // Jammed wedge & cant
  theatre.apply({ ...EMPTY_VIEW, device: { fit: 0.5, closure: 0.45, jammed: true } });
  assert.equal(wedge.visible, true);
  assert.ok(Math.abs(bottomBeam.rotation.z) > 0.01);

  theatre.apply({ ...EMPTY_VIEW, device: null });
  assert.equal(devGroup.visible, false);
  theatre.dispose();
});

test('all 6 eras, independent falls/soot, bit-exact scrubbing, and zero-alloc apply', () => {
  const theatre = createTheatre('high');
  const eras: Era[] = ['timber', 'opera', 'night', 'ruin', 'repaired', 'dismantled'];
  const eraSnapshots = new Set<string>();

  for (const era of eras) {
    theatre.apply({ ...EMPTY_VIEW, era });
    eraSnapshots.add(snapshotScene(theatre.root));
  }
  assert.equal(eraSnapshots.size, 6, 'all 6 eras must yield distinct visual states');

  // Verify hero notch remains visible and unmoved even in frames.relic
  const notch = theatre.root.getObjectByName('hero_notch')!;
  const notchBefore = new Box3().setFromObject(notch).getCenter(new Vector3());
  theatre.apply(frames.relic);
  const notchAfter = new Box3().setFromObject(notch).getCenter(new Vector3());
  assert.equal(notch.visible, true);
  assert.ok(notchBefore.distanceTo(notchAfter) < 0.001, 'hero_notch must survive frames.relic unmoved');

  // Verify independent falls
  const stageLeft = theatre.root.getObjectByName('stage_wings_left')!;
  const hallLeft = theatre.root.getObjectByName('hall_bay_left')!;
  const domeBreach = theatre.root.getObjectByName('dome_left_breach')!;
  const lampBody = theatre.root.getObjectByName('lamp_body')!;

  theatre.apply({ ...EMPTY_VIEW, fall: { stage: 1, hall: 0, roof: 0, lamp: 0 } });
  assert.ok(Math.abs(stageLeft.position.y) > 0.3);
  assert.equal(hallLeft.position.y, 0);
  assert.equal(domeBreach.position.y, 0);
  assert.equal(lampBody.position.y, SITE.lampBottom);

  // Verify independent soot staining across stage / hall / roof materials
  const stageMat = (theatre.root.getObjectByName('stage_floor') as Mesh).material as MeshStandardMaterial;
  const hallMat = (theatre.root.getObjectByName('hero_box_ivory') as Mesh).material as MeshStandardMaterial;
  const roofMat = (theatre.root.getObjectByName('dome_fresco_intact') as Mesh).material as MeshStandardMaterial;
  theatre.apply({ ...EMPTY_VIEW, soot: { stage: 0, hall: 0, roof: 0 } });
  const cStageClean = stageMat.color.getHexString();
  const cHallClean = hallMat.color.getHexString();
  const cRoofClean = roofMat.color.getHexString();

  theatre.apply({ ...EMPTY_VIEW, soot: { stage: 1, hall: 0, roof: 0 } });
  assert.notEqual(stageMat.color.getHexString(), cStageClean, 'stage soot must stain stage');
  assert.equal(hallMat.color.getHexString(), cHallClean, 'stage soot must not stain hall');
  assert.equal(roofMat.color.getHexString(), cRoofClean, 'stage soot must not stain roof');

  // Arbitrary scrubbing A -> B -> C -> D -> A restores bit-for-bit identical scene
  theatre.apply(frames.original);
  const snapA = snapshotScene(theatre.root);
  theatre.apply(frames.close);
  theatre.apply(frames.flash);
  theatre.apply(frames.relic);
  theatre.apply({ ...EMPTY_VIEW, era: 'timber', build: 0.3, age: 0.05 });
  theatre.apply(frames.original);
  const snapA2 = snapshotScene(theatre.root);
  assert.equal(snapA2, snapA, 'scrubbing A->...->A must be strictly idempotent and bit-identical');

  // Zero mesh/material/geometry allocations over 50 repeated apply calls
  const initialMeshes = collectMeshes(theatre.root, false);
  const initialGeoIds = initialMeshes.map((m) => m.geometry.uuid);
  const initialMatIds = initialMeshes.map((m) => (m.material as MeshStandardMaterial).uuid);
  for (let i = 0; i < 50; i++) {
    const v: View = {
      era: eras[i % eras.length],
      build: (i % 10) / 9,
      age: (i % 7) / 6,
      fall: { stage: (i % 5) / 4, hall: ((i + 1) % 5) / 4, roof: ((i + 2) % 5) / 4, lamp: ((i + 3) % 5) / 4 },
      device: i % 2 === 0 ? null : { fit: (i % 4) / 3, closure: (i % 6) / 5, jammed: i % 3 === 0 },
      soot: { stage: (i % 4) / 3, hall: ((i + 1) % 4) / 3, roof: ((i + 2) % 4) / 3 },
      time: i * 0.1,
    };
    theatre.apply(v);
  }
  const afterMeshes = collectMeshes(theatre.root, false);
  assert.equal(afterMeshes.length, initialMeshes.length);
  for (let i = 0; i < initialMeshes.length; i++) {
    assert.equal(afterMeshes[i], initialMeshes[i]);
    assert.equal(afterMeshes[i].geometry.uuid, initialGeoIds[i]);
    assert.equal((afterMeshes[i].material as MeshStandardMaterial).uuid, initialMatIds[i]);
  }

  theatre.dispose();
});

test('draw budgets (<60 low, <100 high), instancing, mobile quality, and safe disposal', () => {
  const low = createTheatre('low');
  const high = createTheatre('high');
  low.apply(EMPTY_VIEW);
  high.apply(EMPTY_VIEW);

  const bLow = measureBudget(low.root);
  const bHigh = measureBudget(high.root);

  console.log('BUDGET_LOW:', JSON.stringify(bLow));
  console.log('BUDGET_HIGH:', JSON.stringify(bHigh));

  assert.ok(bLow.visibleDraws < 60, `low draws ${bLow.visibleDraws} exceeded target 60`);
  assert.ok(bHigh.visibleDraws < 100, `high draws ${bHigh.visibleDraws} exceeded target 100`);
  assert.ok(bLow.instancedMeshes >= 5, `expected instanced motifs in low, got ${bLow.instancedMeshes}`);
  assert.ok(bHigh.instancedMeshes >= 5, `expected instanced motifs in high, got ${bHigh.instancedMeshes}`);
  assert.ok(bLow.triangles < bHigh.triangles, `low tris (${bLow.triangles}) must be < high tris (${bHigh.triangles})`);

  // Ensure double dispose is completely safe
  low.dispose();
  low.dispose();
  high.dispose();
  high.dispose();
});
