/** A21 comprehensive regression suite for `src/lampLinks/`.
 *  Covers all A20 invariants AND all 5 independent c40-links audit defects:
 *   1. All 36 high / 18 low gas cups grounded to arms (0 disconnected islands from stem root=0).
 *   2. Zero duplicate triangles and zero non-manifold edges (deduplicated festoon rosettes).
 *   3. All 48 high / 12 low festoon clasps reach real A19 crystal faces within <= 1.0 mm (0 cuts).
 *   4. High drops #230, #236, #242 (r=0.56, apexY=2.8356) grounded within <= 1.0 mm (0 drops > 1 mm).
 *   5. Zero protruding open ends (virtual-disk rim check + real 30/18-sided mainBand chord bound).
 *  Preview-safe: strips matching tail if `createLampLinks` is already appended in `geometry.ts`. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { test } from 'node:test';
import * as THREE from 'three';
import { createPendant } from '../../src/glasswork';
import { createLampLinks } from '../../src/lampLinks';
import { createChandelierGeometries } from '../../src/theatre/geometry';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

interface Tri {
  id: number;
  part: number;
  base: boolean;
  a: THREE.Vector3;
  b: THREE.Vector3;
  c: THREE.Vector3;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

function makeTri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, id: number, base: boolean): Tri {
  return {
    id,
    part: -1,
    base,
    a,
    b,
    c,
    minX: Math.min(a.x, b.x, c.x),
    maxX: Math.max(a.x, b.x, c.x),
    minY: Math.min(a.y, b.y, c.y),
    maxY: Math.max(a.y, b.y, c.y),
    minZ: Math.min(a.z, b.z, c.z),
    maxZ: Math.max(a.z, b.z, c.z),
  };
}

function extractTris(geo: THREE.BufferGeometry, base: boolean, matrix?: THREE.Matrix4): Tri[] {
  const pos = geo.getAttribute('position');
  const idx = geo.getIndex();
  const count = idx ? idx.count / 3 : pos.count / 3;
  const out: Tri[] = [];
  for (let i = 0; i < count; i++) {
    const i0 = idx ? idx.getX(i * 3) : i * 3;
    const i1 = idx ? idx.getX(i * 3 + 1) : i * 3 + 1;
    const i2 = idx ? idx.getX(i * 3 + 2) : i * 3 + 2;
    const a = new THREE.Vector3().fromBufferAttribute(pos, i0);
    const b = new THREE.Vector3().fromBufferAttribute(pos, i1);
    const c = new THREE.Vector3().fromBufferAttribute(pos, i2);
    if (matrix) {
      a.applyMatrix4(matrix);
      b.applyMatrix4(matrix);
      c.applyMatrix4(matrix);
    }
    out.push(makeTri(a, b, c, i, base));
  }
  return out;
}

function boxDistSq(t1: Tri, t2: Tri): number {
  const dx = t1.maxX < t2.minX ? t2.minX - t1.maxX : t2.maxX < t1.minX ? t1.minX - t2.maxX : 0;
  const dy = t1.maxY < t2.minY ? t2.minY - t1.maxY : t2.maxY < t1.minY ? t1.minY - t2.maxY : 0;
  const dz = t1.maxZ < t2.minZ ? t2.minZ - t1.maxZ : t2.maxZ < t1.minZ ? t1.minZ - t2.maxZ : 0;
  return dx * dx + dy * dy + dz * dz;
}

function boxBoxDistSq(b1: THREE.Box3, b2: THREE.Box3): number {
  const dx = b1.max.x < b2.min.x ? b2.min.x - b1.max.x : b2.max.x < b1.min.x ? b1.min.x - b2.max.x : 0;
  const dy = b1.max.y < b2.min.y ? b2.min.y - b1.max.y : b2.max.y < b1.min.y ? b1.min.y - b2.max.y : 0;
  const dz = b1.max.z < b2.min.z ? b2.min.z - b1.max.z : b2.max.z < b1.min.z ? b1.min.z - b2.max.z : 0;
  return dx * dx + dy * dy + dz * dz;
}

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

function segSegDistSq(p1: THREE.Vector3, q1: THREE.Vector3, p2: THREE.Vector3, q2: THREE.Vector3): number {
  const d1x = q1.x - p1.x, d1y = q1.y - p1.y, d1z = q1.z - p1.z;
  const d2x = q2.x - p2.x, d2y = q2.y - p2.y, d2z = q2.z - p2.z;
  const rx = p1.x - p2.x, ry = p1.y - p2.y, rz = p1.z - p2.z;
  const a = d1x * d1x + d1y * d1y + d1z * d1z;
  const e = d2x * d2x + d2y * d2y + d2z * d2z;
  const f = d2x * rx + d2y * ry + d2z * rz;
  let s = 0, t = 0;
  if (a <= 1e-12 && e <= 1e-12) return rx * rx + ry * ry + rz * rz;
  if (a <= 1e-12) {
    t = Math.max(0, Math.min(1, f / e));
  } else {
    const c = d1x * rx + d1y * ry + d1z * rz;
    if (e <= 1e-12) {
      s = Math.max(0, Math.min(1, -c / a));
    } else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z;
      const denom = a * e - b * b;
      s = denom > 1e-12 ? Math.max(0, Math.min(1, (b * f - c * e) / denom)) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = Math.max(0, Math.min(1, -c / a));
      } else if (t > 1) {
        t = 1;
        s = Math.max(0, Math.min(1, (b - c) / a));
      }
    }
  }
  const dx = rx + d1x * s - d2x * t;
  const dy = ry + d1y * s - d2y * t;
  const dz = rz + d1z * s - d2z * t;
  return dx * dx + dy * dy + dz * dz;
}

const _dir = new THREE.Vector3();
const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();
const _h = new THREE.Vector3();
const _s = new THREE.Vector3();
const _q = new THREE.Vector3();

function segIntersectsTri(p0: THREE.Vector3, p1: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): boolean {
  _dir.subVectors(p1, p0);
  _e1.subVectors(b, a);
  _e2.subVectors(c, a);
  _h.crossVectors(_dir, _e2);
  const det = _e1.dot(_h);
  if (Math.abs(det) < 1e-10) return false;
  const inv = 1 / det;
  _s.subVectors(p0, a);
  const u = _s.dot(_h) * inv;
  if (u < 0 || u > 1) return false;
  _q.crossVectors(_s, _e1);
  const v = _dir.dot(_q) * inv;
  if (v < 0 || u + v > 1) return false;
  const t = _e2.dot(_q) * inv;
  return t >= 0 && t <= 1;
}

function triIntersectsTri(t1: Tri, t2: Tri, pad = 0): boolean {
  if (
    t1.maxX + pad < t2.minX || t1.minX - pad > t2.maxX ||
    t1.maxY + pad < t2.minY || t1.minY - pad > t2.maxY ||
    t1.maxZ + pad < t2.minZ || t1.minZ - pad > t2.maxZ
  ) {
    return false;
  }
  return (
    segIntersectsTri(t1.a, t1.b, t2.a, t2.b, t2.c) ||
    segIntersectsTri(t1.b, t1.c, t2.a, t2.b, t2.c) ||
    segIntersectsTri(t1.c, t1.a, t2.a, t2.b, t2.c) ||
    segIntersectsTri(t2.a, t2.b, t1.a, t1.b, t1.c) ||
    segIntersectsTri(t2.b, t2.c, t1.a, t1.b, t1.c) ||
    segIntersectsTri(t2.c, t2.a, t1.a, t1.b, t1.c)
  );
}

function triTriDistSq(t1: Tri, t2: Tri, limitSq: number): number {
  let best = limitSq;
  if (boxDistSq(t1, t2) >= best) return best;
  if (triIntersectsTri(t1, t2, 0)) return 0;
  const v1 = [t1.a, t1.b, t1.c];
  const v2 = [t2.a, t2.b, t2.c];
  for (const p of v1) {
    const d = pointToTriDistSq(p, t2.a, t2.b, t2.c);
    if (d < best) best = d;
  }
  for (const p of v2) {
    const d = pointToTriDistSq(p, t1.a, t1.b, t1.c);
    if (d < best) best = d;
  }
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const d = segSegDistSq(v1[i], v1[(i + 1) % 3], v2[j], v2[(j + 1) % 3]);
      if (d < best) best = d;
    }
  }
  return best;
}

class DSU {
  parent: Int32Array;
  constructor(n: number) {
    this.parent = new Int32Array(n);
    for (let i = 0; i < n; i++) this.parent[i] = i;
  }
  find(x: number): number {
    let r = x;
    while (this.parent[r] !== r) r = this.parent[r];
    while (this.parent[x] !== r) {
      const nx = this.parent[x];
      this.parent[x] = r;
      x = nx;
    }
    return r;
  }
  union(a: number, b: number): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent[Math.max(ra, rb)] = Math.min(ra, rb);
  }
}

const qKey = (v: THREE.Vector3) => `${Math.round(v.x * 1e6)},${Math.round(v.y * 1e6)},${Math.round(v.z * 1e6)}`;

interface Part {
  id: number;
  base: boolean;
  faces: Tri[];
  box: THREE.Box3;
  border: number;
  nonManifold: number;
}

function splitParts(tris: Tri[], startId: number): { parts: Part[]; duplicates: number; nonManifoldParts: number } {
  const dsu = new DSU(tris.length);
  const edgeMap = new Map<string, number[]>();
  const faceSeen = new Set<string>();
  let duplicates = 0;

  for (let i = 0; i < tris.length; i++) {
    const t = tris[i];
    const ids = [qKey(t.a), qKey(t.b), qKey(t.c)];
    for (let k = 0; k < 3; k++) {
      const a = ids[k], b = ids[(k + 1) % 3];
      const ek = a < b ? `${a}|${b}` : `${b}|${a}`;
      const list = edgeMap.get(ek);
      if (list) {
        dsu.union(i, list[0]);
        list.push(i);
      } else {
        edgeMap.set(ek, [i]);
      }
    }
    const fk = [...ids].sort().join(';');
    if (faceSeen.has(fk)) duplicates++;
    else faceSeen.add(fk);
  }

  const dict = new Map<number, Part>();
  for (let i = 0; i < tris.length; i++) {
    const root = dsu.find(i);
    let p = dict.get(root);
    if (!p) {
      p = { id: startId + dict.size, base: tris[i].base, faces: [], box: new THREE.Box3(), border: 0, nonManifold: 0 };
      dict.set(root, p);
    }
    tris[i].part = p.id;
    p.faces.push(tris[i]);
    p.box.min.x = Math.min(p.box.min.x, tris[i].minX);
    p.box.min.y = Math.min(p.box.min.y, tris[i].minY);
    p.box.min.z = Math.min(p.box.min.z, tris[i].minZ);
    p.box.max.x = Math.max(p.box.max.x, tris[i].maxX);
    p.box.max.y = Math.max(p.box.max.y, tris[i].maxY);
    p.box.max.z = Math.max(p.box.max.z, tris[i].maxZ);
  }

  for (const list of edgeMap.values()) {
    const p = dict.get(dsu.find(list[0]))!;
    if (list.length === 1) p.border++;
    if (list.length > 2) p.nonManifold++;
  }
  const parts = Array.from(dict.values());
  const nonManifoldParts = parts.filter((p) => p.nonManifold > 0).length;
  return { parts, duplicates, nonManifoldParts };
}

const _ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0.932, -0.221, 0.378).normalize());
const _hitPt = new THREE.Vector3();

function closedPartContains(part: Part, pt: THREE.Vector3): boolean {
  if (part.border > 0 || part.nonManifold > 0 || !part.box.containsPoint(pt)) return false;
  _ray.origin.copy(pt);
  let hits = 0;
  for (const f of part.faces) {
    if (_ray.intersectTriangle(f.a, f.b, f.c, false, _hitPt)) hits++;
  }
  return hits % 2 === 1;
}

function partsTouch(a: Part, b: Part, tol: number): boolean {
  const tolSq = tol * tol;
  if (boxBoxDistSq(a.box, b.box) > tolSq) return false;
  for (const fa of a.faces) {
    if (boxDistSq(fa, { minX: b.box.min.x, maxX: b.box.max.x, minY: b.box.min.y, maxY: b.box.max.y, minZ: b.box.min.z, maxZ: b.box.max.z } as Tri) > tolSq) continue;
    for (const fb of b.faces) {
      if (triTriDistSq(fa, fb, tolSq + 1e-12) <= tolSq) return true;
    }
  }
  if (closedPartContains(a, b.faces[0].a) || closedPartContains(b, a.faces[0].a)) return true;
  return false;
}

function stripAppendedTail(rawBase: Tri[], links: Tri[]): Tri[] {
  if (rawBase.length <= links.length) return rawBase;
  const offset = rawBase.length - links.length;
  for (let i = 0; i < links.length; i++) {
    const a = rawBase[offset + i], b = links[i];
    if (!a.a.equals(b.a) || !a.b.equals(b.b) || !a.c.equals(b.c)) return rawBase;
  }
  return rawBase.slice(0, offset);
}

test('module purity, zero circular imports, metadata, determinism, read-only matrices', () => {
  const dir = path.join(ROOT, 'src', 'lampLinks');
  for (const file of fs.readdirSync(dir)) {
    const src = fs.readFileSync(path.join(dir, file), 'utf8');
    assert.equal(/from\s+['"][^'"]*theatre\/geometry/.test(src), false, `${file} must not import theatre/geometry`);
    assert.equal(/\bnew\s+(THREE\.)?(MeshStandardMaterial|MeshPhysicalMaterial|PointLight|Scene)\b/.test(src), false, `${file} must not create materials/lights/scene`);
  }

  for (const quality of ['low', 'high'] as const) {
    const ch = createChandelierGeometries(quality, false);
    const prismSnap = ch.prismMatrices.map((m) => Array.from(m.elements));
    const globeSnap = ch.globeMatrices.map((m) => Array.from(m.elements));

    const g1 = createLampLinks(quality, ch.prismMatrices, ch.globeMatrices);
    const g2 = createLampLinks(quality, ch.prismMatrices, ch.globeMatrices);

    ch.prismMatrices.forEach((m, i) => assert.deepEqual(Array.from(m.elements), prismSnap[i]));
    ch.globeMatrices.forEach((m, i) => assert.deepEqual(Array.from(m.elements), globeSnap[i]));

    assert.equal(g1.getIndex(), null, 'geometry must be non-indexed');
    assert.ok(g1.getAttribute('position'));
    assert.ok(g1.getAttribute('normal'));
    assert.ok(g1.getAttribute('uv'));
    assert.equal(g1.userData.evidence, 'invented');
    assert.ok(String(g1.userData.basis).length > 20);
    assert.deepEqual(Array.from(g1.getAttribute('position').array), Array.from(g2.getAttribute('position').array));
    assert.deepEqual(Array.from(g1.getAttribute('normal').array), Array.from(g2.getAttribute('normal').array));
    g1.dispose();
    g2.dispose();
  }
});

for (const quality of ['low', 'high'] as const) {
  test(`A21 geometry quality, bounds, budget, CPU time (${quality})`, () => {
    const ch = createChandelierGeometries(quality, false);
    createLampLinks(quality, ch.prismMatrices, ch.globeMatrices).dispose();
    const t0 = performance.now();
    const links = createLampLinks(quality, ch.prismMatrices, ch.globeMatrices);
    const cpuMs = performance.now() - t0;

    const pos = links.getAttribute('position');
    const nrm = links.getAttribute('normal');
    const uv = links.getAttribute('uv');
    const tris = pos.count / 3;
    const budget = quality === 'high' ? 16_000 : 5_200;
    assert.ok(tris > 0 && tris <= budget, `${quality} tris ${tris} exceeds ${budget}`);
    assert.ok(cpuMs < 80, `${quality} CPU ${cpuMs.toFixed(2)} ms too slow`);

    const fPos = ch.frameGeo.getAttribute('position');
    let frameMaxR = 0;
    for (let i = 0; i < fPos.count; i++) frameMaxR = Math.max(frameMaxR, Math.hypot(fPos.getX(i), fPos.getZ(i)));

    let maxR = 0;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const nx = nrm.getX(i), ny = nrm.getY(i), nz = nrm.getZ(i);
      const u = uv.getX(i), v = uv.getY(i);
      assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
      assert.ok(Number.isFinite(nx) && Number.isFinite(ny) && Number.isFinite(nz));
      assert.ok(Number.isFinite(u) && Number.isFinite(v));
      assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 1e-3);
      maxR = Math.max(maxR, Math.hypot(x, z));
    }
    assert.ok(links.boundingBox!.min.y >= 0 && links.boundingBox!.max.y <= 3.15);
    assert.ok(maxR <= frameMaxR + 1e-4, `maxR ${maxR} > ${frameMaxR}`);

    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const ab = new THREE.Vector3(), ac = new THREE.Vector3(), fn = new THREE.Vector3(), vn = new THREE.Vector3();
    for (let i = 0; i < tris; i++) {
      a.fromBufferAttribute(pos, i * 3);
      b.fromBufferAttribute(pos, i * 3 + 1);
      c.fromBufferAttribute(pos, i * 3 + 2);
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      fn.crossVectors(ab, ac);
      assert.ok(fn.length() > 1e-10, `degenerate tri ${i}`);
      fn.normalize();
      vn.fromBufferAttribute(nrm, i * 3);
      assert.ok(fn.dot(vn) > 0.25, `flipped normal tri ${i}`);
    }
    console.log(`[${quality}] tris=${tris}/${budget} cpuMs=${cpuMs.toFixed(2)} y=[${links.boundingBox!.min.y.toFixed(4)}..${links.boundingBox!.max.y.toFixed(4)}] maxR=${maxR.toFixed(4)}<=${frameMaxR.toFixed(4)}`);
    links.dispose();
  });

  test(`A21 all 5 defect regressions: zero islands, zero duplicates, real festoon/drop contact, zero protruding ends (${quality})`, () => {
    const ch = createChandelierGeometries(quality, false);
    const links = createLampLinks(quality, ch.prismMatrices, ch.globeMatrices);
    const lTris = extractTris(links, false);
    const rawBase = extractTris(ch.frameGeo, true);
    const baseTris = stripAppendedTail(rawBase, lTris);

    // 1. Split manifold parts + check duplicate triangles & non-manifold edges (Defect 2)
    const oldSplit = splitParts(baseTris, 0);
    const newSplit = splitParts(lTris, oldSplit.parts.length);
    assert.equal(newSplit.duplicates, 0, `${quality}: found ${newSplit.duplicates} duplicate triangles`);
    assert.equal(newSplit.nonManifoldParts, 0, `${quality}: found ${newSplit.nonManifoldParts} non-manifold parts`);

    // 2. Global metal connectivity graph from central stem root=0 (Defect 1: all 36/18 cups grounded!)
    const allParts = oldSplit.parts.concat(newSplit.parts);
    const dsu = new DSU(allParts.length);
    for (let i = 0; i < allParts.length; i++) {
      for (let j = 0; j < i; j++) {
        if (partsTouch(allParts[i], allParts[j], 0.001)) dsu.union(i, j);
      }
    }
    const stemRoot = dsu.find(0);
    const islands = allParts.filter((p) => dsu.find(p.id) !== stemRoot);
    assert.equal(
      islands.length,
      0,
      `${quality}: ${islands.length} disconnected metal islands remaining (first box: ${JSON.stringify(islands[0]?.box)})`,
    );

    // 3. Zero protruding open ends — virtual disk rim test (Defect 5A & 5B)
    const rimMisses: Array<{ part: number; center: number[]; gapMm: number }> = [];
    for (const part of newSplit.parts) {
      if (part.border === 0) continue;
      const edgeMap = new Map<string, [THREE.Vector3, THREE.Vector3][]>();
      for (const f of part.faces) {
        const vs = [f.a, f.b, f.c];
        for (let k = 0; k < 3; k++) {
          const p = vs[k], r = vs[(k + 1) % 3];
          const ek = [qKey(p), qKey(r)].sort().join(';');
          const list = edgeMap.get(ek);
          if (list) list.push([p, r]);
          else edgeMap.set(ek, [[p, r]]);
        }
      }
      const bEdges = [...edgeMap.values()].filter((l) => l.length === 1).map((l) => l[0]);
      const ldsu = new DSU(bEdges.length);
      const seen = new Map<string, number>();
      for (let i = 0; i < bEdges.length; i++) {
        for (const v of bEdges[i]) {
          const vk = qKey(v);
          const prev = seen.get(vk);
          if (prev !== undefined) ldsu.union(i, prev);
          else seen.set(vk, i);
        }
      }
      const loops = new Map<number, [THREE.Vector3, THREE.Vector3][]>();
      for (let i = 0; i < bEdges.length; i++) {
        const id = ldsu.find(i);
        const list = loops.get(id);
        if (list) list.push(bEdges[i]);
        else loops.set(id, [bEdges[i]]);
      }
      for (const loop of loops.values()) {
        const ctr = new THREE.Vector3();
        for (const [p, r] of loop) ctr.add(p).add(r);
        ctr.multiplyScalar(0.5 / loop.length);
        const cap = loop.map(([r, p], idx) => makeTri(p, r, ctr, idx, false));
        const capBox = new THREE.Box3();
        for (const t of cap) {
          capBox.expandByPoint(t.a);
          capBox.expandByPoint(t.b);
          capBox.expandByPoint(t.c);
        }
        const nearParts = allParts.filter((o) => o.id !== part.id && boxBoxDistSq(o.box, capBox) < 0.06 * 0.06);
        if (nearParts.some((o) => closedPartContains(o, ctr))) continue;
        let bestSq = Infinity;
        for (const o of nearParts) {
          for (const ft of o.faces) {
            for (const ct of cap) {
              const d = triTriDistSq(ct, ft, bestSq);
              if (d < bestSq) bestSq = d;
              if (bestSq <= 1e-6) break;
            }
            if (bestSq <= 1e-6) break;
          }
          if (bestSq <= 1e-6) break;
        }
        if (Math.sqrt(bestSq) > 0.001) {
          rimMisses.push({ part: part.id, center: [ctr.x, ctr.y, ctr.z].map((v) => +v.toFixed(4)), gapMm: +(Math.sqrt(bestSq) * 1000).toFixed(2) });
        }
      }
    }
    assert.deepEqual(rimMisses, [], `${quality}: protruding open ends: ${JSON.stringify(rimMisses)}`);

    // 4. Real mainBand flat-chord check: no vertex in y=[1.34..1.43] near Tier 1 protrudes outside the 30/18-gon wall
    const bandSeg = quality === 'high' ? 30 : 18;
    const bandStep = (Math.PI * 2) / bandSeg;
    for (const lt of lTris) {
      for (const v of [lt.a, lt.b, lt.c]) {
        if (v.y < 1.34 || v.y > 1.425) continue;
        const r = Math.hypot(v.x, v.z);
        if (r < 1.83 || r > 1.93) continue;
        const theta = (Math.atan2(v.x, v.z) + Math.PI * 2) % (Math.PI * 2);
        const localA = ((theta % bandStep) + bandStep) % bandStep - bandStep * 0.5;
        const smoothR = 1.84 + (1.90 - 1.84) * ((v.y - 1.22) / 0.20);
        const chordR = (smoothR * Math.cos(bandStep * 0.5)) / Math.cos(localA);
        assert.ok(r <= chordR + 0.0005, `${quality}: vertex [${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}] protrudes ${((r - chordR) * 1000).toFixed(2)}mm past mainBand chord`);
      }
    }

    // 5. Real A19 face-to-metal distance for EVERY prism (Defects 3 & 4) + zero new crystal/globe cuts
    const allMetal = baseTris.concat(lTris);
    const pend = createPendant(quality);
    let maxAnyDropMm = 0;
    let maxFestoonClaspMm = 0;
    let minFestoonClaspMm = Infinity;
    let newCrystalHits = 0;
    const over1mm: Array<{ i: number; r: number; mm: number }> = [];

    for (let pi = 0; pi < ch.prismMatrices.length; pi++) {
      const m = ch.prismMatrices[pi];
      const pTris = extractTris(pend, false, m);
      const pBox = new THREE.Box3();
      for (const t of pTris) {
        pBox.expandByPoint(t.a);
        pBox.expandByPoint(t.b);
        pBox.expandByPoint(t.c);
      }
      const pTriBox: Tri = makeTri(pBox.min, pBox.max, pBox.max, -1, false);
      const scale = new THREE.Vector3().setFromMatrixScale(m);
      const isFestoon = scale.x < 0.65;

      // Exact new crystal cuts (linksGeo vs crystal)
      for (const lt of lTris) {
        if (boxDistSq(lt, pTriBox) > 0) continue;
        for (const pt of pTris) {
          if (triIntersectsTri(pt, lt)) newCrystalHits++;
        }
      }

      // Real nearest distance to any metal (allMetal) and specifically to new links (for festoons)
      let bestAllSq = 0.05 * 0.05;
      for (const mt of allMetal) {
        if (boxDistSq(mt, pTriBox) >= bestAllSq) continue;
        for (const pt of pTris) {
          const d = triTriDistSq(pt, mt, bestAllSq);
          if (d < bestAllSq) bestAllSq = d;
          if (bestAllSq === 0) break;
        }
        if (bestAllSq === 0) break;
      }
      const mmAll = Math.sqrt(bestAllSq) * 1000;
      if (mmAll > maxAnyDropMm) maxAnyDropMm = mmAll;
      if (mmAll > 1.0) over1mm.push({ i: pi, r: +Math.hypot(pBox.min.x + pBox.max.x, pBox.min.z + pBox.max.z).toFixed(2) * 0.5, mm: +mmAll.toFixed(3) });

      if (isFestoon) {
        let bestLinkSq = 0.05 * 0.05;
        for (const lt of lTris) {
          if (boxDistSq(lt, pTriBox) >= bestLinkSq) continue;
          for (const pt of pTris) {
            const d = triTriDistSq(pt, lt, bestLinkSq);
            if (d < bestLinkSq) bestLinkSq = d;
          }
        }
        const mmLink = Math.sqrt(bestLinkSq) * 1000;
        if (mmLink > maxFestoonClaspMm) maxFestoonClaspMm = mmLink;
        if (mmLink < minFestoonClaspMm) minFestoonClaspMm = mmLink;
      }
    }
    pend.dispose();

    assert.equal(newCrystalHits, 0, `${quality}: ${newCrystalHits} new crystal-vs-links intersections`);
    assert.deepEqual(over1mm, [], `${quality}: drops > 1.0 mm from any metal: ${JSON.stringify(over1mm)}`);
    assert.ok(maxFestoonClaspMm <= 1.0, `${quality}: festoon clasp max gap ${maxFestoonClaspMm.toFixed(3)}mm > 1.0mm`);

    // 6. Zero globe intersections
    let globeHits = 0;
    for (let gi = 0; gi < ch.globeMatrices.length; gi++) {
      const gTris = extractTris(ch.globeGeo, false, ch.globeMatrices[gi]);
      const gBox = new THREE.Box3();
      for (const t of gTris) {
        gBox.expandByPoint(t.a);
        gBox.expandByPoint(t.b);
        gBox.expandByPoint(t.c);
      }
      const gb = makeTri(gBox.min, gBox.max, gBox.max, -1, false);
      for (const lt of lTris) {
        if (boxDistSq(lt, gb) > 0) continue;
        for (const gt of gTris) {
          if (triIntersectsTri(gt, lt)) globeHits++;
        }
      }
    }
    assert.equal(globeHits, 0, `${quality}: ${globeHits} globe intersections`);

    console.log(
      `[${quality}] parts=${allParts.length} islands=${islands.length} dupes=${newSplit.duplicates} nonManifold=${newSplit.nonManifoldParts} ` +
        `rimMisses=${rimMisses.length} maxAnyDrop=${maxAnyDropMm.toFixed(3)}mm festoonClasp=[${minFestoonClaspMm.toFixed(3)}..${maxFestoonClaspMm.toFixed(3)}]mm ` +
        `crystalHits=${newCrystalHits} globeHits=${globeHits}`,
    );
    links.dispose();
  });
}
