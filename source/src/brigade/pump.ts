/** 1873 Parisian hand-operated street fire pump (`pompe à bras`), wheeled wooden carriage,
 *  reddish varnished cistern, twin brass cylinders, copper air dome, zero-detachment piston
 *  linkages, articulated long rocker beam with T-handles, wet elastic linen hose ending at
 *  exact HOSE_END = [0, 0.048, -3.60], and self-contained ground contact shadows. */
import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Group,
  Mesh,
  Object3D,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type BufferGeometry as BG,
} from 'three';
import type { Quality } from '../contracts';
import {
  applyMetricBoxUVs,
  clamp01,
  makeBox,
  makeCyl,
  makeLathe,
  makeSphere,
  makeStrut,
  mergeColored,
  smoothstep,
  tagEvidence,
} from './geom';
import type { BrigadeMaterials } from './materials';

const BASIS =
  '1873 Paris street hand fire pump (pompe à bras) after L Illustration 8 Nov 1873 exterior context; mechanical layout, wheeling and fittings are invented reconstructions';

export const CYCLE_SECONDS = 6.0;
export const STROKES_PER_CYCLE = 3;

export const PUMP_PIVOT_Y = 1.18;
export const PUMP_HALF_SPAN = 0.30;
export const PUMP_ROD_LEN = 0.26;
export const PUMP_GLAND_TOP_Y = 0.80;
export const PUMP_PLUNGER_LEN = 0.26;

export const HANDLE_X = 1.18;
export const HANDLE_GRIP_Z = 0.19;
export const HANDLE_R = 0.022;

export const HOSE_END = Object.freeze([0, 0.048, -3.60] as const);

export interface PumpSideState {
  pinX: number;
  pinY: number;
  wristX: number;
  wristY: number;
  rodMidX: number;
  rodMidY: number;
  rodAngleZ: number;
  rodLength: number;
  plungerTopY: number;
  plungerBotY: number;
}

export interface PumpState {
  phase: number;
  effort: number;
  theta: number;
  strokeNorm: number; // -1..+1 (positive = right handle UP, left handle DOWN)
  left: PumpSideState;
  right: PumpSideState;
}

function solveSide(side: -1 | 1, theta: number): PumpSideState {
  const px = side * PUMP_HALF_SPAN * Math.cos(theta);
  const py = PUMP_PIVOT_Y + side * PUMP_HALF_SPAN * Math.sin(theta);
  const wx = side * PUMP_HALF_SPAN;
  const dx = px - wx;
  const dy = Math.sqrt(Math.max(1e-8, PUMP_ROD_LEN * PUMP_ROD_LEN - dx * dx));
  const wy = py - dy;
  return {
    pinX: px,
    pinY: py,
    wristX: wx,
    wristY: wy,
    rodMidX: 0.5 * (px + wx),
    rodMidY: 0.5 * (py + wy),
    rodAngleZ: Math.atan2(py - wy, px - wx) - Math.PI * 0.5,
    rodLength: Math.hypot(px - wx, py - wy),
    plungerTopY: wy,
    plungerBotY: wy - PUMP_PLUNGER_LEN,
  };
}

function solveSideInto(side: -1 | 1, theta: number, out: PumpSideState): void {
  const px = side * PUMP_HALF_SPAN * Math.cos(theta);
  const py = PUMP_PIVOT_Y + side * PUMP_HALF_SPAN * Math.sin(theta);
  const wx = side * PUMP_HALF_SPAN;
  const dx = px - wx;
  const dy = Math.sqrt(Math.max(1e-8, PUMP_ROD_LEN * PUMP_ROD_LEN - dx * dx));
  const wy = py - dy;
  out.pinX = px;
  out.pinY = py;
  out.wristX = wx;
  out.wristY = wy;
  out.rodMidX = 0.5 * (px + wx);
  out.rodMidY = 0.5 * (py + wy);
  out.rodAngleZ = Math.atan2(py - wy, px - wx) - Math.PI * 0.5;
  out.rodLength = Math.hypot(px - wx, py - wy);
  out.plungerTopY = wy;
  out.plungerBotY = wy - PUMP_PLUNGER_LEN;
}

function solvePumpStateInto(rawSeconds: number, rawEffort: number, out: PumpState): PumpState {
  const sec = Number.isFinite(rawSeconds) ? rawSeconds : 0;
  const effort = clamp01(rawEffort);
  const wrapped = ((sec % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
  const phase = wrapped / CYCLE_SECONDS;
  const u = phase * STROKES_PER_CYCLE * Math.PI * 2;
  const wave = Math.sin(u) + 0.06 * Math.sin(2 * u);
  const theta = effort * 0.26 * wave;
  out.phase = phase;
  out.effort = effort;
  out.theta = theta;
  out.strokeNorm = Math.max(-1, Math.min(1, wave / 1.06));
  solveSideInto(-1, theta, out.left);
  solveSideInto(1, theta, out.right);
  return out;
}

/** Pure closed-form 6 s seamless periodic pump kinematics. */
export function solvePumpState(rawSeconds: number, rawEffort: number): PumpState {
  const blankSide = (): PumpSideState => ({
    pinX: 0, pinY: 0, wristX: 0, wristY: 0, rodMidX: 0, rodMidY: 0,
    rodAngleZ: 0, rodLength: 0, plungerTopY: 0, plungerBotY: 0,
  });
  return solvePumpStateInto(rawSeconds, rawEffort, {
    phase: 0, effort: 0, theta: 0, strokeNorm: 0, left: blankSide(), right: blankSide(),
  });
}

const WOOD_RED = 0x873220;
const WOOD_DARK = 0x5c2216;
const WOOD_ASH = 0xa64a2d;
const WOOD_WHEEL = 0x762b1c;
const BRASS_MAIN = 0xdba548;
const BRASS_DARK = 0xb17d30;
const COPPER_DOME = 0xc97343;
const IRON_DARK = 0x32383e;
const IRON_EDGE = 0x474f57;

export interface PumpBuild {
  group: Group;
  rocker: Group;
  handles: {
    leftLeft: Object3D;
    leftRight: Object3D;
    rightLeft: Object3D;
    rightRight: Object3D;
  };
  markers: {
    clevisLeft: Object3D;
    clevisRight: Object3D;
    wristLeft: Object3D;
    wristRight: Object3D;
  };
  hoseMesh: Mesh;
  waterMesh: Mesh;
  geometries: BG[];
  apply(seconds: number, effort: number): PumpState;
}

const HOSE_TUBULAR_SEGS = 42;
const HOSE_RADIAL_SEGS = 10;
const HOSE_BASE_R = 0.041;
const HOSE_COLLAR_R = 0.052;
const HOSE_COLLAR_ZS = [-1.74, -2.68] as const;

interface HoseCollarAnchor {
  u: number;
  point: Vector3;
  tangent: Vector3;
}

interface HoseFrame {
  pts: Vector3[];
  tangents: Vector3[];
  normals: Vector3[];
  binormals: Vector3[];
  clampUs: number[];
  collars: HoseCollarAnchor[];
  geo: BufferGeometry;
}

/** Find curve parameter u where z(u) crosses targetZ (monotonic decreasing curve in Z). */
function findCurveParamAtZ(curve: CatmullRomCurve3, targetZ: number): number {
  let lo = 0;
  let hi = 1;
  const p = new Vector3();
  for (let i = 0; i < 24; i++) {
    const mid = 0.5 * (lo + hi);
    curve.getPoint(mid, p);
    if (p.z > targetZ) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

function buildElasticHose(mats: BrigadeMaterials, high: boolean): { mesh: Mesh; frame: HoseFrame } {
  const tSegs = high ? HOSE_TUBULAR_SEGS : 28;
  const rSegs = high ? HOSE_RADIAL_SEGS : 7;

  const curve = new CatmullRomCurve3(
    [
      new Vector3(0, 0.44, -0.39),
      new Vector3(0, 0.34, -0.62),
      new Vector3(-0.04, 0.09, -0.96),
      new Vector3(0.06, 0.048, -1.42),
      new Vector3(0.02, 0.058, HOSE_COLLAR_ZS[0]),
      new Vector3(-0.08, 0.047, -2.18),
      new Vector3(0.05, 0.058, HOSE_COLLAR_ZS[1]),
      new Vector3(-0.02, 0.047, -3.22),
      new Vector3(HOSE_END[0], HOSE_END[1], HOSE_END[2]),
    ],
    false,
    'centripetal',
  );

  // Locate exact curve parameters shared by both low (28 = 2*14) and high (42 = 3*14) meshes so a hose ring sits dead center in every collar!
  // Avoid u = 0.50 (7/14) so the midpoint span pulses freely between the two clamped brass collars.
  const sharedSteps = 14;
  const collars: HoseCollarAnchor[] = HOSE_COLLAR_ZS.map((cz, idx) => {
    const uRaw = findCurveParamAtZ(curve, cz);
    let step = Math.round(uRaw * sharedSteps);
    if (step === sharedSteps / 2) step = idx === 0 ? step - 1 : step + 1;
    const u = step / sharedSteps;
    const point = curve.getPoint(u);
    point.y = Math.max(0.057, point.y);
    const tangent = curve.getTangent(u).normalize();
    return { u, point, tangent };
  });
  const clampUs = collars.map((c) => c.u);

  const pts: Vector3[] = [];
  const tangents: Vector3[] = [];
  const normals: Vector3[] = [];
  const binormals: Vector3[] = [];
  const up = new Vector3(0, 1, 0);

  for (let i = 0; i <= tSegs; i++) {
    const u = i / tSegs;
    const p = curve.getPoint(u);
    // Keep ring heights seamlessly matching raised collar centers when right inside a collar
    for (const col of collars) {
      if (Math.abs(u - col.u) < 1e-6) p.copy(col.point);
    }
    const t = curve.getTangent(u).normalize();
    const b = new Vector3().crossVectors(t, up);
    if (b.lengthSq() < 1e-6) b.set(1, 0, 0);
    else b.normalize();
    const n = new Vector3().crossVectors(b, t).normalize();
    pts.push(p);
    tangents.push(t);
    normals.push(n);
    binormals.push(b);
  }

  const vertCount = (tSegs + 1) * (rSegs + 1);
  const pos = new Float32Array(vertCount * 3);
  const nrm = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const col = new Float32Array(vertCount * 3);
  const idx: number[] = [];

  for (let i = 0; i <= tSegs; i++) {
    const u = i / tSegs;
    for (let j = 0; j <= rSegs; j++) {
      const v = j / rSegs;
      const k = i * (rSegs + 1) + j;
      uv[k * 2] = u;
      uv[k * 2 + 1] = v;
      // Soaked brownish linen base tint
      col[k * 3] = 0.34;
      col[k * 3 + 1] = 0.29;
      col[k * 3 + 2] = 0.24;
    }
  }
  for (let i = 0; i < tSegs; i++) {
    for (let j = 0; j < rSegs; j++) {
      const a = i * (rSegs + 1) + j;
      const b = a + 1;
      const c = a + (rSegs + 1);
      const d = c + 1;
      idx.push(a, c, b);
      idx.push(b, c, d);
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('normal', new BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new BufferAttribute(uv, 2));
  geo.setAttribute('color', new BufferAttribute(col, 3));
  geo.setIndex(idx);

  const frame: HoseFrame = { pts, tangents, normals, binormals, clampUs, collars, geo };
  updateElasticHose(frame, tSegs, rSegs, 0, 0);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const mesh = new Mesh(geo, mats.hoseLinen);
  mesh.name = 'pump_hose_linen';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, frame };
}

/** Zero-allocation in-place hydraulic pulse update. Endpoints and collar stations strictly clamped, all y >= 0.002 m. */
function updateElasticHose(
  frame: HoseFrame,
  tSegs: number,
  rSegs: number,
  phase: number,
  effort: number,
): void {
  const pos = (frame.geo.getAttribute('position') as BufferAttribute).array as Float32Array;
  const nrm = (frame.geo.getAttribute('normal') as BufferAttribute).array as Float32Array;
  const u1 = frame.clampUs[0];
  const u2 = frame.clampUs[1];

  for (let i = 0; i <= tSegs; i++) {
    const u = i / tSegs;
    const p = frame.pts[i];
    const n = frame.normals[i];
    const b = frame.binormals[i];
    const dClamp = Math.min(Math.abs(u - u1), Math.abs(u - u2));
    // Clamp hose motion & swelling smoothly to 0 across both intermediate brass collars
    const clampMask = smoothstep(0.012, 0.055, dClamp);
    const env = Math.sin(u * Math.PI) * clampMask;
    const pulse = Math.sin((u * 3.0 - phase * 6.0) * Math.PI * 2);
    const radius = HOSE_BASE_R + effort * env * 0.0045 * pulse;
    const lateral = effort * env * 0.011 * Math.sin((u * 2.0 - phase * 6.0) * Math.PI * 2);
    const cx = p.x + b.x * lateral;
    const cy = Math.max(radius + 0.002, p.y + n.y * effort * env * 0.004 * pulse);
    const cz = p.z + b.z * lateral;

    for (let j = 0; j <= rSegs; j++) {
      const a = (j / rSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const nx = b.x * ca + n.x * sa;
      const ny = b.y * ca + n.y * sa;
      const nz = b.z * ca + n.z * sa;
      const k = (i * (rSegs + 1) + j) * 3;
      pos[k] = cx + nx * radius;
      pos[k + 1] = Math.max(0.002, cy + ny * radius);
      pos[k + 2] = cz + nz * radius;
      nrm[k] = nx;
      nrm[k + 1] = ny;
      nrm[k + 2] = nz;
    }
  }
  (frame.geo.getAttribute('position') as BufferAttribute).needsUpdate = true;
  (frame.geo.getAttribute('normal') as BufferAttribute).needsUpdate = true;
}

function addSpokedWheel(
  woodParts: BG[],
  ironParts: BG[],
  brassParts: BG[],
  cx: number,
  cz: number,
  radius: number,
  spokes: number,
): void {
  const cy = radius;
  const tyreW = 0.058;
  const hw = tyreW * 0.5;
  const rimSegs = Math.max(28, spokes * 3);

  // Smooth solid iron outer tyre band (closed rectangular lathe profile rotated around Z)
  ironParts.push(
    makeLathe(
      [
        [radius - 0.015, -hw],
        [radius, -hw],
        [radius, hw],
        [radius - 0.015, hw],
        [radius - 0.015, -hw],
      ],
      rimSegs,
      cx,
      cy,
      cz,
      IRON_DARK,
      Math.PI * 0.5,
    ),
  );
  // Smooth continuous wooden felloe rim inside the iron tyre (zero jagged gaps!)
  woodParts.push(
    makeLathe(
      [
        [radius - 0.056, -hw + 0.005],
        [radius - 0.014, -hw + 0.005],
        [radius - 0.014, hw - 0.005],
        [radius - 0.056, hw - 0.005],
        [radius - 0.056, -hw + 0.005],
      ],
      rimSegs,
      cx,
      cy,
      cz,
      WOOD_WHEEL,
      Math.PI * 0.5,
    ),
  );
  // Turned wooden hub & iron nave bands
  woodParts.push(makeCyl(0.068, 0.072, 0.14, 16, cx, cy, cz, WOOD_DARK, Math.PI * 0.5));
  ironParts.push(makeCyl(0.074, 0.074, 0.022, 16, cx, cy, cz + Math.sign(cz) * 0.045, IRON_DARK, Math.PI * 0.5));
  ironParts.push(makeCyl(0.074, 0.074, 0.022, 16, cx, cy, cz - Math.sign(cz) * 0.045, IRON_DARK, Math.PI * 0.5));
  // Outer brass hubcap nut
  brassParts.push(makeCyl(0.032, 0.042, 0.048, 12, cx, cy, cz + Math.sign(cz) * 0.082, BRASS_DARK, Math.PI * 0.5));
  // Turned spokes radiating hub -> felloe
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    const x1 = cx + Math.cos(a) * (radius - 0.048);
    const y1 = cy + Math.sin(a) * (radius - 0.048);
    woodParts.push(makeStrut(cx, cy, cz, x1, y1, cz, 0.026, 0.028, WOOD_RED));
  }
}

export function buildPump(mats: BrigadeMaterials, quality: Quality): PumpBuild {
  const high = quality === 'high';
  const group = new Group();
  group.name = 'street_hand_pump';

  const geometries: BG[] = [];
  const track = (g: BG) => {
    geometries.push(g);
    return g;
  };

  const woodParts: BG[] = [];
  const ironParts: BG[] = [];
  const brassParts: BG[] = [];

  const wheelR = 0.30;
  const axleXs = [-0.50, 0.50] as const;
  const wheelZs = [-0.48, 0.48] as const;

  // --- 1. Four Spoked Wooden Wheels & Visible Forged Axles ---
  for (const ax of axleXs) {
    // Forged iron solid axle beam + square bearing blocks + U-bolts
    ironParts.push(makeBox(0.064, 0.064, 0.98, ax, wheelR, 0, IRON_DARK));
    for (const wz of wheelZs) {
      addSpokedWheel(woodParts, ironParts, brassParts, ax, wz, wheelR, high ? 12 : 8);
    }
    // Axle mounting brackets & bolsters anchoring carriage sill to axle
    for (const sz of [-0.34, 0.34]) {
      ironParts.push(makeBox(0.095, 0.095, 0.085, ax, wheelR + 0.045, sz, IRON_EDGE));
      woodParts.push(makeBox(0.11, 0.075, 0.09, ax, wheelR + 0.11, sz, WOOD_DARK));
    }
  }

  // Heavy reddish mahogany/oak chassis sill beams & crossbars
  for (const sz of [-0.34, 0.34]) {
    woodParts.push(makeBox(1.42, 0.08, 0.085, 0, 0.38, sz, WOOD_DARK));
    // Carrying pole handles protruding slightly at ends
    ironParts.push(makeCyl(0.018, 0.018, 0.09, 8, -0.72, 0.38, sz, IRON_DARK, 0, 0, Math.PI * 0.5));
    ironParts.push(makeCyl(0.018, 0.018, 0.09, 8, 0.72, 0.38, sz, IRON_DARK, 0, 0, Math.PI * 0.5));
  }
  // Stabilizer iron drop-feet grounded at y = 0 under carriage corners (prevents rolling while pumping)
  for (const fx of [-0.62, 0.62]) {
    for (const fz of [-0.34, 0.34]) {
      ironParts.push(makeCyl(0.014, 0.014, 0.35, 6, fx, 0.19, fz, IRON_DARK));
      ironParts.push(makeBox(0.09, 0.022, 0.09, fx, 0.011, fz, IRON_EDGE));
    }
  }

  // --- 2. Paneled Reddish Varnished Wooden Water Cistern ---
  // Bottom deck, four paneled side walls, flared molded rim collar
  woodParts.push(makeBox(1.30, 0.06, 0.68, 0, 0.42, 0, WOOD_DARK));
  woodParts.push(makeBox(1.30, 0.28, 0.055, 0, 0.58, -0.32, WOOD_RED));
  woodParts.push(makeBox(1.30, 0.28, 0.055, 0, 0.58, 0.32, WOOD_RED));
  woodParts.push(makeBox(0.055, 0.28, 0.60, -0.62, 0.58, 0, WOOD_RED));
  woodParts.push(makeBox(0.055, 0.28, 0.60, 0.62, 0.58, 0, WOOD_RED));
  // Raised decorative recessed panel trim along front/rear cistern sides
  for (const sz of [-0.35, 0.35]) {
    woodParts.push(makeBox(1.34, 0.048, 0.068, 0, 0.725, sz * 0.96, WOOD_DARK));
    for (const px of [-0.34, 0.34]) {
      woodParts.push(makeBox(0.46, 0.18, 0.018, px, 0.58, sz, WOOD_ASH));
    }
    // Iron binding straps & brass rivets
    for (const sx of [-0.63, -0.10, 0.10, 0.63]) {
      ironParts.push(makeBox(0.042, 0.31, 0.024, sx, 0.58, sz + Math.sign(sz) * 0.008, IRON_DARK));
    }
  }
  // Iron corner gussets & brass carrying rings
  for (const sx of [-0.65, 0.65]) {
    for (const sz of [-0.345, 0.345]) {
      ironParts.push(makeBox(0.06, 0.32, 0.05, sx, 0.58, sz, IRON_DARK));
    }
    brassParts.push(makeCyl(0.036, 0.036, 0.018, 12, sx + Math.sign(sx) * 0.02, 0.57, 0, BRASS_MAIN, 0, 0, Math.PI * 0.5, true));
  }

  // Water surface inside open cistern
  const waterGeo = track(new PlaneGeometry(1.18, 0.58));
  waterGeo.rotateX(-Math.PI * 0.5);
  const waterMesh = new Mesh(waterGeo, mats.waterMat);
  waterMesh.name = 'pump_cistern_water';
  waterMesh.position.set(0, 0.67, 0);
  group.add(waterMesh);

  // --- 3. Twin Vertical Brass Cylinders, Copper Air Chamber & Fulcrum Standards ---
  const segs = high ? 18 : 12;
  // Cast-iron internal valve chest base spanning cylinders
  ironParts.push(makeBox(0.84, 0.11, 0.30, 0, 0.52, 0, IRON_DARK));

  for (const side of [-1, 1] as const) {
    const cx = side * PUMP_HALF_SPAN;
    brassParts.push(makeCyl(0.098, 0.104, 0.034, segs, cx, 0.58, 0, BRASS_DARK));
    brassParts.push(makeCyl(0.082, 0.082, 0.20, segs, cx, 0.685, 0, BRASS_MAIN));
    brassParts.push(makeCyl(0.096, 0.096, 0.038, segs, cx, PUMP_GLAND_TOP_Y - 0.01, 0, BRASS_DARK));
    // Packing bolts on high
    if (high) {
      for (let b = 0; b < 4; b++) {
        const a = (b / 4) * Math.PI * 2;
        ironParts.push(
          makeCyl(0.008, 0.008, 0.024, 6, cx + Math.cos(a) * 0.086, PUMP_GLAND_TOP_Y + 0.012, Math.sin(a) * 0.086, IRON_EDGE),
        );
      }
    }
  }

  // Central domed copper/brass air chamber (cloche à air)
  brassParts.push(
    makeLathe(
      [
        [0.096, 0.56],
        [0.104, 0.64],
        [0.138, 0.80],
        [0.130, 0.94],
        [0.088, 1.05],
        [0.032, 1.11],
        [0.0, 1.125],
      ],
      high ? 20 : 12,
      0,
      0,
      0,
      COPPER_DOME,
    ),
  );
  // Clamping iron band around air chamber waist
  ironParts.push(makeCyl(0.142, 0.142, 0.028, segs, 0, 0.82, 0, IRON_DARK, 0, 0, 0, true));

  // Forged iron A-frame fulcrum standards anchored via transverse bridge crossbars bolted onto the cistern rims
  for (const sx of [-0.22, 0.22]) {
    // Solid transverse iron bridge crossbar spanning front & rear mahogany cistern walls (|z| = 0.32 ± 0.0275, rim top 0.749)
    ironParts.push(makeBox(0.064, 0.028, 0.746, sx, 0.752, 0, IRON_DARK));
    for (const sz of [-0.328, 0.328]) {
      const sgnZ = Math.sign(sz);
      // Bolted foot-flange plate seating each A-frame leg solidly over the cistern wall
      ironParts.push(makeBox(0.094, 0.024, 0.098, sx, 0.768, sz, IRON_EDGE));
      // Outer rim-clamp iron strap wrapping down the cistern face with brass fastener bolt
      ironParts.push(makeBox(0.052, 0.11, 0.024, sx, 0.708, sgnZ * 0.376, IRON_DARK));
      brassParts.push(makeCyl(0.011, 0.011, 0.018, 6, sx, 0.730, sgnZ * 0.391, BRASS_MAIN, Math.PI * 0.5));
      brassParts.push(makeCyl(0.010, 0.010, 0.018, 6, sx, 0.785, sgnZ * 0.355, BRASS_DARK));
      brassParts.push(makeCyl(0.010, 0.010, 0.018, 6, sx, 0.785, sgnZ * 0.301, BRASS_DARK));
    }
  }
  for (const sz of [-0.21, 0.21]) {
    const footZ = Math.sign(sz) * 0.328;
    ironParts.push(makeStrut(-0.22, 0.765, footZ, -0.02, PUMP_PIVOT_Y, sz, 0.046, 0.036, IRON_DARK));
    ironParts.push(makeStrut(0.22, 0.765, footZ, 0.02, PUMP_PIVOT_Y, sz, 0.046, 0.036, IRON_DARK));
    brassParts.push(makeCyl(0.044, 0.044, 0.048, 12, 0, PUMP_PIVOT_Y, sz, BRASS_MAIN, Math.PI * 0.5));
  }
  ironParts.push(makeCyl(0.022, 0.022, 0.48, 12, 0, PUMP_PIVOT_Y, 0, IRON_EDGE, Math.PI * 0.5));

  // Rear brass discharge elbow & bolted union locking onto wet linen hose at (0, 0.44, -0.39)
  brassParts.push(makeCyl(0.056, 0.056, 0.14, 12, 0, 0.44, -0.34, BRASS_DARK, Math.PI * 0.5));
  brassParts.push(makeCyl(0.068, 0.068, 0.036, 12, 0, 0.44, -0.39, BRASS_MAIN, Math.PI * 0.5));

  // --- 4. Elastic Wet Linen Hose (built first so brass collars align to exact curve & tangent) ---
  const tSegs = high ? HOSE_TUBULAR_SEGS : 28;
  const rSegs = high ? HOSE_RADIAL_SEGS : 7;
  const { mesh: hoseMesh, frame: hoseFrame } = buildElasticHose(mats, high);
  track(hoseFrame.geo);

  // Build intermediate brass coupling collars directly on the live curve points & tangents (zero offset, y >= 0)
  const upAxis = new Vector3(0, 1, 0);
  const collarQuat = new Quaternion();
  hoseFrame.collars.forEach((anchor, idx) => {
    collarQuat.setFromUnitVectors(upAxis, anchor.tangent);
    const sleeve = makeCyl(HOSE_COLLAR_R, HOSE_COLLAR_R, 0.056, 14, 0, 0, 0, BRASS_MAIN);
    sleeve.applyQuaternion(collarQuat);
    sleeve.translate(anchor.point.x, anchor.point.y, anchor.point.z);
    brassParts.push(sleeve);

    // Subtle forged side locking lugs perpendicular to hose axis
    const lugL = makeBox(0.016, 0.020, 0.018, -HOSE_COLLAR_R - 0.005, 0, 0, BRASS_DARK);
    const lugR = makeBox(0.016, 0.020, 0.018, HOSE_COLLAR_R + 0.005, 0, 0, BRASS_DARK);
    lugL.applyQuaternion(collarQuat);
    lugL.translate(anchor.point.x, anchor.point.y, anchor.point.z);
    lugR.applyQuaternion(collarQuat);
    lugR.translate(anchor.point.x, anchor.point.y, anchor.point.z);
    brassParts.push(lugL, lugR);

    // Zero-draw marker node exposing exact collar axis & radius for verification
    const marker = new Object3D();
    marker.name = `hose_collar_${idx + 1}`;
    marker.position.copy(anchor.point);
    marker.quaternion.copy(collarQuat);
    marker.userData.radius = HOSE_COLLAR_R;
    group.add(marker);
  });

  // Rear brass termination coupling centered at exact HOSE_END = [0, 0.048, -3.60], strictly y >= 0
  brassParts.push(makeCyl(0.0455, 0.0455, 0.072, 14, HOSE_END[0], HOSE_END[1], HOSE_END[2], BRASS_MAIN, Math.PI * 0.5));
  brassParts.push(makeCyl(0.0475, 0.0475, 0.022, 14, HOSE_END[0], HOSE_END[1], HOSE_END[2] - 0.028, BRASS_DARK, Math.PI * 0.5));
  brassParts.push(makeBox(0.020, 0.018, 0.024, -0.050, HOSE_END[1], HOSE_END[2] - 0.020, BRASS_MAIN));
  brassParts.push(makeBox(0.020, 0.018, 0.024, 0.050, HOSE_END[1], HOSE_END[2] - 0.020, BRASS_MAIN));

  const woodMesh = new Mesh(track(applyMetricBoxUVs(mergeColored(woodParts), 1.0)), mats.woodWet);
  woodMesh.name = 'pump_body_wood';
  woodMesh.castShadow = true;
  woodMesh.receiveShadow = true;

  const ironMesh = new Mesh(track(mergeColored(ironParts)), mats.ironWet);
  ironMesh.name = 'pump_body_iron';
  ironMesh.castShadow = true;

  const brassMesh = new Mesh(track(mergeColored(brassParts)), mats.brassWet);
  brassMesh.name = 'pump_body_brass';
  brassMesh.castShadow = true;

  group.add(woodMesh, ironMesh, brassMesh, hoseMesh);

  // --- 5. Articulated Long Rocker Beam & T-Handles ---
  const rocker = new Group();
  rocker.name = 'pump_rocker';
  rocker.position.set(0, PUMP_PIVOT_Y, 0);
  group.add(rocker);

  const rWood: BG[] = [];
  const rMetal: BG[] = [];

  // Central forged iron yoke & twin pin bosses at ±PUMP_HALF_SPAN
  rMetal.push(makeBox(0.84, 0.066, 0.11, 0, 0, 0, IRON_DARK));
  rMetal.push(makeCyl(0.028, 0.028, 0.18, 12, -PUMP_HALF_SPAN, 0, 0, BRASS_MAIN, Math.PI * 0.5));
  rMetal.push(makeCyl(0.028, 0.028, 0.18, 12, PUMP_HALF_SPAN, 0, 0, BRASS_MAIN, Math.PI * 0.5));
  // Brass ferrules socketing wooden lever arms
  for (const s of [-1, 1]) {
    rMetal.push(makeCyl(0.044, 0.048, 0.09, 10, s * 0.44, 0, 0, BRASS_DARK, 0, 0, Math.PI * 0.5));
    // Tapered reddish ash lever arm extending to HANDLE_X = ±1.18
    rWood.push(makeCyl(0.026, 0.038, 0.78, 12, s * 0.80, 0, 0, WOOD_ASH, 0, 0, -s * Math.PI * 0.5));
    // End brass socket collar
    rMetal.push(makeCyl(0.032, 0.032, 0.055, 10, s * HANDLE_X, 0, 0, BRASS_MAIN, 0, 0, Math.PI * 0.5));
    // Turned wooden crossbar T-handle along Z (z ∈ [-0.34, +0.34])
    rWood.push(makeCyl(HANDLE_R, HANDLE_R, 0.68, 14, s * HANDLE_X, 0, 0, WOOD_RED, Math.PI * 0.5));
    // End knob finials keeping hands visually framed
    rMetal.push(makeSphere(0.029, 8, 6, s * HANDLE_X, 0, -0.35, BRASS_DARK));
    rMetal.push(makeSphere(0.029, 8, 6, s * HANDLE_X, 0, 0.35, BRASS_DARK));
  }

  const rWoodMesh = new Mesh(track(mergeColored(rWood)), mats.woodWet);
  rWoodMesh.name = 'pump_rocker_wood';
  rWoodMesh.castShadow = true;
  const rMetalMesh = new Mesh(track(mergeColored(rMetal)), mats.brassWet);
  rMetalMesh.name = 'pump_rocker_metal';
  rMetalMesh.castShadow = true;
  rocker.add(rWoodMesh, rMetalMesh);

  // Exact handle grip target markers mounted directly on the rocker beam
  const makeMarker = (parent: Object3D, name: string, x: number, y: number, z: number): Object3D => {
    const o = new Object3D();
    o.name = name;
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };
  const handles = {
    leftLeft: makeMarker(rocker, 'handle_left_left', -HANDLE_X, 0, -HANDLE_GRIP_Z),
    leftRight: makeMarker(rocker, 'handle_left_right', -HANDLE_X, 0, HANDLE_GRIP_Z),
    rightLeft: makeMarker(rocker, 'handle_right_left', HANDLE_X, 0, HANDLE_GRIP_Z),
    rightRight: makeMarker(rocker, 'handle_right_right', HANDLE_X, 0, -HANDLE_GRIP_Z),
  };
  const clevisLeft = makeMarker(rocker, 'clevis_left', -PUMP_HALF_SPAN, 0, 0);
  const clevisRight = makeMarker(rocker, 'clevis_right', PUMP_HALF_SPAN, 0, 0);

  // --- 6. Connecting Rods & Brass Plungers ---
  const rodGeo = track(makeCyl(0.016, 0.016, PUMP_ROD_LEN, high ? 10 : 7, 0, 0, 0, IRON_EDGE));
  const plungerGeo = track(makeCyl(0.044, 0.044, PUMP_PLUNGER_LEN, high ? 14 : 9, 0, -PUMP_PLUNGER_LEN * 0.5, 0, BRASS_MAIN));

  const rodLeft = new Mesh(rodGeo, mats.ironWet);
  rodLeft.name = 'pump_rod_left';
  const rodRight = new Mesh(rodGeo, mats.ironWet);
  rodRight.name = 'pump_rod_right';
  const plungerLeft = new Mesh(plungerGeo, mats.brassWet);
  plungerLeft.name = 'pump_plunger_left';
  const plungerRight = new Mesh(plungerGeo, mats.brassWet);
  plungerRight.name = 'pump_plunger_right';

  const wristLeft = makeMarker(plungerLeft, 'wrist_left', 0, 0, 0);
  const wristRight = makeMarker(plungerRight, 'wrist_right', 0, 0, 0);

  group.add(rodLeft, rodRight, plungerLeft, plungerRight);

  // --- 7. Self-Contained Ground Contact Shadows (y = 0.004) ---
  const shadowParts: BG[] = [];
  const addShadow = (w: number, d: number, x: number, z: number) => {
    const p = new PlaneGeometry(w, d);
    p.rotateX(-Math.PI * 0.5);
    p.translate(x, 0.004, z);
    shadowParts.push(p.toNonIndexed());
    p.dispose();
  };
  addShadow(1.65, 1.05, 0, 0);
  for (const ax of axleXs) {
    for (const wz of wheelZs) addShadow(0.36, 0.24, ax, wz);
  }
  const shadowMesh = new Mesh(track(mergeColored(shadowParts)), mats.shadowMat);
  shadowMesh.name = 'pump_contact_shadows';
  group.add(shadowMesh);

  tagEvidence(group, BASIS);

  const scratchState: PumpState = {
    phase: 0,
    effort: 0,
    theta: 0,
    strokeNorm: 0,
    left: {
      pinX: 0, pinY: 0, wristX: 0, wristY: 0, rodMidX: 0, rodMidY: 0,
      rodAngleZ: 0, rodLength: 0, plungerTopY: 0, plungerBotY: 0,
    },
    right: {
      pinX: 0, pinY: 0, wristX: 0, wristY: 0, rodMidX: 0, rodMidY: 0,
      rodAngleZ: 0, rodLength: 0, plungerTopY: 0, plungerBotY: 0,
    },
  };

  const apply = (seconds: number, effort: number): PumpState => {
    const st = solvePumpStateInto(seconds, effort, scratchState);
    rocker.rotation.z = st.theta;

    rodLeft.position.set(st.left.rodMidX, st.left.rodMidY, 0);
    rodLeft.rotation.z = st.left.rodAngleZ;
    rodRight.position.set(st.right.rodMidX, st.right.rodMidY, 0);
    rodRight.rotation.z = st.right.rodAngleZ;

    plungerLeft.position.set(st.left.wristX, st.left.wristY, 0);
    plungerRight.position.set(st.right.wristX, st.right.wristY, 0);

    // Subtle slosh ripple inside open cistern
    waterMesh.rotation.z = st.theta * 0.08 * st.effort;
    waterMesh.position.y = 0.67 + Math.sin(st.phase * Math.PI * 6) * 0.004 * st.effort;

    // Travelling hydraulic pulse along wet linen hose (endpoints strictly locked)
    updateElasticHose(hoseFrame, tSegs, rSegs, st.phase, st.effort);

    return st;
  };

  return {
    group,
    rocker,
    handles,
    markers: { clevisLeft, clevisRight, wristLeft, wristRight },
    hoseMesh,
    waterMesh,
    geometries,
    apply,
  };
}
