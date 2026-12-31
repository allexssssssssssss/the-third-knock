/** A24 — World-space merged static geometry builder (`src/doorcraft/builder.ts`).
 *  Produces non-indexed or indexed BufferGeometries carrying:
 *    - position (3), normal (3), uv (2), color (3)
 *    - aRelief  (2): x = height fraction [0..1] for upper-weighted soot, y = edge/highlight retention [0..1]
 *    - aWarm    (1): subtle warm bounced-gaslight catch near inner reveal / handrails / stair nosings
 *  Also records exact support-anchor contact points for quantitative grounding checks. */
import { BufferAttribute, BufferGeometry, Color, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { XYZ } from '../contracts';
import { threshold, type Portal } from '../finish/survey';

export type SupportTarget = 'rail' | 'stone';

export interface SupportCheck {
  readonly portalId: string;
  readonly kind: string;
  readonly point: XYZ;
  readonly target: SupportTarget;
}

const tmpColor = new Color();
const tmpMat = new Matrix4();
const tmpEuler = new Euler(0, 0, 0, 'YXZ');
const tmpQuat = new Quaternion();
const tmpVec = new Vector3();
const tmpNrm = new Vector3();
const tmpUp = new Vector3(0, 1, 0);
const tmpDir = new Vector3();
const tmpA = new Vector3();
const tmpB = new Vector3();
const tmpPos = new Vector3();
const tmpScale = new Vector3();
const tmpU = new Vector3();
const tmpV = new Vector3();
const tmpW = new Vector3();

// Unit box corners & faces (outward CCW winding)
const BOX_FACES: ReadonlyArray<{ n: readonly [number, number, number]; v: ReadonlyArray<readonly [number, number, number]>; uv: ReadonlyArray<readonly [number, number]> }> = [
  { n: [0, 0, 1],  v: [[-0.5, -0.5,  0.5], [ 0.5, -0.5,  0.5], [ 0.5,  0.5,  0.5], [-0.5,  0.5,  0.5]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  { n: [0, 0, -1], v: [[ 0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5,  0.5, -0.5], [ 0.5,  0.5, -0.5]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  { n: [1, 0, 0],  v: [[ 0.5, -0.5,  0.5], [ 0.5, -0.5, -0.5], [ 0.5,  0.5, -0.5], [ 0.5,  0.5,  0.5]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  { n: [-1, 0, 0], v: [[-0.5, -0.5, -0.5], [-0.5, -0.5,  0.5], [-0.5,  0.5,  0.5], [-0.5,  0.5, -0.5]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  { n: [0, 1, 0],  v: [[-0.5,  0.5,  0.5], [ 0.5,  0.5,  0.5], [ 0.5,  0.5, -0.5], [-0.5,  0.5, -0.5]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  { n: [0, -1, 0], v: [[-0.5, -0.5, -0.5], [ 0.5, -0.5, -0.5], [ 0.5, -0.5,  0.5], [-0.5, -0.5,  0.5]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]] },
];

export class CraftBuilder {
  private readonly pos: number[] = [];
  private readonly nrm: number[] = [];
  private readonly uv: number[] = [];
  private readonly col: number[] = [];
  private readonly rel: number[] = [];
  private readonly warm: number[] = [];
  private readonly idx: number[] = [];

  get triangleCount(): number {
    return this.idx.length / 3;
  }

  private pushVert(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number,
    r: number,
    g: number,
    b: number,
    hFrac: number,
    edgeMask: number,
    warmVal: number,
  ): number {
    const id = this.pos.length / 3;
    this.pos.push(x, y, z);
    this.nrm.push(nx, ny, nz);
    this.uv.push(u, v);
    this.col.push(r, g, b);
    this.rel.push(hFrac, edgeMask);
    this.warm.push(warmVal);
    return id;
  }

  /** Transform-based box with crisp outward normals and world-scaled UVs. */
  worldBox(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    rotY: number,
    rotX: number,
    rotZ: number,
    colorHex: number,
    hFrac: number,
    edgeMask: number,
    warmVal = 0,
  ): void {
    tmpColor.setHex(colorHex);
    const cr = tmpColor.r;
    const cg = tmpColor.g;
    const cb = tmpColor.b;
    tmpEuler.set(rotX, rotY, rotZ, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    tmpMat.compose(tmpPos.set(cx, cy, cz), tmpQuat, tmpScale.set(sx, sy, sz));

    const maxUvSpan = Math.max(sx, sy, sz, 0.05);
    for (const face of BOX_FACES) {
      tmpNrm.set(face.n[0], face.n[1], face.n[2]).applyQuaternion(tmpQuat).normalize();
      const ids: number[] = [];
      for (let i = 0; i < 4; i++) {
        const lv = face.v[i];
        tmpVec.set(lv[0], lv[1], lv[2]).applyMatrix4(tmpMat);
        ids.push(
          this.pushVert(
            tmpVec.x,
            tmpVec.y,
            tmpVec.z,
            tmpNrm.x,
            tmpNrm.y,
            tmpNrm.z,
            face.uv[i][0] * maxUvSpan * 1.4,
            face.uv[i][1] * maxUvSpan * 1.4,
            cr,
            cg,
            cb,
            hFrac,
            edgeMask,
            warmVal,
          ),
        );
      }
      this.idx.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
    }
  }

  /** Portal-local box matching `src/finish/passages.ts` coordinates exactly. */
  box(
    door: Portal,
    u: number,
    h: number,
    v: number,
    width: number,
    height: number,
    depth: number,
    colorHex: number,
    hFrac: number,
    edgeMask: number,
    warmVal = 0,
    angY = 0,
    rotX = 0,
    rotZ = 0,
  ): void {
    const p = threshold(door, u, v);
    this.worldBox(p.x, door.floor + h, p.z, width, height, depth, door.yaw + angY, rotX, rotZ, colorHex, hFrac, edgeMask, warmVal);
  }

  /** Portal-local open door-leaf box matching `passages.ts` `leaf(...)` transform exactly. */
  leafBox(
    door: Portal,
    side: -1 | 1,
    theta: number,
    t: number,
    y: number,
    b: number,
    sx: number,
    sy: number,
    sz: number,
    colorHex: number,
    hFrac: number,
    edgeMask: number,
    warmVal = 0,
  ): void {
    const stem = door.w * 0.5 * side;
    const u = stem - side * t * Math.cos(theta) + b * Math.sin(theta);
    const v = 0.141 + side * t * Math.sin(theta) + b * Math.cos(theta);
    this.box(door, u, y, v, sx, sy, sz, colorHex, hFrac, edgeMask, warmVal, theta);
  }

  /** Swept rectangular strut connecting two exact world-space points. */
  link(
    a: XYZ,
    b: XYZ,
    w: number,
    d: number,
    colorHex: number,
    hFrac: number,
    edgeMask: number,
    warmVal = 0,
  ): void {
    tmpA.set(a[0], a[1], a[2]);
    tmpB.set(b[0], b[1], b[2]);
    tmpDir.subVectors(tmpB, tmpA);
    const len = tmpDir.length();
    if (len < 1e-5) return;
    tmpDir.multiplyScalar(1 / len);
    tmpQuat.setFromUnitVectors(tmpUp, tmpDir);
    const midX = (a[0] + b[0]) * 0.5;
    const midY = (a[1] + b[1]) * 0.5;
    const midZ = (a[2] + b[2]) * 0.5;

    tmpColor.setHex(colorHex);
    const cr = tmpColor.r;
    const cg = tmpColor.g;
    const cb = tmpColor.b;
    tmpMat.compose(tmpPos.set(midX, midY, midZ), tmpQuat, tmpScale.set(w, len, d));
    const uvLen = Math.max(len, 0.05) * 1.4;
    for (const face of BOX_FACES) {
      tmpNrm.set(face.n[0], face.n[1], face.n[2]).applyQuaternion(tmpQuat).normalize();
      const ids: number[] = [];
      for (let i = 0; i < 4; i++) {
        const lv = face.v[i];
        tmpVec.set(lv[0], lv[1], lv[2]).applyMatrix4(tmpMat);
        ids.push(
          this.pushVert(
            tmpVec.x,
            tmpVec.y,
            tmpVec.z,
            tmpNrm.x,
            tmpNrm.y,
            tmpNrm.z,
            face.uv[i][0] * Math.max(w, d) * 2.0,
            face.uv[i][1] * uvLen,
            cr,
            cg,
            cb,
            hFrac,
            edgeMask,
            warmVal,
          ),
        );
      }
      this.idx.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
    }
  }

  /** Turned lathe body along an arbitrary world axis (finials, hinge barrels, rosettes, knobs).
   *  `profile` is `[axialOffset, radius][]` in metres. */
  lathe(
    origin: XYZ,
    axis: XYZ,
    profile: ReadonlyArray<readonly [number, number]>,
    segs: number,
    colorHex: number,
    hFrac: number,
    edgeMask: number,
    warmVal = 0,
  ): void {
    if (profile.length < 2 || segs < 3) return;
    tmpW.set(axis[0], axis[1], axis[2]).normalize();
    if (Math.abs(tmpW.y) < 0.92) tmpU.crossVectors(tmpUp, tmpW).normalize();
    else tmpU.set(1, 0, 0).cross(tmpW).normalize();
    tmpV.crossVectors(tmpW, tmpU).normalize();

    tmpColor.setHex(colorHex);
    const cr = tmpColor.r;
    const cg = tmpColor.g;
    const cb = tmpColor.b;

    const rings: number[][] = [];
    for (let k = 0; k < profile.length; k++) {
      const [ax, rad] = profile[k];
      const safeR = Math.max(0.0005, rad);
      const axNext = k < profile.length - 1 ? profile[k + 1][0] : ax;
      const axPrev = k > 0 ? profile[k - 1][0] : ax;
      const rNext = k < profile.length - 1 ? profile[k + 1][1] : rad;
      const rPrev = k > 0 ? profile[k - 1][1] : rad;
      const dA = axNext - axPrev;
      const dR = rNext - rPrev;
      const nLen = Math.hypot(dA, dR) || 1;
      const nr = dA / nLen;
      const na = -dR / nLen;

      const rowIds: number[] = [];
      for (let i = 0; i < segs; i++) {
        const ang = (i / segs) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const rx = tmpU.x * ca + tmpV.x * sa;
        const ry = tmpU.y * ca + tmpV.y * sa;
        const rz = tmpU.z * ca + tmpV.z * sa;
        const px = origin[0] + tmpW.x * ax + rx * safeR;
        const py = origin[1] + tmpW.y * ax + ry * safeR;
        const pz = origin[2] + tmpW.z * ax + rz * safeR;
        const nx = rx * nr + tmpW.x * na;
        const ny = ry * nr + tmpW.y * na;
        const nz = rz * nr + tmpW.z * na;
        const nl = Math.hypot(nx, ny, nz) || 1;
        rowIds.push(
          this.pushVert(px, py, pz, nx / nl, ny / nl, nz / nl, i / segs, k / (profile.length - 1), cr, cg, cb, hFrac, edgeMask, warmVal),
        );
      }
      rings.push(rowIds);
    }

    for (let k = 0; k < rings.length - 1; k++) {
      const a = rings[k];
      const b = rings[k + 1];
      for (let i = 0; i < segs; i++) {
        const j = (i + 1) % segs;
        this.idx.push(a[i], b[j], b[i], a[i], a[j], b[j]);
      }
    }

    // Flat caps if end radius is non-zero
    if (profile[0][1] > 0.001) {
      const [ax0, r0] = profile[0];
      const c0 = this.pushVert(
        origin[0] + tmpW.x * ax0,
        origin[1] + tmpW.y * ax0,
        origin[2] + tmpW.z * ax0,
        -tmpW.x,
        -tmpW.y,
        -tmpW.z,
        0.5,
        0.5,
        cr,
        cg,
        cb,
        hFrac,
        edgeMask,
        warmVal,
      );
      const rRing: number[] = [];
      for (let i = 0; i < segs; i++) {
        const ang = (i / segs) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        rRing.push(
          this.pushVert(
            origin[0] + tmpW.x * ax0 + (tmpU.x * ca + tmpV.x * sa) * r0,
            origin[1] + tmpW.y * ax0 + (tmpU.y * ca + tmpV.y * sa) * r0,
            origin[2] + tmpW.z * ax0 + (tmpU.z * ca + tmpV.z * sa) * r0,
            -tmpW.x,
            -tmpW.y,
            -tmpW.z,
            0.5 + 0.5 * ca,
            0.5 + 0.5 * sa,
            cr,
            cg,
            cb,
            hFrac,
            edgeMask,
            warmVal,
          ),
        );
      }
      for (let i = 0; i < segs; i++) this.idx.push(c0, rRing[(i + 1) % segs], rRing[i]);
    }
    const last = profile.length - 1;
    if (profile[last][1] > 0.001) {
      const [ax1, r1] = profile[last];
      const c1 = this.pushVert(
        origin[0] + tmpW.x * ax1,
        origin[1] + tmpW.y * ax1,
        origin[2] + tmpW.z * ax1,
        tmpW.x,
        tmpW.y,
        tmpW.z,
        0.5,
        0.5,
        cr,
        cg,
        cb,
        hFrac,
        edgeMask,
        warmVal,
      );
      const rRing: number[] = [];
      for (let i = 0; i < segs; i++) {
        const ang = (i / segs) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        rRing.push(
          this.pushVert(
            origin[0] + tmpW.x * ax1 + (tmpU.x * ca + tmpV.x * sa) * r1,
            origin[1] + tmpW.y * ax1 + (tmpU.y * ca + tmpV.y * sa) * r1,
            origin[2] + tmpW.z * ax1 + (tmpU.z * ca + tmpV.z * sa) * r1,
            tmpW.x,
            tmpW.y,
            tmpW.z,
            0.5 + 0.5 * ca,
            0.5 + 0.5 * sa,
            cr,
            cg,
            cb,
            hFrac,
            edgeMask,
            warmVal,
          ),
        );
      }
      for (let i = 0; i < segs; i++) this.idx.push(c1, rRing[i], rRing[(i + 1) % segs]);
    }
  }

  /** A turned carpet rod seated against the riser, with paired brass
   * sockets bearing on the exposed tread just beyond the 760 mm runner.
   * depth is measured out from the riser, toward the lower step. */
  stairRod(door: Portal, h: number, riser: number, hFrac: number): void {
    const dir = door.rise < 0 ? 1 : -1;
    const radius = 0.009;
    const put = (u: number, y: number, depth: number, normal: XYZ, color: number, warm: number): number => {
      const p = portalPoint(door, u, h + y, riser + dir * depth);
      const n = portalDir(door, normal[0], normal[1], normal[2] * dir);
      tmpColor.setHex(color);
      return this.pushVert(
        p[0], p[1], p[2], n[0], n[1], n[2], u, depth,
        tmpColor.r, tmpColor.g, tmpColor.b, hFrac, 0.62, warm,
      );
    };
    const face = (a: number, b: number, c: number, d: number): void => {
      if (dir === 1) this.idx.push(a, b, c, a, c, d);
      else this.idx.push(a, d, c, a, c, b);
    };
    // The bottom generator touches the pile (+10 mm), the back one
    // touches the vertical surface. Both ends enter the sockets by 2 mm.
    const first = this.pos.length / 3;
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4, y = Math.cos(angle), z = Math.sin(angle);
      const crown = Math.max(0, y);
      for (const u of [-0.388, 0.388]) {
        put(u, 0.010 + radius * (1 + y), radius * (1 + z), [0, y, z],
          y > 0.6 ? 0xc29452 : 0x886035, 0.068 + 0.196 * crown * crown);
      }
    }
    for (let i = 0; i < 8; i++) {
      const a = first + 2 * i, b = first + 2 * ((i + 1) % 8);
      face(a, b, b + 1, a + 1);
    }
    // On the descent the receiving floor is the narrow nosing, 9.5 mm
    // higher than the flat stone. Both contact faces stay open to avoid
    // coincident surfaces. The end cheeks close the visible cross-section.
    const foot = dir === 1 ? 0.0055 : -0.004;
    const profile = [[0, foot], [0.031, foot], [0.031, 0.017], [0.018, 0.033], [0, 0.033]];
    for (const centre of [-0.404, 0.404]) {
      for (const sign of [-1, 1]) {
        const base = this.pos.length / 3;
        for (const [d, y] of profile) put(centre + sign * 0.018, y, d, [sign, 0, 0], 0x6f4827, 0.078);
        for (let i = 1; i < 4; i++) {
          if (sign === dir) this.idx.push(base, base + i + 1, base + i);
          else this.idx.push(base, base + i, base + i + 1);
        }
      }
      // Round the highlight across the bent metal. A single flat bevel
      // here reflects the whole sconce as a bright yellow square.
      const shoulder = this.pos.length / 3;
      for (let i = 1; i <= 4; i++) {
        const [depth, y] = profile[i];
        const arc = [0, 0, 0.31, 1.21, Math.PI / 2][i];
        const lip = i === 3;
        for (const sign of [-1, 1]) {
          const n: XYZ = [sign * 0.20, Math.sqrt(0.96) * Math.sin(arc), Math.sqrt(0.96) * Math.cos(arc)];
          put(centre + sign * 0.018, y, depth, n, lip ? 0xb98b4a : 0x805731, lip ? 0.155 : 0.063);
        }
        const end = shoulder + (i - 1) * 2;
        if (i > 1) face(end - 2, end - 1, end + 1, end);
      }
    }
  }

  /** Build final BufferGeometry (returns null if empty). */
  build(): BufferGeometry | null {
    if (this.idx.length === 0) return null;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nrm), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    g.setAttribute('aRelief', new BufferAttribute(new Float32Array(this.rel), 2));
    g.setAttribute('aWarm', new BufferAttribute(new Float32Array(this.warm), 1));
    g.setIndex(this.idx);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

export function portalPoint(door: Portal, u: number, h: number, v: number): XYZ {
  const { x, z } = threshold(door, u, v);
  return [x, door.floor + h, z];
}

export function portalDir(door: Portal, du: number, dh: number, dv: number): XYZ {
  const c = Math.cos(door.yaw), s = Math.sin(door.yaw);
  return [c * du + s * dv, dh, -s * du + c * dv];
}

export function leafPoint(door: Portal, side: -1 | 1, theta: number, t: number, y: number, b: number): XYZ {
  const stem = door.w * 0.5 * side;
  const u = stem - side * t * Math.cos(theta) + b * Math.sin(theta);
  const v = 0.141 + side * t * Math.sin(theta) + b * Math.cos(theta);
  return portalPoint(door, u, y, v);
}
