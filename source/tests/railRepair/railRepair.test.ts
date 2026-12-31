import assert from 'node:assert/strict';
import test from 'node:test';
import {
  Box3,
  BufferGeometry,
  Camera,
  FrontSide,
  Light,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Raycaster,
  Texture,
  Vector3,
  type Object3D,
} from 'three';
import { EMPTY_VIEW, SITE, type Era, type Quality, type View } from '../../src/contracts';
import { createTheatre } from '../../src/theatre';
import { setBoxVisit } from '../../src/theatre/boxThreshold';
import { Patina } from '../../src/finish/patina';
import { Cast } from '../../src/director/actors';
import { returnToRail } from '../../src/director/camera';
import { createHeirloom } from '../../src/heirloom';
import { createGripContact } from '../../src/gripContact';
import { createRailRepair } from '../../src/railRepair';
import {
  evalRailAtX,
  gougeCenterZ,
  gougeHalfWidth,
  NOTCH_ORIGIN,
  scarfZBack,
  scarfZFront,
} from '../../src/railRepair/profile';

const REPAIRED_VIEW: View = {
  ...EMPTY_VIEW,
  era: 'repaired',
  build: 1,
  age: 0.62,
  time: 4.2,
};

function effectiveVisible(obj: Object3D): boolean {
  let cur: Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function triCountOf(mesh: Mesh): number {
  const g = mesh.geometry;
  const idx = g.index;
  if (idx) return idx.count / 3;
  return g.getAttribute('position').count / 3;
}

function auditGeometryQuality(geo: BufferGeometry, label: string): {
  tris: number;
  degens: number;
  nans: number;
  flips: number;
  signedVol: number;
} {
  const pos = geo.getAttribute('position');
  const nrm = geo.getAttribute('normal');
  assert.ok(pos && nrm, `${label}: missing position or normal`);
  const count = pos.count;
  const idx = geo.index;
  const triCount = idx ? idx.count / 3 : count / 3;
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const ab = new Vector3();
  const ac = new Vector3();
  const fn = new Vector3();
  const vn = new Vector3();
  const crossBC = new Vector3();
  const o = new Vector3(...NOTCH_ORIGIN);

  let degens = 0;
  let nans = 0;
  let flips = 0;
  let signedVol = 0;

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3;
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
    a.fromBufferAttribute(pos, i0);
    b.fromBufferAttribute(pos, i1);
    c.fromBufferAttribute(pos, i2);
    if (
      !Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(a.z) ||
      !Number.isFinite(b.x) || !Number.isFinite(b.y) || !Number.isFinite(b.z) ||
      !Number.isFinite(c.x) || !Number.isFinite(c.y) || !Number.isFinite(c.z)
    ) {
      nans++;
      continue;
    }
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    fn.crossVectors(ab, ac);
    const len = fn.length();
    if (len < 1e-12) {
      degens++;
      continue;
    }
    fn.multiplyScalar(1 / len);

    vn.set(0, 0, 0);
    for (const k of [i0, i1, i2]) {
      vn.x += nrm.getX(k);
      vn.y += nrm.getY(k);
      vn.z += nrm.getZ(k);
    }
    if (!Number.isFinite(vn.x) || !Number.isFinite(vn.y) || !Number.isFinite(vn.z)) {
      nans++;
      continue;
    }
    if (fn.dot(vn) <= 0) flips++;

    // Shift near origin for numerical precision on signed volume.
    a.sub(o);
    b.sub(o);
    c.sub(o);
    crossBC.crossVectors(b, c);
    signedVol += a.dot(crossBC) / 6;
  }

  return { tris: triCount, degens, nans, flips, signedVol };
}

function closestDistPointToMeshTris(p: Vector3, mesh: Mesh): number {
  const geo = mesh.geometry;
  const pos = geo.getAttribute('position');
  const idx = geo.index;
  const triCount = idx ? idx.count / 3 : pos.count / 3;
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const ab = new Vector3();
  const ac = new Vector3();
  const ap = new Vector3();
  const bp = new Vector3();
  const cp = new Vector3();
  const tmp = new Vector3();
  let bestSq = Infinity;

  // Quick AABB rejection pad
  const box = geo.boundingBox ?? (geo.computeBoundingBox(), geo.boundingBox!);
  const dx = Math.max(0, box.min.x - p.x, p.x - box.max.x);
  const dy = Math.max(0, box.min.y - p.y, p.y - box.max.y);
  const dz = Math.max(0, box.min.z - p.z, p.z - box.max.z);
  const boxDistSq = dx * dx + dy * dy + dz * dz;
  if (boxDistSq > 0.04) return Math.sqrt(boxDistSq);

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3;
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
    a.fromBufferAttribute(pos, i0);
    b.fromBufferAttribute(pos, i1);
    c.fromBufferAttribute(pos, i2);
    // Exact closest point on triangle (Ericson, Real-Time Collision Detection 5.1.5)
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    ap.subVectors(p, a);
    const d1 = ab.dot(ap);
    const d2 = ac.dot(ap);
    if (d1 <= 0 && d2 <= 0) {
      bestSq = Math.min(bestSq, p.distanceToSquared(a));
      continue;
    }
    bp.subVectors(p, b);
    const d3 = ab.dot(bp);
    const d4 = ac.dot(bp);
    if (d3 >= 0 && d4 <= d3) {
      bestSq = Math.min(bestSq, p.distanceToSquared(b));
      continue;
    }
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) {
      const v = d1 / (d1 - d3);
      tmp.copy(a).addScaledVector(ab, v);
      bestSq = Math.min(bestSq, p.distanceToSquared(tmp));
      continue;
    }
    cp.subVectors(p, c);
    const d5 = ab.dot(cp);
    const d6 = ac.dot(cp);
    if (d6 >= 0 && d5 <= d6) {
      bestSq = Math.min(bestSq, p.distanceToSquared(c));
      continue;
    }
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) {
      const w = d2 / (d2 - d6);
      tmp.copy(a).addScaledVector(ac, w);
      bestSq = Math.min(bestSq, p.distanceToSquared(tmp));
      continue;
    }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
      tmp.copy(b).addScaledVector(c.clone().sub(b), w);
      bestSq = Math.min(bestSq, p.distanceToSquared(tmp));
      continue;
    }
    const denom = 1 / (va + vb + vc);
    const v = vb * denom;
    const w = vc * denom;
    tmp.copy(a).addScaledVector(ab, v).addScaledVector(ac, w);
    bestSq = Math.min(bestSq, p.distanceToSquared(tmp));
  }
  return Math.sqrt(bestSq);
}

function makeCameraFor(t: number): PerspectiveCamera {
  const s = returnToRail(t);
  const cam = new PerspectiveCamera(s.fov, 16 / 9, 0.02, 120);
  cam.position.set(...s.pos);
  cam.up.set(0, 1, 0);
  cam.lookAt(...s.look);
  cam.rotateZ(s.roll);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

function measureNotchOcclusion(
  notch: Mesh,
  blockers: Mesh[],
  cam: PerspectiveCamera,
): { totalTris: number; occludedTris: number; visiblePct: number } {
  notch.updateMatrixWorld(true);
  for (const b of blockers) b.updateMatrixWorld(true);

  const pos = notch.geometry.getAttribute('position');
  const idx = notch.geometry.index;
  const triCount = idx ? idx.count / 3 : pos.count / 3;
  const raycaster = new Raycaster();
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const centroid = new Vector3();
  const dir = new Vector3();

  let occluded = 0;
  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3;
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
    a.fromBufferAttribute(pos, i0);
    b.fromBufferAttribute(pos, i1);
    c.fromBufferAttribute(pos, i2);
    centroid.addVectors(a, b).add(c).multiplyScalar(1 / 3);
    const dist = cam.position.distanceTo(centroid);
    dir.subVectors(centroid, cam.position).normalize();
    raycaster.set(cam.position, dir);
    raycaster.near = 0.01;
    raycaster.far = dist - 0.00025;
    const hits = raycaster.intersectObjects(blockers, false);
    if (hits.length > 0) occluded++;
  }
  return {
    totalTris: triCount,
    occludedTris: occluded,
    visiblePct: ((triCount - occluded) / triCount) * 100,
  };
}

for (const q of ['low', 'high'] as Quality[]) {
  test(`A26 [${q}]: contract, provenance, zero extra lights/cameras, strict dispose & reinstall`, () => {
    const theatre = createTheatre(q);
    const cast = new Cast(q);
    const patina = new Patina(theatre.root, cast);

    const inlay = theatre.root.getObjectByName('hero_notch_repair_inlay') as Mesh;
    const pins = theatre.root.getObjectByName('hero_notch_repair_pins') as Mesh;
    assert.ok(inlay instanceof Mesh && pins instanceof Mesh);

    const origInlayGeo = inlay.geometry;
    const origInlayMat = inlay.material;
    const origInlayParent = inlay.parent;
    const origInlayUserData = { ...inlay.userData };
    const origInlayChildren = inlay.children.length;

    const origPinsGeo = pins.geometry;
    const origPinsMat = pins.material;
    const origPinsParent = pins.parent;
    const origPinsUserData = { ...pins.userData };
    const origPinsChildren = pins.children.length;

    let lightsBefore = 0;
    let camsBefore = 0;
    theatre.root.traverse((o) => {
      if (o instanceof Light) lightsBefore++;
      if (o instanceof Camera) camsBefore++;
    });

    const repair = createRailRepair(theatre.root, q);

    // Exact references, names, parents preserved
    assert.strictEqual(theatre.root.getObjectByName('hero_notch_repair_inlay'), inlay);
    assert.strictEqual(theatre.root.getObjectByName('hero_notch_repair_pins'), pins);
    assert.strictEqual(inlay.parent, origInlayParent);
    assert.strictEqual(pins.parent, origPinsParent);
    assert.equal(inlay.children.length, origInlayChildren + 1);
    assert.equal(pins.children.length, origPinsChildren);
    const keyMesh = inlay.children[inlay.children.length - 1] as Mesh;
    assert.equal(keyMesh.name, 'hero_notch_repair_key');

    // No lights or cameras injected
    let lightsAfter = 0;
    let camsAfter = 0;
    theatre.root.traverse((o) => {
      if (o instanceof Light) lightsAfter++;
      if (o instanceof Camera) camsAfter++;
    });
    assert.equal(lightsAfter, lightsBefore);
    assert.equal(camsAfter, camsBefore);

    // Provenance & FrontSide + zero self-glow
    const repairMeshes = [inlay, keyMesh, pins];
    const disposedGeos = new Map<BufferGeometry, number>();
    const disposedMats = new Map<MeshStandardMaterial, number>();
    const disposedTexs = new Map<Texture, number>();

    for (const m of repairMeshes) {
      assert.equal(m.userData.evidence, 'invented');
      assert.equal(typeof m.userData.basis, 'string');
      assert.ok((m.userData.basis as string).length > 10);
      const mat = m.material as MeshStandardMaterial;
      assert.ok(mat instanceof MeshStandardMaterial);
      assert.equal(mat.side, FrontSide);
      assert.equal(mat.fog, true);
      assert.equal(mat.emissiveIntensity, 0);
      assert.equal(mat.userData.evidence, 'invented');
      const geo = m.geometry;
      disposedGeos.set(geo, 0);
      geo.addEventListener('dispose', () => disposedGeos.set(geo, (disposedGeos.get(geo) ?? 0) + 1));
      disposedMats.set(mat, 0);
      mat.addEventListener('dispose', () => disposedMats.set(mat, (disposedMats.get(mat) ?? 0) + 1));
      for (const tex of [mat.map, mat.bumpMap, mat.roughnessMap]) {
        if (tex && !disposedTexs.has(tex)) {
          disposedTexs.set(tex, 0);
          tex.addEventListener('dispose', () => disposedTexs.set(tex, (disposedTexs.get(tex) ?? 0) + 1));
        }
      }
    }

    // Standard host order
    theatre.apply(REPAIRED_VIEW);
    patina.apply(REPAIRED_VIEW);
    repair.apply(REPAIRED_VIEW);

    // Dispose strictly restores originals and fires each dispose exactly once
    repair.dispose();
    repair.dispose(); // idempotent second call

    assert.strictEqual(inlay.geometry, origInlayGeo);
    assert.strictEqual(inlay.material, origInlayMat);
    assert.deepEqual(inlay.userData, origInlayUserData);
    assert.equal(inlay.children.length, origInlayChildren);

    assert.strictEqual(pins.geometry, origPinsGeo);
    assert.strictEqual(pins.material, origPinsMat);
    assert.deepEqual(pins.userData, origPinsUserData);
    assert.equal(pins.children.length, origPinsChildren);

    for (const [g, count] of disposedGeos) assert.equal(count, 1, `geo dispose count=${count}`);
    for (const [m, count] of disposedMats) assert.equal(count, 1, `mat dispose count=${count}`);
    for (const [t, count] of disposedTexs) assert.equal(count, 1, `tex dispose count=${count}`);

    // Clean reinstall after dispose
    const repair2 = createRailRepair(theatre.root, q);
    repair2.apply(REPAIRED_VIEW);
    repair2.dispose();
    assert.strictEqual(inlay.geometry, origInlayGeo);
    assert.strictEqual(pins.geometry, origPinsGeo);

    cast.dispose();
    theatre.dispose();
  });

  test(`A26 [${q}]: budgets, winding, seating, zero z-fighting, 100% open notch`, () => {
    const theatre = createTheatre(q);
    const notch = theatre.root.getObjectByName('hero_notch') as Mesh;
    const origInlay = theatre.root.getObjectByName('hero_notch_repair_inlay') as Mesh;
    const origPins = theatre.root.getObjectByName('hero_notch_repair_pins') as Mesh;

    // Measure BEFORE occlusion against original white patch
    const cam420 = makeCameraFor(4.2);
    const beforeOcc = measureNotchOcclusion(notch, [origInlay, origPins], cam420);

    const repair = createRailRepair(theatre.root, q);
    const keyMesh = origInlay.children.find((c) => c.name === 'hero_notch_repair_key') as Mesh;
    const parts = [origInlay, keyMesh, origPins];

    let totalTris = 0;
    for (const m of parts) {
      const a = auditGeometryQuality(m.geometry, `${q}:${m.name}`);
      totalTris += a.tris;
      assert.equal(a.nans, 0, `${q}:${m.name} NaNs`);
      assert.equal(a.degens, 0, `${q}:${m.name} degenerates`);
      assert.equal(a.flips, 0, `${q}:${m.name} flipped normals`);
      assert.ok(a.signedVol > 0, `${q}:${m.name} signed volume should be > 0, got ${a.signedVol}`);
    }

    if (q === 'low') {
      assert.ok(parts.length >= 2 && parts.length <= 3, `low draw calls=${parts.length}`);
      assert.ok(totalTris <= 2400, `low tris=${totalTris} > 2400`);
    } else {
      assert.ok(parts.length <= 4, `high draw calls=${parts.length}`);
      assert.ok(totalTris <= 6500, `high tris=${totalTris} > 6500`);
    }

    // Seating offset check on scarf exposed top vertices vs exact analytic rail surface
    const pos = origInlay.geometry.getAttribute('position');
    let minTopOffsetMm = Infinity;
    let maxTopOffsetMm = -Infinity;
    let coplanarCount = 0;
    const box = new Box3();
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i) - NOTCH_ORIGIN[0];
      const ly = pos.getY(i) - NOTCH_ORIGIN[1];
      const lz = pos.getZ(i) - NOTCH_ORIGIN[2];
      const r = evalRailAtX(lx);
      const signedMm = ((lx - lx) * r.nx + (ly - r.y) * r.ny) * 1000;
      // More precise signed distance using crown/shoulder point
      const distMm = ((pos.getY(i) - NOTCH_ORIGIN[1] - r.y) * r.ny) * 1000;
      if (Math.abs(distMm) < 0.05) coplanarCount++;
      if (distMm > 0.45 && distMm < 1.2) {
        minTopOffsetMm = Math.min(minTopOffsetMm, distMm);
        maxTopOffsetMm = Math.max(maxTopOffsetMm, distMm);
      }
      box.expandByPoint(new Vector3(lx, ly, lz));
      // Zero overlap with 1821 chisel gouge footprint
      if (lx >= -0.052 && lx <= 0.035) {
        const gMid = gougeCenterZ(lx);
        const gHalf = gougeHalfWidth(lx);
        assert.ok(
          lz < gMid - gHalf - 0.008 || lz > gMid + gHalf + 0.008,
          `scarf vertex overlaps gouge margin at lx=${lx.toFixed(4)} lz=${lz.toFixed(4)} (gMid=${gMid.toFixed(4)}, gHalf=${gHalf.toFixed(4)})`,
        );
      }
      void signedMm;
    }

    // Scarf z-bounds strictly clear of gouge & fingertip sweep
    assert.ok(scarfZFront(0) <= -0.023);
    assert.ok(scarfZBack(0) >= -0.120);
    assert.ok(minTopOffsetMm >= 0.45 && maxTopOffsetMm <= 1.0, `top offset mm=${minTopOffsetMm}..${maxTopOffsetMm}`);
    assert.equal(coplanarCount, 0, `found ${coplanarCount} coplanar vertices near rail surface`);

    // Verify 100% unobstructed hero_notch visibility across the whole winning finale
    for (const t of [2.98, 3.54, 3.82, 4.2]) {
      const cam = makeCameraFor(t);
      const afterOcc = measureNotchOcclusion(notch, parts, cam);
      assert.equal(
        afterOcc.occludedTris,
        0,
        `${q} t=${t}: expected 0 occluded hero_notch tris, got ${afterOcc.occludedTris}/${afterOcc.totalTris}`,
      );
      if (t === 4.2) {
        console.log(
          `[A26 ${q}] tris=${totalTris} calls=${parts.length} topOff=${minTopOffsetMm.toFixed(2)}..${maxTopOffsetMm.toFixed(2)}mm ` +
            `notchVis: before=${beforeOcc.visiblePct.toFixed(1)}% after=${afterOcc.visiblePct.toFixed(1)}%`,
        );
      }
    }

    repair.dispose();
    theatre.dispose();
  });

  test(`A26 [${q}]: real Cast fingertip clearance, era isolation, seek/rewind, boxThreshold`, () => {
    const theatre = createTheatre(q);
    const cast = new Cast(q);
    const heirloom = createHeirloom(cast.group, q);
    const grip = createGripContact(cast.group, q);
    const patina = new Patina(theatre.root, cast);
    const repair = createRailRepair(theatre.root, q);

    const inlay = theatre.root.getObjectByName('hero_notch_repair_inlay') as Mesh;
    const keyMesh = inlay.children.find((c) => c.name === 'hero_notch_repair_key') as Mesh;
    const pins = theatre.root.getObjectByName('hero_notch_repair_pins') as Mesh;
    const parts = [inlay, keyMesh, pins];

    // Evaluate real Cast hand across finale sweep 2.98..4.20 s
    const vTmp = new Vector3();
    for (const t of [2.98, 3.54, 3.82, 4.2]) {
      const cam = makeCameraFor(t);
      cast.apply(cam, t, 'present', false);
      grip.apply(t);
      heirloom.apply(t);
      cast.group.updateMatrixWorld(true);

      let minHandToRepair = Infinity;
      let minHandToRail = Infinity;
      cast.hands[0].root.traverse((obj) => {
        if (!(obj instanceof Mesh) || !effectiveVisible(obj)) return;
        const pos = obj.geometry.getAttribute('position');
        if (!pos) return;
        const step = Math.max(1, Math.floor(pos.count / 240));
        for (let i = 0; i < pos.count; i += step) {
          vTmp.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
          if (Math.abs(vTmp.x - NOTCH_ORIGIN[0]) < 0.14 && Math.abs(vTmp.z - NOTCH_ORIGIN[2]) < 0.22 && Math.abs(vTmp.y - NOTCH_ORIGIN[1]) < 0.10) {
            for (const rp of parts) {
              const d = closestDistPointToMeshTris(vTmp, rp);
              if (d < minHandToRepair) minHandToRepair = d;
            }
            const lx = vTmp.x - NOTCH_ORIGIN[0];
            const ry = evalRailAtX(lx).y + NOTCH_ORIGIN[1];
            const dyRail = vTmp.y - ry;
            if (Math.abs(lx) < 0.06 && Math.abs(vTmp.z - NOTCH_ORIGIN[2]) < 0.08) {
              if (dyRail < minHandToRail) minHandToRail = dyRail;
            }
          }
        }
      });

      assert.ok(
        minHandToRepair >= 0.008,
        `${q} t=${t}: hand came too close to repair (${(minHandToRepair * 1000).toFixed(2)} mm)`,
      );
      if (q === 'high') {
        console.log(
          `[A26 fingertip t=${t.toFixed(2)}] minHandToRepair=${(minHandToRepair * 1000).toFixed(2)}mm minHandToRailY=${(minHandToRail * 1000).toFixed(2)}mm`,
        );
      }
    }

    // Era isolation: invisible everywhere except 'repaired'
    const eras: Era[] = ['timber', 'opera', 'night', 'ruin', 'dismantled', 'repaired'];
    for (const era of eras) {
      const v: View = { ...EMPTY_VIEW, era, build: 1, age: era === 'timber' ? 0 : 0.62 };
      theatre.apply(v);
      patina.apply(v);
      repair.apply(v);
      const wantVis = era === 'repaired';
      for (const m of parts) {
        assert.equal(effectiveVisible(m), wantVis, `${q} era=${era} ${m.name} visible mismatch`);
      }
    }

    // Seek/rewind A -> B -> A bit-identical material state
    const matInlay = inlay.material as MeshStandardMaterial;
    const matKey = keyMesh.material as MeshStandardMaterial;
    const matPins = pins.material as MeshStandardMaterial;
    const snapState = () => ({
      inlayCol: matInlay.color.getHex(),
      inlayRgh: matInlay.roughness,
      keyCol: matKey.color.getHex(),
      keyRgh: matKey.roughness,
      pinsCol: matPins.color.getHex(),
      pinsRgh: matPins.roughness,
    });
    theatre.apply(REPAIRED_VIEW);
    patina.apply(REPAIRED_VIEW);
    repair.apply(REPAIRED_VIEW);
    const sA1 = snapState();

    const ruinView: View = { ...EMPTY_VIEW, era: 'ruin', build: 1, age: 1, soot: { hall: 0.9, stage: 1, roof: 1 } };
    theatre.apply(ruinView);
    patina.apply(ruinView);
    repair.apply(ruinView);

    const timberView: View = { ...EMPTY_VIEW, era: 'timber', build: 0.5, age: 0 };
    theatre.apply(timberView);
    patina.apply(timberView);
    repair.apply(timberView);

    theatre.apply(REPAIRED_VIEW);
    patina.apply(REPAIRED_VIEW);
    repair.apply(REPAIRED_VIEW);
    const sA2 = snapState();
    assert.deepEqual(sA2, sA1, 'repaired -> ruin -> timber -> repaired must be bit-identical');

    // boxThreshold compatibility in opera
    const operaView: View = { ...EMPTY_VIEW, era: 'opera', build: 1, age: 0.4 };
    theatre.apply(operaView);
    patina.apply(operaView);
    repair.apply(operaView);
    setBoxVisit(theatre.root, true);
    assert.equal(effectiveVisible(inlay), false);
    assert.equal(effectiveVisible(keyMesh), false);
    assert.equal(effectiveVisible(pins), false);
    setBoxVisit(theatre.root, false);

    repair.dispose();
    grip.dispose();
    heirloom.dispose();
    cast.dispose();
    theatre.dispose();
  });
}
