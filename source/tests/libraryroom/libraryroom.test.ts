/** A15 acceptance & regression tests (`tests/libraryroom/libraryroom.test.ts`).
 *  Verifies both `low` and `high`: budgets, own lights, metadata, normals, texture memory,
 *  determinism & A/B/A reversibility, curling sheet draft motion, NaN safety, dual instances,
 *  idempotent disposal, `libraryViews` eye/sightlines, dense 3D triangle clearance audit (`>= 0.18 m`),
 *  and independent 2D BFS route connectivity (`door <-> desk <-> shelves`). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Box3,
  Camera,
  DoubleSide,
  Light,
  Mesh,
  PointLight,
  Ray,
  Triangle,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import {
  CAMERA_RADIUS,
  CHAIR_X,
  CHAIR_Z,
  DESK_H,
  EYE_Y,
  ROOM_HALF_D,
  ROOM_HALF_W,
  canWalkLibrary,
  createLibraryRoom,
  libraryViews,
} from '../../src/libraryroom';
import type { Quality } from '../../src/contracts';
import { auditMeshIntegrity, auditQuillContact } from '../../tools/libraryroom/quillAudit';

function gatherStats(root: Object3D) {
  let meshes = 0;
  let tris = 0;
  let lights = 0;
  let cameras = 0;
  let doublePasses = 0;
  const unnamed: string[] = [];
  const badEvidence: string[] = [];
  const badNormals: string[] = [];
  const geoms = new Set<BufferGeometry>();
  const mats = new Set<Material>();

  root.traverse((obj) => {
    if (obj instanceof Light) lights++;
    if (obj instanceof Camera) cameras++;
    const ev = obj.userData?.evidence;
    const basis = obj.userData?.basis;
    if ((ev !== 'invented' && ev !== 'estimate') || typeof basis !== 'string' || basis.length < 8) {
      badEvidence.push(obj.name || obj.type);
    }
    if (obj instanceof Mesh) {
      meshes++;
      if (!obj.name || obj.name.trim().length === 0) unnamed.push(obj.type);
      const geo = obj.geometry as BufferGeometry;
      geoms.add(geo);
      const pos = geo.getAttribute('position');
      const idx = geo.getIndex();
      tris += idx ? idx.count / 3 : pos.count / 3;
      const nrm = geo.getAttribute('normal');
      if (!nrm || nrm.count !== pos.count) {
        badNormals.push(`${obj.name}:missing`);
      } else {
        const stride = Math.max(1, Math.floor(nrm.count / 128));
        for (let i = 0; i < nrm.count; i += stride) {
          const len = Math.hypot(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
          if (!Number.isFinite(len) || Math.abs(len - 1) > 0.06) {
            badNormals.push(`${obj.name}:${len.toFixed(3)}`);
            break;
          }
        }
      }
      const mList = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mList) {
        mats.add(m);
        if (m.transparent && m.side === DoubleSide && !(m as { forceSinglePass?: boolean }).forceSinglePass) {
          doublePasses++;
        }
      }
    }
  });

  const badMatEvidence: string[] = [];
  for (const m of mats) {
    if (m.userData?.evidence !== 'estimate' || typeof m.userData?.basis !== 'string' || m.userData.basis.length < 8) {
      badMatEvidence.push(m.name || m.type);
    }
  }

  return { meshes, tris, lights, cameras, doublePasses, unnamed, badEvidence, badMatEvidence, badNormals, geoms, mats };
}

function bfsReach(sx: number, sz: number, tx: number, tz: number, step = 0.05): boolean {
  const xMin = -ROOM_HALF_W;
  const xMax = ROOM_HALF_W;
  const zMin = -ROOM_HALF_D;
  const zMax = ROOM_HALF_D;
  const nx = Math.ceil((xMax - xMin) / step) + 1;
  const nz = Math.ceil((zMax - zMin) / step) + 1;
  const visited = new Uint8Array(nx * nz);
  const toIdx = (x: number, z: number): [number, number] => [
    Math.max(0, Math.min(nx - 1, Math.round((x - xMin) / step))),
    Math.max(0, Math.min(nz - 1, Math.round((z - zMin) / step))),
  ];
  const [ix0, iz0] = toIdx(sx, sz);
  const [ix1, iz1] = toIdx(tx, tz);
  if (!canWalkLibrary(xMin + ix0 * step, zMin + iz0 * step)) return false;
  const q: number[] = [iz0 * nx + ix0];
  visited[iz0 * nx + ix0] = 1;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  let head = 0;
  while (head < q.length) {
    const cur = q[head++];
    const cx = cur % nx;
    const cz = (cur - cx) / nx;
    if (Math.abs(cx - ix1) <= 1 && Math.abs(cz - iz1) <= 1) return true;
    for (const [dx, dz] of dirs) {
      const ix = cx + dx;
      const iz = cz + dz;
      if (ix < 0 || ix >= nx || iz < 0 || iz >= nz) continue;
      const ni = iz * nx + ix;
      if (visited[ni]) continue;
      if (!canWalkLibrary(xMin + ix * step, zMin + iz * step)) continue;
      visited[ni] = 1;
      q.push(ni);
    }
  }
  return false;
}

for (const q of ['low', 'high'] as Quality[]) {
  test(`A15 ${q}: contract, budgets, own lights, metadata, normals & texture memory`, () => {
    const t0 = performance.now();
    const room = createLibraryRoom(q);
    const buildMs = performance.now() - t0;
    try {
      const s = gatherStats(room.root);
      const callLim = q === 'high' ? 36 : 26;
      const triLim = q === 'high' ? 65000 : 34000;
      const texBytes = Number(room.root.userData.textureBytes ?? 0);

      assert.ok(s.lights >= 2, `${q}: component must own its own lights (got ${s.lights})`);
      assert.equal(s.cameras, 0, `${q}: must have zero cameras`);
      assert.equal(s.doublePasses, 0, `${q}: must have zero doublePasses`);
      assert.deepEqual(s.unnamed, [], `${q}: unnamed meshes`);
      assert.deepEqual(s.badEvidence, [], `${q}: nodes missing evidence/basis`);
      assert.deepEqual(s.badMatEvidence, [], `${q}: materials missing evidence/basis`);
      assert.deepEqual(s.badNormals, [], `${q}: invalid normals`);
      assert.ok(s.meshes <= callLim, `${q}: meshes ${s.meshes} > ${callLim}`);
      assert.ok(s.tris <= triLim, `${q}: tris ${s.tris} > ${triLim}`);
      assert.ok(texBytes > 0 && texBytes <= 4 * 1024 * 1024, `${q}: textureBytes ${texBytes} > 4 MiB`);
      assert.ok(buildMs < 2000, `${q}: slow build ${buildMs.toFixed(1)} ms`);

      console.log(
        `A15 ${q} OK: meshes=${s.meshes}/${callLim}, tris=${s.tris}/${triLim}, lights=${s.lights}, tex=${(texBytes / (1024 * 1024)).toFixed(3)} MiB, build=${buildMs.toFixed(1)} ms`,
      );
    } finally {
      room.dispose();
    }
  });
}

test('A15 determinism, A/B/A reversibility, sheet flutter motion, NaN safety, independence & disposal', () => {
  const a = createLibraryRoom('high');
  const b = createLibraryRoom('high');
  try {
    const sheetA = a.root.getObjectByName('lib_desk_curling_sheet') as Mesh;
    const sheetB = b.root.getObjectByName('lib_desk_curling_sheet') as Mesh;
    const lampA = a.root.getObjectByName('lib_desk_lamp_light') as PointLight;
    const lampB = b.root.getObjectByName('lib_desk_lamp_light') as PointLight;
    assert.ok(sheetA && sheetB && lampA && lampB);

    // State A: night (0, 0)
    a.apply(0, 0);
    const vertsA0 = Float32Array.from((sheetA.geometry.getAttribute('position') as { array: Float32Array }).array);
    const lampIntA0 = lampA.intensity;
    const lampColA0 = lampA.color.getHex();

    // State B: morning + elapsed draft (1, 2.15)
    a.apply(1, 2.15);
    const vertsB = (sheetA.geometry.getAttribute('position') as { array: Float32Array }).array;
    let maxDy = 0;
    for (let i = 1; i < vertsB.length; i += 3) {
      maxDy = Math.max(maxDy, Math.abs(vertsB[i] - vertsA0[i]));
    }
    assert.ok(maxDy >= 0.0005 && maxDy <= 0.020, `unexpected sheet corner flutter ${maxDy.toFixed(5)} m`);
    assert.notEqual(lampA.intensity, lampIntA0, 'lamp intensity did not change night->morning');

    // Back to State A (exact A/B/A reversibility)
    a.apply(0, 0);
    const vertsA1 = (sheetA.geometry.getAttribute('position') as { array: Float32Array }).array;
    for (let i = 0; i < vertsA0.length; i++) {
      assert.equal(vertsA1[i], vertsA0[i], `sheet vertex ${i} failed A/B/A reversibility`);
    }
    assert.equal(lampA.intensity, lampIntA0);
    assert.equal(lampA.color.getHex(), lampColA0);

    // Independence
    b.apply(1, 3.7);
    assert.notEqual(lampA.intensity, lampB.intensity, 'instances share mutable lights');

    // NaN / Infinity safety
    a.apply(Number.NaN, Number.POSITIVE_INFINITY);
    assert.ok(Number.isFinite(lampA.intensity), 'NaN leaked into light intensity');
    assert.ok(Number.isFinite(vertsA1[1]), 'NaN leaked into curling sheet');

    // Idempotent disposal
    a.dispose();
    a.dispose();
    a.apply(1, 5);
    assert.equal(a.root.children.length, 0);
    assert.ok(b.root.children.length > 0, 'disposing A corrupted B');

    console.log(`A15 A/B/A OK: sheetCornerDelta=${(maxDy * 1000).toFixed(2)} mm, independence & dispose verified`);
  } finally {
    a.dispose();
    b.dispose();
  }
});

test('A15 libraryViews, sightlines, dense 3D triangle clearance audit & BFS route connectivity', () => {
  assert.equal(libraryViews.length, 3);
  assert.deepEqual(
    libraryViews.map((v) => v.id),
    ['door', 'desk', 'shelves'],
  );

  const room = createLibraryRoom('high');
  try {
    room.apply(0.5, 0);
    room.root.updateMatrixWorld(true);

    // Gather solid interior triangles in body/eye band y in [0.15, 1.78]
    const solidTris: { name: string; tri: Triangle; box: Box3 }[] = [];
    const allOpaqueTris: { name: string; tri: Triangle }[] = [];
    const bodyBand = new Box3(new Vector3(-3.3, 0.15, -2.8), new Vector3(3.3, 1.78, 2.8));

    room.root.traverseVisible((obj) => {
      if (!(obj instanceof Mesh)) return;
      if (obj.name.startsWith('exterior_') || obj.name === 'lib_contact_ao' || obj.name === 'lib_window_glass' || obj.name === 'lib_clear_glass' || obj.name === 'lib_rug') return;
      const pos = obj.geometry.getAttribute('position');
      const idx = obj.geometry.getIndex()?.array;
      const count = idx ? idx.length : pos.count;
      for (let i = 0; i < count; i += 3) {
        const a = new Vector3().fromBufferAttribute(pos, idx?.[i] ?? i).applyMatrix4(obj.matrixWorld);
        const b = new Vector3().fromBufferAttribute(pos, idx?.[i + 1] ?? i + 1).applyMatrix4(obj.matrixWorld);
        const c = new Vector3().fromBufferAttribute(pos, idx?.[i + 2] ?? i + 2).applyMatrix4(obj.matrixWorld);
        const tri = new Triangle(a, b, c);
        allOpaqueTris.push({ name: obj.name, tri });
        const box = new Box3().setFromPoints([a, b, c]);
        if (box.intersectsBox(bodyBand)) solidTris.push({ name: obj.name, tri, box });
      }
    });

    // Validate all 3 views: eye=1.59, walkable, unobstructed sightline to target
    for (const v of libraryViews) {
      assert.equal(v.eye[1], EYE_Y, `view ${v.id} eye Y != ${EYE_Y}`);
      assert.equal(canWalkLibrary(v.eye[0], v.eye[2]), true, `view ${v.id} eye not walkable`);

      const orig = new Vector3(...v.eye);
      const tgt = new Vector3(...v.target);
      const targetDist = orig.distanceTo(tgt);
      const ray = new Ray(orig, tgt.clone().sub(orig).normalize());
      const hit = new Vector3();
      let minHit = Infinity;
      let hitName = '';
      for (const t of allOpaqueTris) {
        if (ray.intersectTriangle(t.tri.a, t.tri.b, t.tri.c, false, hit)) {
          const d = hit.distanceTo(orig);
          if (d < minHit) {
            minHit = d;
            hitName = t.name;
          }
        }
      }
      assert.ok(minHit >= targetDist * 0.55, `view ${v.id} blocked early by ${hitName} at ${minHit.toFixed(2)} m (target ${targetDist.toFixed(2)} m)`);
    }

    // Connected BFS route across ALL 3 views
    for (let i = 0; i < libraryViews.length; i++) {
      for (let j = 0; j < libraryViews.length; j++) {
        if (i === j) continue;
        const a = libraryViews[i];
        const b = libraryViews[j];
        assert.equal(bfsReach(a.eye[0], a.eye[2], b.eye[0], b.eye[2]), true, `BFS disconnected: ${a.id} -> ${b.id}`);
      }
    }

    // Invalid inputs & solid furniture checks
    assert.equal(canWalkLibrary(Number.NaN, 0), false);
    assert.equal(canWalkLibrary(0, Number.POSITIVE_INFINITY), false);
    assert.equal(canWalkLibrary(0.35, -0.55), false, 'desk center must be blocked');
    assert.equal(canWalkLibrary(-2.85, 0), false, 'west bookcase must be blocked');
    assert.equal(canWalkLibrary(CHAIR_X, CHAIR_Z), false, 'desk chair must be blocked');

    // Dense eye-level (y=1.59) sphere clearance audit (0 conflicts allowed)
    const eye = new Vector3();
    const closest = new Vector3();
    let checked = 0;
    let minClear = Infinity;
    let worst = '';
    for (let x = -ROOM_HALF_W; x <= ROOM_HALF_W; x += 0.14) {
      for (let z = -ROOM_HALF_D; z <= ROOM_HALF_D; z += 0.14) {
        const px = +x.toFixed(3);
        const pz = +z.toFixed(3);
        if (!canWalkLibrary(px, pz)) continue;
        checked++;
        eye.set(px, EYE_Y, pz);
        for (const t of solidTris) {
          const b = t.box;
          if (px < b.min.x - 0.19 || px > b.max.x + 0.19 || pz < b.min.z - 0.19 || pz > b.max.z + 0.19) continue;
          const d = t.tri.closestPointToPoint(eye, closest).distanceTo(eye);
          if (d < minClear) {
            minClear = d;
            worst = `${t.name}@(${px.toFixed(2)},${pz.toFixed(2)})`;
          }
          assert.ok(d >= CAMERA_RADIUS - 2e-4, `eye clearance conflict (${px},${pz}): ${d.toFixed(4)} < 0.18 (${t.name})`);
        }
      }
    }

    console.log(`A15 collision & BFS OK: 3 views connected, checked=${checked} points, minClear=${minClear.toFixed(4)} m (${worst})`);
  } finally {
    room.dispose();
  }
});

test('A16 close-up geometry: quill above desk, hero shelf salvage gap clear & books seated', () => {
  for (const q of ['low', 'high'] as Quality[]) {
    const room = createLibraryRoom(q);
    try {
      room.apply(0.5, 0);
      room.root.updateMatrixWorld(true);

      // 1. Quill never intersects the desk top (y = DESK_H = 0.760)
      const quill = room.root.getObjectByName('lib_quill_pen') as Mesh;
      assert.ok(quill, 'missing lib_quill_pen');
      const qPos = quill.geometry.getAttribute('position');
      let qMinY = Infinity;
      for (let i = 0; i < qPos.count; i++) qMinY = Math.min(qMinY, qPos.getY(i));
      assert.ok(qMinY >= DESK_H + 0.008, `${q}: quill dips to y=${qMinY.toFixed(5)} (< desk+8mm)`);

      // 2. Hero shelf (y = 1.44, middle bay west bookcase) salvage gap clear & books seated >= 1.438
      const books = room.root.getObjectByName('lib_book_bindings') as Mesh;
      assert.ok(books, 'missing lib_book_bindings');
      const bPos = books.geometry.getAttribute('position');
      const bIdx = books.geometry.getIndex()?.array;
      let gapHits = 0;
      let heroMinY = Infinity;
      let hasFlatBottom = false;
      let hasFlatTop = false;
      let leanNorthZ = Infinity;

      const count = bIdx ? bIdx.length : bPos.count;
      for (let i = 0; i < count; i += 3) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (let k = 0; k < 3; k++) {
          const j = bIdx ? bIdx[i + k] : i + k;
          const x = bPos.getX(j), y = bPos.getY(j), z = bPos.getZ(j);
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
          if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
        }
        // Filter strictly to middle bay hero shelf volume: x < -2.60, y in [1.43, 1.88], z in [-0.71, +0.71]
        if (maxX < -2.60 && minY >= 1.42 && maxY <= 1.89 && maxZ > -0.71 && minZ < 0.71) {
          if (minY < heroMinY) heroMinY = minY;
          // Salvage gap must stay completely open across z in [-0.39, -0.05]
          if (maxZ > -0.39 && minZ < -0.05) gapHits++;
          // Leaning folio upper contact check near z = -0.489
          if (minZ > -0.495 && minZ < -0.480 && maxY > 1.75) leanNorthZ = Math.min(leanNorthZ, minZ);
          // Flat-laid bottom folio & stacked upper volume
          if (minZ > -0.04 && maxZ < 0.30 && Math.abs(minY - 1.440) < 0.002) hasFlatBottom = true;
          if (minZ > -0.04 && maxZ < 0.30 && Math.abs(minY - 1.496) < 0.004) hasFlatTop = true;
        }
      }

      assert.equal(gapHits, 0, `${q}: salvage gap obstructed by ${gapHits} book triangles`);
      assert.ok(heroMinY >= 1.438, `${q}: hero book sinks below shelf y=${heroMinY.toFixed(5)}`);
      assert.ok(hasFlatBottom && hasFlatTop, `${q}: missing supported flat-laid folio stack on hero shelf`);
      assert.ok(Number.isFinite(leanNorthZ) && Math.abs(leanNorthZ - (-0.489)) <= 0.005, `${q}: leaning folio top z=${leanNorthZ.toFixed(4)} missing upright support`);

      // 3. New A16 optical paper, curl shadow & glossy ink surface present
      assert.ok(room.root.getObjectByName('lib_catalog_paper'), `${q}: missing lib_catalog_paper`);
      assert.ok(room.root.getObjectByName('lib_sheet_curl_shadow'), `${q}: missing lib_sheet_curl_shadow`);
      assert.ok(room.root.getObjectByName('lib_ink_surface'), `${q}: missing lib_ink_surface`);

      console.log(`A16 ${q} detail OK: quillMinY=${qMinY.toFixed(4)}, gapHits=0, heroMinY=${heroMinY.toFixed(4)}, leanTopZ=${leanNorthZ.toFixed(4)}`);
    } finally {
      room.dispose();
    }
  }
});

test('A17 regression: integer merged triangles, finite attributes & zero quill/tray/desk intersections on low & high', () => {
  for (const q of ['low', 'high'] as Quality[]) {
    const room = createLibraryRoom(q);
    try {
      room.apply(1, 1.42);
      room.root.updateMatrixWorld(true);

      // 1. All merged meshes: exact integer triangles, finite position, unit normals, finite UVs
      const integ = auditMeshIntegrity(room.root);
      assert.deepEqual(integ.fractionalMeshes, [], `${q}: fractional triangle meshes`);
      assert.deepEqual(integ.nonFinitePositions, [], `${q}: non-finite positions`);
      assert.deepEqual(integ.badNormals, [], `${q}: invalid normals`);
      assert.deepEqual(integ.nonFiniteUVs, [], `${q}: non-finite UVs`);

      // 2. Exact 3D triangle-vs-triangle contact & zero-penetration audit
      const audit = auditQuillContact(room.root);
      console.log(`A17 ${q} AUDIT:`, JSON.stringify(audit));

      assert.ok(audit.quillTriCount > 100, `${q}: quillTriCount too low (${audit.quillTriCount})`);
      assert.ok(audit.trayTriCount > 100, `${q}: trayTriCount too low (${audit.trayTriCount})`);
      assert.equal(audit.trayIntersections, 0, `${q}: quill pierces brass tray (${audit.trayIntersections} pairs, first=${audit.firstIntersection})`);
      assert.equal(audit.deskIntersections, 0, `${q}: quill pierces desk/papers (${audit.deskIntersections} pairs, first=${audit.firstIntersection})`);

      // Two physically motivated support zones with small positive clearances [0.2 mm, 2.2 mm]
      assert.ok(
        audit.overallMinDistMm >= 0.2 && audit.overallMinDistMm <= 1.8,
        `${q}: overall quill->tray min dist ${audit.overallMinDistMm} mm outside [0.2, 1.8]`,
      );
      assert.ok(
        audit.zone1FrontMinDistMm >= 0.2 && audit.zone1FrontMinDistMm <= 2.2,
        `${q}: support zone 1 (front calamus) dist ${audit.zone1FrontMinDistMm} mm outside [0.2, 2.2]`,
      );
      assert.ok(
        audit.zone2SternMinDistMm >= 0.2 && audit.zone2SternMinDistMm <= 2.2,
        `${q}: support zone 2 (stern saddle) dist ${audit.zone2SternMinDistMm} mm outside [0.2, 2.2]`,
      );
      assert.ok(
        audit.midArchMinDistMm >= 1.2,
        `${q}: mid-shaft arch clearance ${audit.midArchMinDistMm} mm too small (should arch above floor)`,
      );

      // Nib tip legible inside tray horizontal envelope & lifted cleanly above prow floor
      assert.ok(audit.nibMinDistMm >= 0.5 && audit.nibMinDistMm <= 3.5, `${q}: nib clearance ${audit.nibMinDistMm} mm outside [0.5, 3.5]`);
      assert.ok(audit.nibMaxAbsLocalX <= 0.018, `${q}: nib drifts too far sideways (${audit.nibMaxAbsLocalX})`);
      assert.ok(audit.nibMaxLocalZ <= 0.112, `${q}: nib extends past tray prow (${audit.nibMaxLocalZ})`);

      // Tray & synchronized AO pad grounded on blotter (zero floating)
      assert.ok(
        audit.trayToBlotterGapMm >= 0.0 && audit.trayToBlotterGapMm <= 1.0,
        `${q}: tray->blotter gap ${audit.trayToBlotterGapMm} mm outside [0, 1.0]`,
      );
      assert.equal(audit.aoPadFound, true, `${q}: missing synchronized tray AO pad`);
      assert.ok(
        audit.aoPadToBlotterGapMm >= 0.05 && audit.aoPadToBlotterGapMm <= 0.6,
        `${q}: tray AO pad->blotter gap ${audit.aoPadToBlotterGapMm} mm outside [0.05, 0.6]`,
      );
      assert.ok(
        audit.aoPadToTrayGapMm >= 0.0 && audit.aoPadToTrayGapMm <= 0.5,
        `${q}: tray AO pad->tray gap ${audit.aoPadToTrayGapMm} mm outside [0, 0.5]`,
      );
    } finally {
      room.dispose();
    }
  }
});
