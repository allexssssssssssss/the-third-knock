/** A14 — Complete 1821/1873 Parisian Opera first-tier corridor & rabbeted hero door (`src/boxpassage/architecture.ts`).
 *  Wood & lime-plaster reconstruction strictly bounded within x in [9.35, 12.18], z in [1.50, 16.30].
 *  Zero own meshes inside x < 9.35. Zero duplicate hall floor. Zero lights/cameras/DOM/text. */
import {
  BufferGeometry,
  Group,
  Mesh,
  Object3D,
} from 'three';
import type { Quality } from '../contracts';
import {
  applyMetricBoxUVs,
  makeBox,
  makeCyl,
  makeLathe,
  makeSphere,
  makeTube,
  mergeColored,
} from '../brigade/geom';
import {
  CEIL_Y,
  DOOR_BAYS_Z,
  DOOR_CENTER_Z,
  DOOR_CLEAR_H,
  DOOR_CLEAR_W,
  DOOR_HINGE_X,
  DOOR_HINGE_Z,
  DOOR_LEAF_THICK,
  DOOR_LEAF_W,
  DOOR_LEAF_X0,
  DOOR_LEAF_X1,
  DOOR_LEAF_Z0,
  DOOR_LEAF_Z1,
  DOOR_TOP_Y,
  DOOR_WALL_INNER_X,
  DOOR_WALL_OUTER_X,
  DOOR_Z_MAX,
  DOOR_Z_MIN,
  EAST_PILASTERS_Z,
  EAST_WALL_INNER_X,
  FLOOR_Y,
  FOYER_CHAMFER_X,
  FOYER_CHAMFER_Z,
  HERO_CASING_MAX_X,
  HERO_CASING_NORTH_MAX_Z,
  HERO_CASING_SOUTH_MIN_Z,
  HERO_CASING_TOP_MIN_Y,
  NORTH_WALL_INNER_Z,
  SCONCE_POSITIONS_Z,
  SOUTH_WALL_INNER_Z,
  WEST_PILASTERS_Z,
} from './collision';
import type { PassageMaterials } from './materials';
import { makeMascaron } from './mascaron';
import { cutWalnut, fieldedPanel, knuckleRelief, leverAndPlate } from './inlay';

const BASIS_ARCH =
  'Invented/estimated architectural reconstruction: wood & plaster Parisian Opera first-tier corridor (no measured plans)';
const BASIS_DOOR =
  'Estimate: rabbeted articulated hero-box door aligned to src/theatre/boxThreshold.ts opening z=5.25, clear 0.82 x 2.04 m';
const BASIS_MARK =
  'Invented: silent tripartite faceted brass medallion motif distinguishing the hero box (no text or numbers)';
const BASIS_SCONCE =
  'Estimate: classical two-arm brass wall bracket with open frosted tulip shade & small burning point (no 1821 gas-rigging claims)';

// Palette — warm wood & ivory lime plaster with muted sage-slate woven runner (distinct from hall ivory/red)
const COL_IVORY = 0xe8dfd0;
const COL_IVORY_DEEP = 0xd2c6b3;
const COL_CORNICE = 0xf0e7d8;
const COL_COFFER = 0xc9bca6;
const COL_BEAM = 0xdfd3bf;

const COL_WALNUT = 0x73523a;
const COL_WALNUT_DARK = 0x523927;
const COL_WALNUT_PANEL = 0x8a6549;
const COL_DOOR_TRIM = 0x62442e;
const COL_OAK_FLOOR = 0x99734d;
const COL_THRESHOLD = 0x7e5a3b;

const COL_RUNNER_FIELD = 0x4e5f53;
const COL_RUNNER_BORDER = 0x7d3f35;
const COL_RUNNER_STRIPE = 0xc19e5c;

const COL_BRASS = 0xd4ae5c;
const COL_BRASS_DARK = 0x9b7938;
const COL_IRON = 0x4a423a;
const COL_DARK = 0x171310;
const COL_SHADE = 0xfff0cf;

// Classical open-top frosted glass tulip shade profile (LatheGeometry [radius, y])
const TULIP_PROFILE: ReadonlyArray<readonly [number, number]> = [
  [0.018, 0.000],
  [0.022, 0.010],
  [0.036, 0.028],
  [0.047, 0.056],
  [0.045, 0.086],
  [0.036, 0.112],
  [0.042, 0.128],
  [0.046, 0.136],
];

export interface PassageBuild {
  staticGroup: Group;
  doorPivot: Group;
  flameMesh: Mesh;
  smokeMesh: Mesh;
  haloMesh: Mesh;
  geometries: BufferGeometry[];
  hingeTopFixed: Object3D;
  hingeTopMoving: Object3D;
  hingeBotFixed: Object3D;
  hingeBotMoving: Object3D;
  doorTipMarker: Object3D;
}

function addTripartiteMark(
  brassParts: BufferGeometry[],
  x: number,
  y: number,
  z: number,
  faceSign: number,
  scale: number,
): void {
  const s = scale;
  const dx = 0.007 * faceSign;
  brassParts.push(makeCyl(0.011 * s, 0.011 * s, 0.014, 8, x + dx * 0.4, y, z, COL_BRASS_DARK, 0, 0, Math.PI * 0.5));
  const pts: [number, number][] = [
    [y + 0.042 * s, z],
    [y - 0.021 * s, z - 0.040 * s],
    [y - 0.021 * s, z + 0.040 * s],
  ];
  for (const [py, pz] of pts) {
    brassParts.push(makeBox(0.012, 0.036 * s, 0.036 * s, x + dx, py, pz, COL_BRASS, 0.785, 0, 0));
    brassParts.push(makeCyl(0.0085 * s, 0.0085 * s, 0.020, 8, x + dx * 1.15, py, pz, COL_BRASS_DARK, 0, 0, Math.PI * 0.5));
  }
}

function addWallVentGrille(
  ironParts: BufferGeometry[],
  darkParts: BufferGeometry[],
  brassParts: BufferGeometry[],
  wallX: number,
  faceSign: number,
  zc: number,
  yc: number,
  high: boolean,
): void {
  const gw = 0.58;
  const gh = 0.22;
  darkParts.push(makeBox(0.014, gh - 0.03, gw - 0.03, wallX + faceSign * 0.008, yc, zc, COL_DARK));
  const fx = wallX + faceSign * 0.022;
  ironParts.push(makeBox(0.026, 0.024, gw, fx, yc + gh * 0.5 - 0.012, zc, COL_IRON));
  ironParts.push(makeBox(0.026, 0.024, gw, fx, yc - gh * 0.5 + 0.012, zc, COL_IRON));
  ironParts.push(makeBox(0.026, gh, 0.024, fx, yc, zc - gw * 0.5 + 0.012, COL_IRON));
  ironParts.push(makeBox(0.026, gh, 0.024, fx, yc, zc + gw * 0.5 - 0.012, COL_IRON));
  const bars = high ? 7 : 4;
  for (let i = 0; i < bars; i++) {
    const off = ((i + 0.5) / bars - 0.5) * (gw - 0.08);
    ironParts.push(makeBox(0.016, gh - 0.04, 0.012, fx + faceSign * 0.005, yc, zc + off, COL_IRON));
  }
  ironParts.push(makeBox(0.016, 0.014, gw - 0.05, fx + faceSign * 0.005, yc, zc, COL_IRON));
  if (high) {
    ironParts.push(makeBox(0.016, 0.11, 0.11, fx + faceSign * 0.006, yc, zc - 0.145, COL_BRASS_DARK, 0.785, 0, 0));
    ironParts.push(makeBox(0.016, 0.11, 0.11, fx + faceSign * 0.006, yc, zc + 0.145, COL_BRASS_DARK, 0.785, 0, 0));
  }
  const rx = fx + faceSign * 0.013;
  for (const sz of [-1, 1]) {
    for (const sy of [-1, 1]) {
      brassParts.push(
        makeBox(0.010, 0.020, 0.020, rx, yc + sy * (gh * 0.5 - 0.014), zc + sz * (gw * 0.5 - 0.014), COL_BRASS),
      );
    }
  }
}

function addTwinSconce(
  brassParts: BufferGeometry[],
  globeParts: BufferGeometry[],
  flameParts: BufferGeometry[],
  haloParts: BufferGeometry[],
  wallX: number,
  zc: number,
  yc: number,
  high: boolean,
): void {
  const radial = high ? 12 : 8;
  const tubSegs = high ? 10 : 6;
  const shadeSegs = high ? 16 : 10;

  // Classical backplate medallion & beaded border
  brassParts.push(makeBox(0.020, 0.28, 0.105, wallX - 0.010, yc - 0.02, zc, COL_BRASS_DARK));
  brassParts.push(makeBox(0.014, 0.22, 0.072, wallX - 0.022, yc - 0.02, zc, COL_BRASS));
  brassParts.push(makeSphere(0.026, radial, high ? 6 : 4, wallX - 0.034, yc - 0.03, zc, COL_BRASS, 0.62, 1.15, 0.85));

  for (const side of [-1, 1]) {
    const zTip = zc + side * 0.135;
    const xTip = wallX - 0.20;
    const yTip = yc + 0.055;
    // Scrolled bracket arm
    brassParts.push(
      makeTube(
        [
          [wallX - 0.028, yc - 0.035, zc + side * 0.018],
          [wallX - 0.095, yc - 0.085, zc + side * 0.065],
          [wallX - 0.165, yc - 0.030, zc + side * 0.115],
          [xTip, yTip - 0.015, zTip],
        ],
        tubSegs,
        0.008,
        high ? 6 : 5,
        COL_BRASS,
      ),
    );
    // Drip bobeche & neutral burner holder stem (no era-specific gas valve implied for 1821)
    brassParts.push(makeCyl(0.032, 0.014, 0.018, radial, xTip, yTip - 0.011, zTip, COL_BRASS));
    brassParts.push(makeCyl(0.019, 0.020, 0.016, radial, xTip, yTip + 0.006, zTip, COL_BRASS_DARK));
    brassParts.push(makeCyl(0.005, 0.007, 0.034, 6, xTip, yTip + 0.026, zTip, COL_BRASS));

    // Open-top classical frosted glass tulip shade (translucent so flame point shines inside!)
    globeParts.push(makeLathe(TULIP_PROFILE, shadeSegs, xTip, yTip + 0.010, zTip, COL_SHADE));

    // Small incandescent teardrop burning core inside the tulip shade
    flameParts.push(makeSphere(0.009, high ? 8 : 6, high ? 6 : 4, xTip, yTip + 0.056, zTip, 0xffffff, 0.72, 1.55, 0.72));

    // Smooth edge-zeroed radial halo sphere (high segs + smoothstep(0.26, 0.96, N·V)^4 -> zero disc edge!)
    haloParts.push(makeSphere(0.155, high ? 24 : 14, high ? 16 : 10, xTip, yTip + 0.058, zTip, 0xffffff));
  }
}

function addClosedBoxDoor(
  woodParts: BufferGeometry[],
  brassParts: BufferGeometry[],
  darkParts: BufferGeometry[],
  zc: number,
): void {
  const dw = 0.80;
  const dh = 2.02;
  const xWall = DOOR_WALL_INNER_X;
  woodParts.push(makeBox(0.044, dh + 0.08, 0.082, xWall + 0.022, FLOOR_Y + (dh + 0.08) * 0.5, zc - dw * 0.5 - 0.041, COL_DOOR_TRIM));
  woodParts.push(makeBox(0.044, dh + 0.08, 0.082, xWall + 0.022, FLOOR_Y + (dh + 0.08) * 0.5, zc + dw * 0.5 + 0.041, COL_DOOR_TRIM));
  woodParts.push(makeBox(0.048, 0.095, dw + 0.18, xWall + 0.024, FLOOR_Y + dh + 0.048, zc, COL_DOOR_TRIM));
  woodParts.push(makeBox(0.072, 0.036, dw + 0.24, xWall + 0.036, FLOOR_Y + dh + 0.112, zc, COL_WALNUT_DARK));
  darkParts.push(makeBox(0.014, dh + 0.004, dw + 0.004, xWall + 0.007, FLOOR_Y + dh * 0.5, zc, COL_DARK));

  const xLeaf = xWall + 0.018;
  woodParts.push(makeBox(0.028, dh - 0.01, dw - 0.01, xLeaf, FLOOR_Y + dh * 0.5, zc, COL_WALNUT));
  const panelX = xLeaf + 0.016;
  woodParts.push(makeBox(0.014, 0.72, dw - 0.18, panelX, FLOOR_Y + 0.52, zc, COL_WALNUT_PANEL));
  woodParts.push(makeBox(0.014, 0.96, dw - 0.18, panelX, FLOOR_Y + 1.44, zc, COL_WALNUT_PANEL));
  woodParts.push(makeBox(0.008, 0.76, dw - 0.14, xLeaf + 0.012, FLOOR_Y + 0.52, zc, COL_WALNUT_DARK));
  woodParts.push(makeBox(0.008, 1.00, dw - 0.14, xLeaf + 0.012, FLOOR_Y + 1.44, zc, COL_WALNUT_DARK));

  const zh = zc - dw * 0.5 + 0.085;
  brassParts.push(makeBox(0.010, 0.16, 0.040, xLeaf + 0.019, FLOOR_Y + 1.00, zh, COL_BRASS_DARK));
  brassParts.push(makeCyl(0.018, 0.012, 0.045, 8, xLeaf + 0.042, FLOOR_Y + 1.00, zh, COL_BRASS, 0, 0, Math.PI * 0.5));
}

function addWallBayDadoAndPanel(
  plasterParts: BufferGeometry[],
  woodParts: BufferGeometry[],
  wallX: number,
  faceSign: number,
  z0: number,
  z1: number,
  skipLowDado: boolean,
): void {
  const len = z1 - z0;
  if (len <= 0.12) return;
  const zc = (z0 + z1) * 0.5;
  const dadoTop = FLOOR_Y + 0.92;

  if (!skipLowDado) {
    woodParts.push(makeBox(0.032, 0.15, len, wallX + faceSign * 0.016, FLOOR_Y + 0.075, zc, COL_WALNUT_DARK));
    woodParts.push(makeBox(0.022, 0.74, len, wallX + faceSign * 0.011, FLOOR_Y + 0.52, zc, COL_WALNUT));
    if (len > 0.42) {
      woodParts.push(makeBox(0.012, 0.52, len - 0.18, wallX + faceSign * 0.026, FLOOR_Y + 0.52, zc, COL_WALNUT_PANEL));
    }
    woodParts.push(makeBox(0.044, 0.056, len, wallX + faceSign * 0.022, dadoTop - 0.02, zc, COL_WALNUT_DARK));
  } else {
    woodParts.push(makeBox(0.014, 0.14, len, wallX + faceSign * 0.007, FLOOR_Y + 0.07, zc, COL_WALNUT_DARK));
    woodParts.push(makeBox(0.012, 0.76, len, wallX + faceSign * 0.006, FLOOR_Y + 0.52, zc, COL_WALNUT));
    woodParts.push(makeBox(0.018, 0.046, len, wallX + faceSign * 0.009, dadoTop - 0.02, zc, COL_WALNUT_DARK));
  }

  if (len > 0.52) {
    const px = wallX + faceSign * 0.016;
    const pTop = CEIL_Y - 0.68;
    const pBot = dadoTop + 0.18;
    const pH = pTop - pBot;
    const pw = len - 0.24;
    if (pH > 0.4) {
      plasterParts.push(makeBox(0.018, 0.028, pw, px, pTop, zc, COL_IVORY_DEEP));
      plasterParts.push(makeBox(0.018, 0.028, pw, px, pBot, zc, COL_IVORY_DEEP));
      plasterParts.push(makeBox(0.018, pH, 0.028, px, (pTop + pBot) * 0.5, zc - pw * 0.5, COL_IVORY_DEEP));
      plasterParts.push(makeBox(0.018, pH, 0.028, px, (pTop + pBot) * 0.5, zc + pw * 0.5, COL_IVORY_DEEP));
    }
  }
}

export function buildCorridorGeometry(mats: PassageMaterials, quality: Quality): PassageBuild {
  const high = quality === 'high';
  const plasterParts: BufferGeometry[] = [];
  const woodParts: BufferGeometry[] = [];
  const floorParts: BufferGeometry[] = [];
  const runnerParts: BufferGeometry[] = [];
  const brassParts: BufferGeometry[] = [];
  const ironParts: BufferGeometry[] = [];
  const darkParts: BufferGeometry[] = [];
  const globeParts: BufferGeometry[] = [];
  const flameParts: BufferGeometry[] = [];
  const haloParts: BufferGeometry[] = [];

  const wallH = CEIL_Y - FLOOR_Y;
  const wallMidY = (FLOOR_Y + CEIL_Y) * 0.5;
  const fullLenZ = 16.30 - 1.50;
  const fullMidZ = (16.30 + 1.50) * 0.5;

  // ── 1. LIGHT-TIGHT OUTER SHELL (strictly inside [9.35, 12.18] x [1.50, 16.30]) ──
  const wThick = DOOR_WALL_INNER_X - DOOR_WALL_OUTER_X; // 0.06 m
  const wMidX = (DOOR_WALL_OUTER_X + DOOR_WALL_INNER_X) * 0.5; // 9.38 m
  const jPocket = 0.024;
  plasterParts.push(makeBox(wThick, wallH, DOOR_Z_MIN - jPocket - 1.50, wMidX, wallMidY, (1.50 + DOOR_Z_MIN - jPocket) * 0.5, COL_IVORY));
  plasterParts.push(makeBox(wThick, wallH, 16.30 - (DOOR_Z_MAX + jPocket), wMidX, wallMidY, (DOOR_Z_MAX + jPocket + 16.30) * 0.5, COL_IVORY));
  plasterParts.push(
    makeBox(wThick, CEIL_Y - (DOOR_TOP_Y + jPocket), DOOR_CLEAR_W + jPocket * 2, wMidX, (DOOR_TOP_Y + jPocket + CEIL_Y) * 0.5, DOOR_CENTER_Z, COL_IVORY),
  );

  plasterParts.push(makeBox(0.10, wallH, fullLenZ, 12.13, wallMidY, fullMidZ, COL_IVORY));
  plasterParts.push(makeBox(12.18 - 9.35, wallH, 0.12, (9.35 + 12.18) * 0.5, wallMidY, 1.56, COL_IVORY_DEEP));
  plasterParts.push(makeBox(12.18 - 9.35, wallH, 0.12, (9.35 + 12.18) * 0.5, wallMidY, 16.24, COL_IVORY_DEEP));

  // Canted south foyer corner walls (strictly inside [9.35, 12.18] x [15.46, 16.30])
  const chLen = Math.hypot(FOYER_CHAMFER_X, FOYER_CHAMFER_Z);
  const chAngle = Math.atan2(FOYER_CHAMFER_X, FOYER_CHAMFER_Z);
  plasterParts.push(
    makeBox(0.06, wallH, chLen + 0.02, DOOR_WALL_INNER_X + FOYER_CHAMFER_X * 0.5 - 0.02, wallMidY, SOUTH_WALL_INNER_Z - FOYER_CHAMFER_Z * 0.5 + 0.02, COL_IVORY_DEEP, 0, chAngle, 0),
  );
  plasterParts.push(
    makeBox(0.06, wallH, chLen + 0.02, EAST_WALL_INNER_X - FOYER_CHAMFER_X * 0.5 + 0.02, wallMidY, SOUTH_WALL_INNER_Z - FOYER_CHAMFER_Z * 0.5 + 0.02, COL_IVORY_DEEP, 0, -chAngle, 0),
  );

  // Ceiling cap slab
  plasterParts.push(makeBox(12.18 - 9.35, 0.06, fullLenZ, (9.35 + 12.18) * 0.5, CEIL_Y + 0.03, fullMidZ, COL_COFFER));

  // ── 2. FLOOR (zero duplicate inside x < 9.35; flush top strictly y = 3.100) ──
  floorParts.push(makeBox(12.18 - 9.46, 0.08, fullLenZ, (9.46 + 12.18) * 0.5, FLOOR_Y - 0.04, fullMidZ, COL_OAK_FLOOR));
  floorParts.push(makeBox(0.11, 0.08, DOOR_Z_MIN - 1.50, 9.405, FLOOR_Y - 0.04, (1.50 + DOOR_Z_MIN) * 0.5, COL_OAK_FLOOR));
  floorParts.push(makeBox(0.11, 0.08, 16.30 - DOOR_Z_MAX, 9.405, FLOOR_Y - 0.04, (DOOR_Z_MAX + 16.30) * 0.5, COL_OAK_FLOOR));
  floorParts.push(makeBox(0.11, 0.08, DOOR_CLEAR_W, 9.405, FLOOR_Y - 0.04, DOOR_CENTER_Z, COL_THRESHOLD));

  // Muted sage-slate central woven runner
  const rMidX = 10.74;
  const rW = 1.12;
  const rLen = 13.70;
  const rMidZ = 8.85;
  runnerParts.push(makeBox(rW - 0.22, 0.005, rLen - 0.28, rMidX, FLOOR_Y + 0.0025, rMidZ, COL_RUNNER_FIELD));
  runnerParts.push(makeBox(0.09, 0.006, rLen, rMidX - rW * 0.5 + 0.045, FLOOR_Y + 0.003, rMidZ, COL_RUNNER_BORDER));
  runnerParts.push(makeBox(0.09, 0.006, rLen, rMidX + rW * 0.5 - 0.045, FLOOR_Y + 0.003, rMidZ, COL_RUNNER_BORDER));
  runnerParts.push(makeBox(rW, 0.006, 0.12, rMidX, FLOOR_Y + 0.003, rMidZ - rLen * 0.5 + 0.06, COL_RUNNER_BORDER));
  runnerParts.push(makeBox(rW, 0.006, 0.12, rMidX, FLOOR_Y + 0.003, rMidZ + rLen * 0.5 - 0.06, COL_RUNNER_BORDER));
  runnerParts.push(makeBox(0.022, 0.0065, rLen - 0.20, rMidX - rW * 0.5 + 0.105, FLOOR_Y + 0.0032, rMidZ, COL_RUNNER_STRIPE));
  runnerParts.push(makeBox(0.022, 0.0065, rLen - 0.20, rMidX + rW * 0.5 - 0.105, FLOOR_Y + 0.0032, rMidZ, COL_RUNNER_STRIPE));

  // ── 3. COFFERED CEILING & STEPPED CORNICES ──
  for (const [wx, s] of [
    [DOOR_WALL_INNER_X, 1],
    [EAST_WALL_INNER_X, -1],
  ] as const) {
    plasterParts.push(makeBox(0.14, 0.09, fullLenZ, wx + s * 0.07, CEIL_Y - 0.045, fullMidZ, COL_CORNICE));
    plasterParts.push(makeBox(0.09, 0.07, fullLenZ, wx + s * 0.045, CEIL_Y - 0.125, fullMidZ, COL_BEAM));
    plasterParts.push(makeBox(0.04, 0.045, fullLenZ, wx + s * 0.02, CEIL_Y - 0.18, fullMidZ, COL_IVORY_DEEP));
  }
  for (const [wz, s] of [
    [NORTH_WALL_INNER_Z, 1],
    [SOUTH_WALL_INNER_Z, -1],
  ] as const) {
    plasterParts.push(makeBox(2.67, 0.12, 0.12, 10.745, CEIL_Y - 0.06, wz + s * 0.06, COL_CORNICE));
  }
  for (const bz of [2.05, 3.95, 6.75, 9.95, 13.05, 15.10]) {
    plasterParts.push(makeBox(2.67, 0.14, 0.22, 10.745, CEIL_Y - 0.07, bz, COL_BEAM));
    plasterParts.push(makeBox(2.67, 0.036, 0.28, 10.745, CEIL_Y - 0.158, bz, COL_CORNICE));
  }
  for (const lx of [9.88, 11.61]) {
    plasterParts.push(makeBox(0.16, 0.09, fullLenZ - 0.5, lx, CEIL_Y - 0.045, fullMidZ, COL_BEAM));
  }

  // ── 4. WEST WALL: 4 CLOSED BOX DOORS, RABBETED HERO DOORWAY, DADO & SEATED PILASTERS ──
  const westBays: [number, number, boolean][] = [
    [1.62, 2.15, false],
    [3.15, 4.722, false],
    [5.78, 6.60, true], // slim dado behind folded open door leaf
    [6.60, 7.95, false],
    [8.95, 11.05, false],
    [12.05, 13.85, false],
    [14.85, 15.46, false],
  ];
  for (const [z0, z1, skipLow] of westBays) {
    addWallBayDadoAndPanel(plasterParts, woodParts, DOOR_WALL_INNER_X, 1, z0, z1, skipLow);
  }
  // Pilasters seated into chair rail with dark walnut plinth block (eliminates bright underside sliver!)
  for (const pz of WEST_PILASTERS_Z) {
    const pilBot = FLOOR_Y + 0.90;
    plasterParts.push(makeBox(0.055, CEIL_Y - pilBot, 0.16, DOOR_WALL_INNER_X + 0.028, (pilBot + CEIL_Y) * 0.5, pz, COL_BEAM));
    plasterParts.push(makeBox(0.072, 0.06, 0.21, DOOR_WALL_INNER_X + 0.036, CEIL_Y - 0.21, pz, COL_CORNICE));
    woodParts.push(makeBox(0.064, 0.070, 0.185, DOOR_WALL_INNER_X + 0.032, FLOOR_Y + 0.905, pz, COL_WALNUT_DARK));
  }

  for (let i = 0; i < DOOR_BAYS_Z.length; i++) {
    if (i === 1) continue;
    addClosedBoxDoor(woodParts, brassParts, darkParts, DOOR_BAYS_Z[i]);
  }

  // Hero doorway inner jamb linings (flush opening z in [4.840, 5.660], y in [3.100, 5.140];
  // east face recessed 1 mm to x=9.409 so proud-casing section x>9.410 sees clean rabbet clearance)
  const jThick = wThick - 0.001; // 0.059 m -> x in [9.350, 9.409]
  const jMidX = DOOR_WALL_OUTER_X + jThick * 0.5;
  woodParts.push(makeBox(jThick, DOOR_CLEAR_H + jPocket, 0.028, jMidX, FLOOR_Y + (DOOR_CLEAR_H + jPocket) * 0.5, DOOR_Z_MIN - 0.014, COL_DOOR_TRIM));
  woodParts.push(makeBox(jThick, DOOR_CLEAR_H + jPocket, 0.028, jMidX, FLOOR_Y + (DOOR_CLEAR_H + jPocket) * 0.5, DOOR_Z_MAX + 0.014, COL_DOOR_TRIM));
  woodParts.push(makeBox(jThick, 0.028, DOOR_CLEAR_W + 0.056, jMidX, DOOR_TOP_Y + 0.014, DOOR_CENTER_Z, COL_DOOR_TRIM));

  // Stepped corridor-side proud walnut casings with REAL rabbet pocket (фальц)
  // North: z in [4.722, 4.814], South: z in [5.688, 5.780], Top: y in [5.166, 5.276]
  const cDepth = HERO_CASING_MAX_X - DOOR_WALL_INNER_X; // 0.045 m
  const cMidX = DOOR_WALL_INNER_X + cDepth * 0.5;
  const cH = 5.276 - FLOOR_Y;
  const hTopY = FLOOR_Y + 1.74;
  const hBotY = FLOOR_Y + 0.34;
  woodParts.push(makeBox(cDepth, cH, 0.092, cMidX, FLOOR_Y + cH * 0.5, HERO_CASING_NORTH_MAX_Z - 0.046, COL_DOOR_TRIM));
  const jamb = makeBox(cDepth, cH, 0.092, cMidX, FLOOR_Y + cH * 0.5, HERO_CASING_SOUTH_MIN_Z + 0.046, COL_DOOR_TRIM);
  woodParts.push(knuckleRelief(jamb, DOOR_HINGE_Z, hBotY, hTopY, COL_DOOR_TRIM));
  woodParts.push(makeBox(cDepth, 0.110, 5.780 - 4.722, cMidX, HERO_CASING_TOP_MIN_Y + 0.055, DOOR_CENTER_Z, COL_DOOR_TRIM));
  // Restrained crown cornice above lintel
  woodParts.push(makeBox(0.076, 0.052, 1.12, DOOR_WALL_INNER_X + 0.038, 5.302, DOOR_CENTER_Z, COL_WALNUT_DARK));
  woodParts.push(makeBox(0.052, 0.038, 1.04, DOOR_WALL_INNER_X + 0.026, 5.347, DOOR_CENTER_Z, COL_DOOR_TRIM));

  // Subtle brass striker plate flush in north stop face (x in [9.386, 9.408], clears door leaf back x=9.413!)
  brassParts.push(makeBox(0.022, 0.12, 0.003, DOOR_WALL_INNER_X - 0.013, FLOOR_Y + 1.00, DOOR_Z_MIN - 0.0015, COL_BRASS_DARK));

  // Silent tripartite hero-box mark: (1) keystone above lintel, (2) south pilaster face at z=6.80
  addTripartiteMark(brassParts, DOOR_WALL_INNER_X + 0.052, 5.425, DOOR_CENTER_Z, 1, 1.35);
  addTripartiteMark(brassParts, DOOR_WALL_INNER_X + 0.056, FLOOR_Y + 1.62, 6.80, 1, 1.25);

  for (const vz of [2.65, 8.45, 11.55, 14.35]) {
    addWallVentGrille(ironParts, darkParts, brassParts, DOOR_WALL_INNER_X, 1, vz, CEIL_Y - 0.44, high);
  }

  // ── 5. EAST WALL: DADO, SEATED PILASTERS, 5 TWIN SCONCES & HIGH VENTS ──
  addWallBayDadoAndPanel(plasterParts, woodParts, EAST_WALL_INNER_X, -1, 1.62, 3.95, false);
  addWallBayDadoAndPanel(plasterParts, woodParts, EAST_WALL_INNER_X, -1, 3.95, 6.75, false);
  addWallBayDadoAndPanel(plasterParts, woodParts, EAST_WALL_INNER_X, -1, 6.75, 9.95, false);
  addWallBayDadoAndPanel(plasterParts, woodParts, EAST_WALL_INNER_X, -1, 9.95, 12.95, false);
  addWallBayDadoAndPanel(plasterParts, woodParts, EAST_WALL_INNER_X, -1, 12.95, 15.50, false);

  for (const pz of EAST_PILASTERS_Z) {
    const pilBot = FLOOR_Y + 0.90;
    plasterParts.push(makeBox(0.055, CEIL_Y - pilBot, 0.16, EAST_WALL_INNER_X - 0.028, (pilBot + CEIL_Y) * 0.5, pz, COL_BEAM));
    plasterParts.push(makeBox(0.072, 0.06, 0.21, EAST_WALL_INNER_X - 0.036, CEIL_Y - 0.21, pz, COL_CORNICE));
    woodParts.push(makeBox(0.064, 0.070, 0.185, EAST_WALL_INNER_X - 0.032, FLOOR_Y + 0.905, pz, COL_WALNUT_DARK));
  }
  // A pierced strap beds the crown of the casting into the lower tip
  // of the backplate. It belongs only to the sconce beside this landing.
  const neck = EAST_WALL_INNER_X;
  for (const side of [-1, 1]) {
    const pin = (h:number,w:number,d:number):[number,number,number] => [neck-d,h,11.55+side*w];
    brassParts.push(makeTube([
      pin(4.602,.022,.014),pin(4.633,.004,.009),pin(4.668,.021,.008),
      pin(4.686,.028,.008),pin(4.719,.013,.011)
    ],high?16:8,.0058,high?6:4,COL_BRASS));
  }
  brassParts.push(makeSphere(.013,high?12:8,high?7:5,neck-.009,4.641,11.55,COL_BRASS_DARK,.75,1.29,1));
  brassParts.push(makeMascaron().toNonIndexed());
  // Only this contiguous run is replaced by the detailed fitting. The
  // strap above the mask extends into the same physical space as the rose.
  const brassVertices = () => brassParts.reduce((n, part) => n + part.getAttribute('position').count, 0);
  const sconceStart = brassVertices();
  for (const sz of SCONCE_POSITIONS_Z) {
    addTwinSconce(brassParts, globeParts, flameParts, haloParts, EAST_WALL_INNER_X, sz, 4.86, high);
  }
  const sconceEnd = brassVertices();
  for (const vz of [3.42, 6.08, 7.62, 10.78, 13.68]) {
    addWallVentGrille(ironParts, darkParts, brassParts, EAST_WALL_INNER_X, -1, vz, CEIL_Y - 0.44, high);
  }

  // ── 6. NORTH STAIR-VESTIBULE RETURN (z = 1.62) ──
  woodParts.push(makeBox(2.67, 0.15, 0.032, 10.745, FLOOR_Y + 0.075, NORTH_WALL_INNER_Z + 0.016, COL_WALNUT_DARK));
  woodParts.push(makeBox(2.67, 0.74, 0.022, 10.745, FLOOR_Y + 0.52, NORTH_WALL_INNER_Z + 0.011, COL_WALNUT));
  woodParts.push(makeBox(2.67, 0.056, 0.044, 10.745, FLOOR_Y + 0.90, NORTH_WALL_INNER_Z + 0.022, COL_WALNUT_DARK));
  woodParts.push(makeBox(1.52, 2.34, 0.045, 10.745, FLOOR_Y + 1.17, NORTH_WALL_INNER_Z + 0.022, COL_DOOR_TRIM));
  woodParts.push(makeBox(0.62, 2.16, 0.032, 10.39, FLOOR_Y + 1.08, NORTH_WALL_INNER_Z + 0.042, COL_WALNUT));
  woodParts.push(makeBox(0.62, 2.16, 0.032, 11.10, FLOOR_Y + 1.08, NORTH_WALL_INNER_Z + 0.042, COL_WALNUT));
  woodParts.push(makeBox(0.46, 0.88, 0.016, 10.39, FLOOR_Y + 1.54, NORTH_WALL_INNER_Z + 0.060, COL_WALNUT_PANEL));
  woodParts.push(makeBox(0.46, 0.88, 0.016, 11.10, FLOOR_Y + 1.54, NORTH_WALL_INNER_Z + 0.060, COL_WALNUT_PANEL));
  woodParts.push(makeBox(0.46, 0.72, 0.016, 10.39, FLOOR_Y + 0.54, NORTH_WALL_INNER_Z + 0.060, COL_WALNUT_PANEL));
  woodParts.push(makeBox(0.46, 0.72, 0.016, 11.10, FLOOR_Y + 0.54, NORTH_WALL_INNER_Z + 0.060, COL_WALNUT_PANEL));
  woodParts.push(makeBox(1.76, 0.09, 0.095, 10.745, FLOOR_Y + 2.38, NORTH_WALL_INNER_Z + 0.048, COL_WALNUT_DARK));
  darkParts.push(makeBox(0.020, 2.18, 0.02, 10.745, FLOOR_Y + 1.09, NORTH_WALL_INNER_Z + 0.044, COL_DARK));
  for (const hx of [10.64, 10.85]) {
    brassParts.push(makeBox(0.032, 0.16, 0.012, hx, FLOOR_Y + 1.02, NORTH_WALL_INNER_Z + 0.062, COL_BRASS_DARK));
    brassParts.push(makeCyl(0.012, 0.012, 0.08, 6, hx, FLOOR_Y + 1.02, NORTH_WALL_INNER_Z + 0.092, COL_BRASS));
  }

  // ── 7. SOUTH PUBLIC FOYER RETURN (z = 16.18) ──
  woodParts.push(makeBox(2.67, 0.15, 0.032, 10.745, FLOOR_Y + 0.075, SOUTH_WALL_INNER_Z - 0.016, COL_WALNUT_DARK));
  woodParts.push(makeBox(2.67, 0.74, 0.022, 10.745, FLOOR_Y + 0.52, SOUTH_WALL_INNER_Z - 0.011, COL_WALNUT));
  woodParts.push(makeBox(2.67, 0.056, 0.044, 10.745, FLOOR_Y + 0.90, SOUTH_WALL_INNER_Z - 0.022, COL_WALNUT_DARK));
  woodParts.push(makeBox(1.48, 2.38, 0.048, 10.745, FLOOR_Y + 1.19, SOUTH_WALL_INNER_Z - 0.024, COL_DOOR_TRIM));
  woodParts.push(makeBox(0.60, 2.20, 0.034, 10.40, FLOOR_Y + 1.10, SOUTH_WALL_INNER_Z - 0.044, COL_WALNUT));
  woodParts.push(makeBox(0.60, 2.20, 0.034, 11.09, FLOOR_Y + 1.10, SOUTH_WALL_INNER_Z - 0.044, COL_WALNUT));
  woodParts.push(makeBox(0.44, 0.90, 0.016, 10.40, FLOOR_Y + 1.56, SOUTH_WALL_INNER_Z - 0.062, COL_WALNUT_PANEL));
  woodParts.push(makeBox(0.44, 0.90, 0.016, 11.09, FLOOR_Y + 1.56, SOUTH_WALL_INNER_Z - 0.062, COL_WALNUT_PANEL));
  woodParts.push(makeBox(0.44, 0.72, 0.016, 10.40, FLOOR_Y + 0.54, SOUTH_WALL_INNER_Z - 0.062, COL_WALNUT_PANEL));
  woodParts.push(makeBox(0.44, 0.72, 0.016, 11.09, FLOOR_Y + 0.54, SOUTH_WALL_INNER_Z - 0.062, COL_WALNUT_PANEL));
  woodParts.push(makeBox(1.74, 0.10, 0.10, 10.745, FLOOR_Y + 2.42, SOUTH_WALL_INNER_Z - 0.05, COL_WALNUT_DARK));
  darkParts.push(makeBox(0.020, 2.22, 0.02, 10.745, FLOOR_Y + 1.11, SOUTH_WALL_INNER_Z - 0.046, COL_DARK));
  for (const hx of [10.65, 10.84]) {
    brassParts.push(makeBox(0.032, 0.16, 0.012, hx, FLOOR_Y + 1.02, SOUTH_WALL_INNER_Z - 0.064, COL_BRASS_DARK));
    brassParts.push(makeCyl(0.012, 0.012, 0.08, 6, hx, FLOOR_Y + 1.02, SOUTH_WALL_INNER_Z - 0.094, COL_BRASS));
  }

  for (const [cx, s] of [
    [DOOR_WALL_INNER_X + FOYER_CHAMFER_X * 0.5, 1],
    [EAST_WALL_INNER_X - FOYER_CHAMFER_X * 0.5, -1],
  ] as const) {
    const cz = SOUTH_WALL_INNER_Z - FOYER_CHAMFER_Z * 0.5;
    woodParts.push(makeBox(0.036, 0.15, chLen + 0.01, cx + s * 0.018, FLOOR_Y + 0.075, cz - 0.012, COL_WALNUT_DARK, 0, s * chAngle, 0));
    woodParts.push(makeBox(0.028, 0.74, chLen + 0.01, cx + s * 0.014, FLOOR_Y + 0.52, cz - 0.012, COL_WALNUT, 0, s * chAngle, 0));
    woodParts.push(makeBox(0.044, 0.056, chLen + 0.01, cx + s * 0.022, FLOOR_Y + 0.90, cz - 0.012, COL_WALNUT_DARK, 0, s * chAngle, 0));
  }

  // ── 8. FIXED HINGE BARRELS (EXACTLY ON PIVOT AXIS, 2 mm vertical gap to moving knuckles) ──
  brassParts.push(makeCyl(0.0105, 0.0105, 0.068, high ? 10 : 6, DOOR_HINGE_X, hTopY + 0.036, DOOR_HINGE_Z, COL_BRASS_DARK));
  brassParts.push(makeCyl(0.0105, 0.0105, 0.068, high ? 10 : 6, DOOR_HINGE_X, hBotY + 0.036, DOOR_HINGE_Z, COL_BRASS_DARK));
  // Fixed mounting lugs attached directly to south proud casing
  brassParts.push(makeBox(0.008, 0.062, 0.014, DOOR_HINGE_X - 0.006, hTopY + 0.036, DOOR_HINGE_Z + 0.008, COL_BRASS_DARK));
  brassParts.push(makeBox(0.008, 0.062, 0.014, DOOR_HINGE_X - 0.006, hBotY + 0.036, DOOR_HINGE_Z + 0.008, COL_BRASS_DARK));

  const hingeTopFixed = new Object3D();
  hingeTopFixed.name = 'hinge_top_fixed';
  hingeTopFixed.position.set(DOOR_HINGE_X, hTopY, DOOR_HINGE_Z);
  hingeTopFixed.userData.evidence = 'estimate';
  hingeTopFixed.userData.basis = BASIS_DOOR;
  const hingeBotFixed = new Object3D();
  hingeBotFixed.name = 'hinge_bot_fixed';
  hingeBotFixed.position.set(DOOR_HINGE_X, hBotY, DOOR_HINGE_Z);
  hingeBotFixed.userData.evidence = 'estimate';
  hingeBotFixed.userData.basis = BASIS_DOOR;

  // ── 9. ARTICULATED RECESSED-PANEL HERO DOOR LEAF (zero wood-in-wood overlap across all 101 poses) ──
  const doorPivot = new Group();
  doorPivot.name = 'hero_door_pivot';
  doorPivot.position.set(DOOR_HINGE_X, 0, DOOR_HINGE_Z);

  const doorWoodParts: BufferGeometry[] = [];
  const doorBrassParts: BufferGeometry[] = [];

  const leafBottomY = FLOOR_Y + 0.010; // 3.110 (10 mm undercut clears 6.5 mm corridor runner by +3.5 mm!)
  const leafTopY = DOOR_TOP_Y + 0.012; // 5.152 (12 mm top stop overlap, 14 mm clear of 5.166 casing)
  const leafH = leafTopY - leafBottomY;
  const leafMidY = (leafBottomY + leafTopY) * 0.5;
  const leafMidX = (DOOR_LEAF_X0 + DOOR_LEAF_X1) * 0.5; // -0.022
  const leafMidZ = (DOOR_LEAF_Z0 + DOOR_LEAF_Z1) * 0.5; // -0.4345

  // Proper recessed-panel stile/rail frame strictly inside local x in [-0.042, -0.002], z in [-0.864, -0.005]
  const stileW = 0.105;
  const botRailH = 0.20;
  const midRailH = 0.14;
  const topRailH = 0.12;
  const midRailY = FLOOR_Y + 0.96;
  // Lock & hinge vertical stiles (full 0.040 m thickness)
  doorWoodParts.push(makeBox(DOOR_LEAF_THICK, leafH, stileW, leafMidX, leafMidY, DOOR_LEAF_Z0 + stileW * 0.5, COL_WALNUT));
  const stile = makeBox(DOOR_LEAF_THICK, leafH, stileW, leafMidX, leafMidY, DOOR_LEAF_Z1 - stileW * 0.5, COL_WALNUT);
  doorWoodParts.push(knuckleRelief(stile, 0, hBotY, hTopY, COL_WALNUT));
  // Horizontal bottom, lock mid, and top rails (full 0.040 m thickness)
  const innerZ = DOOR_LEAF_W - stileW * 2;
  doorWoodParts.push(makeBox(DOOR_LEAF_THICK, botRailH, innerZ, leafMidX, leafBottomY + botRailH * 0.5, leafMidZ, COL_WALNUT));
  doorWoodParts.push(makeBox(DOOR_LEAF_THICK, midRailH, innerZ, leafMidX, midRailY, leafMidZ, COL_WALNUT));
  doorWoodParts.push(makeBox(DOOR_LEAF_THICK, topRailH, innerZ, leafMidX, leafTopY - topRailH * 0.5, leafMidZ, COL_WALNUT));
  // Mill the rails lengthwise. The two panel inserts have their own mitred grain.
  doorWoodParts.forEach(cutWalnut);
  const lowPanelBot = leafBottomY + botRailH;
  const lowPanelTop = midRailY - midRailH * 0.5;
  const hiPanelBot = midRailY + midRailH * 0.5;
  const hiPanelTop = leafTopY - topRailH;
  doorWoodParts.push(fieldedPanel(lowPanelBot, lowPanelTop, leafMidZ, innerZ));
  doorWoodParts.push(fieldedPanel(hiPanelBot, hiPanelTop, leafMidZ, innerZ));

  // Flush brass kickplate (both sides, strictly clears floor by 4 mm)
  doorBrassParts.push(makeBox(DOOR_LEAF_THICK + 0.002, 0.14, DOOR_LEAF_W - 0.016, leafMidX, leafBottomY + 0.070, leafMidZ, COL_BRASS_DARK));

  // Coaxial moving hinge knuckles (exact local (0, y, 0), 2 mm vertical gap below fixed barrel)
  doorBrassParts.push(makeCyl(0.011, 0.011, 0.068, high ? 10 : 6, 0, hTopY - 0.036, 0, COL_BRASS));
  doorBrassParts.push(makeCyl(0.011, 0.011, 0.068, high ? 10 : 6, 0, hBotY - 0.036, 0, COL_BRASS));
  // Moving lugs welded into leaf hinge stile
  doorBrassParts.push(makeBox(0.008, 0.062, 0.014, -0.006, hTopY - 0.036, -0.012, COL_BRASS));
  doorBrassParts.push(makeBox(0.008, 0.062, 0.014, -0.006, hBotY - 0.036, -0.012, COL_BRASS));

  const hingeTopMoving = new Object3D();
  hingeTopMoving.name = 'hinge_top_moving';
  hingeTopMoving.position.set(0, hTopY, 0);
  hingeTopMoving.userData.evidence = 'estimate';
  hingeTopMoving.userData.basis = BASIS_DOOR;
  const hingeBotMoving = new Object3D();
  hingeBotMoving.name = 'hinge_bot_moving';
  hingeBotMoving.position.set(0, hBotY, 0);
  hingeBotMoving.userData.evidence = 'estimate';
  hingeBotMoving.userData.basis = BASIS_DOOR;

  const doorTipMarker = new Object3D();
  doorTipMarker.name = 'door_tip_marker';
  doorTipMarker.position.set(leafMidX, FLOOR_Y + 1.0, DOOR_LEAF_Z0);
  doorTipMarker.userData.evidence = 'invented';
  doorTipMarker.userData.basis = 'Measurement marker at hero door latch edge for 101-pose clearance check';

  // Corridor-side lock escutcheon, silent tripartite mark & lever handle (+X face)
  const lhZ = -0.770;
  const lhY = FLOOR_Y + 1.00;
  doorBrassParts.push(leverAndPlate(lhY, lhZ, high));

  // Interior box-side matching escutcheon & knob (-X face, clears x=9.350 cleanly)
  doorBrassParts.push(makeBox(0.010, 0.16, 0.042, DOOR_LEAF_X0 - 0.005, lhY, lhZ, COL_BRASS_DARK));
  doorBrassParts.push(makeCyl(0.017, 0.012, 0.036, 8, DOOR_LEAF_X0 - 0.024, lhY, lhZ, COL_BRASS, 0, 0, Math.PI * 0.5));

  // ── 10. UPPER CEILING SMOKE VEILING SHEETS ──
  const smokeParts: BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const sy = 5.56 + i * 0.21;
    smokeParts.push(makeBox(2.58, 0.012, 14.3, 10.745, sy, 8.85, 0xffffff));
  }

  const geometries: BufferGeometry[] = [];
  const makeMesh = (
    parts: BufferGeometry[],
    mat: PassageMaterials['all'][number],
    name: string,
    tileM: number,
    basis: string,
    evidence: 'estimate' | 'invented' = 'estimate',
  ): Mesh => {
    if (parts === woodParts) parts.forEach(cutWalnut);
    const geo = mergeColored(parts);
    if (parts === brassParts) geo.userData.sconceRange = [sconceStart, sconceEnd];
    if (mat !== mats.woodMat) applyMetricBoxUVs(geo, tileM);
    geometries.push(geo);
    const mesh = new Mesh(geo, mat);
    mesh.name = name;
    mesh.userData.evidence = evidence;
    mesh.userData.basis = basis;
    mesh.frustumCulled = true;
    return mesh;
  };

  const staticGroup = new Group();
  staticGroup.name = 'corridor_static';
  staticGroup.userData.evidence = 'estimate';
  staticGroup.userData.basis = BASIS_ARCH;

  const flameMesh = makeMesh(flameParts, mats.flameMat, 'passage_sconce_flames', 0.2, BASIS_SCONCE, 'estimate');
  const haloMesh = makeMesh(haloParts, mats.haloMat, 'passage_sconce_halos', 1.0, 'Invented edge-zeroed soft additive glow around sconce flames (no THREE.Light)', 'invented');
  const smokeMesh = makeMesh(smokeParts, mats.smokeMat, 'passage_ceiling_smoke', 4.0, 'Invented upper-ceiling smoke veiling sheets driven by PassageState.smoke', 'invented');

  staticGroup.add(
    makeMesh(plasterParts, mats.plasterMat, 'passage_plaster_shell', 2.4, BASIS_ARCH),
    makeMesh(woodParts, mats.woodMat, 'passage_wood_joinery', 1.2, BASIS_ARCH),
    makeMesh(floorParts, mats.floorMat, 'passage_oak_floor', 1.4, BASIS_ARCH),
    makeMesh(runnerParts, mats.runnerMat, 'passage_woven_runner', 1.0, BASIS_ARCH),
    makeMesh(brassParts, mats.brassMat, 'passage_brass_and_mark', 1.0,
      BASIS_MARK + '. Includes an original carved theatre mask by the first lamp, artistic conjecture.', 'invented'),
    makeMesh(ironParts, mats.ironMat, 'passage_vent_grilles', 0.6, BASIS_ARCH),
    makeMesh(darkParts, mats.darkMat, 'passage_shadow_reveals', 1.0, BASIS_ARCH),
    makeMesh(globeParts, mats.globeMat, 'passage_sconce_globes', 0.4, BASIS_SCONCE),
    flameMesh,
    haloMesh,
    smokeMesh,
    hingeTopFixed,
    hingeBotFixed,
  );

  doorPivot.userData.evidence = 'estimate';
  doorPivot.userData.basis = BASIS_DOOR;
  doorPivot.add(
    makeMesh(doorWoodParts, mats.woodMat, 'hero_door_leaf_wood', 1.0, BASIS_DOOR),
    makeMesh(doorBrassParts, mats.brassMat, 'hero_door_leaf_brass', 0.8, BASIS_MARK),
    hingeTopMoving,
    hingeBotMoving,
    doorTipMarker,
  );

  return {
    staticGroup,
    doorPivot,
    flameMesh,
    smokeMesh,
    haloMesh,
    geometries,
    hingeTopFixed,
    hingeTopMoving,
    hingeBotFixed,
    hingeBotMoving,
    doorTipMarker,
  };
}
