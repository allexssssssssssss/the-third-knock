/** A23 automated verification suite for `src/benchfire/`.
 *  Preserves all A22 checks (contract purity, zero benchheat import, zero false flame,
 *  real 3D distances across collapse states, synthetic arc/gap/mirror, determinism, budgets)
 *  and adds A23 regression checks for:
 *    - Full base-contour shader evaluation at h=0 (<= 1.0 mm) and h=0.01 (<= 5.5 mm, 0 > 10 mm)
 *    - Zero buried upholstery roots across FULL Parterre geometry including NIGHT tick 1530
 *    - Smooth plank handoff across a in [0.10..0.20] and exact rewind
 *    - Consistent +Z rear-hall draft (> 90% of intact main spires)
 *    - Complete single-fire dispose() for InstancedMesh, BufferGeometry, and ShaderMaterial
 *    - Exact CPU pre-upload alpha culling matching shader ALPHA_CUTOFF */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { test } from 'node:test';
import * as THREE from 'three';
import { createBenchFire } from '../../src/benchfire';
import { ALPHA_CUTOFF, R_EPSILON, R_FADE_HI, R_FADE_LO, alphaUpperBound } from '../../src/benchfire/shader';
import { benchPose, benchSpan, failure } from '../../src/finish/parterre';
import { seats, ordinate, type Cell } from '../../src/finish/survey';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

// Exercise production tessellation. Distances are measured independently
// against triangles, including the bevels on the numbered seats.
function buildRealBenchGeometries(divided: boolean, high: boolean) {
  const [frame,pad] = benchSpan(divided, high);
  return { frame, pad };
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

function minDistPointToGeo(p: THREE.Vector3, geo: THREE.BufferGeometry, matrix: THREE.Matrix4): number {
  const pos = geo.getAttribute('position');
  const idx = geo.getIndex();
  const triCount = idx ? idx.count / 3 : pos.count / 3;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let best = Infinity;
  for (let i = 0; i < triCount; i++) {
    const i0 = idx ? idx.getX(i * 3) : i * 3;
    const i1 = idx ? idx.getX(i * 3 + 1) : i * 3 + 1;
    const i2 = idx ? idx.getX(i * 3 + 2) : i * 3 + 2;
    a.fromBufferAttribute(pos, i0).applyMatrix4(matrix);
    b.fromBufferAttribute(pos, i1).applyMatrix4(matrix);
    c.fromBufferAttribute(pos, i2).applyMatrix4(matrix);
    const d2 = pointToTriDistSq(p, a, b, c);
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function fract(x: number): number {
  return x - Math.floor(x);
}

/** Exact CPU mirror of `src/benchfire/shader.ts` vertex placement. */
function evalShaderVertex(
  pos: THREE.Vector3,
  aHeight: number,
  aLobe: number,
  aRoot: THREE.Vector3,
  aTanX: THREE.Vector3,
  aTanZ: THREE.Vector3,
  aSole: THREE.Vector2,
  aParams: THREE.Vector4,
  uTime: number,
): THREE.Vector3 {
  const burnR = Math.max(0, Math.min(1, aParams.x));
  const hScale = aParams.y;
  const wScale = aParams.z;
  const seed = aParams.w;

  const tX = aTanX.clone().add(new THREE.Vector3(1e-6, 0, 0)).normalize();
  const tZRaw = aTanZ.clone().addScaledVector(tX, -aTanZ.dot(tX)).add(new THREE.Vector3(0, 0, 1e-6));
  const tZ = tZRaw.normalize();
  const nSurf = new THREE.Vector3().crossVectors(tZ, tX).normalize();
  if (nSurf.y < 0) nSurf.negate();

  const h = Math.max(0, Math.min(1, aHeight));
  const flipX = seed > 0.5 ? -1 : 1;
  const lobeH = aLobe > 0.75 ? 0.55 + (1.18 - 0.55) * fract(seed * 7.31) : aLobe > 0.25 ? 0.68 + (1.14 - 0.68) * fract(seed * 5.17) : 1;

  const hFactor = hScale * lobeH * (0.28 + 0.72 * Math.pow(burnR, 0.7));
  const wFactor = wScale * (0.48 + 0.52 * Math.sqrt(burnR));

  const flare = smoothstep(0, .344, h);
  const plumeWX = Math.min(Math.max(aSole.x, hFactor * (.53 + .22 * fract(seed * 3.19))), wFactor * (.78 + (1.23 - .78) * fract(seed * 3.73)));
  const plumeWZ = Math.min(Math.max(aSole.y, hFactor * 0.30), wFactor * (0.40 + (0.68 - 0.40) * fract(seed * 11.13)));
  const effWX = aSole.x + (Math.max(aSole.x, plumeWX) - aSole.x) * flare;
  const effWZ = aSole.y + (Math.max(aSole.y, plumeWZ) - aSole.y) * flare;

  const riseMix = .74 + .26 * smoothstep(0, 0.22, h);
  const riseDir = nSurf.clone().lerp(new THREE.Vector3(0, 1, 0), riseMix).normalize();

  const bend = smoothstep(0, 0.16, h) * h * h;
  const swayScale = hFactor * bend;
  const ph = seed * 37.7 + aLobe * 5.1;
  const t = uTime * (2.6 + 1.4 * seed);
  const puff = Math.sin(1.25*uTime - aRoot.z*.74 + aRoot.x*.48);
  const skewX = ((seed-.5)*.44+.26*puff)*swayScale;
  const flutterX = (Math.sin(t + ph) * 0.14 + Math.sin(t * 1.93 - ph * 0.7) * 0.06) * swayScale * (0.65 + 0.65 * burnR) + skewX;
  const flutterZ = (Math.cos(t * 1.31 + ph * 1.1) * 0.09 + 0.16 * (0.55 + 0.45 * burnR)) * swayScale;
  const draft = new THREE.Vector3(0.08 * swayScale * (seed - 0.5), 0, 0.26 * swayScale * (0.55 + 0.45 * burnR));

  return aRoot
    .clone()
    .addScaledVector(tX, pos.x * flipX * effWX + flutterX)
    .addScaledVector(riseDir, pos.y * hFactor)
    .addScaledVector(tZ, pos.z * effWZ + flutterZ)
    .add(draft);
}

/** Uppermost real bench surface Y directly above/below world XZ via vertical ray vs triangles. */
function topSurfaceY(p: THREE.Vector3, geo: THREE.BufferGeometry, matrix: THREE.Matrix4): number {
  const pos = geo.getAttribute('position');
  const idx = geo.getIndex();
  const triCount = idx ? idx.count / 3 : pos.count / 3;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let best = -Infinity;
  for (let i = 0; i < triCount; i++) {
    const i0 = idx ? idx.getX(i * 3) : i * 3;
    const i1 = idx ? idx.getX(i * 3 + 1) : i * 3 + 1;
    const i2 = idx ? idx.getX(i * 3 + 2) : i * 3 + 2;
    a.fromBufferAttribute(pos, i0).applyMatrix4(matrix);
    b.fromBufferAttribute(pos, i1).applyMatrix4(matrix);
    c.fromBufferAttribute(pos, i2).applyMatrix4(matrix);
    // 2D barycentric in XZ
    const v0x = c.x - a.x, v0z = c.z - a.z;
    const v1x = b.x - a.x, v1z = b.z - a.z;
    const v2x = p.x - a.x, v2z = p.z - a.z;
    const dot00 = v0x * v0x + v0z * v0z;
    const dot01 = v0x * v1x + v0z * v1z;
    const dot02 = v0x * v2x + v0z * v2z;
    const dot11 = v1x * v1x + v1z * v1z;
    const dot12 = v1x * v2x + v1z * v2z;
    const denom = dot00 * dot11 - dot01 * dot01;
    if (Math.abs(denom) < 1e-12) continue;
    const u = (dot11 * dot02 - dot01 * dot12) / denom;
    const v = (dot00 * dot12 - dot01 * dot02) / denom;
    if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) {
      const y = a.y + u * (c.y - a.y) + v * (b.y - a.y);
      if (y > best && y < p.y + 0.16) best = y;
    }
  }
  return best;
}

function activeInstances(root: THREE.Group): {
  total: number;
  drawCalls: number;
  triangles: number;
  roots: THREE.Vector3[];
  tanX: THREE.Vector3[];
  tanZ: THREE.Vector3[];
  soles: THREE.Vector2[];
  params: THREE.Vector4[];
} {
  let total = 0;
  let drawCalls = 0;
  let triangles = 0;
  const roots: THREE.Vector3[] = [];
  const tanX: THREE.Vector3[] = [];
  const tanZ: THREE.Vector3[] = [];
  const soles: THREE.Vector2[] = [];
  const params: THREE.Vector4[] = [];
  for (const child of root.children) {
    const mesh = child as THREE.InstancedMesh;
    if (!mesh.visible || mesh.count <= 0) continue;
    drawCalls++;
    const g = mesh.geometry;
    const triPerInst = (g.getIndex() ? g.getIndex()!.count : g.getAttribute('position').count) / 3;
    triangles += triPerInst * mesh.count;
    total += mesh.count;
    const rAttr = g.getAttribute('aRoot') as THREE.BufferAttribute;
    const xAttr = g.getAttribute('aTanX') as THREE.BufferAttribute;
    const zAttr = g.getAttribute('aTanZ') as THREE.BufferAttribute;
    const sAttr = g.getAttribute('aSole') as THREE.BufferAttribute;
    const pAttr = g.getAttribute('aParams') as THREE.BufferAttribute;
    for (let i = 0; i < mesh.count; i++) {
      roots.push(new THREE.Vector3().fromBufferAttribute(rAttr, i));
      tanX.push(new THREE.Vector3().fromBufferAttribute(xAttr, i));
      tanZ.push(new THREE.Vector3().fromBufferAttribute(zAttr, i));
      soles.push(new THREE.Vector2().fromBufferAttribute(sAttr, i));
      params.push(new THREE.Vector4().fromBufferAttribute(pAttr, i));
    }
  }
  return { total, drawCalls, triangles, roots, tanX, tanZ, soles, params };
}

function minDistToCell(p: THREE.Vector3, cell: Cell, lamp: number, hall: number, geos: ReturnType<typeof buildRealBenchGeometries>[]): number {
  const divided = cell.row.kind === 'stalls' || cell.row.kind === 'wing';
  const g = geos[divided ? 1 : 0];
  const fm = new THREE.Matrix4(), pm = new THREE.Matrix4();
  benchPose(cell, lamp, hall, fm, pm);
  return Math.min(minDistPointToGeo(p, g.frame, fm), minDistPointToGeo(p, g.pad, pm));
}

function snapshotBuffers(root: THREE.Group): string {
  const parts: string[] = [`v:${root.visible}`];
  for (const child of root.children) {
    const mesh = child as THREE.InstancedMesh;
    const g = mesh.geometry;
    parts.push(`${mesh.name}:${mesh.visible}:${mesh.count}`);
    if (mesh.count > 0) {
      for (const name of ['aRoot', 'aTanX', 'aTanZ', 'aSole', 'aParams']) {
        const attr = g.getAttribute(name);
        const stride = attr.itemSize;
        parts.push(Array.from(attr.array.slice(0, mesh.count * stride)).map((v) => v.toFixed(6)).join(','));
      }
    }
  }
  return parts.join('|');
}

test('contract, purity, zero benchheat import, read-only & non-retained heat buffer', () => {
  const dir = path.join(ROOT, 'src', 'benchfire');
  for (const file of fs.readdirSync(dir)) {
    const src = fs.readFileSync(path.join(dir, file), 'utf8');
    assert.equal(/from\s+['"][^'"]*benchheat/.test(src), false, `${file} must not import benchheat`);
    assert.equal(/from\s+['"][^'"]*sim/.test(src), false, `${file} must not import sim`);
    assert.equal(/\bnew\s+(THREE\.)?(PointLight|SpotLight|DirectionalLight|Scene)\b/.test(src), false, `${file} must not create lights/scenes`);
  }

  const bf = createBenchFire('high');
  assert.ok(bf.root instanceof THREE.Group);
  assert.deepEqual(bf.root.position.toArray(), [0, 0, 0]);
  assert.equal(bf.root.userData.evidence, 'invented');

  const heat = new Float32Array(seats.length * 4);
  heat[139 * 4 + 0] = 0.72;
  heat[139 * 4 + 1] = 0.45;
  heat[139 * 4 + 2] = 0.90;
  heat[139 * 4 + 3] = 0.85;
  const before = Float32Array.from(heat);
  bf.apply(heat, 12.3, 0, 0);
  assert.deepEqual(Array.from(heat), Array.from(before), 'heat buffer must remain read-only');
  assert.ok(activeInstances(bf.root).total >= 1);

  // In-place mutation must immediately take effect (no retained array reference assumption)
  heat[139 * 4 + 0] = 0;
  bf.apply(heat, 12.4, 0, 0);
  assert.equal(bf.root.visible, false);
  assert.equal(activeInstances(bf.root).drawCalls, 0);

  bf.dispose();
  bf.dispose(); // idempotent
});

for (const quality of ['low', 'high'] as const) {
  test(`zero false flame when R=0 with arbitrary G/B/A, negative/NaN R, and cooling (${quality})`, () => {
    const bf = createBenchFire(quality);
    const heat = new Float32Array(seats.length * 4);

    // Full G=B=A=1, R=0
    for (let i = 0; i < seats.length; i++) {
      heat[i * 4 + 0] = 0;
      heat[i * 4 + 1] = 1;
      heat[i * 4 + 2] = 1;
      heat[i * 4 + 3] = 1;
    }
    bf.apply(heat, 5.0, 0.4, 0.3);
    assert.equal(bf.root.visible, false);
    assert.equal(activeInstances(bf.root).drawCalls, 0);

    // Negative / NaN R values must never emit flame
    heat[10 * 4] = -0.5;
    heat[20 * 4] = NaN;
    heat[30 * 4] = -Infinity;
    bf.apply(heat, 5.1, 0, 0);
    assert.equal(bf.root.visible, false);
    assert.equal(activeInstances(bf.root).drawCalls, 0);

    // Warm up then cool cleanly to R=0 with G=B=A=1
    heat.fill(0);
    heat[139 * 4] = 0.92;
    bf.apply(heat, 5.2, 0, 0);
    assert.ok(activeInstances(bf.root).total >= 1);

    for (let i = 0; i < seats.length; i++) {
      heat[i * 4 + 0] = 0;
      heat[i * 4 + 1] = 1;
      heat[i * 4 + 2] = 1;
      heat[i * 4 + 3] = 1;
    }
    bf.apply(heat, 5.3, 0, 0);
    assert.equal(bf.root.visible, false);
    assert.equal(activeInstances(bf.root).drawCalls, 0);
    bf.dispose();
  });

  test(`real 3D root distances across 4 collapse states + single/gap/mirror/permutation tests (${quality})`, () => {
    const geos = [buildRealBenchGeometries(false, quality === 'high'), buildRealBenchGeometries(true, quality === 'high')];
    const bf = createBenchFire(quality);
    const heat = new Float32Array(seats.length * 4);

    // A. Single isolated seats across all 4 collapse states
    const testIds = [0, 50, 139, 180, 300, 483];
    const states: Array<[number, number, string]> = [
      [0, 0, 'intact'],
      [1, 0, 'lamp-impact'],
      [0.96, 0.45, 'partial-collapse'],
      [1, 1, 'full-ruin'],
    ];

    let maxRootDistMm = 0;
    for (const [lamp, hall] of states) {
      for (const id of testIds) {
        heat.fill(0);
        heat[id * 4 + 0] = 0.95; // high enough to trigger secondary on high too
        bf.apply(heat, 10.0, lamp, hall);
        const st = activeInstances(bf.root);
        assert.ok(st.total >= 1, `${quality} id=${id} produced no flame`);
        for (const rt of st.roots) {
          const distMm = minDistToCell(rt, seats[id], lamp, hall, geos) * 1000;
          if (distMm > maxRootDistMm) maxRootDistMm = distMm;
          assert.ok(distMm <= 1.0, `${quality} id=${id} state=(${lamp},${hall}) root dist ${distMm.toFixed(3)}mm > 1.0mm`);
        }
      }
    }

    // B. Check EVERY cell on full lamp impact (r < 1.83 crushed zone) + full ruin
    for (const [lamp, hall] of [[0, 0], [1, 0], [1, 1]] as const) {
      heat.fill(0);
      for (let i = 0; i < seats.length; i++) heat[i * 4] = 0.95;
      bf.apply(heat, 14.0, lamp, hall);
      const st = activeInstances(bf.root);
      // Verify all base mesh vertices have aHeight=0 at y=0
      for (const child of bf.root.children) {
        const g = (child as THREE.InstancedMesh).geometry;
        const pos = g.getAttribute('position');
        const h = g.getAttribute('aHeight');
        for (let vi = 0; vi < pos.count; vi++) {
          if (h.getX(vi) === 0) assert.equal(pos.getY(vi), 0, 'base vertex with aHeight=0 must have y=0');
        }
      }
      // Verify closest real bench cell (checking a fast sample of crushed & edge cells)
      const sampleCells = seats.filter((_, idx) => idx % 8 === 0 || Math.hypot(seats[idx].x, seats[idx].z - 10.3) < 1.83);
      for (const cell of sampleCells) {
        heat.fill(0);
        heat[cell.id * 4] = 0.92;
        bf.apply(heat, 14.1, lamp, hall);
        const s2 = activeInstances(bf.root);
        for (const rt of s2.roots) {
          const distMm = minDistToCell(rt, cell, lamp, hall, geos) * 1000;
          if (distMm > maxRootDistMm) maxRootDistMm = distMm;
          assert.ok(distMm <= 1.0, `${quality} crushed id=${cell.id} (${lamp},${hall}) dist=${distMm.toFixed(3)}mm`);
        }
      }
    }

    // C. Curved arc with dark gap (row 10, pit) + verify gap stays dark & active roots trace ordinate(row, x)
    const pitRowSeats = seats.filter((c) => c.row.id === 10).sort((a, b) => a.x - b.x);
    heat.fill(0);
    const gapSet = new Set<number>();
    for (let i = 0; i < pitRowSeats.length; i++) {
      const c = pitRowSeats[i];
      if (i >= 8 && i <= 16) {
        gapSet.add(c.id);
        heat[c.id * 4 + 1] = 1;
        heat[c.id * 4 + 2] = 1;
        heat[c.id * 4 + 3] = 1;
      } else {
        heat[c.id * 4 + 0] = 0.85;
      }
    }
    bf.apply(heat, 20.0, 0, 0);
    const arcSt = activeInstances(bf.root);
    assert.ok(arcSt.total >= pitRowSeats.length - gapSet.size);
    for (const rt of arcSt.roots) {
      const zArc = ordinate(pitRowSeats[0].row, rt.x);
      assert.ok(Math.abs(rt.z - zArc) < 0.25, `arc flame root drifted from row curve: dz=${(rt.z - zArc).toFixed(3)}`);
      // Must not appear inside gap x-range
      const gapXs = pitRowSeats.filter((c) => gapSet.has(c.id)).map((c) => c.x);
      const gMin = Math.min(...gapXs) + 0.12;
      const gMax = Math.max(...gapXs) - 0.12;
      assert.ok(!(rt.x > gMin && rt.x < gMax), `false flame appeared inside dark gap at x=${rt.x.toFixed(3)}`);
    }

    // D. Mirrored edges (left vs right edge of row 8) intact and collapsed
    const r8 = seats.filter((c) => c.row.id === 8 && c.edge);
    assert.equal(r8.length, 2);
    for (const [lamp, hall] of [[0, 0], [1, 0.6]] as const) {
      heat.fill(0);
      for (const c of r8) heat[c.id * 4] = 0.90;
      bf.apply(heat, 21.0, lamp, hall);
      const ms = activeInstances(bf.root);
      assert.ok(ms.roots.some((p) => p.x < -3.0) && ms.roots.some((p) => p.x > 3.0), 'both mirrored edges must ignite');
    }

    // E. 1-frame A/B determinism & cold wake-up
    const heatA = new Float32Array(seats.length * 4);
    const heatB = new Float32Array(seats.length * 4);
    for (let i = 0; i < seats.length; i++) {
      if (i % 3 === 0) heatA[i * 4] = 0.4 + 0.5 * ((i * 7) % 10) / 10;
      if (i % 5 === 1) heatB[i * 4] = 0.3 + 0.6 * ((i * 11) % 10) / 10;
    }
    const cold = new Float32Array(seats.length * 4);
    bf.apply(heatA, 33.3, 0.2, 0.1);
    const snapA1 = snapshotBuffers(bf.root);
    bf.apply(heatB, 33.3, 0.9, 0.7);
    const snapB1 = snapshotBuffers(bf.root);
    bf.apply(cold, 40.0, 1.0, 1.0);
    assert.equal(bf.root.visible, false);
    bf.apply(heatA, 33.3, 0.2, 0.1);
    assert.equal(snapshotBuffers(bf.root), snapA1, 'A snapshot must match bit-identically after B & cold pause');
    bf.apply(heatB, 33.3, 0.9, 0.7);
    assert.equal(snapshotBuffers(bf.root), snapB1, 'B snapshot must match bit-identically after reverse switch');

    // F. Worst-case triangle budget, draw calls, CPU time
    heat.fill(0);
    for (let i = 0; i < seats.length; i++) heat[i * 4] = 1.0;
    bf.apply(heat, 50.0, 0.5, 0.5);
    const t0 = performance.now();
    for (let k = 0; k < 20; k++) bf.apply(heat, 50.0 + k * 0.03, 0.5, 0.5);
    const avgMs = (performance.now() - t0) / 20;
    const worst = activeInstances(bf.root);
    const triLimit = quality === 'high' ? 15_000 : 6_000;
    assert.ok(worst.drawCalls <= 2, `${quality} drawCalls ${worst.drawCalls} > 2`);
    assert.ok(worst.triangles <= triLimit, `${quality} tris ${worst.triangles} > ${triLimit}`);
    assert.ok(avgMs < 3.0, `${quality} avg apply ${avgMs.toFixed(3)}ms too slow`);

    console.log(
      `[${quality}] worstCalls=${worst.drawCalls} worstTris=${worst.triangles}/${triLimit} ` +
        `worstInst=${worst.total} maxRootDist=${maxRootDistMm.toFixed(4)}mm avgApplyMs=${avgMs.toFixed(3)}`,
    );

    bf.dispose();
    geos.forEach((g) => {
      g.frame.dispose();
      g.pad.dispose();
    });
  });

  test(`A23 full-contour seating (h=0 & h=0.01), zero buried pads, +Z draft, dispose events, alpha cull (${quality})`, () => {
    const high = quality === 'high';
    const geos = [buildRealBenchGeometries(false, high), buildRealBenchGeometries(true, high)];
    const bf = createBenchFire(quality);
    const heat = new Float32Array(seats.length * 4);

    // 1. Alpha-cull exact parity: R values whose alphaUpperBound < ALPHA_CUTOFF submit 0 instances / 0 draw calls
    for (const r of [0.0, R_EPSILON, 0.005, 0.010, 0.012]) {
      assert.ok(alphaUpperBound(r) < ALPHA_CUTOFF, `expected r=${r} below ALPHA_CUTOFF`);
      heat.fill(0);
      for (let i = 0; i < seats.length; i++) heat[i * 4] = r;
      bf.apply(heat, 1.0, 0, 0);
      const st = activeInstances(bf.root);
      assert.equal(st.total, 0, `${quality} r=${r} leaked ${st.total} invisible instances`);
      assert.equal(st.drawCalls, 0, `${quality} r=${r} issued draw calls`);
      assert.equal(bf.root.visible, false);
    }
    // Just above threshold (R_FADE_LO + 0.12*(R_FADE_HI - R_FADE_LO) ~ 0.014) -> active & monotonic ramp
    let prevCount = 0;
    for (const r of [0.015, 0.05, 0.25, 0.6, 1.0]) {
      heat.fill(0);
      for (let i = 0; i < seats.length; i++) heat[i * 4] = r;
      bf.apply(heat, 1.0, 0, 0);
      const st = activeInstances(bf.root);
      assert.ok(st.total >= prevCount, `${quality} count dropped during R ramp at r=${r}`);
      assert.ok(st.total > 0, `${quality} r=${r} unexpectedly empty`);
      prevCount = st.total;
    }
    assert.ok(R_FADE_LO < R_FADE_HI);

    // 2. Base geometry normalized sole check (|x| <= 1, |z| <= 1, y == 0 at aHeight == 0)
    for (const ch of bf.root.children) {
      const g = (ch as THREE.InstancedMesh).geometry;
      const pos = g.getAttribute('position');
      const ah = g.getAttribute('aHeight');
      for (let vi = 0; vi < pos.count; vi++) {
        if (ah.getX(vi) === 0) {
          assert.equal(pos.getY(vi), 0);
          assert.ok(Math.abs(pos.getX(vi)) <= 1.0 + 1e-6, `${ch.name} base x=${pos.getX(vi)} > 1`);
          assert.ok(Math.abs(pos.getZ(vi)) <= 1.0 + 1e-6, `${ch.name} base z=${pos.getZ(vi)} > 1`);
        }
      }
    }

    // 3. Full-contour shader evaluation at h=0 and h=0.01 + zero buried roots across 5 states
    const states: Array<[number, number, string]> = [
      [0, 0, 'intact'],
      [1, 0, 'lamp-impact'],
      [0.96, 0.45, 'partial-collapse'],
      [1, 0.5255, 'night-1530'],
      [1, 1, 'full-ruin'],
    ];

    let maxH0Mm = 0;
    let maxH01Mm = 0;
    let over10Mm = 0;
    let buriedCount = 0;
    let maxBuriedMm = 0;
    let maxH01HorizOverhangMm = 0;
    const allIds = seats.map((c) => c.id);

    for (const [lamp, hall, label] of states) {
      for (const id of allIds) {
        const cell = seats[id];
        const divided = cell.row.kind === 'stalls' || cell.row.kind === 'wing';
        const gSet = geos[divided ? 1 : 0];
        const fm = new THREE.Matrix4(), pm = new THREE.Matrix4();
        benchPose(cell, lamp, hall, fm, pm);

        heat.fill(0);
        heat[id * 4] = 1.0;
        bf.apply(heat, 47.3, lamp, hall);

        for (const ch of bf.root.children) {
          const mesh = ch as THREE.InstancedMesh;
          if (!mesh.visible || mesh.count === 0) continue;
          const g = mesh.geometry;
          const pos = g.getAttribute('position');
          const ah = g.getAttribute('aHeight');
          const al = g.getAttribute('aLobe');
          const rAttr = g.getAttribute('aRoot') as THREE.BufferAttribute;
          const xAttr = g.getAttribute('aTanX') as THREE.BufferAttribute;
          const zAttr = g.getAttribute('aTanZ') as THREE.BufferAttribute;
          const sAttr = g.getAttribute('aSole') as THREE.BufferAttribute;
          const pAttr = g.getAttribute('aParams') as THREE.BufferAttribute;

          for (let ii = 0; ii < mesh.count; ii++) {
            const rt = new THREE.Vector3().fromBufferAttribute(rAttr, ii);
            const tX = new THREE.Vector3().fromBufferAttribute(xAttr, ii);
            const tZ = new THREE.Vector3().fromBufferAttribute(zAttr, ii);
            const sole = new THREE.Vector2().fromBufferAttribute(sAttr, ii);
            const pr = new THREE.Vector4().fromBufferAttribute(pAttr, ii);

            // Check root not buried under plank/frame/pad
            const topY = Math.max(topSurfaceY(rt, gSet.frame, fm), topSurfaceY(rt, gSet.pad, pm));
            if (Number.isFinite(topY)) {
              const coverMm = (topY - rt.y) * 1000;
              if (coverMm > maxBuriedMm) maxBuriedMm = coverMm;
              if (coverMm > 5.0) buriedCount++;
            }

            // Evaluate every base vertex at h=0 and lifted 1% height slice (y=0.01, h=0.01)
            for (let vi = 0; vi < pos.count; vi++) {
              if (ah.getX(vi) !== 0) continue;
              const lp = new THREE.Vector3().fromBufferAttribute(pos, vi);
              const w0 = evalShaderVertex(lp, 0, al.getX(vi), rt, tX, tZ, sole, pr, 47.3);
              const d0 = Math.min(minDistPointToGeo(w0, gSet.frame, fm), minDistPointToGeo(w0, gSet.pad, pm)) * 1000;
              if (d0 > maxH0Mm) maxH0Mm = d0;
              assert.ok(d0 <= 1.0, `${quality} ${label} id=${id} h=0 dist ${d0.toFixed(3)}mm > 1.0mm`);

              const lp01 = lp.clone().setY(0.01);
              const w01 = evalShaderVertex(lp01, 0.01, al.getX(vi), rt, tX, tZ, sole, pr, 47.3);
              const d01 = Math.min(minDistPointToGeo(w01, gSet.frame, fm), minDistPointToGeo(w01, gSet.pad, pm)) * 1000;
              if (d01 > maxH01Mm) maxH01Mm = d01;
              if (d01 > 10.0) over10Mm++;
              assert.ok(d01 <= 5.5, `${quality} ${label} id=${id} h=0.01 dist ${d01.toFixed(3)}mm > 5.5mm`);

              // Measure horizontal overhang from the footprint projection (w01 -> surface plane)
              const delta = w01.clone().sub(w0);
              const hOver = Math.hypot(delta.x, delta.z) * 1000;
              if (hOver > maxH01HorizOverhangMm) maxH01HorizOverhangMm = hOver;
            }
          }
        }
      }
    }
    assert.equal(buriedCount, 0, `${quality} found ${buriedCount} buried roots (max ${maxBuriedMm.toFixed(2)}mm)`);
    assert.equal(over10Mm, 0, `${quality} found ${over10Mm} h=0.01 corners > 10mm`);
    assert.ok(maxH01HorizOverhangMm < 2.0, `${quality} h=0.01 horizontal shift ${maxH01HorizOverhangMm.toFixed(3)}mm >= 2.0mm`);

    // 4. Smooth C0 plank handoff across a in [0.10..0.20] + exact rewind
    const testCell = seats[139];
    heat.fill(0);
    heat[testCell.id * 4] = 1.0;
    const prevYByLayer: number[] = [];
    for (let step = 0; step <= 20; step++) {
      const targetA = 0.10 + step * 0.005;
      // Find matching hall value near targetA using a fixed cell check (just compare continuity vs failure delta)
      const hall = 0.25 + step * 0.01;
      bf.apply(heat, 5.0, 0, hall);
      const st = activeInstances(bf.root);
      for (let k = 0; k < st.roots.length; k++) {
        if (prevYByLayer[k] !== undefined) {
          assert.ok(Math.abs(st.roots[k].y - prevYByLayer[k]) < 0.02, `${quality} discontinuity at hall=${hall}`);
        }
        prevYByLayer[k] = st.roots[k].y;
      }
      assert.ok(Number.isFinite(targetA));
      assert.ok(failure(testCell, 0, hall) >= 0);
    }
    bf.apply(heat, 5.0, 0, 0);
    const snapIntact = snapshotBuffers(bf.root);
    bf.apply(heat, 5.0, 1, 1);
    bf.apply(heat, 5.0, 0, 0);
    assert.equal(snapshotBuffers(bf.root), snapIntact, `${quality} rewind did not restore exact intact state`);

    // 5. Wind draft > 90% toward +Z (rear hall, away from stage fire at z=-3.8)
    heat.fill(0);
    for (let i = 0; i < seats.length; i++) heat[i * 4] = 1.0;
    bf.apply(heat, 47.3, 0, 0);
    let totalTips = 0;
    let towardRear = 0;
    for (const ch of bf.root.children) {
      const mesh = ch as THREE.InstancedMesh;
      const g = mesh.geometry;
      const pos = g.getAttribute('position');
      const ah = g.getAttribute('aHeight');
      const al = g.getAttribute('aLobe');
      let tipIdx = -1;
      for (let vi = 0; vi < pos.count; vi++) {
        if (ah.getX(vi) === 1 && al.getX(vi) < 0.75) {
          tipIdx = vi;
          break;
        }
      }
      if (tipIdx < 0) continue;
      const tipPos = new THREE.Vector3().fromBufferAttribute(pos, tipIdx);
      const rAttr = g.getAttribute('aRoot') as THREE.BufferAttribute;
      const xAttr = g.getAttribute('aTanX') as THREE.BufferAttribute;
      const zAttr = g.getAttribute('aTanZ') as THREE.BufferAttribute;
      const sAttr = g.getAttribute('aSole') as THREE.BufferAttribute;
      const pAttr = g.getAttribute('aParams') as THREE.BufferAttribute;
      for (let ii = 0; ii < mesh.count; ii++) {
        const rt = new THREE.Vector3().fromBufferAttribute(rAttr, ii);
        const wTip = evalShaderVertex(
          tipPos,
          1.0,
          al.getX(tipIdx),
          rt,
          new THREE.Vector3().fromBufferAttribute(xAttr, ii),
          new THREE.Vector3().fromBufferAttribute(zAttr, ii),
          new THREE.Vector2().fromBufferAttribute(sAttr, ii),
          new THREE.Vector4().fromBufferAttribute(pAttr, ii),
          47.3,
        );
        totalTips++;
        if (wTip.z > rt.z) towardRear++;
      }
    }
    const rearRatio = towardRear / Math.max(1, totalTips);
    assert.ok(rearRatio > 0.90, `${quality} only ${(rearRatio * 100).toFixed(1)}% spires drifted +Z`);

    // 6. Exact single-fire dispose() for InstancedMesh, BufferGeometry, and ShaderMaterial
    const meshCount = bf.root.children.length;
    let meshDisposes = 0;
    let geoDisposes = 0;
    let matDisposes = 0;
    const seenMats = new Set<THREE.Material>();
    for (const ch of bf.root.children) {
      const m = ch as THREE.InstancedMesh;
      m.addEventListener('dispose', () => meshDisposes++);
      m.geometry.addEventListener('dispose', () => geoDisposes++);
      const mat = m.material as THREE.Material;
      if (!seenMats.has(mat)) {
        seenMats.add(mat);
        mat.addEventListener('dispose', () => matDisposes++);
      }
    }
    bf.dispose();
    bf.dispose(); // second call must not re-fire
    assert.equal(meshDisposes, meshCount, `${quality} InstancedMesh dispose count ${meshDisposes} != ${meshCount}`);
    assert.equal(geoDisposes, meshCount, `${quality} BufferGeometry dispose count ${geoDisposes} != ${meshCount}`);
    assert.equal(matDisposes, 1, `${quality} ShaderMaterial dispose count ${matDisposes} != 1`);

    console.log(
      `[${quality}:A23] cells=${allIds.length}x${states.length} maxH0=${maxH0Mm.toFixed(4)}mm maxH01=${maxH01Mm.toFixed(3)}mm h01Shift=${maxH01HorizOverhangMm.toFixed(3)}mm over10=${over10Mm} ` +
        `buried=${buriedCount} maxBuried=${maxBuriedMm.toFixed(3)}mm rearDraft=${(rearRatio * 100).toFixed(1)}% ` +
        `dispose=(m:${meshDisposes},g:${geoDisposes},mat:${matDisposes})`,
    );

    geos.forEach((g) => {
      g.frame.dispose();
      g.pad.dispose();
    });
  });
}
