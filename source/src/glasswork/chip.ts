/** A19 — Asymmetrical strictly convex broken crystal fragment for airborne Cascade (`src/glasswork/chip.ts`).
 *  Artistic reconstruction (`evidence = 'invented'`, no historical original claim).
 *  Replaces `new OctahedronGeometry(1)` in `src/director/cascade.ts` (one instanced draw call:
 *  211 fragments high / 107 low, pre-scale roughly [0.63b, 1.83b, 0.56b]).
 *
 *  Contract:
 *    - Local bounds strictly inside [-1, 1]^3; `minY = -1`, `maxY = 1`, `maxZ in [0.55, 1]`, `xSpan >= 1.35`
 *    - Planar rest face on `z = -0.55`; all other vertices strictly `z > -0.55`
 *    - XY projection of the rest face strictly contains `(0, 0)` (lands flat under `rotateX(-PI/2)`)
 *    - Closed, strictly convex, asymmetrical oriented 2-manifold (`V - E + F = 2`, 0 concave edges)
 *    - Non-indexed: `position`, flat outward `normal`, finite `uv` ONLY — NO `color` attribute
 *      (color is driven by `InstancedMesh.setColorAt` in Cascade)
 *    - Triangle budgets: `high <= 20` (18 tris), `low <= 14` (12 tris) */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { Quality } from '../contracts';

const HIGH_POINTS: readonly (readonly [number, number, number])[] = [
  // Planar rest face on z = -0.55 (5 asymmetric vertices enclosing (0, 0))
  [-0.64, -0.46, -0.55],
  [ 0.58, -0.52, -0.55],
  [ 0.80,  0.16, -0.55],
  [ 0.12,  0.62, -0.55],
  [-0.72,  0.34, -0.55],
  // Broken sharp bottom tip (minY = -1) & oblique fractured top apex (maxY = +1)
  [ 0.08, -1.00, -0.14],
  [-0.22,  1.00,  0.06],
  // Remnant front cut-crystal ridge & oblique break planes (z > -0.55, maxZ = 0.86)
  [ 0.26, -0.22,  0.86],
  [-0.44, -0.10,  0.58],
  [-0.14,  0.48,  0.66],
  [ 0.52,  0.28,  0.34],
];

const LOW_POINTS: readonly (readonly [number, number, number])[] = [
  // Planar rest face on z = -0.55 (4 asymmetric vertices enclosing (0, 0))
  [-0.68, -0.44, -0.55],
  [ 0.64, -0.48, -0.55],
  [ 0.78,  0.32, -0.55],
  [-0.58,  0.52, -0.55],
  // Broken bottom tip (minY = -1) & oblique top apex (maxY = +1)
  [ 0.08, -1.00, -0.14],
  [-0.22,  1.00,  0.06],
  // Asymmetric front cut-crystal ridge (maxZ = 0.86)
  [ 0.24, -0.18,  0.86],
  [-0.36,  0.38,  0.62],
];

/** Exact deterministic 3D convex hull via face-plane enumeration (N <= 16).
 *  Guarantees `dot(n, v - a) <= 1e-6`, 0 concave edges, flat outward normals & `V - E + F = 2`. */
function buildConvexHullGeometry(
  rawPts: readonly (readonly [number, number, number])[],
  basis: string,
): BufferGeometry {
  const pts = rawPts.map((p) => new Vector3(p[0], p[1], p[2]));
  const n = pts.length;
  const eps = 1e-7;

  const centroid = new Vector3();
  for (const p of pts) centroid.add(p);
  centroid.multiplyScalar(1 / n);

  interface HullPlane {
    n: Vector3;
    d: number;
    verts: number[];
  }
  const planes: HullPlane[] = [];
  const ab = new Vector3();
  const ac = new Vector3();
  const tmp = new Vector3();

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        ab.subVectors(pts[j], pts[i]);
        ac.subVectors(pts[k], pts[i]);
        const nr = new Vector3().crossVectors(ab, ac);
        const len = nr.length();
        if (len < 1e-8) continue;
        nr.multiplyScalar(1 / len);
        if (nr.dot(tmp.subVectors(pts[i], centroid)) < 0) nr.negate();

        let valid = true;
        const onPlane: number[] = [];
        for (let m = 0; m < n; m++) {
          const dist = nr.dot(tmp.subVectors(pts[m], pts[i]));
          if (dist > eps) {
            valid = false;
            break;
          }
          if (dist >= -eps) onPlane.push(m);
        }
        if (!valid) continue;

        const d0 = nr.dot(pts[i]);
        if (planes.some((pl) => pl.n.dot(nr) > 1 - 1e-6 && Math.abs(pl.d - d0) < 1e-5)) {
          continue;
        }
        planes.push({ n: nr, d: d0, verts: onPlane });
      }
    }
  }

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  for (const pl of planes) {
    const idxs = pl.verts;
    const fc = new Vector3();
    for (const id of idxs) fc.add(pts[id]);
    fc.multiplyScalar(1 / idxs.length);

    const ref = Math.abs(pl.n.x) < 0.8 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    const uAxis = new Vector3().crossVectors(pl.n, ref).normalize();
    const vAxis = new Vector3().crossVectors(pl.n, uAxis);

    const ordered = [...idxs].sort((ia, ib) => {
      const da = tmp.subVectors(pts[ia], fc);
      const aa = Math.atan2(da.dot(vAxis), da.dot(uAxis));
      const db = new Vector3().subVectors(pts[ib], fc);
      const abAng = Math.atan2(db.dot(vAxis), db.dot(uAxis));
      return aa - abAng;
    });

    for (let t = 1; t < ordered.length - 1; t++) {
      const p0 = pts[ordered[0]];
      let p1 = pts[ordered[t]];
      let p2 = pts[ordered[t + 1]];
      ab.subVectors(p1, p0);
      ac.subVectors(p2, p0);
      const triN = new Vector3().crossVectors(ab, ac).normalize();
      if (triN.dot(pl.n) < 0) {
        const swap = p1;
        p1 = p2;
        p2 = swap;
        triN.negate();
      }
      for (const v of [p0, p1, p2]) {
        positions.push(v.x, v.y, v.z);
        normals.push(triN.x, triN.y, triN.z);
        uvs.push(Math.atan2(v.x, v.z) / (Math.PI * 2) + 0.5, (v.y + 1) * 0.5);
      }
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  geo.userData = { evidence: 'invented', basis };
  return geo;
}

/** Build an independent, non-indexed, strictly convex asymmetrical glass fragment (`color`-free). */
export function createGlassChip(quality: Quality): BufferGeometry {
  const high = quality === 'high';
  return buildConvexHullGeometry(
    high ? HIGH_POINTS : LOW_POINTS,
    `Invented asymmetrical broken cut-crystal fragment for airborne Cascade (${high ? '18' : '12'} tris, planar rest face z=-0.55, no historical original claim)`,
  );
}
