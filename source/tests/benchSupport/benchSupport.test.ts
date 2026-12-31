/** Comprehensive Node acceptance tests for A37 (`src/benchSupport`).
 *  Verifies pure offset formula, 101 uniform states, 0->1->0->0.7->0.2->1 determinism,
 *  floor contact tolerance (<= 2 mm), 3+ support points & COM stability margin per body,
 *  topology & crossings, world-space trace/vise alignment (< 1 mm), horizontal footprint,
 *  walkability, real 3D Raycaster sightlines, buffer stability, zero extra draws/meshes/textures,
 *  triangle budgets, bench_craft isolation, re-install, A/B toggle, missing object, and dispose. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as T from 'three';
import { EMPTY_VIEW, LAST_TICK, NIGHT, type Quality, type View } from '../../src/contracts';
import { createBackstage, BENCH_ANCHOR } from '../../src/backstage';
import { stageFloorY } from '../../src/backstage/geom';
import { createTheatre } from '../../src/theatre';
import { WorkingStage, wingView } from '../../src/director/workingStage';
import { canStand, eyeY } from '../../src/director/walkFloor';
import { simulate } from '../../src/sim';
import { viewFor } from '../../src/app/experiment';
import { positionTrace, traces } from '../../src/afterTrace';
import {
  benchFloorLinearCoeffs,
  benchNetY,
  benchOffset,
  benchOriginalLift,
  benchRotation,
  createBenchSupport,
} from '../../src/benchSupport';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../..');

const BASE_OPERA: View = {
  ...EMPTY_VIEW,
  era: 'opera',
  build: 1,
  age: 0.9,
  time: 0,
  soot: { stage: 0, hall: 0, roof: 0 },
  fall: { stage: 0, hall: 0, roof: 0, lamp: 0 },
};

function fallView(f: number): View {
  return { ...BASE_OPERA, fall: { stage: f, hall: 0, roof: 0, lamp: 0 } };
}

function getPartRanges(q: Quality): Array<{ name: string; start: number; count: number; body: string }> {
  const high = q === 'high';
  const out: Array<{ name: string; start: number; count: number; body: string }> = [
    { name: 'topSlab', start: 0, count: 36, body: 'bench' },
    { name: 'frontApron', start: 36, count: 36, body: 'bench' },
    { name: 'rearApron', start: 72, count: 36, body: 'bench' },
    { name: 'stretcher_L', start: 108, count: 36, body: 'bench' },
    { name: 'shelf', start: 144, count: 36, body: 'bench' },
    { name: 'offcut1', start: 180, count: 36, body: 'bench' },
    { name: 'offcut2', start: 216, count: 36, body: 'bench' },
    { name: 'viseJaw', start: 252, count: 36, body: 'bench' },
    { name: 'viseScrew', start: 288, count: 120, body: 'bench' },
    { name: 'viseHandle', start: 408, count: 96, body: 'bench' },
    { name: 'dogPeg', start: 504, count: 36, body: 'bench' },
    { name: 'shBeam', start: 540, count: 36, body: 'sawhorse' },
    { name: 'sh_00', start: 576, count: 36, body: 'sawhorse' },
    { name: 'sh_01', start: 612, count: 36, body: 'sawhorse' },
    { name: 'sh_10', start: 648, count: 36, body: 'sawhorse' },
    { name: 'sh_11', start: 684, count: 36, body: 'sawhorse' },
    { name: 'leg_LL', start: 720, count: 36, body: 'bench' },
    { name: 'leg_LF', start: 756, count: 36, body: 'bench' },
    { name: 'leg_RF_upper', start: 792, count: 36, body: 'bench' },
    { name: 'leg_RF_lower_band', start: 828, count: 36, body: 'bench' },
    { name: 'leg_RF_foot', start: 864, count: 48, body: 'bench' },
    { name: 'spall_RF', start: 912, count: 24, body: 'spall_RF' },
    { name: 'leg_RL_upper', start: 936, count: 36, body: 'bench' },
  ];
  if (high) {
    out.push(
      { name: 'leg_RL_lower_band', start: 972, count: 36, body: 'bench' },
      { name: 'leg_RL_foot', start: 1008, count: 48, body: 'bench' },
      { name: 'spall_RL', start: 1056, count: 24, body: 'spall_RL' },
      { name: 'stretcher_R', start: 1080, count: 36, body: 'bench' },
    );
  } else {
    out.push(
      { name: 'leg_RL_lower', start: 972, count: 36, body: 'bench' },
      { name: 'stretcher_R', start: 1008, count: 36, body: 'bench' },
    );
  }
  return out;
}

interface PtXZ {
  x: number;
  z: number;
}

const crossXZ = (a: PtXZ, b: PtXZ, c: PtXZ): number =>
  (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);

function convexHullXZ(points: PtXZ[]): PtXZ[] {
  const uniq = new Map<string, PtXZ>();
  for (const p of points) {
    const k = `${Math.round(p.x * 1e6)},${Math.round(p.z * 1e6)}`;
    if (!uniq.has(k)) uniq.set(k, p);
  }
  const ps = [...uniq.values()].sort((a, b) => a.x - b.x || a.z - b.z);
  if (ps.length <= 2) return ps;
  const lower: PtXZ[] = [];
  for (const p of ps) {
    while (lower.length >= 2 && crossXZ(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-12) lower.pop();
    lower.push(p);
  }
  const upper: PtXZ[] = [];
  for (let i = ps.length - 1; i >= 0; i--) {
    const p = ps[i];
    while (upper.length >= 2 && crossXZ(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-12) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

function hullMarginAndArea(hull: PtXZ[], com: PtXZ): { margin: number; area: number } {
  if (hull.length < 3) return { margin: -Infinity, area: 0 };
  let area2 = 0;
  let margin = Infinity;
  // Determine orientation sign (convexHullXZ gives CCW in (x,z) with crossXZ > 0)
  for (let i = 1; i < hull.length - 1; i++) {
    area2 += crossXZ(hull[0], hull[i], hull[i + 1]);
  }
  const sign = area2 >= 0 ? 1 : -1;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i];
    const b = hull[(i + 1) % hull.length];
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    if (L < 1e-10) continue;
    const d = (crossXZ(a, b, com) * sign) / L;
    if (d < margin) margin = d;
  }
  return { margin, area: Math.abs(area2) * 0.5 };
}

function volumeAndCOM(
  pos: T.BufferAttribute,
  matrixWorld: T.Matrix4,
  start: number,
  count: number,
): { vol: number; sumX: number; sumY: number; sumZ: number } {
  const a = new T.Vector3();
  const b = new T.Vector3();
  const c = new T.Vector3();
  const cr = new T.Vector3();
  let vol = 0;
  let sumX = 0, sumY = 0, sumZ = 0;
  for (let i = start; i < start + count; i += 3) {
    a.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(matrixWorld);
    b.set(pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1)).applyMatrix4(matrixWorld);
    c.set(pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2)).applyMatrix4(matrixWorld);
    const dv = cr.crossVectors(b, c).dot(a) / 6;
    vol += dv;
    sumX += (a.x + b.x + c.x) * dv * 0.25;
    sumY += (a.y + b.y + c.y) * dv * 0.25;
    sumZ += (a.z + b.z + c.z) * dv * 0.25;
  }
  return { vol, sumX, sumY, sumZ };
}

interface TriFace {
  a: T.Vector3;
  b: T.Vector3;
  c: T.Vector3;
  n: T.Vector3;
  box: T.Box3;
}

function extractPartFaces(pos: T.BufferAttribute, mat: T.Matrix4, start: number, count: number): { faces: TriFace[]; box: T.Box3 } {
  const faces: TriFace[] = [];
  const box = new T.Box3();
  for (let i = start; i < start + count; i += 3) {
    const a = new T.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mat);
    const b = new T.Vector3(pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1)).applyMatrix4(mat);
    const c = new T.Vector3(pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2)).applyMatrix4(mat);
    const n = new T.Vector3().subVectors(b, a).cross(new T.Vector3().subVectors(c, a)).normalize();
    const fb = new T.Box3().setFromPoints([a, b, c]);
    box.union(fb);
    faces.push({ a, b, c, n, box: fb });
  }
  return { faces, box };
}

function partsCross(
  A: { faces: TriFace[]; box: T.Box3 },
  B: { faces: TriFace[]; box: T.Box3 },
): boolean {
  if (!A.box.intersectsBox(B.box)) return false;
  const ray = new T.Ray();
  const hit = new T.Vector3();
  const tmp = new T.Vector3();
  const bary = new T.Vector3();

  const pierce = (e: TriFace, t: TriFace): boolean => {
    const ev = [e.a, e.b, e.c];
    for (let k = 0; k < 3; k++) {
      const p0 = ev[k];
      const p1 = ev[(k + 1) % 3];
      const d0 = t.n.dot(tmp.subVectors(p0, t.a));
      const d1 = t.n.dot(tmp.subVectors(p1, t.a));
      if (d0 * d1 >= 0 || Math.min(Math.abs(d0), Math.abs(d1)) < 1e-6) continue;
      ray.set(p0, tmp.subVectors(p1, p0).normalize());
      if (!ray.intersectTriangle(t.a, t.b, t.c, false, hit)) continue;
      if (!T.Triangle.getBarycoord(hit, t.a, t.b, t.c, bary)) continue;
      if (Math.min(bary.x, bary.y, bary.z) <= 1e-6) continue;
      return true;
    }
    return false;
  };

  for (const f of A.faces) {
    for (const g of B.faces) {
      if (!f.box.intersectsBox(g.box)) continue;
      if (pierce(f, g) || pierce(g, f)) return true;
    }
  }
  return false;
}

function checkClosedManifoldPart(pos: T.BufferAttribute, start: number, count: number, label: string): void {
  const wMap = new Map<string, number>();
  const pts: T.Vector3[] = [];
  const getId = (vi: number): number => {
    const x = pos.getX(vi), y = pos.getY(vi), z = pos.getZ(vi);
    const k = `${Math.round(x * 1e6)},${Math.round(y * 1e6)},${Math.round(z * 1e6)}`;
    let id = wMap.get(k);
    if (id === undefined) {
      id = pts.length;
      wMap.set(k, id);
      pts.push(new T.Vector3(x, y, z));
    }
    return id;
  };

  const edgeMap = new Map<string, { n: number; turn: number }>();
  let vol = 0;
  const cr = new T.Vector3();
  for (let i = start; i < start + count; i += 3) {
    const ia = getId(i), ib = getId(i + 1), ic = getId(i + 2);
    const a = pts[ia], b = pts[ib], c = pts[ic];
    const area = cr.subVectors(b, a).cross(new T.Vector3().subVectors(c, a)).length() * 0.5;
    assert.ok(area > 1e-7, `${label}: degenerate triangle area=${area}`);
    vol += new T.Vector3().crossVectors(b, c).dot(a) / 6;
    const ids = [ia, ib, ic];
    for (let k = 0; k < 3; k++) {
      const u = ids[k], v = ids[(k + 1) % 3];
      const ek = u < v ? `${u}/${v}` : `${v}/${u}`;
      const e = edgeMap.get(ek) ?? { n: 0, turn: 0 };
      e.n += 1;
      e.turn += u < v ? 1 : -1;
      edgeMap.set(ek, e);
    }
  }
  assert.ok(vol > 0, `${label}: non-positive volume=${vol}`);
  for (const [ek, e] of edgeMap) {
    assert.equal(e.n, 2, `${label}: open/non-manifold edge ${ek} count=${e.n}`);
    assert.equal(e.turn, 0, `${label}: inconsistent winding edge ${ek} turn=${e.turn}`);
  }
}

function snapshotMesh(mesh: T.Mesh): string {
  const g = mesh.geometry;
  const p = (g.getAttribute('position') as T.BufferAttribute).array as Float32Array;
  const n = (g.getAttribute('normal') as T.BufferAttribute).array as Float32Array;
  let sum = 0;
  for (let i = 0; i < p.length; i++) sum += p[i] * (i + 1) * 1e-3 + n[i] * 1e-2;
  return `${p.length}|${sum.toFixed(9)}|${mesh.position.toArray().join(',')}|${mesh.rotation.toArray().join(',')}`;
}

test('A37: offset.ts has zero Three.js imports and matches Three.js Euler XYZ to < 1e-12', () => {
  const src = readFileSync(resolve(ROOT, 'src/benchSupport/offset.ts'), 'utf8');
  assert.doesNotMatch(src, /from\s+['"]three['"]/, 'offset.ts must not import three');
  assert.equal(benchOffset(0), 0);
  assert.equal(benchOffset(1e-5), 0);
  assert.equal(benchOffset(Number.NaN), 0);
  assert.equal(benchNetY(0), 0);

  const m = new T.Matrix4();
  const e = new T.Euler();
  const v = new T.Vector3();
  const pts = [
    new T.Vector3(-0.82, -0.002, 0.25),
    new T.Vector3(0.82, 0.782, -0.25),
    new T.Vector3(0.58, 0.86, 0.35),
  ];

  for (let i = 0; i <= 100; i++) {
    const f = i / 100;
    const [rx, ry, rz] = benchRotation(f);
    e.set(rx, ry, rz, 'XYZ');
    m.makeRotationFromEuler(e);
    const phi = benchFloorLinearCoeffs(f);
    const netY = benchNetY(f);
    const anchorY = stageFloorY(BENCH_ANCHOR.z);

    for (const p of pts) {
      v.copy(p).applyMatrix4(m);
      const exactGap = anchorY + netY + v.y - stageFloorY(BENCH_ANCHOR.z + v.z);
      const linGap = netY + phi.phi0 * p.x + phi.phi1 * p.y + phi.phi2 * p.z;
      assert.ok(Math.abs(exactGap - linGap) < 1e-12, `f=${f}: linear formula mismatch ${exactGap} vs ${linGap}`);
    }
    assert.ok(Math.abs(benchOffset(f) - (netY - benchOriginalLift(f))) < 1e-12);
  }
  assert.ok(benchOffset(1) < -0.275 && benchOffset(1) > -0.277, `unexpected benchOffset(1)=${benchOffset(1)}`);
  assert.ok(benchNetY(1) < -0.079 && benchNetY(1) > -0.081, `unexpected benchNetY(1)=${benchNetY(1)}`);
});

test('A37: 101 states floor contact, support area, COM margin, trace/vise coords, footprint & budgets', () => {
  for (const q of ['low', 'high'] as const) {
    const bk = createBackstage(q);
    const benchGroup = bk.root.getObjectByName('backstage_bench')!;
    const benchBody = benchGroup.getObjectByName('bench_body') as T.Mesh;
    const benchCraft = benchGroup.getObjectByName('bench_craft') as T.Mesh;
    const origGeo = benchBody.geometry;
    const origMat = benchBody.material;
    const origMatVer = (origMat as T.Material).version;
    const origTris = origGeo.getAttribute('position').count / 3;
    const origCraftSnap = snapshotMesh(benchCraft);
    const origCraftVis = benchCraft.visible;
    const origMeshCount = (() => {
      let c = 0;
      bk.root.traverse((o) => { if (o instanceof T.Mesh) c++; });
      return c;
    })();
    const origTexCount = (() => {
      const s = new Set<object>();
      bk.root.traverse((o) => {
        if (o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial && o.material.map) s.add(o.material.map);
      });
      return s.size;
    })();

    const support = createBenchSupport(bk.root, q);
    const supportGeo = benchBody.geometry;
    const posAttr = supportGeo.getAttribute('position') as T.BufferAttribute;
    const nrmAttr = supportGeo.getAttribute('normal') as T.BufferAttribute;
    const posRef = posAttr.array;
    const nrmRef = nrmAttr.array;
    const uvRef = (supportGeo.getAttribute('uv') as T.BufferAttribute).array;
    const colRef = (supportGeo.getAttribute('color') as T.BufferAttribute).array;

    const newTris = posAttr.count / 3;
    const triDelta = newTris - origTris;
    const triLimit = q === 'high' ? 400 : 220;
    assert.ok(triDelta <= triLimit, `${q}: triDelta ${triDelta} > ${triLimit}`);
    assert.equal(benchBody.material, origMat, `${q}: material reference changed`);
    assert.equal((origMat as T.Material).version, origMatVer, `${q}: material version mutated`);

    // 0 extra meshes / draw calls / textures
    let newMeshCount = 0;
    const newTex = new Set<object>();
    bk.root.traverse((o) => {
      if (o instanceof T.Mesh) {
        newMeshCount++;
        if (o.material instanceof T.MeshStandardMaterial && o.material.map) newTex.add(o.material.map);
      }
    });
    assert.equal(newMeshCount, origMeshCount);
    assert.equal(newTex.size, origTexCount);

    const parts = getPartRanges(q);
    const byName = new Map(parts.map((p) => [p.name, p]));
    const legNames = ['leg_LL', 'leg_LF', 'leg_RL_foot', 'leg_RF_foot', 'sh_00', 'sh_01', 'sh_10', 'sh_11'];
    if (q === 'low') legNames[2] = 'leg_RL_lower';
    const footNamesToCheck = q === 'high'
      ? [...legNames, 'spall_RF', 'spall_RL']
      : [...legNames, 'spall_RF'];

    const v = new T.Vector3();
    let maxFootGapMM = 0;
    let minVertexGapMM = Infinity;
    let maxTraceErrMM = 0;
    let maxViseErrMM = 0;
    let minMarginBenchMM = Infinity;
    let minMarginBenchCraftMM = Infinity;
    let minMarginSHMM = Infinity;
    let minMarginSpallMM = Infinity;
    let minSlabShGapMM = Infinity;
    let maxShDriftMM = 0;
    let restShVerts: Float64Array | null = null;
    let restBenchXZBounds: [number, number, number, number] | null = null;

    for (let step = 0; step <= 100; step++) {
      const f = step / 100;

      // Capture baseline world coords BEFORE support.update(f)
      support.apply(false);
      bk.apply(fallView(f), 0);
      bk.root.updateMatrixWorld(true);
      const origTrace = new T.Vector3(0.58, 0.86, 0.35).applyMatrix4(benchGroup.matrixWorld);
      const origVise = new T.Vector3(-0.70, 0.865, 0.442).applyMatrix4(benchGroup.matrixWorld);
      const origTopMax = new T.Box3();
      const origPos = origGeo.getAttribute('position') as T.BufferAttribute;
      for (let i = 0; i < 36; i++) {
        origTopMax.expandByPoint(v.set(origPos.getX(i), origPos.getY(i), origPos.getZ(i)).applyMatrix4(benchGroup.matrixWorld));
      }

      // Now enable A37
      support.apply(true);
      bk.apply(fallView(f), 0);
      support.update(f);
      bk.root.updateMatrixWorld(true);

      // Buffer stability (no reallocations per frame)
      assert.equal(benchBody.geometry, supportGeo);
      assert.equal(posAttr.array, posRef);
      assert.equal(nrmAttr.array, nrmRef);
      assert.equal((supportGeo.getAttribute('uv') as T.BufferAttribute).array, uvRef);
      assert.equal((supportGeo.getAttribute('color') as T.BufferAttribute).array, colRef);

      // Zero bench_craft interference (note bench.apply shifts benchCraft, so check its geometry/vis)
      assert.equal(benchCraft.visible, origCraftVis);
      if (f === 0) assert.equal(snapshotMesh(benchCraft), origCraftSnap);

      // Check finite positions & unit normals
      for (let i = 0; i < posAttr.count; i++) {
        assert.ok(Number.isFinite(posAttr.getX(i) + posAttr.getY(i) + posAttr.getZ(i)));
        const nLen = Math.hypot(nrmAttr.getX(i), nrmAttr.getY(i), nrmAttr.getZ(i));
        assert.ok(Math.abs(nLen - 1) < 1e-3, `${q} f=${f}: non-unit normal ${nLen}`);
      }

      // World trace & vise alignment vs original + (0, benchOffset(f), 0)
      const dy = benchOffset(f);
      const curTrace = new T.Vector3(0.58, 0.86, 0.35).applyMatrix4(benchGroup.matrixWorld);
      const curVise = new T.Vector3(-0.70, 0.865, 0.442).applyMatrix4(benchGroup.matrixWorld);
      const tErr = curTrace.distanceTo(origTrace.clone().add(new T.Vector3(0, dy, 0))) * 1000;
      const vErr = curVise.distanceTo(origVise.clone().add(new T.Vector3(0, dy, 0))) * 1000;
      if (tErr > maxTraceErrMM) maxTraceErrMM = tErr;
      if (vErr > maxViseErrMM) maxViseErrMM = vErr;
      assert.ok(tErr < 1.0, `${q} f=${f}: trace error ${tErr}mm`);
      assert.ok(vErr < 1.0, `${q} f=${f}: vise error ${vErr}mm`);

      // Check no vertex below stageFloorY(z) - 2 mm
      for (let i = 0; i < posAttr.count; i++) {
        v.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(benchBody.matrixWorld);
        const gapMM = (v.y - stageFloorY(v.z)) * 1000;
        if (gapMM < minVertexGapMM) minVertexGapMM = gapMM;
        assert.ok(gapMM >= -2.0, `${q} f=${f}: vertex penetration ${gapMM.toFixed(3)}mm`);
      }

      // Foot gaps & contact polygons per body
      const benchContacts: PtXZ[] = [];
      const shContacts: PtXZ[] = [];
      const spallContacts = new Map<string, PtXZ[]>();

      for (const name of footNamesToCheck) {
        const part = byName.get(name)!;
        let minGap = Infinity;
        for (let i = part.start; i < part.start + part.count; i++) {
          v.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(benchBody.matrixWorld);
          const gMM = (v.y - stageFloorY(v.z)) * 1000;
          if (gMM < minGap) minGap = gMM;
          if (Math.abs(gMM) <= 0.5) {
            const pt = { x: v.x, z: v.z };
            if (part.body === 'bench') benchContacts.push(pt);
            else if (part.body === 'sawhorse') shContacts.push(pt);
            else {
              const arr = spallContacts.get(part.body) ?? [];
              arr.push(pt);
              spallContacts.set(part.body, arr);
            }
          }
        }
        assert.ok(Math.abs(minGap) <= 2.0, `${q} f=${f} ${name}: foot gap ${minGap.toFixed(3)}mm`);
        if (Math.abs(minGap) > maxFootGapMM) maxFootGapMM = Math.abs(minGap);
      }

      // Volume-weighted COM per body
      let bVol = 0, bX = 0, bY = 0, bZ = 0;
      let sVol = 0, sX = 0, sY = 0, sZ = 0;
      const spallCom = new Map<string, { vol: number; x: number; z: number }>();
      for (const p of parts) {
        const vc = volumeAndCOM(posAttr, benchBody.matrixWorld, p.start, p.count);
        if (p.body === 'bench') {
          bVol += vc.vol; bX += vc.sumX; bY += vc.sumY; bZ += vc.sumZ;
        } else if (p.body === 'sawhorse') {
          sVol += vc.vol; sX += vc.sumX; sY += vc.sumY; sZ += vc.sumZ;
        } else {
          spallCom.set(p.body, { vol: vc.vol, x: vc.sumX / vc.vol, z: vc.sumZ / vc.vol });
        }
      }

      // Also include bench_craft in combined COM check
      const craftPos = benchCraft.geometry.getAttribute('position') as T.BufferAttribute;
      const craftVC = volumeAndCOM(craftPos, benchCraft.matrixWorld, 0, craftPos.count);

      const benchHull = convexHullXZ(benchContacts);
      assert.ok(benchHull.length >= 4, `${q} f=${f}: bench support hull < 4`);
      const bStat = hullMarginAndArea(benchHull, { x: bX / bVol, z: bZ / bVol });
      assert.ok(bStat.area > 0.03 && bStat.margin > 0, `${q} f=${f}: bench unstable margin=${bStat.margin}`);
      if (bStat.margin * 1000 < minMarginBenchMM) minMarginBenchMM = bStat.margin * 1000;

      const bcStat = hullMarginAndArea(benchHull, {
        x: (bX + craftVC.sumX) / (bVol + craftVC.vol),
        z: (bZ + craftVC.sumZ) / (bVol + craftVC.vol),
      });
      assert.ok(bcStat.margin > 0, `${q} f=${f}: bench+craft unstable margin=${bcStat.margin}`);
      if (bcStat.margin * 1000 < minMarginBenchCraftMM) minMarginBenchCraftMM = bcStat.margin * 1000;

      const shHull = convexHullXZ(shContacts);
      assert.ok(shHull.length >= 4, `${q} f=${f}: sawhorse support hull < 4`);
      const sStat = hullMarginAndArea(shHull, { x: sX / sVol, z: sZ / sVol });
      assert.ok(sStat.area > 0.01 && sStat.margin > 0, `${q} f=${f}: sawhorse unstable margin=${sStat.margin}`);
      if (sStat.margin * 1000 < minMarginSHMM) minMarginSHMM = sStat.margin * 1000;

      for (const [sName, sc] of spallCom) {
        const hull = convexHullXZ(spallContacts.get(sName) ?? []);
        assert.ok(hull.length >= 3, `${q} f=${f}: ${sName} hull < 3`);
        const st = hullMarginAndArea(hull, { x: sc.x, z: sc.z });
        assert.ok(st.area > 1e-5 && st.margin > 0, `${q} f=${f}: ${sName} unstable margin=${st.margin}`);
        if (st.margin * 1000 < minMarginSpallMM) minMarginSpallMM = st.margin * 1000;
      }

      // Saw-horse world stability (0 mm drift across all f)
      const shStart = 540;
      const shEnd = 720;
      if (step === 0) {
        restShVerts = new Float64Array((shEnd - shStart) * 3);
        for (let i = shStart; i < shEnd; i++) {
          v.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(benchBody.matrixWorld);
          restShVerts[(i - shStart) * 3] = v.x;
          restShVerts[(i - shStart) * 3 + 1] = v.y;
          restShVerts[(i - shStart) * 3 + 2] = v.z;
        }
        // Rest bench XZ footprint check
        const bb = new T.Box3().setFromObject(benchBody);
        restBenchXZBounds = [bb.min.x, bb.max.x, bb.min.z, bb.max.z];
      } else {
        for (let i = shStart; i < shEnd; i++) {
          v.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(benchBody.matrixWorld);
          const idx = (i - shStart) * 3;
          const d = Math.hypot(v.x - restShVerts![idx], v.y - restShVerts![idx + 1], v.z - restShVerts![idx + 2]) * 1000;
          if (d > maxShDriftMM) maxShDriftMM = d;
          assert.ok(d < 0.01, `${q} f=${f}: sawhorse drifted ${d}mm`);
        }
      }

      // Check topSlab clearance above shBeam (in rest/saw-horse frame = M0^-1 * M_f)
      const topPart = byName.get('topSlab')!;
      const shBeamPart = byName.get('shBeam')!;
      let shBeamMaxY = -Infinity;
      let shBeamMinX = Infinity;
      for (let i = shBeamPart.start; i < shBeamPart.start + shBeamPart.count; i++) {
        v.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(benchBody.matrixWorld);
        if (v.y > shBeamMaxY) shBeamMaxY = v.y;
        if (v.x < shBeamMinX) shBeamMinX = v.x;
      }
      let topOverhangMinY = Infinity;
      for (let i = topPart.start; i < topPart.start + topPart.count; i++) {
        v.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(benchBody.matrixWorld);
        if (v.x > shBeamMinX - 0.02 && v.y < topOverhangMinY) topOverhangMinY = v.y;
      }
      if (Number.isFinite(topOverhangMinY)) {
        const clearanceMM = (topOverhangMinY - shBeamMaxY) * 1000;
        if (clearanceMM < minSlabShGapMM) minSlabShGapMM = clearanceMM;
      }

      // Check horizontal footprint & walkFloor clearance at key states
      if (step === 0 || step === 50 || step === 100) {
        const bb = new T.Box3().setFromObject(benchBody);
        assert.ok(Math.abs(bb.min.x - restBenchXZBounds![0]) < 0.06);
        assert.ok(Math.abs(bb.max.x - restBenchXZBounds![1]) < 0.06);
        assert.ok(Math.abs(bb.min.z - restBenchXZBounds![2]) < 0.06);
        assert.ok(Math.abs(bb.max.z - restBenchXZBounds![3]) < 0.06);
        assert.ok(canStand('backstage', -3.10, -15.92));
      }

      // Check manifold topology & zero crossings at key states
      if (step === 0 || step === 25 || step === 50 || step === 70 || step === 100) {
        for (const p of parts) {
          checkClosedManifoldPart(posAttr, p.start, p.count, `${q}:f=${f}:${p.name}`);
        }
        const ext = new Map(parts.map((p) => [p.name, extractPartFaces(posAttr, benchBody.matrixWorld, p.start, p.count)]));
        // Crossings: bench vs sawhorse
        const benchParts = parts.filter((p) => p.body === 'bench');
        const shParts = parts.filter((p) => p.body === 'sawhorse');
        for (const bp of benchParts) {
          for (const sp of shParts) {
            assert.equal(partsCross(ext.get(bp.name)!, ext.get(sp.name)!), false, `${q} f=${f}: ${bp.name} crosses ${sp.name}`);
          }
        }
        // Crossings: upper vs lower broken legs
        assert.equal(partsCross(ext.get('leg_RF_upper')!, ext.get('leg_RF_lower_band')!), false, `${q} f=${f}: RF upper crosses lower`);
        assert.equal(partsCross(ext.get('leg_RF_upper')!, ext.get('leg_RF_foot')!), false, `${q} f=${f}: RF upper crosses foot`);
        assert.equal(partsCross(ext.get('leg_RF_foot')!, ext.get('spall_RF')!), false, `${q} f=${f}: RF foot crosses spall`);
        assert.equal(partsCross(ext.get('leg_RF_lower_band')!, ext.get('spall_RF')!), false, `${q} f=${f}: RF band crosses spall`);
        if (q === 'high') {
          assert.equal(partsCross(ext.get('leg_RL_upper')!, ext.get('leg_RL_lower_band')!), false, `${q} f=${f}: RL upper crosses lower`);
          assert.equal(partsCross(ext.get('leg_RL_foot')!, ext.get('spall_RL')!), false, `${q} f=${f}: RL foot crosses spall`);
          assert.equal(partsCross(ext.get('leg_RL_lower_band')!, ext.get('spall_RL')!), false, `${q} f=${f}: RL band crosses spall`);
        } else {
          assert.equal(partsCross(ext.get('leg_RL_upper')!, ext.get('leg_RL_lower')!), false, `${q} f=${f}: RL upper crosses lower`);
        }
      }
    }

    assert.ok(maxFootGapMM <= 2.0, `${q}: maxFootGapMM=${maxFootGapMM}`);
    assert.ok(maxTraceErrMM < 1.0, `${q}: maxTraceErrMM=${maxTraceErrMM}`);
    assert.ok(maxViseErrMM < 1.0, `${q}: maxViseErrMM=${maxViseErrMM}`);
    assert.ok(maxShDriftMM < 0.01, `${q}: maxShDriftMM=${maxShDriftMM}`);
    assert.ok(minMarginBenchMM > 0 && minMarginBenchCraftMM > 0 && minMarginSHMM > 0 && minMarginSpallMM > 0);
    assert.ok(minVertexGapMM >= -2.0);
    console.log(
      `# A37_${q.toUpperCase()}: tris=${origTris}->${newTris}(+${triDelta}) maxFootGap=${maxFootGapMM.toFixed(4)}mm ` +
      `minVtxGap=${minVertexGapMM.toFixed(4)}mm traceErr=${maxTraceErrMM.toExponential(2)}mm ` +
      `marginBench=${minMarginBenchMM.toFixed(1)}mm marginBenchCraft=${minMarginBenchCraftMM.toFixed(1)}mm ` +
      `marginSH=${minMarginSHMM.toFixed(1)}mm marginSpall=${minMarginSpallMM.toFixed(2)}mm ` +
      `slabShClear=${minSlabShGapMM.toFixed(1)}mm`,
    );

    support.dispose();
    bk.dispose();
  }
});

test('A37: rewind determinism (0->1->0->0.7->0.2->1), idempotent update, A/B, reinstall, missing object & dispose', () => {
  // Missing object safe no-op
  const empty = new T.Group();
  const noop = createBenchSupport(empty, 'high');
  assert.doesNotThrow(() => {
    noop.update(0.5);
    noop.apply(false);
    noop.apply(true);
    noop.dispose();
  });

  for (const q of ['low', 'high'] as const) {
    const bk = createBackstage(q);
    const benchGroup = bk.root.getObjectByName('backstage_bench')!;
    const benchBody = benchGroup.getObjectByName('bench_body') as T.Mesh;
    const origGeo = benchBody.geometry;

    const support = createBenchSupport(bk.root, q);
    const seq = [0, 1, 0, 0.7, 0.2, 1];
    const snaps = new Map<number, string>();

    for (const f of seq) {
      bk.apply(fallView(f), 0);
      support.update(f);
      // Double-call idempotency (must not double-apply benchOffset)
      const y1 = benchGroup.position.y;
      support.update(f);
      assert.equal(benchGroup.position.y, y1, `double update drifted at f=${f}`);

      const s = snapshotMesh(benchBody);
      if (snaps.has(f)) assert.equal(s, snaps.get(f), `rewind mismatch at f=${f}`);
      else snaps.set(f, s);
    }

    // A/B toggle restores exact original pose and geometry
    bk.apply(fallView(0.7), 0);
    const origY07 = benchGroup.position.y;
    support.update(0.7);
    assert.ok(Math.abs(benchGroup.position.y - (origY07 + benchOffset(0.7))) < 1e-12);
    support.apply(false);
    assert.equal(benchBody.geometry, origGeo);
    assert.ok(Math.abs(benchGroup.position.y - origY07) < 1e-12);
    support.apply(true);
    assert.ok(Math.abs(benchGroup.position.y - (origY07 + benchOffset(0.7))) < 1e-12);

    // Re-install same quality returns same handle
    const same = createBenchSupport(bk.root, q);
    assert.equal(same, support);

    // Re-install different quality disposes prior cleanly & installs new
    const otherQ: Quality = q === 'high' ? 'low' : 'high';
    const next = createBenchSupport(bk.root, otherQ);
    assert.notEqual(next, support);
    next.update(0.5);
    assert.notEqual(benchBody.geometry, origGeo);

    // Dispose restores exact original geometry & original Y
    const y05 = stageFloorY(BENCH_ANCHOR.z) + benchOriginalLift(0.5);
    next.dispose();
    assert.equal(benchBody.geometry, origGeo);
    assert.ok(Math.abs(benchGroup.position.y - y05) < 1e-12);
    assert.doesNotThrow(() => next.dispose());
    bk.dispose();
  }
});

test('A37: real 3D Raycaster sightlines match before/after across both qualities', () => {
  const runFire = simulate(NIGHT);
  const runSafe = simulate({ ...NIGHT, work: 'hire', fabric: 'treated' });
  const benchTrace = traces.find((t) => t.id === 'bench')!;

  for (const q of ['low', 'high'] as const) {
    const scene = new T.Scene();
    const theatre = createTheatre(q);
    scene.add(theatre.root);
    const wings = new WorkingStage(scene, q, theatre.root);
    const support = createBenchSupport(scene, q);

    for (const [label, run, f] of [['fire', runFire, 1], ['safe', runSafe, 0]] as const) {
      const view = viewFor(run, LAST_TICK);
      theatre.apply(view);
      wings.pose(view, wingView(0, true));
      const basePt = positionTrace(benchTrace, run);

      const castAll = (targetY: number): string[] => {
        scene.updateMatrixWorld(true);
        const meshes: T.Mesh[] = [];
        scene.traverseVisible((o) => {
          if (o instanceof T.Mesh && (o.material as T.Material).visible !== false && !(o.material as T.Material).transparent) {
            meshes.push(o);
          }
        });
        const target = new T.Vector3(basePt.x, targetY, basePt.z);
        return (
          [
            [-4.92, -15.24],
            [-3.10, -15.92],
            [-3.607, -15.30],
          ] as const
        ).map(([sx, sz]) => {
          const eye = new T.Vector3(sx, eyeY('backstage', sx, sz), sz);
          const aim = target.clone().sub(eye);
          const ray = new T.Raycaster(eye, aim.clone().normalize(), 0.02, aim.length() + 0.03);
          return ray.intersectObjects(meshes, false)[0]?.object.name ?? 'MISS';
        });
      };

      support.apply(false);
      support.update(f);
      const hitsBefore = castAll(basePt.y);

      support.apply(true);
      support.update(f);
      const hitsAfter = castAll(basePt.y + benchOffset(f));

      assert.deepEqual(hitsAfter, hitsBefore, `${q} ${label}: sightline hits changed`);
    }

    support.dispose();
    wings.dispose();
    theatre.dispose();
  }
});

test('A37R: 1000 steady updates bump buffer versions +0, dynamic sweep bumps only on k change, A/B & multi-instance caches stay exact', () => {
  // Static allocation hygiene checks on hot-path source files
  const offsetSrc = readFileSync(resolve(ROOT, 'src/benchSupport/offset.ts'), 'utf8');
  const indexSrc = readFileSync(resolve(ROOT, 'src/benchSupport/index.ts'), 'utf8');
  const geomSrc = readFileSync(resolve(ROOT, 'src/benchSupport/geometry.ts'), 'utf8');
  assert.doesNotMatch(offsetSrc, /from\s+['"]three['"]/);
  assert.doesNotMatch(indexSrc, /benchRotation\s*\(/, 'index.ts hot path must not call benchRotation()');
  // benchNetY must not allocate via benchFloorLinearCoeffs without out
  const netYBody = offsetSrc.slice(offsetSrc.indexOf('export function benchNetY'), offsetSrc.indexOf('export function benchOffset'));
  assert.doesNotMatch(netYBody, /benchFloorLinearCoeffs\s*\(/, 'benchNetY must stay scalar-only without object allocation');
  assert.doesNotMatch(netYBody, /\[|=\s*\{|return\s*\{|new\s+/, 'benchNetY must not allocate arrays or objects');
  // updateBenchSupportState must not contain nested closures or array/object literals
  const updateFnStart = geomSrc.indexOf('function updateBenchSupportState');
  assert.ok(updateFnStart > 0, 'expected hoisted updateBenchSupportState');
  const updateFnBody = geomSrc.slice(updateFnStart);
  assert.doesNotMatch(updateFnBody, /=>|new\s+(Float32Array|Float64Array|Array|Object)/);

  // Verify benchOffset & benchNetY bit-exact match against benchFloorLinearCoeffs formula
  for (let i = 0; i <= 100; i++) {
    const f = i / 100;
    const c = benchFloorLinearCoeffs(f);
    const lfY0 = stageFloorY(BENCH_ANCHOR.z - (-0.82) * Math.sin(-0.22) + 0.25 * Math.cos(-0.22)) - stageFloorY(BENCH_ANCHOR.z);
    const refNetY = benchSmoothRef(f) === 0 ? 0 : -(c.phi0 * -0.82 + c.phi1 * lfY0 + c.phi2 * 0.25);
    assert.equal(benchNetY(f), refNetY, `f=${f}: benchNetY drifted from scalar reference`);
    assert.equal(benchOffset(f), refNetY - benchOriginalLift(f), `f=${f}: benchOffset drifted`);
  }

  // Test steady 1000x updates, dynamic sweep, A/B with disabled f change, multi-instance & quality switch
  for (const q of ['low', 'high'] as const) {
    const bk = createBackstage(q);
    const benchGroup = bk.root.getObjectByName('backstage_bench')!;
    const benchBody = benchGroup.getObjectByName('bench_body') as T.Mesh;
    const origGeo = benchBody.geometry;
    const support = createBenchSupport(bk.root, q);
    const sGeo = benchBody.geometry;
    const posAttr = sGeo.getAttribute('position') as T.BufferAttribute;
    const nrmAttr = sGeo.getAttribute('normal') as T.BufferAttribute;
    const uvAttr = sGeo.getAttribute('uv') as T.BufferAttribute;
    const colAttr = sGeo.getAttribute('color') as T.BufferAttribute;

    // 1. 1000 identical bk.apply + support.update calls at f = 0, 0.5, 1
    for (const f of [0, 0.5, 1]) {
      bk.apply(fallView(f), 0);
      support.update(f);
      const pv0 = posAttr.version;
      const nv0 = nrmAttr.version;
      const uv0 = uvAttr.version;
      const cv0 = colAttr.version;
      const expectedY = stageFloorY(BENCH_ANCHOR.z) + benchOriginalLift(f) + benchOffset(f);
      for (let i = 0; i < 1000; i++) {
        bk.apply(fallView(f), 0);
        support.update(f);
        assert.equal(benchBody.geometry, sGeo);
        assert.equal(benchGroup.position.y, expectedY);
      }
      assert.equal(posAttr.version - pv0, 0, `${q} f=${f}: position.version bumped on steady updates`);
      assert.equal(nrmAttr.version - nv0, 0, `${q} f=${f}: normal.version bumped on steady updates`);
      assert.equal(uvAttr.version - uv0, 0, `${q} f=${f}: uv.version bumped on steady updates`);
      assert.equal(colAttr.version - cv0, 0, `${q} f=${f}: color.version bumped on steady updates`);
    }

    // 2. Dynamic sweep across 101 states with 10x repeat per state: exactly +100 bumps (from f=0 -> 0.01..1.00)
    bk.apply(fallView(0), 0);
    support.update(0);
    const sweepPv0 = posAttr.version;
    const sweepNv0 = nrmAttr.version;
    for (let step = 0; step <= 100; step++) {
      const f = step / 100;
      for (let rep = 0; rep < 10; rep++) {
        bk.apply(fallView(f), 0);
        support.update(f);
      }
    }
    assert.equal(posAttr.version - sweepPv0, 100, `${q}: expected exactly 100 pos bumps across 101x10 sweep`);
    assert.equal(nrmAttr.version - sweepNv0, 100, `${q}: expected exactly 100 nrm bumps across 101x10 sweep`);

    // 3. A/B toggle at same f: +0 bumps, exact geometry & Y restored
    const abPv0 = posAttr.version;
    const abNv0 = nrmAttr.version;
    const yAt1 = stageFloorY(BENCH_ANCHOR.z) + benchOriginalLift(1) + benchOffset(1);
    const origYAt1 = stageFloorY(BENCH_ANCHOR.z) + benchOriginalLift(1);
    support.apply(false);
    assert.equal(benchBody.geometry, origGeo);
    assert.equal(benchGroup.position.y, origYAt1);
    support.apply(true);
    assert.equal(benchBody.geometry, sGeo);
    assert.equal(benchGroup.position.y, yAt1);
    assert.equal(posAttr.version - abPv0, 0, `${q}: A/B same-f bumped pos`);
    assert.equal(nrmAttr.version - abNv0, 0, `${q}: A/B same-f bumped nrm`);

    // 4. Disabled f change: +0 while disabled, +1 on re-enable, exact feet at new f, +0 steady after
    support.apply(false);
    bk.apply(fallView(0.35), 0);
    support.update(0.35);
    assert.equal(benchBody.geometry, origGeo);
    assert.equal(posAttr.version - abPv0, 0, `${q}: disabled update must not bump pos`);
    assert.equal(nrmAttr.version - abNv0, 0, `${q}: disabled update must not bump nrm`);
    support.apply(true);
    assert.equal(benchBody.geometry, sGeo);
    assert.equal(posAttr.version - abPv0, 1, `${q}: re-enable at new f must bump pos exactly +1`);
    assert.equal(nrmAttr.version - abNv0, 1, `${q}: re-enable at new f must bump nrm exactly +1`);
    const y035 = stageFloorY(BENCH_ANCHOR.z) + benchOriginalLift(0.35) + benchOffset(0.35);
    assert.equal(benchGroup.position.y, y035);
    bk.root.updateMatrixWorld(true);
    const vv = new T.Vector3();
    for (let i = 0; i < posAttr.count; i++) {
      vv.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(benchBody.matrixWorld);
      assert.ok(vv.y - stageFloorY(vv.z) >= -0.0005, `${q}: vertex penetrated floor after re-enable at f=0.35`);
    }
    // Subsequent steady calls at 0.35 must stay +0
    for (let i = 0; i < 50; i++) {
      bk.apply(fallView(0.35), 0);
      support.update(0.35);
    }
    assert.equal(posAttr.version - abPv0, 1);
    assert.equal(nrmAttr.version - abNv0, 1);

    // 5. Two independent createBackstage instances have independent caches
    const bk2 = createBackstage(q);
    const sup2 = createBenchSupport(bk2.root, q);
    const b2Body = bk2.root.getObjectByName('bench_body') as T.Mesh;
    const posAttr2 = b2Body.geometry.getAttribute('position') as T.BufferAttribute;
    const p2v0 = posAttr2.version;
    bk2.apply(fallView(0.8), 0);
    sup2.update(0.8);
    assert.equal(posAttr2.version - p2v0, 1, `${q}: second instance must update independently`);
    assert.equal(posAttr.version - abPv0, 1, `${q}: second instance must not touch first instance`);
    sup2.dispose();
    bk2.dispose();

    // 6. Re-install same quality reuses cache (+0); different quality resets cleanly
    const sameHandle = createBenchSupport(bk.root, q);
    assert.equal(sameHandle, support);
    assert.equal(posAttr.version - abPv0, 1);

    const otherQ: Quality = q === 'high' ? 'low' : 'high';
    const switched = createBenchSupport(bk.root, otherQ);
    assert.notEqual(switched, support);
    const swGeo = benchBody.geometry;
    const swPos = swGeo.getAttribute('position') as T.BufferAttribute;
    bk.apply(fallView(0.35), 0);
    switched.update(0.35);
    assert.equal(swPos.version, 2, `${q}->${otherQ}: quality switch must reset cache and seed new pose`);
    switched.dispose();
    assert.equal(benchBody.geometry, origGeo);
    bk.dispose();
  }
});

function benchSmoothRef(fall: number): number {
  if (!Number.isFinite(fall)) return 0;
  const f = fall <= 0 ? 0 : fall >= 1 ? 1 : fall;
  return f <= 1e-4 ? 0 : f * f * (3 - 2 * f);
}
