/** A16 — Production close-up detail pass for Rue Drouot library props (`src/libraryroom/props.ts`).
 *  - Sculpted curved goose-quill with continuous asymmetric notched feather vanes & concave brass pen tray
 *  - Stepped inkwell base w/ glossy ink meniscus & ink-use ring
 *  - Working ruled catalogue page under animated curling cotton sheet w/ translucent curl shadow
 *  - Curved open archival ledger w/ shaded gutter; distinct folder/envelope, pocket ledger & uneven tied stack
 *  - Hero books w/ rounded convex spines, overhanging cover boards, recessed page blocks, headbands,
 *    double raised cords, blind-tooling & varied gilt fillet density
 *  - Physically supported salvage gap (leaning folio against upright neighbour + flat-laid volumes)
 *  - Brass bail drawer handles, turned tapered chair legs w/ stretchers & authentic oil-lamp chimney/burner gallery */
import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  Mesh,
  Vector3,
} from 'three';
import type { Quality } from '../contracts';
import {
  colorizeGeo,
  createRng,
  makeBox,
  makeCyl,
  makeLathe,
  makeSphere,
  makeTube,
} from '../brigade/geom';
import {
  CHAIR_X,
  CHAIR_YAW,
  CHAIR_Z,
  DESK_CX,
  DESK_CZ,
  DESK_D,
  DESK_H,
  DESK_W,
  LAMP_BASE_Y,
  LAMP_X,
  LAMP_Z,
  ROOM_HALF_D,
  ROOM_HALF_W,
} from './layout';
import { addAOPad, type RoomParts } from './room';
import { lampRelief } from './lampRelief';
import type { LibraryMaterials } from './materials';

const BOOK_PALETTE = [
  0x5e2c26, // muted oxblood
  0x4b3326, // calfskin umber
  0x3c4940, // faded olive-slate
  0x373c48, // indigo buckram
  0x8b7352, // aged ochre calf
  0xb9aa8c, // worn vellum/parchment
  0x563930, // russet brown
  0x2f2b28, // charcoal morocco
];

const COL_WALNUT = 0x5c3f2b;
const COL_WALNUT_DARK = 0x3f291b;
const COL_WALNUT_PANEL = 0x6f4e37;
const COL_DESK_TOP = 0x62422d;
const COL_DESK_TRIM = 0x472e1e;
const COL_BAIZE = 0x35493a;
const COL_TWINE = 0x9b825e;
const COL_PAPER = 0xf0e7d4;
const COL_PAPER_AGED = 0xe0d2b2;
const COL_PAGE_EDGE = 0xd6c7a8;
const COL_FOLDER_BUFF = 0xb99c6e;
const COL_BRASS = 0xd4ac58;
const COL_BRASS_DARK = 0x927032;
const COL_HEADBAND = 0x7b332c;
const COL_QUILL_SHAFT = 0xeadbc0;
const COL_QUILL_TIP = 0x1e1815;
const COL_SHADE_GREEN = 0x164c32;

// Shared tray / quill placement frame (A17: zero penetration, two-zone support)
export const TRAY_X = DESK_CX + 0.12;
export const TRAY_Z = DESK_CZ + 0.16;
export const TRAY_YAW = -0.202;
export const TRAY_BASE_Y = DESK_H + 0.0033;
export const TRAY_LENGTH = 0.24;
export const TRAY_WIDTH = 0.068;

/** Smooth C1 prow/stern rise for the concave brass pen tray. */
function trayEndRise(zNorm: number): number {
  const az = Math.abs(zNorm);
  if (az <= 0.72) return 0;
  const u = (az - 0.72) / 0.28;
  return u * u * 0.0065;
}

const LAMP_SHADE_PROFILE: ReadonlyArray<readonly [number, number]> = [
  [0.148, 0.000],
  [0.145, 0.014],
  [0.120, 0.052],
  [0.082, 0.100],
  [0.046, 0.136],
  [0.044, 0.146],
];

// Tall clear oil-lamp glass chimney extending gracefully 11 cm ABOVE shade collar!
const LAMP_CHIMNEY_PROFILE: ReadonlyArray<readonly [number, number]> = [
  [0.024, 0.000],
  [0.035, 0.042],
  [0.033, 0.095],
  [0.022, 0.165],
  [0.020, 0.240],
  [0.024, 0.275],
];

const POUNCE_PROFILE: ReadonlyArray<readonly [number, number]> = [
  [0.024, 0.000],
  [0.026, 0.008],
  [0.015, 0.028],
  [0.014, 0.046],
  [0.025, 0.064],
  [0.022, 0.072],
  [0.008, 0.080],
];

const CHAIR_LEG_PROFILE: ReadonlyArray<readonly [number, number]> = [
  [0.014, 0.000],
  [0.016, 0.080],
  [0.022, 0.140],
  [0.015, 0.180],
  [0.019, 0.340],
  [0.024, 0.450],
];

export interface PropsBuild {
  deskParts: BufferGeometry[];
  bookParts: BufferGeometry[];
  paperParts: BufferGeometry[];
  catalogParts: BufferGeometry[];
  blotterParts: BufferGeometry[];
  quillParts: BufferGeometry[];
  inkParts: BufferGeometry[];
  lampShadeParts: BufferGeometry[];
  flameParts: BufferGeometry[];
  glassParts: BufferGeometry[];
}

/** Build a convex rounded half-cylinder book spine strip (outward normals) along Y. */
function makeRoundedSpine(
  xSpineEdge: number,
  xDir: number,
  yMid: number,
  zMid: number,
  height: number,
  thick: number,
  bulge: number,
  segs: number,
  colHex: number,
  leanRad: number,
): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const halfT = thick * 0.5;
  const halfH = height * 0.5;
  const cL = Math.cos(leanRad);
  const sL = Math.sin(leanRad);

  const pushPt = (lx: number, ly: number, lz: number, u: number, v: number) => {
    // Rotate (ly, lz) around X by leanRad (matches makeBox rotateX)
    const ry = ly * cL - lz * sL;
    const rz = ly * sL + lz * cL;
    positions.push(xSpineEdge + lx * xDir, yMid + ry, zMid + rz);
    uvs.push(u, v);
  };

  for (let iy = 0; iy <= 1; iy++) {
    const v = iy;
    const ly = (iy - 0.5) * height;
    for (let is = 0; is <= segs; is++) {
      const u = is / segs;
      const a = (u - 0.5) * Math.PI; // -PI/2 .. +PI/2
      const lx = Math.cos(a) * bulge;
      const lz = Math.sin(a) * halfT;
      pushPt(lx, ly, lz, u, v);
    }
  }
  const stride = segs + 1;
  for (let is = 0; is < segs; is++) {
    const a = is;
    const b = is + 1;
    const c = stride + is;
    const d = stride + is + 1;
    if (xDir > 0) {
      indices.push(a, b, c, b, d, c);
    } else {
      indices.push(a, c, b, b, c, d);
    }
  }
  // Cap top & bottom of rounded spine (zero black hole from above!)
  const topBase = positions.length / 3;
  pushPt(0, halfH, 0, 0.5, 1);
  for (let is = 0; is <= segs; is++) {
    const a = ((is / segs) - 0.5) * Math.PI;
    pushPt(Math.cos(a) * bulge, halfH, Math.sin(a) * halfT, is / segs, 1);
  }
  for (let is = 0; is < segs; is++) {
    indices.push(topBase, topBase + 1 + is + (xDir > 0 ? 1 : 0), topBase + 1 + is + (xDir > 0 ? 0 : 1));
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return colorizeGeo(geo, colHex);
}

/** Add a finely crafted bookbinding folio: overhanging boards, recessed page block, rounded spine,
 *  colored headband, double raised binding cords, blind tooling, and varied gilt fillet density. */
function addHeroFolio(
  bookParts: BufferGeometry[],
  paperParts: BufferGeometry[],
  brassParts: BufferGeometry[],
  xFront: number,
  xDir: number,
  yBase: number,
  zCenter: number,
  thick: number,
  height: number,
  depth: number,
  col: number,
  leanRad: number,
  spineSegs: number,
  giltLevel: number, // 0, 1, 2, or 3
): void {
  const boardT = 0.004;
  const overhang = 0.0055;
  const cL = Math.cos(leanRad);
  const sL = Math.sin(leanRad);
  // Compute exact seated center so bottom outer edge rests cleanly at yBase (zero sinking!)
  const yMid = yBase + height * 0.5 * cL + thick * 0.5 * Math.abs(sL);
  const xMid = xFront - xDir * depth * 0.5;
  const rotPt = (dx: number, dy: number, dz: number): [number, number, number] => [
    xMid + dx * xDir,
    yMid + dy * cL - dz * sL,
    zCenter + dy * sL + dz * cL,
  ];

  // Recessed cream page block (strictly tucked inside overhanging boards!)
  const pageH = height - overhang * 2;
  const pageD = depth - 0.012;
  const pageT = Math.max(0.012, thick - boardT * 2);
  paperParts.push(makeBox(pageD, pageH, pageT, ...rotPt(-0.003, 0, 0), COL_PAGE_EDGE, leanRad, 0, 0));

  // Two overhanging leather cover boards (left/right along Z)
  for (const s of [-1, 1]) {
    bookParts.push(
      makeBox(depth, height, boardT, ...rotPt(0, 0, s * (thick * 0.5 - boardT * 0.5)), col, leanRad, 0, 0),
    );
  }
  // Flat spine back backing board flush with board edges + convex rounded spine strip
  const bulge = Math.min(0.012, thick * 0.22);
  bookParts.push(
    makeBox(boardT * 1.4, height, thick, ...rotPt(depth * 0.5 - boardT * 0.7, 0, 0), col, leanRad, 0, 0),
  );
  bookParts.push(
    makeRoundedSpine(xFront, xDir, yMid, zCenter, height, thick, bulge, spineSegs, col, leanRad),
  );

  // Tiny woven crimson headband tucked at top of page block right behind spine
  bookParts.push(
    makeBox(0.010, 0.007, Math.max(0.010, pageT * 0.92), ...rotPt(depth * 0.5 - 0.008, pageH * 0.5 + 0.002, 0), COL_HEADBAND, leanRad, 0, 0),
  );

  // Double raised binding cords (двойные бинты) & blind-tooled / gilt fillets seated on spine curve
  const cordFracs = giltLevel >= 2 ? [0.16, 0.36, 0.64, 0.84] : [0.22, 0.78];
  for (const f of cordFracs) {
    const dy = (f - 0.5) * height;
    const cordX = depth * 0.5 + bulge * 0.85;
    bookParts.push(makeBox(0.006, 0.008, thick * 0.92, ...rotPt(cordX, dy + 0.006, 0), COL_WALNUT_DARK, leanRad, 0, 0));
    bookParts.push(makeBox(0.006, 0.008, thick * 0.92, ...rotPt(cordX, dy - 0.006, 0), COL_WALNUT_DARK, leanRad, 0, 0));
  }
  if (giltLevel >= 1) {
    const gX = depth * 0.5 + bulge * 0.96;
    brassParts.push(makeBox(0.003, 0.005, thick * 0.76, ...rotPt(gX, height * 0.23, 0), COL_BRASS_DARK, leanRad, 0, 0));
    if (giltLevel >= 2) {
      brassParts.push(makeBox(0.003, 0.004, thick * 0.76, ...rotPt(gX, height * 0.14, 0), COL_BRASS, leanRad, 0, 0));
    }
    if (giltLevel >= 3) {
      brassParts.push(makeBox(0.003, 0.005, thick * 0.72, ...rotPt(gX, -height * 0.24, 0), COL_BRASS_DARK, leanRad, 0, 0));
    }
  }
}

/** Add a flat-lying large folio resting solidly on `yBase` (spine facing `+X`). */
function addFlatFolio(
  bookParts: BufferGeometry[],
  paperParts: BufferGeometry[],
  brassParts: BufferGeometry[],
  xCenter: number,
  yBase: number,
  zCenter: number,
  wDepth: number,
  thickY: number,
  lZ: number,
  col: number,
  ry = 0,
): void {
  const bT = 0.004;
  // Recessed cream page block between overhanging top & bottom leather boards
  paperParts.push(makeBox(wDepth - 0.012, thickY - bT * 2, lZ - 0.012, xCenter - 0.004, yBase + thickY * 0.5, zCenter, COL_PAGE_EDGE, 0, ry, 0));
  // Bottom & top boards
  bookParts.push(makeBox(wDepth, bT, lZ, xCenter, yBase + bT * 0.5, zCenter, col, 0, ry, 0));
  bookParts.push(makeBox(wDepth, bT, lZ, xCenter, yBase + thickY - bT * 0.5, zCenter, col, 0, ry, 0));
  // Spine facing +X into room
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const spX = xCenter + (wDepth * 0.5 - bT * 0.5) * c;
  const spZ = zCenter - (wDepth * 0.5 - bT * 0.5) * s;
  bookParts.push(makeBox(bT * 2.2, thickY, lZ, spX, yBase + thickY * 0.5, spZ, col, 0, ry, 0));
  // Two raised cords + gilt band on flat-laid spine
  for (const dz of [-lZ * 0.26, lZ * 0.26]) {
    brassParts.push(
      makeBox(0.004, thickY * 0.82, 0.007, spX + 0.005 * c - dz * s, yBase + thickY * 0.5, spZ - 0.005 * s + dz * c, COL_BRASS_DARK, 0, ry, 0),
    );
  }
}

/** Add a slightly leaner standing folio for upper/lower peripheral shelves. */
function addStandingFolio(
  bookParts: BufferGeometry[],
  paperParts: BufferGeometry[],
  brassParts: BufferGeometry[],
  xFront: number,
  xDir: number,
  yBase: number,
  zCenter: number,
  thick: number,
  height: number,
  depth: number,
  col: number,
  leanRad: number,
  detailed: boolean,
): void {
  const c = Math.cos(leanRad);
  const s = Math.sin(leanRad);
  const yMid = yBase + height * 0.5 * c + thick * 0.5 * Math.abs(s);
  const xMid = xFront - xDir * depth * 0.5;
  bookParts.push(makeBox(depth, height, thick, xMid, yMid, zCenter, col, leanRad, 0, 0));
  if (detailed) {
    paperParts.push(
      makeBox(depth - 0.018, 0.010, Math.max(0.012, thick - 0.012), xMid - xDir * 0.004, yMid + (height * 0.5 - 0.006) * c, zCenter + (height * 0.5 - 0.006) * s, COL_PAGE_EDGE, leanRad, 0, 0),
    );
    for (const f of [0.22, 0.78]) {
      const dy = (f - 0.5) * height;
      bookParts.push(makeBox(0.008, 0.012, thick * 0.94, xFront + xDir * 0.002, yMid + dy * c, zCenter + dy * s, COL_WALNUT_DARK, leanRad, 0, 0));
    }
    brassParts.push(makeBox(0.003, 0.005, thick * 0.78, xFront + xDir * 0.004, yMid + 0.14 * height * c, zCenter + 0.14 * height * s, COL_BRASS_DARK, leanRad, 0, 0));
  }
}

/** Add a ribbon-tied archival paper bundle (`liasse`). */
function addTiedParcel(
  paperParts: BufferGeometry[],
  blotterParts: BufferGeometry[],
  x: number,
  yBase: number,
  z: number,
  w: number,
  h: number,
  d: number,
  ry = 0,
): void {
  paperParts.push(makeBox(w, h, d, x, yBase + h * 0.5, z, COL_PAPER_AGED, 0, ry, 0));
  blotterParts.push(makeBox(w + 0.008, h + 0.008, 0.018, x, yBase + h * 0.5, z, COL_TWINE, 0, ry, 0));
  blotterParts.push(makeBox(0.018, h + 0.008, d + 0.008, x, yBase + h * 0.5, z, COL_TWINE, 0, ry, 0));
}

/** Build a capped concave boat-shaped brass pen tray (`ложемент`) with rolled outer rim lip & dished floor. */
function makeConcavePenTray(cx: number, yBase: number, cz: number, length: number, width: number, yaw: number): BufferGeometry {
  const segZ = 16;
  const prof: [number, number][] = [
    [-width * 0.42, 0.0000],
    [-width * 0.50, 0.0090],
    [-width * 0.54, 0.0140],
    [-width * 0.46, 0.0155],
    [-width * 0.36, 0.0070],
    [0, 0.0046],
    [width * 0.36, 0.0070],
    [width * 0.46, 0.0155],
    [width * 0.54, 0.0140],
    [width * 0.50, 0.0090],
    [width * 0.42, 0.0000],
  ];
  const pLen = prof.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const cY = Math.cos(yaw);
  const sY = Math.sin(yaw);

  for (let iz = 0; iz <= segZ; iz++) {
    const v = iz / segZ;
    const zNorm = v * 2 - 1;
    // Gently taper ends into classical rounded boat silhouette
    const taper = 0.72 + 0.28 * Math.sqrt(Math.max(0.05, 1 - zNorm * zNorm * 0.78));
    const lz = zNorm * length * 0.5;
    const rise = trayEndRise(zNorm);
    for (let ip = 0; ip < pLen; ip++) {
      const lx = prof[ip][0] * taper;
      const ly = prof[ip][1] + rise;
      positions.push(cx + lx * cY + lz * sY, yBase + ly, cz - lx * sY + lz * cY);
      uvs.push(ip / (pLen - 1), v);
    }
  }
  for (let iz = 0; iz < segZ; iz++) {
    for (let ip = 0; ip < pLen - 1; ip++) {
      const a = iz * pLen + ip;
      const b = a + 1;
      const c = (iz + 1) * pLen + ip;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Solid bottom cap closing open loop seam
  for (let iz = 0; iz < segZ; iz++) {
    const a = iz * pLen + (pLen - 1);
    const b = iz * pLen;
    const c = (iz + 1) * pLen + (pLen - 1);
    const d = (iz + 1) * pLen;
    indices.push(a, c, b, b, c, d);
  }
  // Cap both open ends (`iz = 0` outward -Z, `iz = segZ` outward +Z)
  const capTris: readonly (readonly [number, number, number])[] = [
    [0, 1, 4],
    [1, 2, 4],
    [2, 3, 4],
    [0, 4, 5],
    [0, 5, 10],
    [10, 5, 6],
    [10, 6, 9],
    [9, 6, 8],
    [8, 6, 7],
  ];
  for (const [t0, t1, t2] of capTris) {
    indices.push(t0, t1, t2);
  }
  const endOff = segZ * pLen;
  for (const [t0, t1, t2] of capTris) {
    indices.push(endOff + t0, endOff + t2, endOff + t1);
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return colorizeGeo(geo, COL_BRASS_DARK);
}

/** Build a sculpted goose-quill pen in tray-local coordinates with TWO physically motivated
 *  support zones (front calamus in concave trough + rear rachis over stern saddle/lip),
 *  warm bone shaft, dark iron-gall nib, subtle S-twist & organic asymmetric feather vane
 *  with rare tight barb separations (zero serrated Christmas-tree V-cutouts!). */
function buildGooseQuill(qX: number, yTrayBase: number, qZ: number, yaw: number, high: boolean): BufferGeometry[] {
  const parts: BufferGeometry[] = [];
  const cY = Math.cos(yaw);
  const sY = Math.sin(yaw);
  const toWorld = (p: Vector3, out: Vector3) => {
    out.set(qX + p.x * cY + p.z * sY, yTrayBase + p.y, qZ - p.x * sY + p.z * cY);
    return out;
  };

  // Centripetal 5-point curve in tray-local frame (inner floor y=0.0046 mid, 0.0111 stern)
  const curve = new CatmullRomCurve3(
    [
      new Vector3(-0.003, 0.0079, 0.096), // P0: inked nib tip lifted cleanly above prow floor
      new Vector3(-0.001, 0.0084, 0.052), // P1: Support Zone 1 (front calamus nestled in trough)
      new Vector3(0.000, 0.0102, -0.028), // P2: gentle natural mid-shaft arch
      new Vector3(0.002, 0.0131, -0.118), // P3: Support Zone 2 (rear rachis crossing stern saddle)
      new Vector3(0.008, 0.0345, -0.188), // P4: curved plume tip clear of inkwell & ledger
    ],
    false,
    'centripetal',
  );

  // Curved tapered shaft (`rachis`)
  const shaftSegs = high ? 24 : 14;
  const radSegs = high ? 8 : 6;
  const sPos: number[] = [];
  const sCol: number[] = [];
  const sUv: number[] = [];
  const sIdx: number[] = [];
  const colShaft = new Color(COL_QUILL_SHAFT);
  const colTip = new Color(COL_QUILL_TIP);
  const cTmp = new Color();
  const up = new Vector3(0, 1, 0);
  const lp = new Vector3();
  const wp = new Vector3();

  for (let i = 0; i <= shaftSegs; i++) {
    const t = i / shaftSegs;
    const pt = curve.getPoint(t);
    const tan = curve.getTangent(t).normalize();
    const side = new Vector3().crossVectors(tan, up).normalize();
    const nrm = new Vector3().crossVectors(side, tan).normalize();
    const r = t < 0.12 ? 0.0006 + (t / 0.12) * 0.0023 : 0.0029 * (1 - (t - 0.12) * 0.62);
    // Dark iron-gall ink staining creeping gently up lower 12% of barrel/nib
    cTmp.copy(t < 0.14 ? colTip : colShaft).lerp(colShaft, Math.min(1, Math.max(0, (t - 0.05) / 0.09)));
    for (let j = 0; j <= radSegs; j++) {
      // Start at -PI/2 so j=0 hits exact -nrm nadir on both low and high
      const a = -Math.PI * 0.5 + (j / radSegs) * Math.PI * 2;
      lp.set(
        pt.x + (side.x * Math.cos(a) + nrm.x * Math.sin(a)) * r,
        pt.y + (side.y * Math.cos(a) + nrm.y * Math.sin(a)) * r,
        pt.z + (side.z * Math.cos(a) + nrm.z * Math.sin(a)) * r,
      );
      toWorld(lp, wp);
      sPos.push(wp.x, wp.y, wp.z);
      sCol.push(cTmp.r, cTmp.g, cTmp.b);
      sUv.push(0.5, t);
    }
  }
  const stride = radSegs + 1;
  for (let i = 0; i < shaftSegs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      sIdx.push(a, b, c, b, d, c);
    }
  }
  const shaftGeo = new BufferGeometry();
  shaftGeo.setAttribute('position', new BufferAttribute(new Float32Array(sPos), 3));
  shaftGeo.setAttribute('color', new BufferAttribute(new Float32Array(sCol), 3));
  shaftGeo.setAttribute('uv', new BufferAttribute(new Float32Array(sUv), 2));
  shaftGeo.setIndex(sIdx);
  shaftGeo.computeVertexNormals();
  const shaftNon = shaftGeo.toNonIndexed();
  shaftGeo.dispose();
  parts.push(shaftNon);

  // Organic asymmetric lanceolate feather vane (`опахало`): gentle S-twist, 5-vertex arched
  // cross-section, razor-thin outer edges, micro-wave margin & 2 rare tight barb separations!
  const vSegs = high ? 32 : 18;
  const vPosTop: number[] = [];
  const vColTop: number[] = [];
  const vUvTop: number[] = [];
  const vPosBot: number[] = [];
  const vColBot: number[] = [];
  const vUvBot: number[] = [];
  const vIdx: number[] = [];
  const tStart = 0.42; // starts gently inside trough near mid-shaft, blossoms past stern
  const tEnd = 1.00;
  const spanCount = 5; // u = 0.0, 0.25, 0.50, 0.75, 1.0

  for (let i = 0; i <= vSegs; i++) {
    const f = i / vSegs;
    const t = tStart + f * (tEnd - tStart);
    const pt = curve.getPoint(t);
    const tan = curve.getTangent(t).normalize();
    const baseSide = new Vector3().crossVectors(tan, up).normalize();
    const baseNrm = new Vector3().crossVectors(baseSide, tan).normalize();

    // Gentle helical S-twist so wider trailing vane clears tray stern rim & catches varied light
    const roll = 0.24 - 0.42 * f;
    const cR = Math.cos(roll);
    const sR = Math.sin(roll);
    const side = baseSide.clone().multiplyScalar(cR).addScaledVector(baseNrm, sR);
    const nrm = baseNrm.clone().multiplyScalar(cR).addScaledVector(baseSide, -sR);

    // Natural asymmetric lanceolate envelope (rounded-pointed tip, never a sharp triangle)
    const env = Math.pow(Math.sin(Math.pow(Math.min(1, f), 0.76) * Math.PI), 0.80);
    const microL = 1 + 0.03 * Math.sin(f * 27.0 + 0.6);
    const microR = 1 + 0.03 * Math.sin(f * 23.0 + 1.9);
    // Rare tight natural barb separations (shallow & narrow — zero Christmas-tree rhythm!)
    const splitR1 = Math.exp(-Math.pow((f - 0.36) / 0.011, 2)) * 0.20;
    const splitR2 = Math.exp(-Math.pow((f - 0.71) / 0.009, 2)) * 0.14;
    const splitL1 = Math.exp(-Math.pow((f - 0.56) / 0.009, 2)) * 0.11;

    const wLeft = (0.0085 * env + 0.0004 * Math.sin(f * Math.PI)) * microL * (1 - splitL1);
    const wRight = (0.0185 * env + 0.0006 * Math.sin(f * Math.PI)) * microR * (1 - Math.max(splitR1, splitR2));

    const us = [0.0, 0.25, 0.50, 0.75, 1.0];
    const xs = [-wLeft, -wLeft * 0.5, 0.0, wRight * 0.5, wRight];
    const archs = [0.0002 * env, 0.0018 * env, 0.0011 * env, 0.0024 * env, 0.0003 * env];
    // Thickest at rachis (0.0013 m), mid-span (0.0007 m), pinched razor-thin at outer rims (0.00018 m)
    const halfThicks = [0.00009, 0.00035, 0.00065, 0.00035, 0.00009];
    const shades = [0.97, 0.94, 0.85, 0.96, 0.99];

    for (let k = 0; k < spanCount; k++) {
      const xOff = xs[k];
      const yArch = archs[k];
      const ht = halfThicks[k];
      const sh = shades[k];
      // Warm bone tint, slightly warmer toward outer fringe
      const cr = 0.94 * sh;
      const cg = (0.89 - (Math.abs(us[k] - 0.5) * 0.03)) * sh;
      const cb = (0.78 - (Math.abs(us[k] - 0.5) * 0.05)) * sh;

      lp.copy(pt).addScaledVector(side, xOff).addScaledVector(nrm, yArch + ht);
      toWorld(lp, wp);
      vPosTop.push(wp.x, wp.y, wp.z);
      vColTop.push(cr, cg, cb);
      vUvTop.push(us[k], f);

      lp.copy(pt).addScaledVector(side, xOff).addScaledVector(nrm, yArch - ht);
      toWorld(lp, wp);
      vPosBot.push(wp.x, wp.y, wp.z);
      vColBot.push(cr * 0.86, cg * 0.85, cb * 0.84);
      vUvBot.push(us[k], f);
    }
  }

  const baseCount = vPosTop.length / 3;
  const allPos = [...vPosTop, ...vPosBot];
  const allCol = [...vColTop, ...vColBot];
  const allUv = [...vUvTop, ...vUvBot];

  for (let i = 0; i < vSegs; i++) {
    const r0 = i * spanCount;
    const r1 = r0 + spanCount;
    for (let k = 0; k < spanCount - 1; k++) {
      // Top surface (+nrm outward)
      vIdx.push(r0 + k, r0 + k + 1, r1 + k, r0 + k + 1, r1 + k + 1, r1 + k);
      // Bottom surface (-nrm outward)
      vIdx.push(
        baseCount + r0 + k,
        baseCount + r1 + k,
        baseCount + r0 + k + 1,
        baseCount + r0 + k + 1,
        baseCount + r1 + k,
        baseCount + r1 + k + 1,
      );
    }
  }

  const vaneGeo = new BufferGeometry();
  vaneGeo.setAttribute('position', new BufferAttribute(new Float32Array(allPos), 3));
  vaneGeo.setAttribute('color', new BufferAttribute(new Float32Array(allCol), 3));
  vaneGeo.setAttribute('uv', new BufferAttribute(new Float32Array(allUv), 2));
  vaneGeo.setIndex(vIdx);
  vaneGeo.computeVertexNormals();
  const vaneNon = vaneGeo.toNonIndexed();
  vaneGeo.dispose();
  parts.push(vaneNon);

  return parts;
}

/** Build a thin laid/archival working catalogue sheet with slightly uneven worn outer margins,
 *  subtle organic paper wave & exact [0, 1] top UVs for crisp `catalogTex` mapping. */
function makeWornSheet(
  cx: number,
  yTop: number,
  cz: number,
  w: number,
  d: number,
  yaw: number,
  thickness = 0.0008,
): BufferGeometry {
  const segX = 8;
  const segZ = 10;
  const cY = Math.cos(yaw);
  const sY = Math.sin(yaw);
  const pos: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  const gridX: number[][] = [];
  const gridY: number[][] = [];
  const gridZ: number[][] = [];

  for (let iz = 0; iz <= segZ; iz++) {
    const v = iz / segZ;
    gridX[iz] = [];
    gridY[iz] = [];
    gridZ[iz] = [];
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      let lx = (u - 0.5) * w;
      let lz = (v - 0.5) * d;
      // Deterministic slightly uneven worn margins (+-1.2..2.2 mm) on outer border
      if (ix === 0 || ix === segX) {
        lx += Math.sin(v * 17.3 + ix * 3.1) * 0.0016 + Math.cos(v * 31.7 + ix * 1.4) * 0.0006;
      }
      if (iz === 0 || iz === segZ) {
        lz += Math.sin(u * 19.1 + iz * 2.7) * 0.0015 + Math.cos(u * 29.3 + iz * 1.9) * 0.0005;
      }
      const wave =
        Math.sin(u * Math.PI * 2.1 + v * 1.4) * 0.00022 +
        Math.cos(v * Math.PI * 1.7 + 0.5) * 0.00018;
      const wx = cx + lx * cY + lz * sY;
      const wz = cz - lx * sY + lz * cY;
      const wy = yTop + wave;
      gridX[iz][ix] = wx;
      gridY[iz][ix] = wy;
      gridZ[iz][ix] = wz;

      // Rubbed warm corner aging in vertex colors
      const edge = Math.min(u, 1 - u, v, 1 - v);
      const shade = 0.90 + 0.10 * Math.min(1, edge / 0.18);
      pos.push(wx, wy, wz);
      col.push(shade, shade * 0.98, shade * 0.94);
      uv.push(u, 1 - v);
    }
  }
  const st = segX + 1;
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * st + ix;
      const b = a + 1;
      const c = a + st;
      const d0 = c + 1;
      idx.push(a, c, b, b, c, d0);
    }
  }

  // Thin vertical perimeter edge skirt dropping `thickness` down to support paper below
  const addEdgeStrip = (pts: [number, number, number][], rev: boolean) => {
    const base = pos.length / 3;
    for (let i = 0; i < pts.length; i++) {
      const [x, y, z] = pts[i];
      pos.push(x, y, z);
      col.push(0.84, 0.79, 0.70);
      uv.push(0.02, 0.02);
      pos.push(x, y - thickness, z);
      col.push(0.76, 0.70, 0.61);
      uv.push(0.02, 0.02);
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = base + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d0 = a + 3;
      if (rev) idx.push(a, c, b, b, c, d0);
      else idx.push(a, b, c, b, d0, c);
    }
  };
  const topE: [number, number, number][] = [];
  const botE: [number, number, number][] = [];
  const leftE: [number, number, number][] = [];
  const rightE: [number, number, number][] = [];
  for (let ix = 0; ix <= segX; ix++) {
    topE.push([gridX[0][ix], gridY[0][ix], gridZ[0][ix]]);
    botE.push([gridX[segZ][ix], gridY[segZ][ix], gridZ[segZ][ix]]);
  }
  for (let iz = 0; iz <= segZ; iz++) {
    leftE.push([gridX[iz][0], gridY[iz][0], gridZ[iz][0]]);
    rightE.push([gridX[iz][segX], gridY[iz][segX], gridZ[iz][segX]]);
  }
  addEdgeStrip(topE, false);
  addEdgeStrip(botE, true);
  addEdgeStrip(leftE, true);
  addEdgeStrip(rightE, false);

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const non = geo.toNonIndexed();
  geo.dispose();
  return non;
}

/** Build a curved open archival ledger page half with deep spine fold crease, rubbed worn uneven
 *  edges, corner turn-up & closed stacked page-block underside skirt down to leather boards. */
function makeCurvedLedgerPage(
  cx: number,
  yBase: number,
  cz: number,
  side: -1 | 1,
  w: number,
  d: number,
  yaw: number,
  high: boolean,
): BufferGeometry {
  const segX = high ? 12 : 8;
  const segZ = high ? 8 : 5;
  const pos: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const cY = Math.cos(yaw);
  const sY = Math.sin(yaw);

  const gridX: number[][] = [];
  const gridY: number[][] = [];
  const gridZ: number[][] = [];

  for (let iz = 0; iz <= segZ; iz++) {
    const v = iz / segZ;
    gridX[iz] = [];
    gridY[iz] = [];
    gridZ[iz] = [];
    for (let ix = 0; ix <= segX; ix++) {
      const f = ix / segX; // 0 = center spine gutter, 1 = outer fore-edge
      let lx = side * f * w;
      let lz = (v - 0.5) * d;
      // Subtle uneven handled/worn page margins along fore-edge & head/tail
      if (ix === segX) {
        lx += side * (Math.sin(v * 15.7 + side * 1.3) * 0.0014 + Math.cos(v * 27.1) * 0.0006);
      }
      if (iz === 0 || iz === segZ) {
        lz += Math.sin(f * 13.3 + iz * 2.1 + side) * 0.0011;
      }
      // Authentic spine fold channel dipping low at f=0, sweeping up to ~20 mm at f~0.34, settling to ~11 mm
      const innerDip = 0.003 + 0.017 * Math.sin(Math.pow(f, 0.72) * Math.PI * 0.85);
      const settle = (1 - Math.sin(f * Math.PI * 0.5)) * 0.002 + f * 0.008;
      // Slight outer corner curl-up
      const cornerFactor = Math.pow(f, 2.2) * Math.pow(Math.abs(v - 0.5) * 2, 2.4);
      const ly = Math.max(0.003, innerDip * 0.78 + settle * 0.32 + cornerFactor * 0.0028);

      // Strong warm sepia AO in spine crease + subtle rubbed corner wear
      const creaseAO = 0.24 + 0.70 * Math.min(1, Math.pow(f, 0.55) * 1.35);
      const cornerWear = 1 - cornerFactor * 0.14;
      const gAO = creaseAO * cornerWear;

      const wx = cx + lx * cY + lz * sY;
      const wy = yBase + ly;
      const wz = cz - lx * sY + lz * cY;
      gridX[iz][ix] = wx;
      gridY[iz][ix] = wy;
      gridZ[iz][ix] = wz;

      pos.push(wx, wy, wz);
      col.push(0.95 * gAO, 0.91 * gAO, 0.83 * gAO);
      uv.push(side < 0 ? 1 - f : f, v);
    }
  }
  const st = segX + 1;
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * st + ix;
      const b = a + 1;
      const c = a + st;
      const d0 = c + 1;
      if (side > 0) idx.push(a, c, b, b, c, d0);
      else idx.push(a, b, c, b, d0, c);
    }
  }

  // Closed stacked page-block underside skirt down to leather board (yBase + 0.002)
  const addSkirt = (pts: [number, number, number][], rev: boolean) => {
    const base = pos.length / 3;
    for (const [x, y, z] of pts) {
      pos.push(x, y, z);
      col.push(0.84, 0.78, 0.66);
      uv.push(0.03, 0.03);
      pos.push(x, yBase + 0.002, z);
      col.push(0.68, 0.62, 0.51);
      uv.push(0.03, 0.03);
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = base + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d0 = a + 3;
      if (rev) idx.push(a, c, b, b, c, d0);
      else idx.push(a, b, c, b, d0, c);
    }
  };
  const outerE: [number, number, number][] = [];
  const headE: [number, number, number][] = [];
  const tailE: [number, number, number][] = [];
  for (let iz = 0; iz <= segZ; iz++) outerE.push([gridX[iz][segX], gridY[iz][segX], gridZ[iz][segX]]);
  for (let ix = 0; ix <= segX; ix++) {
    headE.push([gridX[0][ix], gridY[0][ix], gridZ[0][ix]]);
    tailE.push([gridX[segZ][ix], gridY[segZ][ix], gridZ[segZ][ix]]);
  }
  addSkirt(outerE, side < 0);
  addSkirt(headE, side < 0);
  addSkirt(tailE, side > 0);

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const non = geo.toNonIndexed();
  geo.dispose();
  return non;
}

/** Build the dynamically curling top cotton sheet + synchronized soft-feathered shadow beneath the curled corner. */
export function createCurlingSheetAndShadow(mats: LibraryMaterials) {
  const segX = 12;
  const segZ = 16;
  const sheetW = 0.25;
  const sheetD = 0.33;
  const baseX = DESK_CX - 0.14; // 0.21
  const baseY = DESK_H + 0.0063; // cleanly above shadow (0.7655) & catalogue top (0.7650)
  const baseZ = DESK_CZ + 0.08; // -0.47
  const yaw = -0.14;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  const vertCount = (segX + 1) * (segZ + 1);
  const baseU = new Float32Array(vertCount);
  const baseV = new Float32Array(vertCount);
  const positions = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  for (let iz = 0; iz <= segZ; iz++) {
    const v = iz / segZ; // 0 = far/top edge, 1 = near/bottom edge
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const idx = iz * (segX + 1) + ix;
      baseU[idx] = u;
      baseV[idx] = v;
      let lx = (u - 0.5) * sheetW;
      let lz = (v - 0.5) * sheetD;
      // Very subtle organic deckle edge variation (+-0.6 mm) on outer boundary
      if (ix === 0 || ix === segX) lx += Math.sin(v * 21.3 + ix * 1.7) * 0.0006;
      if (iz === 0 || iz === segZ) lz += Math.sin(u * 18.7 + iz * 2.3) * 0.0006;
      const wx = baseX + lx * cosY + lz * sinY;
      const wz = baseZ - lx * sinY + lz * cosY;
      positions[idx * 3] = wx;
      positions[idx * 3 + 1] = baseY;
      positions[idx * 3 + 2] = wz;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = 1 - v;
      const shade = 0.94 + 0.06 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
      colors[idx * 3] = 0.96 * shade;
      colors[idx * 3 + 1] = 0.94 * shade;
      colors[idx * 3 + 2] = 0.88 * shade;
    }
  }

  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const sheetGeo = new BufferGeometry();
  const posAttr = new BufferAttribute(positions, 3);
  sheetGeo.setAttribute('position', posAttr);
  sheetGeo.setAttribute('color', new BufferAttribute(colors, 3));
  sheetGeo.setAttribute('uv', new BufferAttribute(uvs, 2));
  sheetGeo.setIndex(indices);

  // Smooth feathered corner shadow quad at y = DESK_H + 0.0055 (+0.5 mm above catalogue, zero z-fighting!)
  const shW = 0.165;
  const shD = 0.185;
  const shLocalX = 0.065;
  const shLocalZ = -0.090;
  const shY = DESK_H + 0.0055;
  const shPos = new Float32Array(4 * 3);
  const shNrm = new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]);
  const shUv = new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]);
  const corners = [
    [shLocalX - shW * 0.5, shLocalZ - shD * 0.5],
    [shLocalX + shW * 0.5, shLocalZ - shD * 0.5],
    [shLocalX - shW * 0.5, shLocalZ + shD * 0.5],
    [shLocalX + shW * 0.5, shLocalZ + shD * 0.5],
  ];
  for (let i = 0; i < 4; i++) {
    const lx = corners[i][0];
    const lz = corners[i][1];
    shPos[i * 3] = baseX + lx * cosY + lz * sinY;
    shPos[i * 3 + 1] = shY;
    shPos[i * 3 + 2] = baseZ - lx * sinY + lz * cosY;
  }
  const shGeo = new BufferGeometry();
  shGeo.setAttribute('position', new BufferAttribute(shPos, 3));
  shGeo.setAttribute('normal', new BufferAttribute(shNrm, 3));
  shGeo.setAttribute('uv', new BufferAttribute(shUv, 2));
  shGeo.setIndex([0, 2, 1, 1, 2, 3]);

  const update = (seconds: number): void => {
    const t = Number.isFinite(seconds) ? seconds : 0;
    const draft = Math.sin(t * 1.45) * 0.0044 + Math.sin(t * 2.75 + 1.1) * 0.0018;
    for (let i = 0; i < vertCount; i++) {
      const u = baseU[i];
      const v = baseV[i];
      const diag = Math.max(0, u * 0.82 + (1 - v) * 0.82 - 0.84);
      const curl = diag * diag * 0.056 + diag * Math.max(0, u - 0.52) * (0.015 + draft);
      const gentle = Math.sin(u * 2.6 + t * 0.7) * 0.0005 * (1 - v);
      positions[i * 3 + 1] = baseY + Math.max(0, curl + gentle);
    }
    posAttr.needsUpdate = true;
    sheetGeo.computeVertexNormals();
    mats.curlShadowMat.opacity = 0.34 + Math.max(0, draft * 16.0);
  };

  update(0);

  const sheetMesh = new Mesh(sheetGeo, mats.topSheetMat);
  sheetMesh.name = 'lib_desk_curling_sheet';
  sheetMesh.userData.evidence = 'invented';
  sheetMesh.userData.basis = 'Invented laid-cotton top sheet w/ subtle crease, pale illegible strokes & animated draft curl';

  const shadowMesh = new Mesh(shGeo, mats.curlShadowMat);
  shadowMesh.name = 'lib_sheet_curl_shadow';
  shadowMesh.userData.evidence = 'invented';
  shadowMesh.userData.basis = 'Invented feathered translucent contact shadow beneath the curling top-right sheet corner';

  return { sheetMesh, sheetGeo, shadowMesh, shGeo, update };
}

/** Add a 3D brass bail drawer handle (escutcheon plate + curved hanging pull loop). */
function addBailHandle(brassParts: BufferGeometry[], x: number, y: number, zFront: number, w = 0.095): void {
  brassParts.push(makeBox(w, 0.028, 0.006, x, y, zFront, COL_BRASS_DARK));
  brassParts.push(makeBox(w * 0.72, 0.008, 0.010, x, y - 0.012, zFront + 0.012, COL_BRASS));
  brassParts.push(makeBox(0.008, 0.016, 0.010, x - w * 0.36, y - 0.004, zFront + 0.010, COL_BRASS));
  brassParts.push(makeBox(0.008, 0.016, 0.010, x + w * 0.36, y - 0.004, zFront + 0.010, COL_BRASS));
}

export function buildLibraryProps(parts: RoomParts, quality: Quality): PropsBuild {
  const high = quality === 'high';
  const rng = createRng(1873);
  const deskParts: BufferGeometry[] = [];
  const bookParts: BufferGeometry[] = [];
  const paperParts: BufferGeometry[] = [];
  const catalogParts: BufferGeometry[] = [];
  const blotterParts: BufferGeometry[] = [];
  const quillParts: BufferGeometry[] = [];
  const inkParts: BufferGeometry[] = [];
  const lampShadeParts: BufferGeometry[] = [];
  const flameParts: BufferGeometry[] = [];
  const glassParts: BufferGeometry[] = [];

  const { walnutParts, brassParts, aoParts, windowGlassParts } = parts;
  const spineSegs = high ? 5 : 3;

  // ── 1. WEST 3-BAY WALNUT BOOKCASE (x in [-3.10, -2.60], z in [-2.22, +2.22]) ──
  const wBackX = -ROOM_HALF_W;
  const wDepth = 0.48;
  const wFrontX = wBackX + wDepth; // -2.62
  const wLen = 4.44;
  const wH = 3.18;

  walnutParts.push(makeBox(0.04, wH, wLen, wBackX + 0.02, wH * 0.5, 0, COL_WALNUT_DARK));
  walnutParts.push(makeBox(wDepth + 0.04, 0.08, wLen + 0.04, wBackX + (wDepth + 0.04) * 0.5, 0.04, 0, COL_WALNUT_DARK));
  walnutParts.push(makeBox(wDepth + 0.06, 0.05, wLen + 0.06, wBackX + (wDepth + 0.06) * 0.5, 0.80, 0, COL_WALNUT));
  walnutParts.push(makeBox(wDepth + 0.08, 0.11, wLen + 0.10, wBackX + (wDepth + 0.08) * 0.5, wH - 0.055, 0, COL_WALNUT_DARK));
  walnutParts.push(makeBox(wDepth + 0.14, 0.06, wLen + 0.16, wBackX + (wDepth + 0.14) * 0.5, wH + 0.025, 0, COL_WALNUT));

  const bayEdges = [-2.20, -0.74, 0.74, 2.20];
  for (const bz of bayEdges) {
    walnutParts.push(makeBox(wDepth, wH - 0.12, 0.065, wBackX + wDepth * 0.5, wH * 0.5, bz, COL_WALNUT));
    walnutParts.push(makeBox(0.04, wH - 0.18, 0.095, wFrontX + 0.015, wH * 0.5, bz, COL_WALNUT_PANEL));
  }
  for (let b = 0; b < 3; b++) {
    const z0 = bayEdges[b] + 0.035;
    const z1 = bayEdges[b + 1] - 0.035;
    const dw = (z1 - z0) * 0.5 - 0.006;
    for (let s = 0; s < 2; s++) {
      const cz = z0 + dw * 0.5 + s * (dw + 0.012);
      const ajar = b === 1 && s === 1;
      if (ajar) {
        walnutParts.push(makeBox(0.028, 0.68, dw, wFrontX + 0.038, 0.425, cz - 0.004, COL_WALNUT_PANEL, 0, 0.10, 0));
        brassParts.push(makeSphere(0.012, 6, 5, wFrontX + 0.062, 0.56, cz - dw * 0.36, COL_BRASS));
      } else {
        walnutParts.push(makeBox(0.028, 0.68, dw, wFrontX - 0.010, 0.425, cz, COL_WALNUT_PANEL));
        brassParts.push(makeSphere(0.012, 6, 5, wFrontX + 0.014, 0.56, cz + (s === 0 ? dw * 0.36 : -dw * 0.36), COL_BRASS));
      }
    }
  }

  const shelfYs = [0.83, 1.44, 1.92, 2.40, 2.86];
  for (let si = 0; si < shelfYs.length; si++) {
    const sy = shelfYs[si];
    if (si > 0) {
      walnutParts.push(makeBox(wDepth - 0.02, 0.032, wLen - 0.04, wBackX + wDepth * 0.5, sy - 0.016, 0, COL_WALNUT_DARK));
      blotterParts.push(makeBox(0.010, 0.022, wLen - 0.08, wFrontX - 0.005, sy - 0.018, 0, COL_WALNUT_DARK));
    }
    const maxH = si === shelfYs.length - 1 ? 0.24 : shelfYs[si + 1] - sy - 0.06;
    const isHeroShelf = si <= 2;

    for (let b = 0; b < 3; b++) {
      const zStart = bayEdges[b] + 0.05;
      const zEnd = bayEdges[b + 1] - 0.05;

      // ── HERO EYE-LEVEL SALVAGE GAP (middle bay, si===1, b===1, y=1.44) ──
      // Physically supported leaning folio against upright neighbour + flat-laid stack on south side!
      if (si === 1 && b === 1) {
        const northBooks: [number, number, number, number][] = [
          [0.050, 0.38, BOOK_PALETTE[3], 2],
          [0.042, 0.34, BOOK_PALETTE[6], 1],
          [0.054, 0.40, BOOK_PALETTE[0], 3],
          [0.046, 0.36, BOOK_PALETTE[5], 2],
        ];
        let nz = -0.695;
        for (const [th, bh, col, gl] of northBooks) {
          addHeroFolio(bookParts, paperParts, brassParts, wFrontX - 0.042, 1, sy, nz + th * 0.5, th, bh, 0.29, col, 0, spineSegs, gl);
          nz += th + 0.004;
        }
        // nz ≈ -0.487 (last upright north folio ends at z = -0.491).
        // Lean next folio BACK (-0.115 rad) so its upper edge rests cleanly AGAINST z = -0.490 (zero gap, zero overlap!)
        const leanH = 0.36;
        const leanT = 0.044;
        const leanAng = -0.115; // negative rotateX tilts top edge toward -Z (against north upright folio!)
        const leanContactZ = -0.489;
        // Upper (-Z) corner of box rotated by leanAng around X sits at zCenter + (leanH/2)*sin(leanAng) - (leanT/2)*cos(leanAng)
        const leanCenterZ = leanContactZ - (leanH * 0.5) * Math.sin(leanAng) + leanT * 0.5 * Math.cos(leanAng) + 0.001;
        addHeroFolio(bookParts, paperParts, brassParts, wFrontX - 0.045, 1, sy, leanCenterZ, leanT, leanH, 0.285, BOOK_PALETTE[1], leanAng, spineSegs, 2);

        // ── DELIBERATE EMPTY SALVAGE GAP: clear across z in [-0.39, -0.05] ──

        // South side: large calfskin folio laid FLAT (плашмя) on shelf + smaller olive volume on top!
        addFlatFolio(bookParts, paperParts, brassParts, wFrontX - 0.195, sy, 0.145, 0.30, 0.056, 0.32, BOOK_PALETTE[4], 0.02);
        addFlatFolio(bookParts, paperParts, brassParts, wFrontX - 0.205, sy + 0.056, 0.155, 0.26, 0.044, 0.27, BOOK_PALETTE[2], -0.09);

        // Upright hero folios filling remainder to south divider (z = 0.32 .. 0.69)
        let sz = 0.325;
        const southCols = [BOOK_PALETTE[0], BOOK_PALETTE[3], BOOK_PALETTE[5], BOOK_PALETTE[1], BOOK_PALETTE[7], BOOK_PALETTE[6]];
        let si2 = 0;
        while (sz + 0.055 < zEnd) {
          const th = 0.042 + rng() * 0.022;
          if (sz + th > zEnd) break;
          const bh = 0.30 + rng() * 0.10;
          addHeroFolio(bookParts, paperParts, brassParts, wFrontX - 0.036 - rng() * 0.022, 1, sy, sz + th * 0.5, th, bh, 0.27 + rng() * 0.04, southCols[si2 % southCols.length], 0, spineSegs, si2 % 4);
          sz += th + 0.004;
          si2++;
        }
        continue;
      }

      if (si === 2 && b === 0) {
        addTiedParcel(paperParts, blotterParts, wBackX + 0.26, sy, -1.78, 0.32, 0.11, 0.42, 0.04);
        addTiedParcel(paperParts, blotterParts, wBackX + 0.25, sy + 0.11, -1.76, 0.30, 0.09, 0.39, -0.06);
        let zc = -1.48;
        while (zc + 0.06 < zEnd) {
          const th = 0.042 + rng() * 0.026;
          if (zc + th > zEnd) break;
          const bh = Math.min(maxH, 0.28 + rng() * 0.11);
          addHeroFolio(bookParts, paperParts, brassParts, wFrontX - 0.035 - rng() * 0.025, 1, sy, zc + th * 0.5, th, bh, 0.26 + rng() * 0.04, BOOK_PALETTE[Math.floor(rng() * BOOK_PALETTE.length)], 0, spineSegs, Math.floor(rng() * 4));
          zc += th + 0.004;
        }
        continue;
      }

      if (si === 0 && b === 2) {
        addTiedParcel(paperParts, blotterParts, wBackX + 0.28, sy, 1.25, 0.34, 0.13, 0.46, 0.08);
        addTiedParcel(paperParts, blotterParts, wBackX + 0.26, sy + 0.13, 1.28, 0.31, 0.11, 0.42, -0.05);
        addTiedParcel(paperParts, blotterParts, wBackX + 0.27, sy, 1.82, 0.33, 0.14, 0.44, -0.03);
        continue;
      }

      let zc = zStart;
      while (zc + 0.055 < zEnd) {
        const th = 0.040 + rng() * 0.030;
        if (zc + th > zEnd) break;
        const bh = Math.min(maxH, 0.26 + rng() * 0.14);
        const bd = 0.24 + rng() * 0.06;
        const col = BOOK_PALETTE[Math.floor(rng() * BOOK_PALETTE.length)];
        if (isHeroShelf && high) {
          addHeroFolio(bookParts, paperParts, brassParts, wFrontX - 0.030 - rng() * 0.030, 1, sy, zc + th * 0.5, th, bh, bd, col, 0, 4, Math.floor(rng() * 4));
        } else {
          addStandingFolio(bookParts, paperParts, brassParts, wFrontX - 0.025 - rng() * 0.035, 1, sy, zc + th * 0.5, th, bh, bd, col, 0, high);
        }
        zc += th + 0.004;
      }
    }
  }
  addAOPad(aoParts, wBackX + wDepth * 0.5 + 0.08, 0.003, 0, 0.72, 4.70);

  // ── 2. EAST TALL BOOKCASE (x in [2.62, 3.10], z in [-2.00, +0.48]) ──
  const eBackX = ROOM_HALF_W;
  const eDepth = 0.46;
  const eFrontX = eBackX - eDepth;
  const eZ0 = -1.98;
  const eZ1 = 0.46;
  const eLen = eZ1 - eZ0;
  const eMidZ = (eZ0 + eZ1) * 0.5;
  walnutParts.push(makeBox(0.04, wH, eLen, eBackX - 0.02, wH * 0.5, eMidZ, COL_WALNUT_DARK));
  walnutParts.push(makeBox(eDepth + 0.04, 0.08, eLen + 0.04, eBackX - (eDepth + 0.04) * 0.5, 0.04, eMidZ, COL_WALNUT_DARK));
  walnutParts.push(makeBox(eDepth + 0.10, 0.11, eLen + 0.12, eBackX - (eDepth + 0.10) * 0.5, wH - 0.055, eMidZ, COL_WALNUT_DARK));
  for (const ez of [eZ0, eMidZ, eZ1]) {
    walnutParts.push(makeBox(eDepth, wH - 0.12, 0.06, eBackX - eDepth * 0.5, wH * 0.5, ez, COL_WALNUT));
  }
  for (const sy of [0.83, 1.44, 1.96, 2.46, 2.86]) {
    walnutParts.push(makeBox(eDepth - 0.02, 0.032, eLen - 0.04, eBackX - eDepth * 0.5, sy - 0.016, eMidZ, COL_WALNUT_DARK));
    if (sy === 0.83) {
      addTiedParcel(paperParts, blotterParts, eBackX - 0.24, sy, -1.42, 0.30, 0.12, 0.42, 0.06);
      addTiedParcel(paperParts, blotterParts, eBackX - 0.24, sy + 0.12, -1.40, 0.28, 0.10, 0.38, -0.05);
    }
    let zc = sy === 0.83 ? -1.06 : eZ0 + 0.05;
    while (zc + 0.06 < eZ1 - 0.05) {
      if (Math.abs(zc - eMidZ) < 0.045) { zc += 0.06; continue; }
      const th = 0.046 + rng() * 0.032;
      if (zc + th > eZ1 - 0.05) break;
      const bh = Math.min(0.42, 0.28 + rng() * 0.13);
      const col = BOOK_PALETTE[Math.floor(rng() * BOOK_PALETTE.length)];
      if (sy === 1.44 && high) {
        addHeroFolio(bookParts, paperParts, brassParts, eFrontX + 0.030 + rng() * 0.025, -1, sy, zc + th * 0.5, th, bh, 0.27 + rng() * 0.04, col, 0, 4, Math.floor(rng() * 4));
      } else {
        addStandingFolio(bookParts, paperParts, brassParts, eFrontX + 0.025 + rng() * 0.03, -1, sy, zc + th * 0.5, th, bh, 0.26 + rng() * 0.05, col, 0, high);
      }
      zc += th + 0.005;
    }
  }
  addAOPad(aoParts, eBackX - eDepth * 0.5 - 0.08, 0.003, eMidZ, 0.70, eLen + 0.24);

  // ── 3. NORTH-RIGHT GLAZED ARCHIVAL CABINET (varied parcels & stacked bound ledgers) ──
  const cabX0 = 0.98;
  const cabX1 = 3.02;
  const cabMidX = (cabX0 + cabX1) * 0.5;
  const cabW = cabX1 - cabX0;
  const cabD = 0.44;
  const cabH = 2.72;
  walnutParts.push(makeBox(cabW, cabH, 0.04, cabMidX, cabH * 0.5, -ROOM_HALF_D + 0.02, COL_WALNUT_DARK));
  walnutParts.push(makeBox(cabW + 0.08, 0.10, cabD + 0.08, cabMidX, cabH - 0.05, -ROOM_HALF_D + cabD * 0.5, COL_WALNUT_DARK));
  walnutParts.push(makeBox(cabW, 0.78, cabD, cabMidX, 0.39, -ROOM_HALF_D + cabD * 0.5, COL_WALNUT));
  for (const cx of [cabX0 + 0.03, cabMidX, cabX1 - 0.03]) {
    walnutParts.push(makeBox(0.06, cabH - 0.12, cabD, cx, cabH * 0.5, -ROOM_HALF_D + cabD * 0.5, COL_WALNUT_PANEL));
  }
  for (const sy of [1.22, 1.72, 2.20]) {
    walnutParts.push(makeBox(cabW - 0.08, 0.03, cabD - 0.06, cabMidX, sy, -ROOM_HALF_D + cabD * 0.5, COL_WALNUT_DARK));
    if (sy === 1.22) {
      addTiedParcel(paperParts, blotterParts, cabX0 + 0.42, sy + 0.015, -ROOM_HALF_D + 0.24, 0.38, 0.11, 0.28, 0.05);
      addTiedParcel(paperParts, blotterParts, cabX0 + 0.44, sy + 0.125, -ROOM_HALF_D + 0.23, 0.33, 0.09, 0.26, -0.07);
      bookParts.push(makeBox(0.36, 0.075, 0.28, cabX1 - 0.46, sy + 0.052, -ROOM_HALF_D + 0.23, BOOK_PALETTE[0], 0, 0.08, 0));
      bookParts.push(makeBox(0.32, 0.065, 0.26, cabX1 - 0.44, sy + 0.122, -ROOM_HALF_D + 0.22, BOOK_PALETTE[2], 0, -0.10, 0));
      bookParts.push(makeBox(0.28, 0.058, 0.24, cabX1 - 0.45, sy + 0.184, -ROOM_HALF_D + 0.24, BOOK_PALETTE[5], 0, 0.04, 0));
    } else if (sy === 1.72) {
      bookParts.push(makeBox(0.34, 0.072, 0.26, cabX0 + 0.36, sy + 0.051, -ROOM_HALF_D + 0.23, BOOK_PALETTE[3], 0, -0.06, 0));
      addTiedParcel(paperParts, blotterParts, cabX0 + 0.72, sy + 0.015, -ROOM_HALF_D + 0.24, 0.26, 0.14, 0.26, 0.03);
      addTiedParcel(paperParts, blotterParts, cabX1 - 0.48, sy + 0.015, -ROOM_HALF_D + 0.24, 0.44, 0.10, 0.27, -0.04);
      addTiedParcel(paperParts, blotterParts, cabX1 - 0.46, sy + 0.115, -ROOM_HALF_D + 0.23, 0.36, 0.085, 0.24, 0.09);
    } else {
      addTiedParcel(paperParts, blotterParts, cabX0 + 0.48, sy + 0.015, -ROOM_HALF_D + 0.24, 0.46, 0.13, 0.28, -0.03);
      bookParts.push(makeBox(0.38, 0.078, 0.26, cabX1 - 0.46, sy + 0.054, -ROOM_HALF_D + 0.24, BOOK_PALETTE[1], 0, 0.05, 0));
      addTiedParcel(paperParts, blotterParts, cabX1 - 0.44, sy + 0.093, -ROOM_HALF_D + 0.23, 0.30, 0.10, 0.24, -0.08);
    }
  }
  for (const mx of [cabX0 + 0.52, cabX1 - 0.52]) {
    walnutParts.push(makeBox(0.025, 1.80, 0.025, mx, 1.72, -ROOM_HALF_D + cabD - 0.018, COL_WALNUT_DARK));
  }
  windowGlassParts.push(makeBox(cabW - 0.14, 1.78, 0.008, cabMidX, 1.72, -ROOM_HALF_D + cabD - 0.014, 0xffffff));
  addAOPad(aoParts, cabMidX, 0.003, -ROOM_HALF_D + 0.28, cabW + 0.20, 0.72);

  // ── 4. SOUTH-EAST CHEST, STEP-STOOL & LEANING PORTFOLIO ──
  walnutParts.push(makeBox(1.12, 0.60, 0.50, 1.66, 0.30, 2.34, COL_WALNUT));
  walnutParts.push(makeBox(1.16, 0.045, 0.54, 1.66, 0.60, 2.34, COL_WALNUT_DARK));
  brassParts.push(makeBox(0.08, 0.045, 0.012, 1.66, 0.44, 2.085, COL_BRASS_DARK));
  addTiedParcel(paperParts, blotterParts, 1.48, 0.622, 2.34, 0.42, 0.13, 0.32, 0.12);
  addAOPad(aoParts, 1.66, 0.003, 2.30, 1.32, 0.74);

  walnutParts.push(makeBox(0.36, 0.032, 0.42, -2.36, 0.54, 1.73, COL_WALNUT_PANEL));
  walnutParts.push(makeBox(0.24, 0.028, 0.38, -2.22, 0.27, 1.73, COL_WALNUT_PANEL));
  for (const sx of [-2.49, -2.23]) {
    for (const sz of [1.56, 1.90]) {
      walnutParts.push(makeBox(0.038, 0.54, 0.038, sx, 0.27, sz, COL_WALNUT_DARK));
    }
  }
  addAOPad(aoParts, -2.36, 0.003, 1.73, 0.56, 0.60);

  bookParts.push(makeBox(0.048, 0.68, 0.52, -2.80, 0.34, -2.42, BOOK_PALETTE[1], 0, 0.42, 0.18));
  addAOPad(aoParts, -2.80, 0.003, -2.40, 0.46, 0.46);

  // ── 5. GRAND WORK DESK (`bureau ministre`) w/ 3D BAIL HANDLES & TURNED CHAIR ──
  const topT = 0.042;
  deskParts.push(makeBox(DESK_W, topT, DESK_D, DESK_CX, DESK_H - topT * 0.5, DESK_CZ, COL_DESK_TOP));
  deskParts.push(makeBox(DESK_W + 0.040, 0.022, DESK_D + 0.040, DESK_CX, DESK_H - topT - 0.005, DESK_CZ, COL_DESK_TRIM));
  // Inset worn olive-green baize leather blotter (top y = 0.763)
  blotterParts.push(makeBox(1.22, 0.003, 0.62, DESK_CX, DESK_H + 0.0015, DESK_CZ, COL_BAIZE));

  for (const s of [-1, 1]) {
    const px = DESK_CX + s * 0.56;
    deskParts.push(makeBox(0.42, DESK_H - topT, DESK_D - 0.08, px, (DESK_H - topT) * 0.5, DESK_CZ, COL_WALNUT));
    deskParts.push(makeBox(0.45, 0.055, DESK_D - 0.05, px, 0.0275, DESK_CZ, COL_WALNUT_DARK));
    for (let d = 0; d < 3; d++) {
      const dy = 0.18 + d * 0.20;
      const zF = DESK_CZ + DESK_D * 0.5 - 0.032;
      deskParts.push(makeBox(0.36, 0.165, 0.018, px, dy, zF - 0.006, COL_WALNUT_PANEL));
      addBailHandle(brassParts, px, dy, zF + 0.006, 0.095);
    }
  }
  deskParts.push(makeBox(0.70, 0.11, DESK_D - 0.10, DESK_CX, DESK_H - topT - 0.055, DESK_CZ, COL_WALNUT));
  deskParts.push(makeBox(0.70, 0.52, 0.04, DESK_CX, 0.34, DESK_CZ - DESK_D * 0.5 + 0.08, COL_WALNUT_DARK));
  addBailHandle(brassParts, DESK_CX, DESK_H - topT - 0.055, DESK_CZ + DESK_D * 0.5 - 0.040, 0.105);
  addAOPad(aoParts, DESK_CX, 0.008, DESK_CZ, DESK_W + 0.26, DESK_D + 0.26);

  // Turned walnut desk chair (separated clearly right/back, angled toward sheets!)
  const chCos = Math.cos(CHAIR_YAW);
  const chSin = Math.sin(CHAIR_YAW);
  const chPt = (lx: number, ly: number, lz: number): [number, number, number] => [
    CHAIR_X + lx * chCos + lz * chSin,
    ly,
    CHAIR_Z - lx * chSin + lz * chCos,
  ];
  deskParts.push(makeBox(0.46, 0.042, 0.44, ...chPt(0, 0.45, 0), COL_WALNUT, 0, CHAIR_YAW, 0));
  blotterParts.push(makeBox(0.41, 0.030, 0.39, ...chPt(0, 0.482, 0), COL_BAIZE, 0, CHAIR_YAW, 0));
  for (const lx of [-0.19, 0.19]) {
    for (const lz of [-0.18, 0.18]) {
      deskParts.push(makeLathe(CHAIR_LEG_PROFILE, high ? 10 : 6, ...chPt(lx, 0, lz), COL_WALNUT_DARK));
    }
    // Tall backrest uprights w/ rounded crest finials
    deskParts.push(makeCyl(0.017, 0.020, 0.50, 7, ...chPt(lx, 0.70, 0.19), COL_WALNUT_DARK));
    deskParts.push(makeSphere(0.022, 6, 5, ...chPt(lx, 0.96, 0.19), COL_WALNUT_PANEL));
  }
  // Turned horizontal stretchers tying the legs together
  deskParts.push(makeBox(0.38, 0.020, 0.020, ...chPt(0, 0.15, -0.18), COL_WALNUT_DARK, 0, CHAIR_YAW, 0));
  deskParts.push(makeBox(0.38, 0.020, 0.020, ...chPt(0, 0.15, 0.18), COL_WALNUT_DARK, 0, CHAIR_YAW, 0));
  deskParts.push(makeBox(0.020, 0.020, 0.36, ...chPt(-0.19, 0.15, 0), COL_WALNUT_DARK, 0, CHAIR_YAW, 0));
  deskParts.push(makeBox(0.020, 0.020, 0.36, ...chPt(0.19, 0.15, 0), COL_WALNUT_DARK, 0, CHAIR_YAW, 0));
  // Contoured upper crest rail & mid-splat catching grazing window light!
  deskParts.push(makeBox(0.42, 0.095, 0.030, ...chPt(0, 0.90, 0.19), COL_WALNUT_PANEL, 0, CHAIR_YAW, 0));
  deskParts.push(makeBox(0.38, 0.048, 0.022, ...chPt(0, 0.68, 0.19), COL_WALNUT, 0, CHAIR_YAW, 0));
  addAOPad(aoParts, CHAIR_X, 0.008, CHAIR_Z, 0.68, 0.68, CHAIR_YAW);

  // ── 6. INTIMATE DESK PROPS (macro-verified grounding & zero intersection) ──
  const lSegs = high ? 22 : 12;

  // (a) Period brass & deep emerald oil/moderator lamp w/ tall chimney & visible burner gallery
  brassParts.push(lampRelief(quality));
  // Visible brass burner gallery ring & wick-raiser thumbwheel right below shade rim
  brassParts.push(makeCyl(0.040, 0.032, 0.022, lSegs, LAMP_X, LAMP_BASE_Y + 0.304, LAMP_Z, COL_BRASS_DARK));
  brassParts.push(makeCyl(0.009, 0.009, 0.048, 8, LAMP_X + 0.038, LAMP_BASE_Y + 0.302, LAMP_Z + 0.022, COL_BRASS, 0, 0, Math.PI * 0.5));
  brassParts.push(makeCyl(0.011, 0.011, 0.005, 8, LAMP_X + 0.062, LAMP_BASE_Y + 0.302, LAMP_Z + 0.022, COL_BRASS_DARK, 0, 0, Math.PI * 0.5));
  // Tall clear glass chimney extending visibly 11 cm above the emerald shade collar!
  glassParts.push(makeLathe(LAMP_CHIMNEY_PROFILE, high ? 16 : 10, LAMP_X, LAMP_BASE_Y + 0.304, LAMP_Z, 0xffffff));
  flameParts.push(makeSphere(0.012, 8, 6, LAMP_X, LAMP_BASE_Y + 0.344, LAMP_Z, 0xfff0c0, 0.72, 1.85, 0.72));
  lampShadeParts.push(makeLathe(LAMP_SHADE_PROFILE, lSegs, LAMP_X, LAMP_BASE_Y + 0.306, LAMP_Z, COL_SHADE_GREEN));
  addAOPad(aoParts, LAMP_X, DESK_H + 0.0038, LAMP_Z, 0.26, 0.26);

  // (b) Working ruled catalogue sheet underneath + dynamic curling cotton top sheet + curl shadow
  paperParts.push(makeBox(0.255, 0.0010, 0.335, DESK_CX - 0.145, DESK_H + 0.0036, DESK_CZ + 0.095, COL_PAPER_AGED, 0, -0.22, 0));
  // Exposed ruled catalogue sheet w/ worn uneven margins beneath the curling corner (top y = DESK_H + 0.0050)
  catalogParts.push(makeWornSheet(DESK_CX - 0.095, DESK_H + 0.0050, DESK_CZ + 0.052, 0.252, 0.332, -0.04, 0.0008));

  // (c) Capped concave boat-shaped brass pen tray & two-point supported sculpted goose-quill pen
  brassParts.push(makeConcavePenTray(TRAY_X, TRAY_BASE_Y, TRAY_Z, TRAY_LENGTH, TRAY_WIDTH, TRAY_YAW));
  quillParts.push(...buildGooseQuill(TRAY_X, TRAY_BASE_Y, TRAY_Z, TRAY_YAW, high));
  addAOPad(aoParts, TRAY_X, DESK_H + 0.0032, TRAY_Z, 0.105, 0.275, TRAY_YAW);

  // (d) Stepped inkwell (`encrier`) w/ glossy dark ink meniscus & subtle ink-use stain ring
  const iX = 0.50;
  const iZ = -0.74;
  brassParts.push(makeBox(0.092, 0.008, 0.092, iX, DESK_H + 0.007, iZ, COL_BRASS_DARK));
  brassParts.push(makeBox(0.074, 0.006, 0.074, iX, DESK_H + 0.014, iZ, COL_BRASS));
  glassParts.push(makeBox(0.054, 0.046, 0.054, iX, DESK_H + 0.040, iZ, 0xffffff));
  inkParts.push(makeBox(0.046, 0.025, 0.046, iX, DESK_H + 0.030, iZ, 0x0d0e17));
  brassParts.push(makeCyl(0.017, 0.022, 0.014, 12, iX, DESK_H + 0.069, iZ, COL_BRASS));
  brassParts.push(makeCyl(0.016, 0.016, 0.007, 12, iX, DESK_H + 0.085, iZ - 0.024, COL_BRASS, -1.15, 0, 0));
  // Faint dark ink-use ring on brass plinth edge
  bookParts.push(makeCyl(0.022, 0.022, 0.002, 12, iX - 0.006, DESK_H + 0.0175, iZ + 0.008, COL_QUILL_TIP));
  addAOPad(aoParts, iX, DESK_H + 0.0038, iZ, 0.14, 0.14);

  // (e) Perforated brass pounce pot (`песочница`)
  const pX = 0.64;
  const pZ = -0.72;
  brassParts.push(makeLathe(POUNCE_PROFILE, high ? 14 : 8, pX, DESK_H + 0.003, pZ, COL_BRASS));
  addAOPad(aoParts, pX, DESK_H + 0.0038, pZ, 0.09, 0.09);

  // (f) Open dovetailed wooden card-file box (`картотека`) w/ rim-hinged lid
  const cfX = 0.88;
  const cfZ = -0.70;
  deskParts.push(makeBox(0.18, 0.014, 0.24, cfX, DESK_H + 0.010, cfZ, COL_WALNUT_DARK));
  deskParts.push(makeBox(0.014, 0.096, 0.24, cfX - 0.083, DESK_H + 0.055, cfZ, COL_WALNUT));
  deskParts.push(makeBox(0.014, 0.096, 0.24, cfX + 0.083, DESK_H + 0.055, cfZ, COL_WALNUT));
  deskParts.push(makeBox(0.18, 0.096, 0.014, cfX, DESK_H + 0.055, cfZ + 0.113, COL_WALNUT));
  deskParts.push(makeBox(0.18, 0.096, 0.014, cfX, DESK_H + 0.055, cfZ - 0.113, COL_WALNUT_DARK));
  const lidAng = 1.24;
  const lidLen = 0.240;
  deskParts.push(makeBox(0.182, 0.016, lidLen, cfX, DESK_H + 0.103 + Math.sin(lidAng) * lidLen * 0.5, cfZ - 0.118 - Math.cos(lidAng) * lidLen * 0.5, COL_WALNUT_DARK, lidAng, 0, 0));
  brassParts.push(makeBox(0.044, 0.018, 0.008, cfX, DESK_H + 0.068, cfZ + 0.123, COL_BRASS_DARK));
  brassParts.push(makeBox(0.026, 0.008, 0.012, cfX - 0.055, DESK_H + 0.103, cfZ - 0.118, COL_BRASS_DARK));
  brassParts.push(makeBox(0.026, 0.008, 0.012, cfX + 0.055, DESK_H + 0.103, cfZ - 0.118, COL_BRASS_DARK));
  for (let c = 0; c < 7; c++) {
    const cz = cfZ - 0.078 + c * 0.026;
    paperParts.push(makeBox(0.144, 0.092, 0.008, cfX, DESK_H + 0.062, cz, c % 2 === 0 ? COL_PAPER : COL_PAPER_AGED, -0.09, 0, 0));
    if (c === 2 || c === 5) {
      deskParts.push(makeBox(0.050, 0.022, 0.008, cfX + (c === 2 ? -0.040 : 0.038), DESK_H + 0.116, cz - 0.004, COL_WALNUT_PANEL, -0.09, 0, 0));
    }
  }
  addAOPad(aoParts, cfX, DESK_H + 0.0038, cfZ, 0.25, 0.31);

  // (g) Curved open archival ledger w/ deep spine fold crease, worn edges & page-block skirt
  const oX = -0.22;
  const oZ = -0.34;
  bookParts.push(makeBox(0.39, 0.012, 0.285, oX, DESK_H + 0.009, oZ, BOOK_PALETTE[0], 0, 0.18, 0));
  bookParts.push(makeBox(0.028, 0.014, 0.285, oX, DESK_H + 0.008, oZ, COL_WALNUT_DARK, 0, 0.18, 0));
  catalogParts.push(makeCurvedLedgerPage(oX, DESK_H + 0.010, oZ, -1, 0.180, 0.262, 0.18, high));
  catalogParts.push(makeCurvedLedgerPage(oX, DESK_H + 0.010, oZ, 1, 0.180, 0.262, 0.18, high));
  addAOPad(aoParts, oX, DESK_H + 0.0038, oZ, 0.44, 0.34, 0.18);

  // (h) Distinct right-wing items: buff envelope/folder w/ flap, pocket ledger & uneven tied stack!
  // Buff archival folder/envelope
  paperParts.push(makeBox(0.24, 0.006, 0.30, 0.85, DESK_H + 0.006, -0.30, COL_FOLDER_BUFF, 0, -0.10, 0));
  paperParts.push(makeBox(0.18, 0.003, 0.11, 0.85, DESK_H + 0.0105, -0.40, COL_FOLDER_BUFF, 0.02, -0.10, 0));
  brassParts.push(makeCyl(0.009, 0.009, 0.004, 8, 0.85, DESK_H + 0.013, -0.35, COL_BRASS_DARK));
  // Uneven ribbon-tied paper stack showing stepped layer thicknesses
  addTiedParcel(paperParts, blotterParts, 0.96, DESK_H + 0.009, -0.38, 0.21, 0.036, 0.26, -0.22);
  addTiedParcel(paperParts, blotterParts, 0.955, DESK_H + 0.045, -0.375, 0.19, 0.028, 0.24, -0.14);
  // Small dark leather pocket ledger angled beside card file
  bookParts.push(makeBox(0.13, 0.022, 0.19, 0.68, DESK_H + 0.014, -0.42, BOOK_PALETTE[3], 0, 0.42, 0));
  paperParts.push(makeBox(0.118, 0.015, 0.178, 0.68, DESK_H + 0.014, -0.42, COL_PAGE_EDGE, 0, 0.42, 0));
  addAOPad(aoParts, 0.92, DESK_H + 0.0038, -0.35, 0.34, 0.38, -0.18);

  return {
    deskParts,
    bookParts,
    paperParts,
    catalogParts,
    blotterParts,
    quillParts,
    inkParts,
    lampShadeParts,
    flameParts,
    glassParts,
  };
}
