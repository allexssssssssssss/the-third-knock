/** Pure geometry builders for the A33 open-central-arcade (`lower[3]`)
 *  vestibule lighting prototype.
 *  - Artistic hypothesis only (never claimed as documented 1821 fixture).
 *  - Strictly clear of `usher` at (0.76, 0.494..2.28, -0.84) and existing doors.
 *  - Merges into exactly 3 BufferGeometries (opaque brass/iron fixture,
 *    conformal stone bounce surfaces, glowing lantern core). */
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Matrix4,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import type { Quality } from '../contracts';

export const THRESHOLD_WINDOW_START = 38.46;
export const THRESHOLD_WINDOW_END = 41.17;

/** Real sightline anchors inside `lower[3]` (x = 0.0) in `street.model.root` space. */
export const ARCH_X = 0.0;
export const ARCH_HALF_W = 1.58;
export const FLOOR_Y = 0.494;
export const TOP_STEP_Y = 0.4705;
export const CEIL_Y = 6.10;
export const LANTERN_POS = [2.1, 3.22, -1.65] as const;
export const COLUMN_POS = [7.8, 0.494, -4.48] as const;
export const COLUMN_SCONCE_POS = [7.5, 2.86, -4.34] as const;
export const REAR_SCONCE_POS = [8.51, 2.72, -5.85] as const;
export const USHER_XZ = [0.76, -0.84] as const;

export function isThresholdActive(opening: boolean, storyTime: number): boolean {
  return (
    opening &&
    Number.isFinite(storyTime) &&
    storyTime >= THRESHOLD_WINDOW_START &&
    storyTime < THRESHOLD_WINDOW_END
  );
}

/** Deterministic subtle gaslight envelope strictly driven by `storyTime`. */
export function thresholdStrength(storyTime: number): number {
  const u = Math.max(0, Math.min(1, (storyTime - THRESHOLD_WINDOW_START) / 0.29));
  const entry = u * u * (3 - 2 * u);
  const out = Math.max(0, Math.min(1, (THRESHOLD_WINDOW_END - storyTime) / 0.16));
  const exit = out * out * (3 - 2 * out);
  const breath = 1.0 + 0.015 * Math.sin(storyTime * 4.3);
  return entry * exit * breath;
}

class Builder {
  pos: number[] = [];
  norm: number[] = [];
  col: number[] = [];
  uv: number[] = [];
  mask: number[] = [];
  idx: number[] = [];
  private tmpV = new Vector3();
  private tmpN = new Vector3();
  private tmpC = new Color();
  private tmpM = new Matrix4();
  private tmpQ = new Quaternion();
  private up = new Vector3(0, 1, 0);

  push(g: BufferGeometry, p: readonly [number, number, number], s: readonly [number, number, number], hex: number, rot?: Quaternion, boost = 1) {
    const posAttr = g.getAttribute('position');
    const nrmAttr = g.getAttribute('normal');
    const gIdx = g.index!;
    const offset = this.pos.length / 3;
    const c = this.tmpC.setHex(hex);
    const q = rot ?? this.tmpQ.identity();
    this.tmpM.compose(this.tmpV.set(p[0], p[1], p[2]), q, new Vector3(s[0], s[1], s[2]));

    for (let i = 0; i < posAttr.count; i++) {
      this.tmpV.fromBufferAttribute(posAttr, i).applyMatrix4(this.tmpM);
      this.pos.push(this.tmpV.x, this.tmpV.y, this.tmpV.z);
      if (nrmAttr) {
        this.tmpN.fromBufferAttribute(nrmAttr, i).applyQuaternion(q).normalize();
        this.norm.push(this.tmpN.x, this.tmpN.y, this.tmpN.z);
      } else {
        this.norm.push(0, 1, 0);
      }
      this.col.push(c.r * boost, c.g * boost, c.b * boost);
      this.uv.push(0.5, 0.5);
      this.mask.push(boost);
    }
    for (let i = 0; i < gIdx.count; i++) {
      this.idx.push(offset + gIdx.getX(i));
    }
  }

  rod(a: readonly [number, number, number], b: readonly [number, number, number], r1: number, r2: number, hex: number, segs: number, boost = 1) {
    const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = d.length();
    if (len < 1e-5) return;
    const g = new CylinderGeometry(r2, r1, 1, segs, 1);
    const q = new Quaternion().setFromUnitVectors(this.up, d.normalize());
    this.push(g, [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5], [1, len, 1], hex, q, boost);
    g.dispose();
  }

  /** Subdivided quad patch with exact local surface normal and UV coordinates. */
  patch(
    origin: readonly [number, number, number],
    uVec: readonly [number, number, number],
    vVec: readonly [number, number, number],
    normal: readonly [number, number, number],
    nu: number,
    nv: number,
    kindId: number,
  ) {
    const base = this.pos.length / 3;
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      for (let i = 0; i <= nu; i++) {
        const u = i / nu;
        this.pos.push(
          origin[0] + uVec[0] * u + vVec[0] * v,
          origin[1] + uVec[1] * u + vVec[1] * v,
          origin[2] + uVec[2] * u + vVec[2] * v,
        );
        this.norm.push(normal[0], normal[1], normal[2]);
        this.col.push(1, 1, 1);
        this.uv.push(u, v);
        // `mask` carries the architectural patch kind ID so one shader handles
        // reveal, soffit, interior floor, top step, column wrap, and rear wall.
        this.mask.push(kindId);
      }
    }
    const uV = new Vector3(...uVec);
    const vV = new Vector3(...vVec);
    const nV = new Vector3(...normal);
    const flip = new Vector3().crossVectors(uV, vV).dot(nV) < 0;
    const stride = nu + 1;
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = base + j * stride + i;
        const b = a + 1;
        const c = a + stride + 1;
        const d = a + stride;
        if (flip) this.idx.push(a, c, b, a, d, c);
        else this.idx.push(a, b, c, a, c, d);
      }
    }
  }

  /** Cylindrical half-wrap hugging the camera-facing side of the real vestibule column. */
  columnWrap(cx: number, y0: number, y1: number, cz: number, r: number, segs: number, ny: number, kindId: number) {
    const base = this.pos.length / 3;
    // Wrap faces (-X, +Z) directly toward the street camera at (-34.7, 2.7, +19.5)
    const a0 = Math.PI * 0.42;
    const a1 = Math.PI * 1.48;
    for (let j = 0; j <= ny; j++) {
      const v = j / ny;
      const y = y0 + (y1 - y0) * v;
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const a = a0 + (a1 - a0) * u;
        const nx = Math.cos(a);
        const nz = Math.sin(a);
        this.pos.push(cx + nx * r, y, cz + nz * r);
        this.norm.push(nx, 0, nz);
        this.col.push(1, 1, 1);
        this.uv.push(u, v);
        this.mask.push(kindId);
      }
    }
    const stride = segs + 1;
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < segs; i++) {
        const p0 = base + j * stride + i;
        const p1 = p0 + 1;
        const p2 = p0 + stride + 1;
        const p3 = p0 + stride;
        this.idx.push(p0, p3, p2, p0, p2, p1);
      }
    }
  }

  finish(withMask = false): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.norm, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    if (withMask) g.setAttribute('aKind', new Float32BufferAttribute(this.mask, 1));
    g.setIndex(this.idx);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

/** 1) Opaque bronze/iron lantern, column sconce bracket, and flush threshold sill strip. */
export function buildFixtureGeometry(q: Quality): BufferGeometry {
  const high = q === 'high';
  const segs = high ? 10 : 6;
  const b = new Builder();
  const box = new BoxGeometry(1, 1, 1);
  const iron = 0x26292d;
  const bronze = 0x9b6e35;
  const brass = 0xd29c4b;

  const [lx, ly, lz] = LANTERN_POS;
  // Ceiling rose and slender suspension rod down from vestibule ceiling (y = 6.10)
  b.rod([lx, CEIL_Y - 0.08, lz], [lx, CEIL_Y, lz], 0.14, 0.20, bronze, segs);
  b.rod([lx, ly + 0.36, lz], [lx, CEIL_Y - 0.06, lz], 0.022, 0.022, iron, high ? 8 : 5);
  // Crown ring & flared canopy hood
  b.rod([lx, ly + 0.24, lz], [lx, ly + 0.38, lz], 0.29, 0.08, bronze, segs);
  b.rod([lx, ly + 0.20, lz], [lx, ly + 0.25, lz], 0.31, 0.29, brass, segs);
  // Bottom pan & finial
  b.rod([lx, ly - 0.24, lz], [lx, ly - 0.19, lz], 0.18, 0.24, bronze, segs);
  b.rod([lx, ly - 0.35, lz], [lx, ly - 0.24, lz], 0.02, 0.09, brass, high ? 8 : 5);
  // 4 slender bronze cage ribs
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * (Math.PI * 0.5);
    const rx = Math.cos(a);
    const rz = Math.sin(a);
    b.rod(
      [lx + rx * 0.20, ly - 0.19, lz + rz * 0.20],
      [lx + rx * 0.25, ly + 0.20, lz + rz * 0.25],
      0.015,
      0.017,
      iron,
      5,
    );
  }

  // Interior column wall-sconce bracket on the camera-facing side of real column (7.8, y, -4.48)
  const [sx, sy, sz] = COLUMN_SCONCE_POS;
  b.rod([COLUMN_POS[0] - 0.18, sy - 0.08, COLUMN_POS[2] + 0.08], [sx + 0.02, sy - 0.04, sz - 0.01], 0.022, 0.018, iron, 6);
  b.rod([sx, sy - 0.11, sz], [sx, sy - 0.03, sz], 0.07, 0.10, brass, segs);
  b.rod([sx, sy + 0.12, sz], [sx, sy + 0.18, sz], 0.12, 0.04, bronze, segs);

  // Subtle flush bronze threshold sill strip inside `lower[3]` (does not alter steps or doors)
  b.push(box, [ARCH_X, FLOOR_Y + 0.004, -0.34], [2.92, 0.008, 0.18], bronze);

  box.dispose();
  return b.finish(false);
}

/** 2) Conformal additive stone bounce patches strictly inside existing vestibule surfaces.
 *  Kind IDs: 0 = reveal, 1 = soffit, 2 = vestibule floor, 3 = top step, 4 = column wrap, 5 = rear wall. */
export function buildBounceGeometry(q: Quality): BufferGeometry {
  const high = q === 'high';
  const b = new Builder();

  // 0: Right inner stone reveal of `lower[3]` (x = +1.572, faces -X directly at camera)
  b.patch([ARCH_HALF_W - 0.008, FLOOR_Y + 0.01, -0.735], [0, 0, 0.715], [0, 3.44, 0], [-1, 0, 0], high ? 4 : 2, high ? 8 : 4, 0);

  // 1: Arch transom soffit underside (y = 3.908, faces -Y)
  b.patch([-ARCH_HALF_W + 0.04, 3.908, -0.72], [2 * ARCH_HALF_W - 0.08, 0, 0], [0, 0, 0.69], [0, -1, 0], high ? 6 : 3, high ? 3 : 2, 1);

  // 2: Vestibule interior floor stone reflection strictly inside `lower[3]` sightline
  b.patch([-0.90, FLOOR_Y + 0.007, -5.45], [9.3, 0, 0], [0, 0, 5.40], [0, 1, 0], high ? 14 : 8, high ? 10 : 6, 2);

  // 3: Short warm reflection on the upper threshold step ONLY (stops before z = +0.46)
  b.patch([-1.28, TOP_STEP_Y + 0.007, 0.03], [2.56, 0, 0], [0, 0, 0.41], [0, 1, 0], high ? 6 : 4, high ? 3 : 2, 3);

  // 4: Real interior vestibule column catch-light wrap (x = +7.8, z = -4.48, r = 0.214)
  b.columnWrap(COLUMN_POS[0], FLOOR_Y + 0.04, 5.92, COLUMN_POS[2], 0.216, high ? 10 : 6, high ? 8 : 4, 4);

  // 5: Rear vestibule wall & real `doors_in_lobby` depth wash (x ∈ [6.2, 11.6], z = -6.18)
  b.patch([6.2, FLOOR_Y + 0.02, -6.18], [5.4, 0, 0], [0, 4.9, 0], [0, 0, 1], high ? 10 : 6, high ? 8 : 4, 5);

  return b.finish(true);
}

/** 3) Warm glowing glass cores strictly inside the hanging lantern and column sconce. */
export function buildLanternCoreGeometry(q: Quality): BufferGeometry {
  const high = q === 'high';
  const b = new Builder();
  const s = new SphereGeometry(1, high ? 12 : 8, high ? 9 : 6);

  const [lx, ly, lz] = LANTERN_POS;
  // Inner cream flame bulb
  b.push(s, [lx, ly, lz], [0.095, 0.135, 0.095], 0xffe6ad, undefined, 0.90);
  // Warm amber glass mantle
  b.push(s, [lx, ly, lz], [0.165, 0.195, 0.165], 0xf59d3d, undefined, 0.72);
  // Compact local soft halo inside the vestibule arch cavity
  b.push(s, [lx, ly, lz], [0.36, 0.33, 0.36], 0xd96818, undefined, 0.18);

  // Column sconce warm globe
  const [sx, sy, sz] = COLUMN_SCONCE_POS;
  b.push(s, [sx, sy + 0.03, sz], [0.08, 0.105, 0.08], 0xffdba0, undefined, 0.85);
  b.push(s, [sx, sy + 0.03, sz], [0.20, 0.19, 0.20], 0xdc721e, undefined, 0.19);

  s.dispose();
  return b.finish(false);
}
