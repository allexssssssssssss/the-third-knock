/** Pure Three.js non-indexed bronze hardware mesh builder for `src/lampLinks/`.
 *  Emits outward-wound triangles with unit vertex normals, finite UVs, and zero degenerate faces.
 *  No materials, scenes, lights, or theatre imports. */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';

const _ab = new Vector3();
const _ac = new Vector3();
const _n = new Vector3();
const _u = new Vector3();
const _v = new Vector3();
const _t = new Vector3();
const _p0 = new Vector3();
const _p1 = new Vector3();
const _p2 = new Vector3();
const _p3 = new Vector3();
const _upY = new Vector3(0, 1, 0);
const _upX = new Vector3(1, 0, 0);

function orthonormalBasis(axis: Vector3, outU: Vector3, outV: Vector3): void {
  const ref = Math.abs(axis.y) < 0.9 ? _upY : _upX;
  outU.crossVectors(axis, ref).normalize();
  outV.crossVectors(axis, outU).normalize();
}

export class BronzeBuilder {
  private readonly pos: number[] = [];
  private readonly nrm: number[] = [];
  private readonly uv: number[] = [];

  get triCount(): number {
    return this.pos.length / 9;
  }

  /** Push a single outward-wound triangle if non-degenerate. */
  private tri(
    a: Vector3,
    b: Vector3,
    c: Vector3,
    na: Vector3,
    nb: Vector3,
    nc: Vector3,
    ua: number,
    va: number,
    ub: number,
    vb: number,
    uc: number,
    vc: number,
  ): void {
    _ab.subVectors(b, a);
    _ac.subVectors(c, a);
    _n.crossVectors(_ab, _ac);
    const area2 = _n.length();
    if (!(area2 > 1e-10)) return;

    // Ensure winding agrees with average vertex normal so outward orientation is guaranteed.
    const avgNx = na.x + nb.x + nc.x;
    const avgNy = na.y + nb.y + nc.y;
    const avgNz = na.z + nb.z + nc.z;
    const flip = _n.x * avgNx + _n.y * avgNy + _n.z * avgNz < 0;

    if (!flip) {
      this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      this.nrm.push(na.x, na.y, na.z, nb.x, nb.y, nb.z, nc.x, nc.y, nc.z);
      this.uv.push(ua, va, ub, vb, uc, vc);
    } else {
      this.pos.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
      this.nrm.push(na.x, na.y, na.z, nc.x, nc.y, nc.z, nb.x, nb.y, nb.z);
      this.uv.push(ua, va, uc, vc, ub, vb);
    }
  }

  private quad(
    p00: Vector3,
    p10: Vector3,
    p11: Vector3,
    p01: Vector3,
    n00: Vector3,
    n10: Vector3,
    n11: Vector3,
    n01: Vector3,
    u0: number,
    u1: number,
    v0: number,
    v1: number,
  ): void {
    this.tri(p00, p10, p11, n00, n10, n11, u0, v0, u1, v0, u1, v1);
    this.tri(p00, p11, p01, n00, n11, n01, u0, v0, u1, v1, u0, v1);
  }

  /** Closed horizontal torus/gallery hoop centered at (0, y, 0). */
  addTubeRing(
    radius: number,
    y: number,
    tubeR: number,
    radialSeg: number,
    tubularSeg: number,
    scaleY = 1.0,
    centerX = 0,
    centerZ = 0,
  ): void {
    for (let i = 0; i < radialSeg; i++) {
      const a0 = (i / radialSeg) * Math.PI * 2;
      const a1 = ((i + 1) / radialSeg) * Math.PI * 2;
      const sa0 = Math.sin(a0);
      const ca0 = Math.cos(a0);
      const sa1 = Math.sin(a1);
      const ca1 = Math.cos(a1);
      const u0 = i / radialSeg;
      const u1 = (i + 1) / radialSeg;

      for (let j = 0; j < tubularSeg; j++) {
        // Start tube phase at PI when tubularSeg is odd so an edge vertex sits at the inner bore.
        const phase = tubularSeg % 2 === 1 ? Math.PI : 0;
        const b0 = phase + (j / tubularSeg) * Math.PI * 2;
        const b1 = phase + ((j + 1) / tubularSeg) * Math.PI * 2;
        const cb0 = Math.cos(b0);
        const sb0 = Math.sin(b0);
        const cb1 = Math.cos(b1);
        const sb1 = Math.sin(b1);
        const v0 = j / tubularSeg;
        const v1 = (j + 1) / tubularSeg;

        const r0 = radius + tubeR * cb0;
        const r1 = radius + tubeR * cb1;
        const yy0 = y + tubeR * sb0 * scaleY;
        const yy1 = y + tubeR * sb1 * scaleY;

        _p0.set(centerX + sa0 * r0, yy0, centerZ + ca0 * r0);
        _p1.set(centerX + sa1 * r0, yy0, centerZ + ca1 * r0);
        _p2.set(centerX + sa1 * r1, yy1, centerZ + ca1 * r1);
        _p3.set(centerX + sa0 * r1, yy1, centerZ + ca0 * r1);

        // Correct ellipse normal for scaleY
        const ny0 = sb0 / scaleY;
        const ny1 = sb1 / scaleY;
        const n00 = new Vector3(sa0 * cb0, ny0, ca0 * cb0).normalize();
        const n10 = new Vector3(sa1 * cb0, ny0, ca1 * cb0).normalize();
        const n11 = new Vector3(sa1 * cb1, ny1, ca1 * cb1).normalize();
        const n01 = new Vector3(sa0 * cb1, ny1, ca0 * cb1).normalize();

        this.quad(_p0.clone(), _p1.clone(), _p2.clone(), _p3.clone(), n00, n10, n11, n01, u0, u1, v0, v1);
      }
    }
  }

  /** Tapered closed cylinder/strut between two 3D points. */
  addStrut(
    start: Vector3,
    end: Vector3,
    r0: number,
    r1: number,
    sides: number,
    capStart = true,
    capEnd = true,
  ): void {
    _t.subVectors(end, start);
    const len = _t.length();
    if (len < 1e-5) return;
    _t.divideScalar(len);
    orthonormalBasis(_t, _u, _v);

    const ring0: Vector3[] = [];
    const ring1: Vector3[] = [];
    const nrms: Vector3[] = [];
    const slope = (r0 - r1) / len;

    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const rad = new Vector3()
        .addScaledVector(_u, ca)
        .addScaledVector(_v, sa);
      ring0.push(start.clone().addScaledVector(rad, r0));
      ring1.push(end.clone().addScaledVector(rad, r1));
      nrms.push(rad.clone().addScaledVector(_t, slope).normalize());
    }

    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      this.quad(
        ring0[i],
        ring0[j],
        ring1[j],
        ring1[i],
        nrms[i],
        nrms[j],
        nrms[j],
        nrms[i],
        i / sides,
        (i + 1) / sides,
        0,
        1,
      );
    }

    if (capStart && r0 > 1e-5) {
      const negT = _t.clone().negate();
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.tri(start, ring0[j], ring0[i], negT, negT, negT, 0.5, 0.5, 1, 0, 0, 0);
      }
    }
    if (capEnd && r1 > 1e-5) {
      const posT = _t.clone();
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.tri(end, ring1[i], ring1[j], posT, posT, posT, 0.5, 0.5, 1, 0, 0, 0);
      }
    }
  }

  /** Revolved bronze collar/boss along `axis` starting at `origin`.
   *  Profile is array of `[radius, axialOffset]`. Use `closedLoop = true` for hollow collars. */
  addTurnedBoss(
    origin: Vector3,
    axis: Vector3,
    profile: ReadonlyArray<readonly [number, number]>,
    sides: number,
    closedLoop = false,
  ): void {
    const dir = axis.clone().normalize();
    const u = new Vector3();
    const v = new Vector3();
    orthonormalBasis(dir, u, v);

    const nSeg = closedLoop ? profile.length : profile.length - 1;
    const rings: Vector3[][] = [];
    for (let k = 0; k < profile.length; k++) {
      const [r, t] = profile[k];
      const ctr = origin.clone().addScaledVector(dir, t);
      const ring: Vector3[] = [];
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        ring.push(
          ctr
            .clone()
            .addScaledVector(u, Math.cos(a) * r)
            .addScaledVector(v, Math.sin(a) * r),
        );
      }
      rings.push(ring);
    }

    for (let k = 0; k < nSeg; k++) {
      const kn = (k + 1) % profile.length;
      const [r0, t0] = profile[k];
      const [r1, t1] = profile[kn];
      const dt = t1 - t0;
      const dr = r1 - r0;
      if (Math.hypot(dr, dt) < 1e-6) continue;
      // Outward radial normal for closed loop going counter-clockwise in (r, t) or upward profile
      // For upward open profile (t increases), outward is (+dt, -dr) in (r, t) plane.
      const nr = dt;
      const nt = -dr;
      const nLen = Math.hypot(nr, nt);
      const nrN = nr / nLen;
      const ntN = nt / nLen;
      const v0 = k / nSeg;
      const v1 = (k + 1) / nSeg;

      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        const a0 = (i / sides) * Math.PI * 2;
        const a1 = ((i + 1) / sides) * Math.PI * 2;
        const rad0 = u.clone().multiplyScalar(Math.cos(a0)).addScaledVector(v, Math.sin(a0));
        const rad1 = u.clone().multiplyScalar(Math.cos(a1)).addScaledVector(v, Math.sin(a1));
        const nrm0 = rad0.multiplyScalar(nrN).addScaledVector(dir, ntN).normalize();
        const nrm1 = rad1.multiplyScalar(nrN).addScaledVector(dir, ntN).normalize();

        if (r0 <= 1e-5 && r1 > 1e-5) {
          this.tri(rings[k][0], rings[kn][j], rings[kn][i], nrm0, nrm1, nrm0, i / sides, v0, j / sides, v1, i / sides, v1);
        } else if (r1 <= 1e-5 && r0 > 1e-5) {
          this.tri(rings[k][i], rings[k][j], rings[kn][0], nrm0, nrm1, nrm0, i / sides, v0, j / sides, v0, i / sides, v1);
        } else if (r0 > 1e-5 && r1 > 1e-5) {
          this.quad(
            rings[k][i],
            rings[k][j],
            rings[kn][j],
            rings[kn][i],
            nrm0,
            nrm1,
            nrm1,
            nrm0,
            i / sides,
            (i + 1) / sides,
            v0,
            v1,
          );
        }
      }
    }

    if (!closedLoop) {
      const [rStart, tStart] = profile[0];
      if (rStart > 1e-5) {
        const cStart = origin.clone().addScaledVector(dir, tStart);
        const negDir = dir.clone().negate();
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides;
          this.tri(cStart, rings[0][j], rings[0][i], negDir, negDir, negDir, 0.5, 0.5, 1, 0, 0, 0);
        }
      }
      const last = profile.length - 1;
      const [rEnd, tEnd] = profile[last];
      if (rEnd > 1e-5) {
        const cEnd = origin.clone().addScaledVector(dir, tEnd);
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides;
          this.tri(cEnd, rings[last][i], rings[last][j], dir, dir, dir, 0.5, 0.5, 1, 0, 0, 0);
        }
      }
    }
  }

  /** Twist-free parallel-transport swept tube along a 3D polyline. */
  addPathTube(points: ReadonlyArray<Vector3>, radius: number, sides: number, closedCaps = true): void {
    const count = points.length;
    if (count < 2) return;

    const tangents: Vector3[] = [];
    for (let i = 0; i < count; i++) {
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(count - 1, i + 1)];
      tangents.push(new Vector3().subVectors(next, prev).normalize());
    }

    const normals: Vector3[] = [];
    const binormals: Vector3[] = [];
    const u0 = new Vector3();
    const v0 = new Vector3();
    orthonormalBasis(tangents[0], u0, v0);
    normals.push(u0);
    binormals.push(v0);

    for (let i = 1; i < count; i++) {
      const prevT = tangents[i - 1];
      const curT = tangents[i];
      const n = normals[i - 1].clone();
      const axis = new Vector3().crossVectors(prevT, curT);
      const axisLen = axis.length();
      if (axisLen > 1e-6) {
        const ang = Math.acos(Math.max(-1, Math.min(1, prevT.dot(curT))));
        axis.divideScalar(axisLen);
        n.applyAxisAngle(axis, ang);
      }
      n.addScaledVector(curT, -n.dot(curT)).normalize();
      normals.push(n);
      binormals.push(new Vector3().crossVectors(curT, n).normalize());
    }

    const rings: Vector3[][] = [];
    const ringNrms: Vector3[][] = [];
    for (let k = 0; k < count; k++) {
      const p = points[k];
      const n = normals[k];
      const b = binormals[k];
      const ring: Vector3[] = [];
      const rn: Vector3[] = [];
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const dir = n.clone().multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a));
        ring.push(p.clone().addScaledVector(dir, radius));
        rn.push(dir);
      }
      rings.push(ring);
      ringNrms.push(rn);
    }

    for (let k = 0; k < count - 1; k++) {
      const v0uv = k / (count - 1);
      const v1uv = (k + 1) / (count - 1);
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.quad(
          rings[k][i],
          rings[k][j],
          rings[k + 1][j],
          rings[k + 1][i],
          ringNrms[k][i],
          ringNrms[k][j],
          ringNrms[k + 1][j],
          ringNrms[k + 1][i],
          i / sides,
          (i + 1) / sides,
          v0uv,
          v1uv,
        );
      }
    }

    if (closedCaps) {
      const negT = tangents[0].clone().negate();
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.tri(points[0], rings[0][j], rings[0][i], negT, negT, negT, 0.5, 0.5, 1, 0, 0, 0);
      }
      const last = count - 1;
      const posT = tangents[last];
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.tri(points[last], rings[last][i], rings[last][j], posT, posT, posT, 0.5, 0.5, 1, 0, 0, 0);
      }
    }
  }

  /** Delicate vertical bronze suspension bail ring whose lowest outer point sits strictly at
   *  `apex.y + clearance` (default 0.2 mm above crystal tip `[0,0.22,0]`, zero crystal penetration). */
  addEyeletBail(
    apex: Vector3,
    ringR: number,
    tubeR: number,
    azimuth: number,
    radialSeg: number,
    tubularSeg: number,
    clearance = 0.0002,
  ): number {
    const centerY = apex.y + clearance + ringR + tubeR;
    // Tangential unit axis (plane of bail faces radially so silhouette gleams from front & side)
    const u = new Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));
    const v = new Vector3(0, 1, 0);
    const w = new Vector3(Math.sin(azimuth), 0, Math.cos(azimuth));
    const ctr = new Vector3(apex.x, centerY, apex.z);

    for (let i = 0; i < radialSeg; i++) {
      // Shift phase by -PI/2 so a vertex sits cleanly at the bottommost contact point above apex
      const a0 = -Math.PI * 0.5 + (i / radialSeg) * Math.PI * 2;
      const a1 = -Math.PI * 0.5 + ((i + 1) / radialSeg) * Math.PI * 2;
      const ca0 = Math.cos(a0);
      const sa0 = Math.sin(a0);
      const ca1 = Math.cos(a1);
      const sa1 = Math.sin(a1);
      const rad0 = u.clone().multiplyScalar(ca0).addScaledVector(v, sa0);
      const rad1 = u.clone().multiplyScalar(ca1).addScaledVector(v, sa1);

      for (let j = 0; j < tubularSeg; j++) {
        const b0 = (j / tubularSeg) * Math.PI * 2;
        const b1 = ((j + 1) / tubularSeg) * Math.PI * 2;
        const cb0 = Math.cos(b0);
        const sb0 = Math.sin(b0);
        const cb1 = Math.cos(b1);
        const sb1 = Math.sin(b1);

        const n00 = rad0.clone().multiplyScalar(cb0).addScaledVector(w, sb0).normalize();
        const n10 = rad1.clone().multiplyScalar(cb0).addScaledVector(w, sb0).normalize();
        const n11 = rad1.clone().multiplyScalar(cb1).addScaledVector(w, sb1).normalize();
        const n01 = rad0.clone().multiplyScalar(cb1).addScaledVector(w, sb1).normalize();

        const p00 = ctr.clone().addScaledVector(rad0, ringR + tubeR * cb0).addScaledVector(w, tubeR * sb0);
        const p10 = ctr.clone().addScaledVector(rad1, ringR + tubeR * cb0).addScaledVector(w, tubeR * sb0);
        const p11 = ctr.clone().addScaledVector(rad1, ringR + tubeR * cb1).addScaledVector(w, tubeR * sb1);
        const p01 = ctr.clone().addScaledVector(rad0, ringR + tubeR * cb1).addScaledVector(w, tubeR * sb1);

        this.quad(p00, p10, p11, p01, n00, n10, n11, n01, i / radialSeg, (i + 1) / radialSeg, j / tubularSeg, (j + 1) / tubularSeg);
      }
    }
    return centerY + ringR;
  }

  build(basis: string): BufferGeometry {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    geo.setAttribute('normal', new BufferAttribute(new Float32Array(this.nrm), 3));
    geo.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    geo.userData = {
      evidence: 'invented',
      basis,
    };
    return geo;
  }
}
