/** A19 Node unit, convexity, manifold & landing-contact regression tests (`tests/glasswork/glasswork.test.ts`).
 *  Verifies BOTH `createPendant(quality)` (`src/glasswork/index.ts`) and `createGlassChip(quality)`
 *  (`src/glasswork/chip.ts`) on `low` and `high`:
 *    - Contract, non-indexed, metadata, exact attributes (`color` required on pendant, FORBIDDEN on chip)
 *    - Finiteness & triangle budgets (pendant: 60/24; chip: 20/14)
 *    - Exact anchors & bounds (pendant: [0,0,0], [0,0.22,0], r<=0.0715; chip: [-1,1]^3, y=[-1,1], z=[-0.55,1], xSpan>=1.35)
 *    - Flat outward face normals, non-zero areas, positive signed volume, Euler V - E + F = 2
 *    - STRICT 3D convexity: every vertex satisfies `dot(n, v - a) <= 1e-6` for EVERY face, 0 concave edges
 *    - Chip planar rest face on z=-0.55 strictly containing (0,0) in XY, lands flat under `rotateX(-PI/2)`
 *    - Chip asymmetry (not symmetric under X/Z reflection or 90° Y rotation)
 *    - Silhouette area >= original octahedron on both qualities
 *    - Confirms archived A18 baseline reproduces the reported concave-edge defect (8 low / 18 high)
 *    - Bit-identical determinism, instance independence & safe disposal */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BufferGeometry, Vector3 } from 'three';
import { createPendant } from '../../src/glasswork';
import { createGlassChip } from '../../src/glasswork/chip';
import {
  auditConvexity,
  createA18Pendant,
  createOriginalOctahedron,
  measureSilhouetteAreaAtAzimuth,
} from '../../tools/glasswork/candidates';
import type { Quality } from '../../src/contracts';

/** Verify `(0,0)` lies strictly inside convex CCW 2D polygon and return minimum edge margin. */
function originMarginInConvex2D(pts: [number, number][]): number {
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const ordered = [...pts].sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  let minMargin = Infinity;
  for (let i = 0; i < ordered.length; i++) {
    const a = ordered[i];
    const b = ordered[(i + 1) % ordered.length];
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const el = Math.hypot(ex, ey);
    // Inward normal for CCW polygon in XY is (-ey/el, ex/el)
    const dist = (-ey / el) * (0 - a[0]) + (ex / el) * (0 - a[1]);
    if (dist < minMargin) minMargin = dist;
  }
  return minMargin;
}

/** Check whether a point set is invariant under an orthogonal 3D transform (within tol). */
function isSymmetricUnder(pts: Vector3[], fn: (v: Vector3) => Vector3, tol = 1e-3): boolean {
  for (const p of pts) {
    const q = fn(p);
    if (!pts.some((r) => r.distanceTo(q) <= tol)) return false;
  }
  return true;
}

for (const q of ['low', 'high'] as Quality[]) {
  test(`A19 pendant ${q}: contract, anchors, radius, flat normals, closed 2-manifold, STRICT convexity & silhouette`, () => {
    const geo = createPendant(q);
    try {
      assert.ok(geo instanceof BufferGeometry);
      assert.equal(geo.index, null, `${q}: must be non-indexed`);
      assert.equal(geo.userData?.evidence, 'invented');
      assert.ok(typeof geo.userData?.basis === 'string' && geo.userData.basis.length > 8);

      const pos = geo.getAttribute('position');
      const nrm = geo.getAttribute('normal');
      const uv = geo.getAttribute('uv');
      const col = geo.getAttribute('color');
      assert.ok(pos && nrm && uv && col, `${q}: missing required attributes`);
      assert.equal(nrm.count, pos.count);
      assert.equal(uv.count, pos.count);
      assert.equal(col.count, pos.count);
      assert.ok(pos.count > 0 && pos.count % 3 === 0);

      const triCount = pos.count / 3;
      const triLimit = q === 'high' ? 60 : 24;
      assert.ok(triCount <= triLimit, `${q}: triangles ${triCount} > ${triLimit}`);

      for (let i = 0; i < pos.count; i++) {
        for (let k = 0; k < 3; k++) {
          assert.ok(Number.isFinite(pos.array[i * 3 + k]));
          assert.ok(Number.isFinite(nrm.array[i * 3 + k]));
          const cv = col.array[i * 3 + k];
          assert.ok(Number.isFinite(cv) && cv >= 0.70 && cv <= 1.0);
        }
        assert.ok(Number.isFinite(uv.array[i * 2]) && Number.isFinite(uv.array[i * 2 + 1]));
      }

      let minY = Infinity, maxY = -Infinity, maxR = 0;
      let hasBottom = false, hasTop = false;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        const r = Math.hypot(x, z);
        if (r > maxR) maxR = r;
        if (Math.hypot(x, y, z) <= 1e-6) hasBottom = true;
        if (Math.hypot(x, y - 0.22, z) <= 1e-6) hasTop = true;
      }
      assert.ok(Math.abs(minY) <= 1e-6);
      assert.ok(Math.abs(maxY - 0.22) <= 1e-6);
      assert.ok(hasBottom && hasTop);
      assert.ok(maxR <= 0.0715 + 1e-6 && maxR >= 0.060);

      // Flat outward normals & non-zero triangle area
      const a = new Vector3(), b = new Vector3(), c = new Vector3(), fn = new Vector3(), sn = new Vector3();
      for (let i = 0; i < pos.count; i += 3) {
        a.fromBufferAttribute(pos, i);
        b.fromBufferAttribute(pos, i + 1);
        c.fromBufferAttribute(pos, i + 2);
        fn.subVectors(b, a).cross(new Vector3().subVectors(c, a));
        assert.ok(fn.length() * 0.5 > 1e-7, `${q}: degenerate tri ${i / 3}`);
        fn.normalize();
        for (let k = 0; k < 3; k++) {
          sn.fromBufferAttribute(nrm, i + k);
          assert.ok(Math.abs(sn.length() - 1) <= 1e-5);
          assert.ok(sn.distanceTo(fn) <= 1e-5);
        }
      }

      // STRICT 3D convexity + closed 2-manifold
      const cvx = auditConvexity(geo);
      assert.equal(cvx.openEdges, 0, `${q}: open edges`);
      assert.equal(cvx.duplicateDirectedEdges, 0, `${q}: duplicate directed edges`);
      assert.equal(cvx.euler, 2, `${q}: Euler=${cvx.euler} != 2`);
      assert.ok(cvx.signedVolume > 1e-5, `${q}: signedVolume=${cvx.signedVolume}`);
      assert.ok(cvx.maxHalfSpaceDot <= 1e-6, `${q}: half-space violation ${cvx.maxHalfSpaceDot}`);
      assert.equal(cvx.badHalfSpaceFaces, 0, `${q}: badHalfSpaceFaces=${cvx.badHalfSpaceFaces}`);
      assert.equal(cvx.concaveEdges, 0, `${q}: concaveEdges=${cvx.concaveEdges} (max=${cvx.maxConcaveDeg}°)`);

      // Silhouette >= original octahedron
      const orig = createOriginalOctahedron();
      try {
        let origSum = 0, newSum = 0;
        for (let k = 0; k < 12; k++) {
          const az = (k / 12) * Math.PI;
          origSum += measureSilhouetteAreaAtAzimuth(orig, az, 120);
          newSum += measureSilhouetteAreaAtAzimuth(geo, az, 120);
        }
        const ratio = newSum / origSum;
        assert.ok(ratio >= 1.0, `${q}: silhouette ratio ${ratio.toFixed(3)} < 1.0`);
        console.log(
          `A19 PENDANT ${q} OK: tris=${triCount}/${triLimit}, V=${cvx.uniqueVerts}, E=${cvx.undirectedEdges}, maxDot=${cvx.maxHalfSpaceDot}, concave=${cvx.concaveEdges}, vol=${(cvx.signedVolume * 1e6).toFixed(1)} cm³, sil=${(ratio * 100).toFixed(1)}%`,
        );
      } finally {
        orig.dispose();
      }
    } finally {
      geo.dispose();
    }
  });

  test(`A19 regression guard: archived A18 ${q} reproduces reported concave edges`, () => {
    const a18 = createA18Pendant(q);
    try {
      const cvx = auditConvexity(a18);
      const expectedConcave = q === 'low' ? 8 : 18;
      assert.equal(cvx.concaveEdges, expectedConcave, `A18 ${q} concave=${cvx.concaveEdges} != ${expectedConcave}`);
      assert.ok(cvx.badHalfSpaceFaces > 0);
      console.log(`A18 ARCHIVE ${q}: badFaces=${cvx.badHalfSpaceFaces}/${cvx.faces}, concave=${cvx.concaveEdges}, maxConcaveDeg=${cvx.maxConcaveDeg}°`);
    } finally {
      a18.dispose();
    }
  });

  test(`A19 chip ${q}: contract, NO color attr, bounds, planar rest face z=-0.55, asymmetry & STRICT convexity`, () => {
    const geo = createGlassChip(q);
    try {
      assert.ok(geo instanceof BufferGeometry);
      assert.equal(geo.index, null, `${q}: chip must be non-indexed`);
      assert.equal(geo.userData?.evidence, 'invented');
      assert.ok(typeof geo.userData?.basis === 'string' && geo.userData.basis.length > 8);

      const pos = geo.getAttribute('position');
      const nrm = geo.getAttribute('normal');
      const uv = geo.getAttribute('uv');
      assert.ok(pos && nrm && uv, `${q}: chip missing position/normal/uv`);
      assert.equal(geo.getAttribute('color'), undefined, `${q}: chip MUST NOT have color attribute`);
      assert.equal(nrm.count, pos.count);
      assert.equal(uv.count, pos.count);
      assert.ok(pos.count > 0 && pos.count % 3 === 0);

      const triCount = pos.count / 3;
      const triLimit = q === 'high' ? 20 : 14;
      assert.ok(triCount <= triLimit, `${q}: chip tris ${triCount} > ${triLimit}`);

      let minX = Infinity, maxX = -Infinity;
      let minY = Infinity, maxY = -Infinity;
      let minZ = Infinity, maxZ = -Infinity;
      const uniq = new Map<string, Vector3>();

      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
        assert.ok(Number.isFinite(nrm.getX(i)) && Number.isFinite(nrm.getY(i)) && Number.isFinite(nrm.getZ(i)));
        assert.ok(Number.isFinite(uv.getX(i)) && Number.isFinite(uv.getY(i)));
        assert.ok(x >= -1 - 1e-6 && x <= 1 + 1e-6);
        assert.ok(y >= -1 - 1e-6 && y <= 1 + 1e-6);
        assert.ok(z >= -1 - 1e-6 && z <= 1 + 1e-6);
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
        const k = `${Math.round(x * 1e6)},${Math.round(y * 1e6)},${Math.round(z * 1e6)}`;
        if (!uniq.has(k)) uniq.set(k, new Vector3(x, y, z));
      }

      assert.ok(Math.abs(minY + 1) <= 1e-6, `${q}: minY=${minY} != -1`);
      assert.ok(Math.abs(maxY - 1) <= 1e-6, `${q}: maxY=${maxY} != 1`);
      assert.ok(Math.abs(minZ + 0.55) <= 1e-6, `${q}: minZ=${minZ} != -0.55`);
      assert.ok(maxZ >= 0.55 && maxZ <= 1.0 + 1e-6, `${q}: maxZ=${maxZ} outside [0.55, 1]`);
      assert.ok(maxX - minX >= 1.35 - 1e-6, `${q}: xSpan=${maxX - minX} < 1.35`);

      // Planar rest face z = -0.55; all non-rest vertices strictly z > -0.55
      const restPts: [number, number][] = [];
      let nonRestCount = 0;
      for (const v of uniq.values()) {
        if (Math.abs(v.z + 0.55) <= 1e-6) restPts.push([v.x, v.y]);
        else {
          nonRestCount++;
          assert.ok(v.z > -0.55 + 1e-4, `${q}: vertex too close to rest plane z=${v.z}`);
        }
      }
      assert.ok(restPts.length >= 3 && nonRestCount >= 3);
      const margin = originMarginInConvex2D(restPts);
      assert.ok(margin > 0.15, `${q}: origin (0,0) not solidly inside XY rest face (margin=${margin.toFixed(3)})`);

      // Check flat outward normals + rest face normal (0,0,-1) + rotateX(-PI/2) landing contact!
      const a = new Vector3(), b = new Vector3(), c = new Vector3(), fn = new Vector3(), sn = new Vector3();
      let restTris = 0;
      for (let i = 0; i < pos.count; i += 3) {
        a.fromBufferAttribute(pos, i);
        b.fromBufferAttribute(pos, i + 1);
        c.fromBufferAttribute(pos, i + 2);
        fn.subVectors(b, a).cross(new Vector3().subVectors(c, a));
        assert.ok(fn.length() * 0.5 > 1e-4, `${q}: degenerate chip tri ${i / 3}`);
        fn.normalize();
        for (let k = 0; k < 3; k++) {
          sn.fromBufferAttribute(nrm, i + k);
          assert.ok(Math.abs(sn.length() - 1) <= 1e-5);
          assert.ok(sn.distanceTo(fn) <= 1e-5);
        }
        if (Math.abs(a.z + 0.55) <= 1e-6 && Math.abs(b.z + 0.55) <= 1e-6 && Math.abs(c.z + 0.55) <= 1e-6) {
          restTris++;
          assert.ok(fn.distanceTo(new Vector3(0, 0, -1)) <= 1e-5, `${q}: rest face normal not (0,0,-1)`);
          // After rotateX(-PI/2): (x, y, z) -> (x, z, -y); normal (0, 0, -1) -> (0, -1, 0)!
          const rotN = fn.clone().applyAxisAngle(new Vector3(1, 0, 0), -Math.PI * 0.5);
          assert.ok(rotN.distanceTo(new Vector3(0, -1, 0)) <= 1e-5);
        }
      }
      assert.ok(restTris >= 1);

      // Asymmetry check (not a symmetric octahedron / mini pear)
      const ptList = [...uniq.values()];
      assert.equal(isSymmetricUnder(ptList, (v) => new Vector3(-v.x, v.y, v.z)), false, `${q}: chip is X-symmetric`);
      assert.equal(isSymmetricUnder(ptList, (v) => new Vector3(v.x, v.y, -v.z)), false, `${q}: chip is Z-symmetric`);
      assert.equal(isSymmetricUnder(ptList, (v) => new Vector3(-v.z, v.y, v.x)), false, `${q}: chip is 90°-Y-symmetric`);

      // Strict 3D convexity & closed 2-manifold
      const cvx = auditConvexity(geo);
      assert.equal(cvx.openEdges, 0);
      assert.equal(cvx.duplicateDirectedEdges, 0);
      assert.equal(cvx.euler, 2);
      assert.ok(cvx.signedVolume > 0.1);
      assert.ok(cvx.maxHalfSpaceDot <= 1e-6, `${q}: chip half-space violation ${cvx.maxHalfSpaceDot}`);
      assert.equal(cvx.badHalfSpaceFaces, 0);
      assert.equal(cvx.concaveEdges, 0);

      console.log(
        `A19 CHIP ${q} OK: tris=${triCount}/${triLimit}, V=${cvx.uniqueVerts}, E=${cvx.undirectedEdges}, xSpan=${(maxX - minX).toFixed(2)}, z=[${minZ},${maxZ}], restVerts=${restPts.length}, originMargin=${margin.toFixed(3)}, maxDot=${cvx.maxHalfSpaceDot}, concave=0`,
      );
    } finally {
      geo.dispose();
    }
  });
}

test('A19 determinism, independence & disposal for both pendant and chip', () => {
  for (const q of ['low', 'high'] as Quality[]) {
    for (const [label, mk] of [['pendant', createPendant], ['chip', createGlassChip]] as const) {
      const a = mk(q);
      const b = mk(q);
      try {
        const attrs = label === 'pendant' ? (['position', 'normal', 'uv', 'color'] as const) : (['position', 'normal', 'uv'] as const);
        for (const attr of attrs) {
          const aa = a.getAttribute(attr).array as Float32Array;
          const bb = b.getAttribute(attr).array as Float32Array;
          assert.equal(aa.length, bb.length);
          for (let i = 0; i < aa.length; i++) assert.equal(aa[i], bb[i]);
        }
        const posA = a.getAttribute('position') as { array: Float32Array };
        const origX0 = posA.array[0];
        posA.array[0] = 999;
        assert.equal((b.getAttribute('position') as { array: Float32Array }).array[0], origX0);
        a.dispose();
        a.dispose();
        assert.ok(b.getAttribute('position').count > 0);
      } finally {
        a.dispose();
        b.dispose();
      }
    }
  }
});
