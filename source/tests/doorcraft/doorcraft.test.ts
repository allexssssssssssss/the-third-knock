/** A25 automated verification suite for `src/doorcraft/`.
 *  - Integrated `RoomSet` test (asserts EXACTLY 1 `door_craft` instance — NO duplicate!):
 *      * Budgets (`high`: <= 6 calls / <= 16,000 tris; `low`: <= 3 calls / <= 5,500 tris)
 *      * Triangle winding / normal sign / zero NaN / zero degenerate triangles (`flips === 0`)
 *      * Real 460+ ray clear-opening, reveal, stair-tunnel, and fanlight ellipse checks
 *      * Physical exterior lantern cross-bracket chain into REAL `open_door_leaves` pilaster shaft
 *      * Quantitative grounding (<= 1.0 mm) against real `Passages` geometry
 *      * Coplanar z-fighting overlap check between `door_craft` and `Passages` (0 clashes > 25 mm^2)
 *      * Visibility parity with `Passages`
 *  - Standalone `createDoorCraft` lifecycle test (isolated, no `RoomSet`):
 *      * FrontSide PBR, clipping_planes/fog shader injection, working/smoke/ruin (w===0 in ruin)
 *      * A -> B -> A determinism, two-instance non-leak
 *      * Single-fire `dispose()` (geometries, materials, DataTexture), removal, clean re-attach. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import * as THREE from 'three';
import { EMPTY_VIEW, type View } from '../../src/contracts';
import { createDoorCraft, buildDoorCraftGeometries } from '../../src/doorcraft';
import { RoomSet } from '../../src/finish/room';
import { passageTop, portals, threshold } from '../../src/finish/survey';
import { createTheatre } from '../../src/theatre';
import { historyView } from '../../src/director/score';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

function pointToTriDistSq(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): number {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const acx = c.x - a.x, acy = c.y - a.y, acz = c.z - a.z;
  const apx = p.x - a.x, apy = p.y - a.y, apz = p.z - a.z;
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return apx * apx + apy * apy + apz * apz;
  const bpx = p.x - b.x, bpy = p.y - b.y, bpz = p.z - b.z;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return bpx * bpx + bpy * bpy + bpz * bpz;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    const dx = p.x - (a.x + v * abx), dy = p.y - (a.y + v * aby), dz = p.z - (a.z + v * abz);
    return dx * dx + dy * dy + dz * dz;
  }
  const cpx = p.x - c.x, cpy = p.y - c.y, cpz = p.z - c.z;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return cpx * cpx + cpy * cpy + cpz * cpz;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    const dx = p.x - (a.x + w * acx), dy = p.y - (a.y + w * acy), dz = p.z - (a.z + w * acz);
    return dx * dx + dy * dy + dz * dz;
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    const dx = p.x - (b.x + w * (c.x - b.x)), dy = p.y - (b.y + w * (c.y - b.y)), dz = p.z - (b.z + w * (c.z - b.z));
    return dx * dx + dy * dy + dz * dz;
  }
  const denom = 1 / (va + vb + vc);
  const v = vb * denom, w = vc * denom;
  const dx = p.x - (a.x + abx * v + acx * w), dy = p.y - (a.y + aby * v + acy * w), dz = p.z - (a.z + abz * v + acz * w);
  return dx * dx + dy * dy + dz * dz;
}

function minDistToMesh(p: THREE.Vector3, mesh: THREE.Object3D): number {
  const m = mesh as THREE.InstancedMesh;
  const geo = m.geometry;
  const pos = geo.getAttribute('position');
  const idx = geo.getIndex();
  const triCount = idx ? idx.count / 3 : pos.count / 3;
  const count = m.isInstancedMesh ? m.count : 1;
  const instMat = new THREE.Matrix4();
  const worldMat = new THREE.Matrix4();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const bbox = new THREE.Box3();
  if (!geo.boundingBox) geo.computeBoundingBox();

  let best = Infinity;
  for (let i = 0; i < count; i++) {
    if (m.isInstancedMesh) {
      m.getMatrixAt(i, instMat);
      worldMat.multiplyMatrices(m.matrixWorld, instMat);
    } else {
      worldMat.copy(m.matrixWorld);
    }
    bbox.copy(geo.boundingBox!).applyMatrix4(worldMat);
    if (bbox.distanceToPoint(p) > Math.sqrt(best)) continue;
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(worldMat);
      b.fromBufferAttribute(pos, i1).applyMatrix4(worldMat);
      c.fromBufferAttribute(pos, i2).applyMatrix4(worldMat);
      const d2 = pointToTriDistSq(p, a, b, c);
      if (d2 < best) best = d2;
    }
  }
  return Math.sqrt(best);
}

interface TriInfo {
  p: [THREE.Vector3, THREE.Vector3, THREE.Vector3];
  n: THREE.Vector3;
  box: THREE.Box3;
  src: string;
}

function extractTris(mesh: THREE.Object3D, tag: string): TriInfo[] {
  const m = mesh as THREE.InstancedMesh;
  const geo = m.geometry;
  const pos = geo.getAttribute('position');
  const idx = geo.getIndex();
  const triCount = idx ? idx.count / 3 : pos.count / 3;
  const count = m.isInstancedMesh ? m.count : 1;
  const instMat = new THREE.Matrix4();
  const worldMat = new THREE.Matrix4();
  const out: TriInfo[] = [];

  for (let i = 0; i < count; i++) {
    if (m.isInstancedMesh) {
      m.getMatrixAt(i, instMat);
      worldMat.multiplyMatrices(m.matrixWorld, instMat);
    } else {
      worldMat.copy(m.matrixWorld);
    }
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      const a = new THREE.Vector3().fromBufferAttribute(pos, i0).applyMatrix4(worldMat);
      const b = new THREE.Vector3().fromBufferAttribute(pos, i1).applyMatrix4(worldMat);
      const c = new THREE.Vector3().fromBufferAttribute(pos, i2).applyMatrix4(worldMat);
      const e1 = b.clone().sub(a);
      const e2 = c.clone().sub(a);
      const n = new THREE.Vector3().crossVectors(e1, e2);
      const len = n.length();
      if (len < 1e-10) continue;
      n.multiplyScalar(1 / len);
      const box = new THREE.Box3().expandByPoint(a).expandByPoint(b).expandByPoint(c);
      out.push({ p: [a, b, c], n, box, src: `${tag}#${i}` });
    }
  }
  return out;
}

function clipOverlapAreaMm2(a: TriInfo, b: TriInfo): number {
  let poly: THREE.Vector3[] = a.p.slice();
  for (let k = 0; k < 3; k++) {
    const o = b.p[k];
    const edge = b.p[(k + 1) % 3].clone().sub(o);
    const left = b.n.clone().cross(edge);
    const c = left.dot(o);
    const next: THREE.Vector3[] = [];
    for (let i = 0; i < poly.length; i++) {
      const x = poly[i];
      const y = poly[(i + 1) % poly.length];
      const u = x.dot(left) - c;
      const v = y.dot(left) - c;
      if (u >= 0) next.push(x);
      if ((u >= 0) !== (v >= 0)) next.push(x.clone().lerp(y, u / (u - v)));
    }
    poly = next;
    if (poly.length < 3) return 0;
  }
  let area = 0;
  for (let j = 2; j < poly.length; j++) {
    area += new THREE.Triangle(poly[0], poly[j - 1], poly[j]).getArea();
  }
  return area * 1e6;
}

function compileStandard(mat: THREE.MeshStandardMaterial) {
  const shader = {
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {},
  } as Parameters<THREE.MeshStandardMaterial['onBeforeCompile']>[0];
  mat.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  return shader;
}

function measureStats(root: THREE.Object3D): { calls: number; tris: number } {
  let calls = 0;
  let tris = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    calls++;
    const g = m.geometry;
    tris += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
  });
  return { calls, tris };
}

test('contract purity, no external textures/lights/shadows, FrontSide PBR', () => {
  const dir = path.join(ROOT, 'src', 'doorcraft');
  for (const file of fs.readdirSync(dir)) {
    const src = fs.readFileSync(path.join(dir, file), 'utf8');
    assert.equal(/\bnew\s+(THREE\.)?(PointLight|SpotLight|DirectionalLight|HemisphereLight|Scene|WebGLRenderTarget)\b/.test(src), false, `${file} must not create lights/scenes/RTT`);
    assert.equal(/TextureLoader|document\.createElement/.test(src), false, `${file} must stay Node-safe with zero external textures`);
    assert.equal(/DoubleSide/.test(src), false, `${file} must use FrontSide PBR (no DoubleSide hiding flipped winding)`);
  }
});

for (const quality of ['low', 'high'] as const) {
  test(`${quality} • integrated RoomSet (single door_craft): winding, lantern anchors, coplanars, rays & budgets`, () => {
    const theatre = createTheatre(quality);
    const scene = new THREE.Group();
    scene.add(theatre.root);
    const room = new RoomSet(scene, theatre.root, quality);

    try {
      const show = (v: View, working = false) => {
        theatre.apply(v);
        room.apply(v, undefined, undefined, undefined, 1, working);
        scene.updateMatrixWorld(true);
      };

      // 1. EXACTLY ONE door_craft instance mounted by RoomSet (zero duplicates!)
      const found: THREE.Object3D[] = [];
      scene.traverse((o) => {
        if (o.name === 'door_craft') found.push(o);
      });
      assert.equal(found.length, 1, `expected exactly 1 door_craft in RoomSet, found ${found.length}`);
      const dcRoot = found[0];

      // 2. Visibility parity with Passages
      show(EMPTY_VIEW);
      assert.equal(dcRoot.visible, true);
      assert.deepEqual(dcRoot.position.toArray(), [0, 0, 0]);
      assert.equal(dcRoot.userData.evidence, 'invented');

      const passagesRoot = scene.getObjectByName('ground_floor_passages')!;
      for (const v of [historyView(21), { ...EMPTY_VIEW, era: 'timber' as const }, { ...EMPTY_VIEW, era: 'dismantled' as const }, { ...EMPTY_VIEW, build: 0.5 }]) {
        show(v);
        assert.equal(dcRoot.visible, passagesRoot.visible, `visibility mismatch for era=${v.era} build=${v.build}`);
      }

      // 3. Budgets, flags, and FrontSide check
      show(EMPTY_VIEW);
      const st = measureStats(dcRoot);
      const maxCalls = quality === 'high' ? 6 : 3;
      const maxTris = quality === 'high' ? 16_000 : 5_500;
      assert.ok(st.calls <= maxCalls, `${quality} calls ${st.calls} > ${maxCalls}`);
      assert.ok(st.tris <= maxTris, `${quality} tris ${st.tris} > ${maxTris}`);
      dcRoot.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const m = o as THREE.Mesh;
          assert.equal(m.castShadow, false);
          assert.equal(m.receiveShadow, false);
          assert.equal(m.userData.evidence, 'invented');
          assert.equal((m.material as THREE.MeshStandardMaterial).side, THREE.FrontSide);
        }
      });

      // 4. Winding, normal sign, zero NaN & zero degenerate triangles across EVERY door_craft triangle
      let totalTrisChecked = 0;
      let flips = 0;
      let degens = 0;
      let nans = 0;
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      const na = new THREE.Vector3(), nb = new THREE.Vector3(), nc = new THREE.Vector3();
      const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), gn = new THREE.Vector3(), avgN = new THREE.Vector3();

      dcRoot.traverse((o) => {
        if (!(o as THREE.Mesh).isMesh) return;
        const g = (o as THREE.Mesh).geometry;
        const pos = g.getAttribute('position');
        const nrm = g.getAttribute('normal');
        const idx = g.getIndex();
        const tCount = idx ? idx.count / 3 : pos.count / 3;
        for (let t = 0; t < tCount; t++) {
          const i0 = idx ? idx.getX(t * 3) : t * 3;
          const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
          const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
          a.fromBufferAttribute(pos, i0);
          b.fromBufferAttribute(pos, i1);
          c.fromBufferAttribute(pos, i2);
          na.fromBufferAttribute(nrm, i0);
          nb.fromBufferAttribute(nrm, i1);
          nc.fromBufferAttribute(nrm, i2);
          if ([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, na.x, na.y, na.z, nb.x, nb.y, nb.z, nc.x, nc.y, nc.z].some((v) => !Number.isFinite(v))) {
            nans++;
            continue;
          }
          e1.subVectors(b, a);
          e2.subVectors(c, a);
          gn.crossVectors(e1, e2);
          const area = gn.length() * 0.5;
          totalTrisChecked++;
          if (area <= 1e-10) {
            degens++;
            continue;
          }
          avgN.copy(na).add(nb).add(nc);
          if (avgN.lengthSq() > 1e-12 && gn.dot(avgN) <= 0) flips++;
        }
      });
      assert.equal(nans, 0, `${quality} NaN vertices/normals: ${nans}`);
      assert.equal(degens, 0, `${quality} degenerate triangles: ${degens}`);
      assert.equal(flips, 0, `${quality} inverted winding triangles: ${flips}`);

      // 5. Dense clear-opening ray tests (debret 9-ray, 7x7 opening, reveal, stair tunnel, fanlight)
      let raysChecked = 0;
      for (const door of portals) {
        const dirVec = new THREE.Vector3(Math.sin(door.yaw), 0, Math.cos(door.yaw));
        const half = door.w * 0.5;
        const H = passageTop(door) - door.floor;
        const top = H - 0.38;
        const arch = H - top;

        for (const side of [-0.41, 0, 0.41]) {
          for (const h of [0.77, 1.32, 1.94]) {
            const pt = threshold(door, side, -0.61);
            const ray = new THREE.Raycaster(new THREE.Vector3(pt.x, door.floor + h, pt.z), dirVec, 0, 3.5);
            const hits = ray.intersectObject(scene, true).filter((hit) => {
              for (let n: THREE.Object3D | null = hit.object; n; n = n.parent) if (!n.visible) return false;
              return true;
            });
            assert.deepEqual(hits.map((x) => x.object.name), [], `${quality} ${door.id} debret ray blocked at u=${side} h=${h}`);
            raysChecked++;
          }
        }

        const theta = door.key === 'pit' ? 1.375 : 1.272;
        const leafLen = half - 0.032;
        const clearHalf = Math.min(half - 0.14, leafLen * (1 - Math.cos(theta)) + 0.032 - 0.155);
        const hFloor = Math.max(0.18, door.rise + 0.08);
        for (let iu = 0; iu < 7; iu++) {
          const u = -clearHalf + (clearHalf * 2 * iu) / 6;
          for (let ih = 0; ih < 7; ih++) {
            const h = hFloor + ((top - 0.12 - hFloor) * ih) / 6;
            const pt = threshold(door, u, -0.65);
            const ray = new THREE.Raycaster(new THREE.Vector3(pt.x, door.floor + h, pt.z), dirVec, 0, 4.25);
            assert.equal(ray.intersectObject(dcRoot, true).length, 0, `${quality} ${door.id} dense ray hit`);
            raysChecked++;
          }
        }

        for (const u of [-(half - 0.082), -(half - 0.16), half - 0.16, half - 0.082]) {
          for (const h of [0.25, 0.95, 1.85]) {
            const pt = threshold(door, u, -0.65);
            const ray = new THREE.Raycaster(new THREE.Vector3(pt.x, door.floor + h, pt.z), dirVec, 0, 0.77);
            assert.equal(ray.intersectObject(dcRoot, true).length, 0, `${quality} ${door.id} reveal ray hit`);
            raysChecked++;
          }
        }

        const hTunnelMin = Math.max(0.4, door.rise + 0.08);
        for (const u of [-(half - 0.14), 0, half - 0.14]) {
          for (const h of [hTunnelMin, 1.25, 1.9]) {
            const pt = threshold(door, u, 1.16);
            const ray = new THREE.Raycaster(new THREE.Vector3(pt.x, door.floor + h, pt.z), dirVec, 0, 2.40);
            assert.equal(ray.intersectObject(dcRoot, true).length, 0, `${quality} ${door.id} tunnel ray hit`);
            raysChecked++;
          }
        }

        for (let iu = -3; iu <= 3; iu++) {
          for (let ih = 1; ih <= 3; ih++) {
            const u = (iu / 4) * half;
            const h = top + (ih / 4) * arch;
            if ((u / half) ** 2 + ((h - top) / arch) ** 2 >= 0.78) continue;
            if (Math.abs(u) < 0.13 && h > H - 0.24) continue;
            const pt = threshold(door, u, -0.65);
            const ray = new THREE.Raycaster(new THREE.Vector3(pt.x, door.floor + h, pt.z), dirVec, 0, 1.5);
            assert.equal(ray.intersectObject(dcRoot, true).length, 0, `${quality} ${door.id} fanlight ray hit`);
            raysChecked++;
          }
        }
      }

      // 6. True physical support-chain check onto real Passages meshes (including vestibule/pit pilaster cross-arms!)
      const railMesh = passagesRoot.getObjectByName('open_door_leaves')!;
      const stoneMesh = passagesRoot.getObjectByName('staircase_landings')!;
      const bronzeMesh = dcRoot.getObjectByName('doorcraft_bronze')!;
      const buildCheck = buildDoorCraftGeometries(quality);
      let maxSupportMm = 0;
      let pilasterChecks = 0;
      for (const s of buildCheck.supports) {
        const pt = new THREE.Vector3(...s.point);
        const dMm = minDistToMesh(pt, s.target === 'rail' ? railMesh : stoneMesh) * 1000;
        if (dMm > maxSupportMm) maxSupportMm = dMm;
        assert.ok(dMm <= 1.0, `${quality} ${s.portalId} ${s.kind} gap ${dMm.toFixed(2)}mm > 1.0mm`);
        if (s.kind.startsWith('ext_lantern_pilaster_')) pilasterChecks++;
      }
      assert.equal(pilasterChecks, 10, `${quality} expected 10 exterior lantern pilaster anchors`);

      // Verify a ray along the bronze cross-arm actually hits doorcraft_bronze between pilaster & backplate
      for (const door of portals) {
        for (const side of [-1, 1] as const) {
          const stem = door.w * 0.5 * side;
          const midPt = threshold(door, stem + side * 0.25, -0.097);
          const dBronze = minDistToMesh(new THREE.Vector3(midPt.x, door.floor + 1.605, midPt.z), bronzeMesh) * 1000;
          assert.ok(dBronze <= 30.0, `${quality} ${door.id}/${side} missing mid cross-arm (${dBronze.toFixed(1)}mm)`);
          const dTop = minDistToMesh(new THREE.Vector3(midPt.x, door.floor + 1.948, midPt.z), bronzeMesh) * 1000;
          assert.ok(dTop <= 20.0, `${quality} ${door.id}/${side} missing top cross-arm (${dTop.toFixed(1)}mm)`);
        }
      }

      buildCheck.joinery.dispose();
      buildCheck.gilt.dispose();
      buildCheck.bronze.dispose();
      buildCheck.stucco?.dispose();

      // 7. Distinct-mesh coplanar / z-fighting overlap audit against open_door_leaves & staircase_landings
      const railTris = extractTris(railMesh, 'open_door_leaves');
      const stoneTris = extractTris(stoneMesh, 'staircase_landings');
      const dcTris: TriInfo[] = [];
      dcRoot.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) dcTris.push(...extractTris(o, o.name));
      });
      const targetTris = [...railTris, ...stoneTris];
      let maxClashMm2 = 0;
      let clashesOver25 = 0;
      for (const ta of dcTris) {
        for (const tb of targetTris) {
          if (!ta.box.intersectsBox(tb.box)) continue;
          if (ta.n.dot(tb.n) < 0.9995) continue;
          const c = ta.n.dot(ta.p[0]);
          const off = Math.max(...tb.p.map((pt) => Math.abs(pt.dot(ta.n) - c)));
          if (off > 0.0005) continue;
          const area = clipOverlapAreaMm2(ta, tb);
          if (area > maxClashMm2) maxClashMm2 = area;
          if (area > 25.0) clashesOver25++;
        }
      }
      assert.equal(clashesOver25, 0, `${quality} found ${clashesOver25} distinct-mesh coplanar clashes > 25 mm^2 (max ${maxClashMm2.toFixed(1)} mm^2)`);

      console.log(
        `[${quality}:RoomSet] dc=1 calls=${st.calls}/${maxCalls} tris=${st.tris}/${maxTris} ` +
          `checkedTris=${totalTrisChecked} flips=${flips} degens=${degens} nans=${nans} ` +
          `rays=${raysChecked} supports=${buildCheck.supports.length} maxGap=${maxSupportMm.toFixed(2)}mm ` +
          `coplanarMax=${maxClashMm2.toFixed(1)}mm2 clashes>25=${clashesOver25}`,
      );
    } finally {
      room.dispose();
      theatre.dispose();
    }
  });

  test(`${quality} • standalone createDoorCraft lifecycle, shader states, A->B->A & single-fire dispose`, () => {
    const dc = createDoorCraft(quality);
    const parent = new THREE.Group();
    parent.add(dc.root);

    const sampleMat = (dc.root.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
    const compiled = compileStandard(sampleMat);
    for (const token of ['uDoorNoise', 'uDoorState', 'uDoorDawn', 'aRelief', 'aWarm', '#include <clipping_planes_fragment>', '#include <fog_fragment>']) {
      assert.ok(compiled.vertexShader.includes(token) || compiled.fragmentShader.includes(token), `shader missing ${token}`);
    }
    const captureState = () => ({
      state: (compiled.uniforms.uDoorState.value as THREE.Vector4).toArray(),
      dawn: compiled.uniforms.uDoorDawn.value as number,
    });

    const vEvening: View = { ...EMPTY_VIEW, era: 'opera', soot: { stage: 0, hall: 0.05, roof: 0 } };
    const vWork: View = { ...EMPTY_VIEW, era: 'opera', soot: { stage: 0, hall: 0.02, roof: 0 } };
    const vSmoke: View = { ...EMPTY_VIEW, era: 'night', soot: { stage: 0.9, hall: 0.82, roof: 0.8 }, fall: { stage: 0.2, hall: 0.28, roof: 0, lamp: 1 } };
    const vRuin: View = { ...EMPTY_VIEW, era: 'ruin', soot: { stage: 1, hall: 0.95, roof: 1 }, fall: { stage: 1, hall: 1, roof: 1, lamp: 1 } };

    dc.apply(vEvening, false);
    const stEve = captureState();
    assert.ok(stEve.state[3] > 0.3);
    assert.equal(stEve.dawn, 0);

    dc.apply(vWork, true);
    assert.ok(captureState().state[2] < stEve.state[2]);

    dc.apply(vSmoke, false);
    assert.ok(captureState().state[0] > 0.8);

    dc.apply(vRuin, false);
    const stRuin = captureState();
    assert.equal(stRuin.state[3], 0, 'morning ruin MUST have zero self-illumination / warm bounce');
    assert.equal(stRuin.dawn, 1);

    dc.apply(vEvening, false);
    assert.deepEqual(captureState(), stEve, 'A->B->A determinism mismatch');

    // Second isolated instance must not leak state
    const dc2 = createDoorCraft(quality);
    dc2.apply(vRuin, false);
    assert.deepEqual(captureState(), stEve, 'second instance leaked into first');
    dc2.dispose();

    // Single-fire dispose() of geometries, materials, and procedural DataTexture
    const geoCount = dc.root.children.length;
    const seenMats = new Set<THREE.Material>();
    const seenTex = new Set<THREE.Texture>();
    let gDis = 0, mDis = 0, tDis = 0;
    for (const ch of dc.root.children) {
      const m = ch as THREE.Mesh;
      m.geometry.addEventListener('dispose', () => gDis++);
      const mat = m.material as THREE.MeshStandardMaterial;
      if (!seenMats.has(mat)) {
        seenMats.add(mat);
        mat.addEventListener('dispose', () => mDis++);
        const tex = compileStandard(mat).uniforms.uDoorNoise.value as THREE.Texture;
        if (!seenTex.has(tex)) {
          seenTex.add(tex);
          tex.addEventListener('dispose', () => tDis++);
        }
      }
    }
    dc.root.removeFromParent();
    assert.equal(parent.children.length, 0);
    dc.dispose();
    dc.dispose();
    assert.equal(gDis, geoCount);
    assert.equal(mDis, seenMats.size);
    assert.equal(tDis, 1);

    // Clean re-creation & re-attachment
    const dc3 = createDoorCraft(quality);
    parent.add(dc3.root);
    dc3.apply(vEvening, false);
    assert.equal(parent.children.length, 1);
    dc3.root.removeFromParent();
    dc3.dispose();
    console.log(`[${quality}:Standalone] dispose=(g:${gDis},m:${mDis},t:${tDis}) reattach=OK`);
  });
}
