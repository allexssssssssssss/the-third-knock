/** A15 — Library architectural shell, French casement window, cold fireplace,
 *  closed admin door, exterior rue Drouot skyline & smoke planes (`src/libraryroom/room.ts`). */
import { BufferGeometry, Mesh, PlaneGeometry } from 'three';
import { makeBox, makeCyl } from '../brigade/geom';
import {
  ADMIN_DOOR_H,
  ADMIN_DOOR_W,
  ADMIN_DOOR_X,
  ROOM_H,
  ROOM_HALF_D,
  ROOM_HALF_W,
  WIN_CX,
  WIN_DEPTH,
  WIN_SILL_Y,
  WIN_TOP_Y,
  WIN_W,
} from './layout';
import type { LibraryMaterials } from './materials';

const COL_PLASTER = 0xdad1c1; // warm Parisian muted stone-ivory
const COL_PLASTER_TRIM = 0xe8e0d0;
const COL_CEILING = 0xe2dac9;
const COL_BEAM = 0xd2c7b3;

const COL_WALNUT = 0x5c3f2b;
const COL_WALNUT_DARK = 0x412b1c;
const COL_WALNUT_PANEL = 0x6e4d36;
const COL_PARQUET = 0xb9946b;

const COL_STONE = 0xbfb5a5;
const COL_STONE_DARK = 0x9b9182;
const COL_HEARTH = 0x2f2d2c;
const COL_BRASS = 0xc9a252;
const COL_BRASS_DARK = 0x8e6f33;

const COL_RUG_FIELD = 0x4b5349; // muted sage-charcoal
const COL_RUG_BORDER = 0x6e3a32; // faded madder
const COL_RUG_TRIM = 0xb08d54;

const COL_EXT_NEAR = 0x28272a;
const COL_EXT_FAR = 0x3b3d44;
const COL_EXT_ROOF = 0x1e2024;
const COL_EXT_WIN_WARM = 0x6c4828;

export interface RoomParts {
  plasterParts: BufferGeometry[];
  parquetParts: BufferGeometry[];
  walnutParts: BufferGeometry[];
  stoneParts: BufferGeometry[];
  brassParts: BufferGeometry[];
  rugParts: BufferGeometry[];
  windowGlassParts: BufferGeometry[];
  exteriorParts: BufferGeometry[];
  aoParts: BufferGeometry[];
}

export function addAOPad(aoParts: BufferGeometry[], x: number, y: number, z: number, sx: number, sz: number, ry = 0): void {
  const g = new PlaneGeometry(sx, sz);
  g.rotateX(-Math.PI * 0.5);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  const non = g.toNonIndexed();
  g.dispose();
  aoParts.push(non);
}

export function buildLibraryArchitecture(): RoomParts {
  const plasterParts: BufferGeometry[] = [];
  const parquetParts: BufferGeometry[] = [];
  const walnutParts: BufferGeometry[] = [];
  const stoneParts: BufferGeometry[] = [];
  const brassParts: BufferGeometry[] = [];
  const rugParts: BufferGeometry[] = [];
  const windowGlassParts: BufferGeometry[] = [];
  const exteriorParts: BufferGeometry[] = [];
  const aoParts: BufferGeometry[] = [];

  const W = ROOM_HALF_W * 2; // 6.20 m
  const D = ROOM_HALF_D * 2; // 5.20 m
  const tWall = 0.16;

  // ── 1. FLOOR & WORN DESK RUG ──
  parquetParts.push(makeBox(W + tWall * 2, 0.10, D + tWall * 2, 0, -0.05, 0, COL_PARQUET));

  // Period faded woven rug centered under work desk & chair
  const rX = 0.35;
  const rZ = -0.35;
  const rW = 2.86;
  const rD = 2.18;
  rugParts.push(makeBox(rW - 0.32, 0.006, rD - 0.32, rX, 0.003, rZ, COL_RUG_FIELD));
  rugParts.push(makeBox(0.16, 0.0065, rD, rX - rW * 0.5 + 0.08, 0.0032, rZ, COL_RUG_BORDER));
  rugParts.push(makeBox(0.16, 0.0065, rD, rX + rW * 0.5 - 0.08, 0.0032, rZ, COL_RUG_BORDER));
  rugParts.push(makeBox(rW - 0.32, 0.0065, 0.16, rX, 0.0032, rZ - rD * 0.5 + 0.08, COL_RUG_BORDER));
  rugParts.push(makeBox(rW - 0.32, 0.0065, 0.16, rX, 0.0032, rZ + rD * 0.5 - 0.08, COL_RUG_BORDER));
  rugParts.push(makeBox(rW - 0.30, 0.007, 0.025, rX, 0.0035, rZ - rD * 0.5 + 0.175, COL_RUG_TRIM));
  rugParts.push(makeBox(rW - 0.30, 0.007, 0.025, rX, 0.0035, rZ + rD * 0.5 - 0.175, COL_RUG_TRIM));
  rugParts.push(makeBox(0.025, 0.007, rD - 0.32, rX - rW * 0.5 + 0.175, 0.0035, rZ, COL_RUG_TRIM));
  rugParts.push(makeBox(0.025, 0.007, rD - 0.32, rX + rW * 0.5 - 0.175, 0.0035, rZ, COL_RUG_TRIM));

  // ── 2. WALLS & DEEP NORTH FRENCH CASEMENT WINDOW ──
  const winX0 = WIN_CX - WIN_W * 0.5; // -1.18
  const winX1 = WIN_CX + WIN_W * 0.5; // +0.48
  const zN = -ROOM_HALF_D - WIN_DEPTH * 0.5;

  // North wall masonry around window opening (depth 0.36 m)
  plasterParts.push(makeBox(winX0 - (-ROOM_HALF_W - tWall), ROOM_H, WIN_DEPTH, (-ROOM_HALF_W - tWall + winX0) * 0.5, ROOM_H * 0.5, zN, COL_PLASTER));
  plasterParts.push(makeBox((ROOM_HALF_W + tWall) - winX1, ROOM_H, WIN_DEPTH, (winX1 + ROOM_HALF_W + tWall) * 0.5, ROOM_H * 0.5, zN, COL_PLASTER));
  plasterParts.push(makeBox(WIN_W, WIN_SILL_Y, WIN_DEPTH, WIN_CX, WIN_SILL_Y * 0.5, zN, COL_PLASTER));
  plasterParts.push(makeBox(WIN_W, ROOM_H - WIN_TOP_Y, WIN_DEPTH, WIN_CX, (WIN_TOP_Y + ROOM_H) * 0.5, zN, COL_PLASTER));

  // South, West, East outer walls
  plasterParts.push(makeBox(W + tWall * 2, ROOM_H, tWall, 0, ROOM_H * 0.5, ROOM_HALF_D + tWall * 0.5, COL_PLASTER));
  plasterParts.push(makeBox(tWall, ROOM_H, D + tWall * 2, -ROOM_HALF_W - tWall * 0.5, ROOM_H * 0.5, 0, COL_PLASTER));
  plasterParts.push(makeBox(tWall, ROOM_H, D + tWall * 2, ROOM_HALF_W + tWall * 0.5, ROOM_H * 0.5, 0, COL_PLASTER));

  // Ceiling slab, stepped cornice & subtle transverse beams
  plasterParts.push(makeBox(W + tWall * 2, 0.14, D + tWall * 2, 0, ROOM_H + 0.07, 0, COL_CEILING));
  // Perimeter stepped cornice
  for (const s of [-1, 1]) {
    plasterParts.push(makeBox(0.16, 0.10, D, s * (ROOM_HALF_W - 0.08), ROOM_H - 0.05, 0, COL_PLASTER_TRIM));
    plasterParts.push(makeBox(0.09, 0.07, D, s * (ROOM_HALF_W - 0.045), ROOM_H - 0.135, 0, COL_BEAM));
    plasterParts.push(makeBox(W, 0.10, 0.16, 0, ROOM_H - 0.05, s * (ROOM_HALF_D - 0.08), COL_PLASTER_TRIM));
    plasterParts.push(makeBox(W, 0.07, 0.09, 0, ROOM_H - 0.135, s * (ROOM_HALF_D - 0.045), COL_BEAM));
  }
  for (const bz of [-1.25, 0.05, 1.35]) {
    plasterParts.push(makeBox(W, 0.11, 0.18, 0, ROOM_H - 0.055, bz, COL_BEAM));
    plasterParts.push(makeBox(W, 0.032, 0.24, 0, ROOM_H - 0.125, bz, COL_PLASTER_TRIM));
  }

  // Moulded window sill, wood jamb linings & splayed folded interior shutters
  walnutParts.push(makeBox(WIN_W + 0.16, 0.044, WIN_DEPTH + 0.12, WIN_CX, WIN_SILL_Y - 0.012, -ROOM_HALF_D - WIN_DEPTH * 0.5 + 0.03, COL_WALNUT_DARK));
  walnutParts.push(makeBox(0.042, WIN_TOP_Y - WIN_SILL_Y, WIN_DEPTH, winX0 + 0.021, (WIN_SILL_Y + WIN_TOP_Y) * 0.5, zN, COL_WALNUT));
  walnutParts.push(makeBox(0.042, WIN_TOP_Y - WIN_SILL_Y, WIN_DEPTH, winX1 - 0.021, (WIN_SILL_Y + WIN_TOP_Y) * 0.5, zN, COL_WALNUT));
  walnutParts.push(makeBox(WIN_W, 0.042, WIN_DEPTH, WIN_CX, WIN_TOP_Y - 0.021, zN, COL_WALNUT));
  // Interior window architrave
  plasterParts.push(makeBox(0.09, WIN_TOP_Y - WIN_SILL_Y + 0.16, 0.035, winX0 - 0.045, (WIN_SILL_Y + WIN_TOP_Y) * 0.5, -ROOM_HALF_D + 0.017, COL_PLASTER_TRIM));
  plasterParts.push(makeBox(0.09, WIN_TOP_Y - WIN_SILL_Y + 0.16, 0.035, winX1 + 0.045, (WIN_SILL_Y + WIN_TOP_Y) * 0.5, -ROOM_HALF_D + 0.017, COL_PLASTER_TRIM));
  plasterParts.push(makeBox(WIN_W + 0.24, 0.10, 0.045, WIN_CX, WIN_TOP_Y + 0.05, -ROOM_HALF_D + 0.022, COL_PLASTER_TRIM));
  // Folded interior paneled shutters inside the embrasure
  for (const s of [-1, 1]) {
    const sx = WIN_CX + s * (WIN_W * 0.5 - 0.048);
    walnutParts.push(makeBox(0.032, WIN_TOP_Y - WIN_SILL_Y - 0.08, 0.24, sx, (WIN_SILL_Y + WIN_TOP_Y) * 0.5, -ROOM_HALF_D - 0.13, COL_WALNUT_PANEL));
  }

  // Two-leaf French casement frames & muntins (at outer z = -2.86)
  const zPane = -ROOM_HALF_D - WIN_DEPTH + 0.10;
  const wInner = WIN_W - 0.084;
  const hInner = WIN_TOP_Y - WIN_SILL_Y - 0.06;
  const yMid = WIN_SILL_Y + 0.02 + hInner * 0.5;
  // Center meeting stile (vertical mullion)
  walnutParts.push(makeBox(0.058, hInner, 0.052, WIN_CX, yMid, zPane, COL_WALNUT_DARK));
  // Outer stiles & horizontal top/bottom/muntin rails
  for (const s of [-1, 1]) {
    walnutParts.push(makeBox(0.046, hInner, 0.044, WIN_CX + s * (wInner * 0.5 - 0.023), yMid, zPane, COL_WALNUT_DARK));
  }
  walnutParts.push(makeBox(wInner, 0.052, 0.044, WIN_CX, WIN_SILL_Y + 0.042, zPane, COL_WALNUT_DARK));
  walnutParts.push(makeBox(wInner, 0.052, 0.044, WIN_CX, WIN_TOP_Y - 0.062, zPane, COL_WALNUT_DARK));
  // 3 horizontal slender glazing bars per leaf
  for (const f of [0.26, 0.52, 0.77]) {
    walnutParts.push(makeBox(wInner - 0.04, 0.024, 0.028, WIN_CX, WIN_SILL_Y + 0.02 + hInner * f, zPane, COL_WALNUT));
  }
  // Vertical slender brass cremona espagnolette rod & handle
  brassParts.push(makeCyl(0.006, 0.006, hInner - 0.08, 6, WIN_CX + 0.015, yMid, zPane + 0.030, COL_BRASS_DARK));
  brassParts.push(makeBox(0.024, 0.095, 0.018, WIN_CX + 0.015, 1.38, zPane + 0.038, COL_BRASS));
  brassParts.push(makeBox(0.018, 0.022, 0.065, WIN_CX + 0.015, 1.36, zPane + 0.062, COL_BRASS));

  // Translucent window glass pane
  windowGlassParts.push(makeBox(wInner - 0.04, hInner - 0.04, 0.008, WIN_CX, yMid, zPane - 0.004, 0xffffff));

  // ── 3. WAINSCOT DADO & WALL PANEL BEADINGS ──
  const addDado = (x0: number, x1: number, z: number, nz: number) => {
    const len = Math.abs(x1 - x0);
    if (len < 0.08) return;
    const cx = (x0 + x1) * 0.5;
    walnutParts.push(makeBox(len, 0.14, 0.036, cx, 0.07, z + nz * 0.018, COL_WALNUT_DARK));
    walnutParts.push(makeBox(len, 0.68, 0.022, cx, 0.48, z + nz * 0.011, COL_WALNUT));
    walnutParts.push(makeBox(len, 0.052, 0.048, cx, 0.84, z + nz * 0.024, COL_WALNUT_DARK));
  };
  // North wall dado flanking window (stops cleanly at vertical architraves!) + flush apron under sill
  addDado(-ROOM_HALF_W, winX0 - 0.09, -ROOM_HALF_D, 1);
  // Window apron panel beneath sill (no chair rail crossing window sill!)
  walnutParts.push(makeBox(WIN_W + 0.18, 0.14, 0.036, WIN_CX, 0.07, -ROOM_HALF_D + 0.018, COL_WALNUT_DARK));
  walnutParts.push(makeBox(WIN_W + 0.18, 0.62, 0.022, WIN_CX, 0.45, -ROOM_HALF_D + 0.011, COL_WALNUT));
  walnutParts.push(makeBox(WIN_W + 0.02, 0.46, 0.012, WIN_CX, 0.45, -ROOM_HALF_D + 0.024, COL_WALNUT_PANEL));
  addDado(winX1 + 0.09, ROOM_HALF_W, -ROOM_HALF_D, 1);
  // South wall dado flanking admin door
  addDado(-ROOM_HALF_W, ADMIN_DOOR_X - ADMIN_DOOR_W * 0.5 - 0.08, ROOM_HALF_D, -1);
  addDado(ADMIN_DOOR_X + ADMIN_DOOR_W * 0.5 + 0.08, ROOM_HALF_W, ROOM_HALF_D, -1);
  // East & West wall wainscot returns
  walnutParts.push(makeBox(0.036, 0.14, D, -ROOM_HALF_W + 0.018, 0.07, 0, COL_WALNUT_DARK));
  walnutParts.push(makeBox(0.022, 0.68, D, -ROOM_HALF_W + 0.011, 0.48, 0, COL_WALNUT));
  walnutParts.push(makeBox(0.048, 0.052, D, -ROOM_HALF_W + 0.024, 0.84, 0, COL_WALNUT_DARK));
  walnutParts.push(makeBox(0.036, 0.14, D, ROOM_HALF_W - 0.018, 0.07, 0, COL_WALNUT_DARK));
  walnutParts.push(makeBox(0.022, 0.68, D, ROOM_HALF_W - 0.011, 0.48, 0, COL_WALNUT));
  walnutParts.push(makeBox(0.048, 0.052, D, ROOM_HALF_W - 0.024, 0.84, 0, COL_WALNUT_DARK));

  // Subtle plaster wall frame beadings around north wall left pier & south wall bays
  const addFrameZ = (x0: number, x1: number, y0: number, y1: number, z: number, nz: number) => {
    const fw = x1 - x0;
    const fh = y1 - y0;
    const cx = (x0 + x1) * 0.5;
    const cy = (y0 + y1) * 0.5;
    const fz = z + nz * 0.012;
    plasterParts.push(makeBox(fw, 0.026, 0.020, cx, y1, fz, COL_PLASTER_TRIM));
    plasterParts.push(makeBox(fw, 0.026, 0.020, cx, y0, fz, COL_PLASTER_TRIM));
    plasterParts.push(makeBox(0.026, fh, 0.020, x0, cy, fz, COL_PLASTER_TRIM));
    plasterParts.push(makeBox(0.026, fh, 0.020, x1, cy, fz, COL_PLASTER_TRIM));
  };
  addFrameZ(-2.72, -1.42, 1.08, 2.92, -ROOM_HALF_D, 1);
  addFrameZ(-2.72, -1.52, 1.08, 2.92, ROOM_HALF_D, -1);
  addFrameZ(0.08, 2.68, 1.08, 2.92, ROOM_HALF_D, -1);

  // ── 4. CLOSED ADMINISTRATIVE DOOR (South wall, x = -0.75) ──
  const dL = ADMIN_DOOR_X - ADMIN_DOOR_W * 0.5;
  const dR = ADMIN_DOOR_X + ADMIN_DOOR_W * 0.5;
  walnutParts.push(makeBox(0.085, ADMIN_DOOR_H + 0.08, 0.045, dL - 0.042, (ADMIN_DOOR_H + 0.08) * 0.5, ROOM_HALF_D - 0.022, COL_WALNUT_DARK));
  walnutParts.push(makeBox(0.085, ADMIN_DOOR_H + 0.08, 0.045, dR + 0.042, (ADMIN_DOOR_H + 0.08) * 0.5, ROOM_HALF_D - 0.022, COL_WALNUT_DARK));
  walnutParts.push(makeBox(ADMIN_DOOR_W + 0.19, 0.10, 0.052, ADMIN_DOOR_X, ADMIN_DOOR_H + 0.05, ROOM_HALF_D - 0.026, COL_WALNUT_DARK));
  walnutParts.push(makeBox(ADMIN_DOOR_W + 0.25, 0.042, 0.082, ADMIN_DOOR_X, ADMIN_DOOR_H + 0.12, ROOM_HALF_D - 0.041, COL_WALNUT));
  // Door leaf & two raised panels
  walnutParts.push(makeBox(ADMIN_DOOR_W, ADMIN_DOOR_H, 0.036, ADMIN_DOOR_X, ADMIN_DOOR_H * 0.5, ROOM_HALF_D - 0.018, COL_WALNUT));
  walnutParts.push(makeBox(ADMIN_DOOR_W - 0.22, 0.78, 0.014, ADMIN_DOOR_X, 0.58, ROOM_HALF_D - 0.040, COL_WALNUT_PANEL));
  walnutParts.push(makeBox(ADMIN_DOOR_W - 0.22, 1.02, 0.014, ADMIN_DOOR_X, 1.62, ROOM_HALF_D - 0.040, COL_WALNUT_PANEL));
  // Brass handle
  brassParts.push(makeBox(0.044, 0.18, 0.012, dR - 0.10, 1.02, ROOM_HALF_D - 0.044, COL_BRASS_DARK));
  brassParts.push(makeBox(0.11, 0.018, 0.020, dR - 0.14, 1.02, ROOM_HALF_D - 0.072, COL_BRASS));

  // ── 5. COLD LIMESTONE FIREPLACE (East wall, z in [0.66, 2.26], unlit!) ──
  const fpZ = 1.46;
  const fpW = 1.56;
  const fpD = 0.44;
  const fpX = ROOM_HALF_W - fpD * 0.5;
  // Dark slate hearth slab flush on floor
  stoneParts.push(makeBox(0.82, 0.026, fpW + 0.24, ROOM_HALF_W - 0.41, 0.013, fpZ, COL_HEARTH));
  // Chimney breast above mantle
  plasterParts.push(makeBox(0.28, ROOM_H - 1.24, fpW - 0.12, ROOM_HALF_W - 0.14, (ROOM_H + 1.24) * 0.5, fpZ, COL_PLASTER));
  // Carved limestone jamb piers & lintel
  stoneParts.push(makeBox(fpD, 1.18, 0.28, fpX, 0.59, fpZ - fpW * 0.5 + 0.14, COL_STONE));
  stoneParts.push(makeBox(fpD, 1.18, 0.28, fpX, 0.59, fpZ + fpW * 0.5 - 0.14, COL_STONE));
  stoneParts.push(makeBox(fpD, 0.24, fpW, fpX, 1.08, fpZ, COL_STONE));
  // Mantle shelf
  stoneParts.push(makeBox(fpD + 0.10, 0.072, fpW + 0.18, fpX - 0.04, 1.236, fpZ, COL_STONE_DARK));
  // Dark cold firebox & simple iron grate bars (strictly unlit!)
  stoneParts.push(makeBox(0.18, 0.94, fpW - 0.56, ROOM_HALF_W - 0.10, 0.48, fpZ, COL_HEARTH));
  for (let i = -3; i <= 3; i++) {
    stoneParts.push(makeBox(0.022, 0.24, 0.018, ROOM_HALF_W - 0.26, 0.16, fpZ + i * 0.095, COL_HEARTH));
  }
  stoneParts.push(makeBox(0.026, 0.026, 0.72, ROOM_HALF_W - 0.26, 0.28, fpZ, COL_HEARTH));
  // Pair of tarnished brass candlesticks seated proudly on the limestone mantle shelf
  for (const s of [-1, 1]) {
    const cz = fpZ + s * 0.54;
    const cx = fpX - 0.14;
    brassParts.push(makeCyl(0.048, 0.060, 0.026, 10, cx, 1.285, cz, COL_BRASS_DARK));
    brassParts.push(makeCyl(0.014, 0.022, 0.21, 8, cx, 1.402, cz, COL_BRASS));
    brassParts.push(makeCyl(0.028, 0.018, 0.026, 8, cx, 1.518, cz, COL_BRASS_DARK));
  }

  // ── 6. EXTERIOR RUE DROUOT VIEW (visible through tall north casement window) ──
  // Distant Parisian zinc mansard roofs, gables & clay chimney pots (zero text/addresses!)
  exteriorParts.push(makeBox(10.5, 4.4, 0.6, -0.35, 0.85, -8.8, COL_EXT_NEAR));
  exteriorParts.push(makeBox(4.8, 2.2, 0.6, -3.4, 1.95, -8.6, COL_EXT_ROOF));
  exteriorParts.push(makeBox(5.2, 1.8, 0.6, 2.3, 1.75, -9.2, COL_EXT_ROOF));
  // Sloped mansard cap & chimneys
  exteriorParts.push(makeBox(9.2, 0.9, 0.8, -0.35, 2.95, -10.8, COL_EXT_FAR, 0.35, 0, 0));
  for (const [cx, cy, h, cz] of [
    [-2.4, 3.05, 1.2, -8.5],
    [-1.6, 3.15, 0.85, -8.5],
    [0.85, 2.85, 1.1, -9.1],
    [1.65, 2.95, 0.9, -9.1],
    [-0.1, 3.35, 0.75, -10.9],
  ] as const) {
    exteriorParts.push(makeBox(0.32, h, 0.32, cx, cy, cz, COL_EXT_ROOF));
    exteriorParts.push(makeCyl(0.06, 0.07, 0.24, 6, cx - 0.07, cy + h * 0.5 + 0.10, cz, COL_EXT_FAR));
    exteriorParts.push(makeCyl(0.06, 0.07, 0.24, 6, cx + 0.07, cy + h * 0.5 + 0.10, cz, COL_EXT_FAR));
  }
  // Tiny subtle warm distant window reflections
  for (const [wx, wy] of [
    [-2.6, 1.65],
    [1.5, 1.55],
    [2.1, 1.55],
  ] as const) {
    exteriorParts.push(makeBox(0.24, 0.42, 0.04, wx, wy, -8.46, COL_EXT_WIN_WARM));
  }

  // Subtle grounded contact AO pads under fireplace
  addAOPad(aoParts, fpX - 0.14, 0.028, fpZ, 0.90, 1.95);

  return {
    plasterParts,
    parquetParts,
    walnutParts,
    stoneParts,
    brassParts,
    rugParts,
    windowGlassParts,
    exteriorParts,
    aoParts,
  };
}

export function createLibraryExterior(mats: LibraryMaterials) {
  const extraGeos: BufferGeometry[] = [];
  // Sky gradient backdrop completely sealing every sightline through the north window
  const skyGeo = new PlaneGeometry(16, 10);
  extraGeos.push(skyGeo);
  const skyMesh = new Mesh(skyGeo, mats.skyMat);
  skyMesh.name = 'exterior_sky_backdrop';
  skyMesh.position.set(WIN_CX, 2.2, -13.2);
  skyMesh.userData.evidence = 'invented';
  skyMesh.userData.basis = 'Invented night-to-morning Parisian sky gradient visible through north casement window';

  // Two translucent drifting smoke planes outside the window
  const smokeGeoA = new PlaneGeometry(10.0, 4.2);
  const smokeGeoB = new PlaneGeometry(11.5, 4.8);
  extraGeos.push(smokeGeoA, smokeGeoB);
  const smokeMeshA = new Mesh(smokeGeoA, mats.smokeMatA);
  smokeMeshA.name = 'exterior_smoke_layer_a';
  smokeMeshA.position.set(WIN_CX, 2.05, -4.6);
  smokeMeshA.userData.evidence = 'invented';
  smokeMeshA.userData.basis = 'Invented drifting fire-smoke veil beyond north window';
  const smokeMeshB = new Mesh(smokeGeoB, mats.smokeMatB);
  smokeMeshB.name = 'exterior_smoke_layer_b';
  smokeMeshB.position.set(WIN_CX, 2.45, -7.2);
  smokeMeshB.userData.evidence = 'invented';
  smokeMeshB.userData.basis = 'Invented far lingering smoke haze beyond north window';

  return { skyMesh, smokeMeshA, smokeMeshB, extraGeos };
}
