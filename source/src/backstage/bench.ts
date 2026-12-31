/** Intimate 19th-century stage carpenter's workbench (`src/backstage/bench.ts`).
 *  Scribed legs resting flush on the raked 1/24 stage deck, screw vise, offcuts, saw-horse,
 *  and close-up craft details: mortised workpiece, curled wood shavings, curved wooden molding
 *  template, chalk lump, traditional wooden smoothing plane, and mallet. Zero modern details. */
import { Group, Mesh, type BufferGeometry } from 'three';
import type { Quality } from '../contracts';
import {
  applyMetricBoxUVs,
  clamp01,
  makeBox,
  makeCyl,
  makeStrut,
  makeTube,
  mergeColored,
  stageFloorY,
  tagEvidence,
} from './geom';
import type { BackstageMaterials } from './materials';

const BASIS =
  '19th-century stage carpenter workbench, wooden smoothing plane, molding template, shavings and chalk; invented period detail';

export const BENCH_ANCHOR = Object.freeze({ x: -4.85, z: -17.35, yaw: -0.22 });
const BENCH_W = 1.92;
const BENCH_D = 0.72;
const TOP_H = 0.86; // Above floor at anchor center
const TOP_THICK = 0.078;

const OAK_DARK = 0x5c3e24;
const OAK_MID = 0x7c5534;
const OAK_SLAB = 0x9b7246;
const BEECH = 0xc39962;
const SHAVING = 0xe3ca98;
const TEMPLATE_OLD = 0x8f6b43;
const CHALK_WHITE = 0xf2eee3;
const BLADE_STEEL = 0x383e45;

export interface BenchBuild {
  group: Group;
  benchBody: Mesh;
  benchCraft: Mesh;
  geometries: BufferGeometry[];
  apply(fallStage: number): void;
}

export function buildBench(mats: BackstageMaterials, quality: Quality): BenchBuild {
  const high = quality === 'high';
  const group = new Group();
  group.name = 'backstage_bench';

  const anchorY = stageFloorY(BENCH_ANCHOR.z);
  group.position.set(BENCH_ANCHOR.x, anchorY, BENCH_ANCHOR.z);
  group.rotation.y = BENCH_ANCHOR.yaw;

  const geometries: BufferGeometry[] = [];
  const track = (g: BufferGeometry) => {
    geometries.push(g);
    return g;
  };

  // Helper: convert bench-local (lx, lz) to exact world floor height offset relative to anchorY
  const cosY = Math.cos(BENCH_ANCHOR.yaw);
  const sinY = Math.sin(BENCH_ANCHOR.yaw);
  const localFloorY = (lx: number, lz: number): number => {
    const wz = BENCH_ANCHOR.z - lx * sinY + lz * cosY;
    return stageFloorY(wz) - anchorY;
  };

  // --- 1. Heavy Oak Workbench Body (legs individually scribed to exact raked floor!) ---
  const body: BufferGeometry[] = [];
  const topBotY = TOP_H - TOP_THICK;

  // Thick planked oak slab worktop (level relative to gravity)
  body.push(makeBox(BENCH_W, TOP_THICK, BENCH_D, 0, TOP_H - TOP_THICK * 0.5, 0, OAK_SLAB));
  // Front tool well lip & recessed apron rail
  body.push(makeBox(BENCH_W - 0.08, 0.095, 0.045, 0, topBotY - 0.045, BENCH_D * 0.5 - 0.08, OAK_DARK));
  body.push(makeBox(BENCH_W - 0.08, 0.095, 0.045, 0, topBotY - 0.045, -BENCH_D * 0.5 + 0.08, OAK_DARK));

  const legXs = [-BENCH_W * 0.5 + 0.14, BENCH_W * 0.5 - 0.14];
  const legZs = [-BENCH_D * 0.5 + 0.11, BENCH_D * 0.5 - 0.11];
  for (const lx of legXs) {
    for (const lz of legZs) {
      const fy = localFloorY(lx, lz);
      const legH = topBotY - fy;
      body.push(makeBox(0.095, legH, 0.095, lx, fy + legH * 0.5, lz, OAK_DARK));
    }
    // Side lower stretcher
    const fy0 = localFloorY(lx, legZs[0]);
    const fy1 = localFloorY(lx, legZs[1]);
    body.push(makeStrut(lx, fy0 + 0.22, legZs[0], lx, fy1 + 0.22, legZs[1], 0.068, 0.082, OAK_MID));
  }
  // Long rear stretcher & low planked offcut shelf
  const shelfY = 0.24;
  body.push(makeBox(BENCH_W - 0.34, 0.042, BENCH_D - 0.28, 0, shelfY, 0, OAK_MID));
  // Timber offcuts stacked neatly on lower shelf
  body.push(makeBox(0.68, 0.06, 0.12, -0.32, shelfY + 0.052, 0.04, BEECH, 0, 0.10, 0));
  body.push(makeBox(0.56, 0.055, 0.10, 0.36, shelfY + 0.049, -0.06, OAK_SLAB, 0, -0.14, 0));

  // Front wooden screw vise jaw + wooden screw + turned handle
  const viseX = -0.54;
  const viseZ = BENCH_D * 0.5 + 0.048;
  body.push(makeBox(0.32, 0.24, 0.068, viseX, TOP_H - 0.115, viseZ, OAK_MID));
  body.push(makeCyl(0.026, 0.026, 0.22, 10, viseX, TOP_H - 0.14, viseZ - 0.04, BEECH, Math.PI * 0.5));
  body.push(makeCyl(0.015, 0.015, 0.28, 8, viseX, TOP_H - 0.14, viseZ + 0.065, BEECH, 0, 0, 0.42));

  // Wooden bench dog peg
  body.push(makeBox(0.036, 0.08, 0.036, -0.62, TOP_H + 0.022, 0.08, OAK_DARK));

  // Small grounded wooden saw-horse beside bench (local x = +1.36, z = -0.15)
  const shX = 1.38;
  const shZ = -0.18;
  const shTop = 0.56;
  body.push(makeBox(0.76, 0.075, 0.085, shX, shTop, shZ, OAK_MID));
  for (const sx of [-0.28, 0.28]) {
    for (const sz of [-0.18, 0.18]) {
      const fx = shX + sx * 1.1;
      const fz = shZ + sz;
      const fy = localFloorY(fx, fz);
      body.push(makeStrut(shX + sx, shTop - 0.02, shZ, fx, fy, fz, 0.052, 0.052, OAK_DARK));
    }
  }

  const benchBody = new Mesh(track(applyMetricBoxUVs(mergeColored(body), 1.1)), mats.timber);
  benchBody.name = 'bench_body';
  benchBody.castShadow = true;
  benchBody.receiveShadow = true;
  group.add(benchBody);

  // --- 2. Expressive Close-Up Carpenter Craft Details (bench_craft) ---
  const craft: BufferGeometry[] = [];
  const yTop = TOP_H;

  // (a) Mortised wooden flat-frame corner workpiece (заготовка) held flush on top
  craft.push(makeBox(0.78, 0.038, 0.082, -0.22, yTop + 0.019, 0.08, BEECH, 0, 0.06, 0));
  craft.push(makeBox(0.082, 0.038, 0.42, -0.55, yTop + 0.019, -0.09, BEECH, 0, 0.06, 0));
  // Corner lap joint rebate plate
  craft.push(makeBox(0.11, 0.014, 0.11, -0.54, yTop + 0.045, 0.08, TEMPLATE_OLD, 0, 0.06, 0));

  // (b) Traditional 19th-century wooden smoothing plane (рубанок) with tote, wedge & steel blade
  const plX = 0.08;
  const plZ = 0.14;
  const plRot = -0.34;
  const pBox = (w: number, h: number, d: number, ox: number, oy: number, oz: number, col: number, rz = 0) => {
    const g = makeBox(w, h, d, ox, oy, oz, col, 0, 0, rz);
    g.rotateY(plRot);
    g.translate(plX, yTop, plZ);
    return g;
  };
  craft.push(pBox(0.24, 0.052, 0.068, 0, 0.026, 0, BEECH));
  // Sloped steel blade iron emerging cleanly from throat
  craft.push(pBox(0.007, 0.088, 0.044, 0.014, 0.052, 0, BLADE_STEEL, -0.68));
  // Wooden locking wedge behind iron
  craft.push(pBox(0.020, 0.074, 0.034, -0.008, 0.055, 0, OAK_DARK, -0.62));
  // Rear carved tote handle
  craft.push(pBox(0.030, 0.080, 0.024, -0.088, 0.072, 0, OAK_MID, 0.24));
  // Front rounded horn knob
  craft.push(makeCyl(0.017, 0.021, 0.048, 8, plX + Math.cos(plRot) * 0.082, yTop + 0.064, plZ - Math.sin(plRot) * 0.082, OAK_MID));

  // (c) Curled pale wood shavings (стружка) scattered around plane & workpiece
  const shavingCount = high ? 7 : 4;
  for (let i = 0; i < shavingCount; i++) {
    const ang = i * 1.15 + 0.3;
    const sx = -0.02 + Math.cos(ang) * (0.18 + (i % 3) * 0.11);
    const sz = 0.02 + Math.sin(ang) * (0.12 + (i % 2) * 0.09);
    const r0 = 0.022 + (i % 3) * 0.006;
    const pts: Array<[number, number, number]> = [];
    for (let k = 0; k < 7; k++) {
      const a = k * 0.85 + i;
      const rad = r0 * (1 - k * 0.08);
      pts.push([sx + Math.cos(a) * rad, yTop + 0.009 + k * 0.004, sz + Math.sin(a) * rad]);
    }
    craft.push(makeTube(pts, high ? 12 : 7, 0.007, 4, SHAVING));
  }

  // (d) Old curved wooden architectural molding template (лекало)
  const tmX = 0.56;
  const tmZ = -0.10;
  const tmSegs = high ? 10 : 7;
  for (let i = 0; i < tmSegs; i++) {
    const t = i / (tmSegs - 1);
    const x = tmX - 0.24 + t * 0.48;
    const z = tmZ + Math.sin(t * Math.PI) * 0.14;
    const yaw = Math.atan2(Math.cos(t * Math.PI) * 0.14 * Math.PI, 0.48);
    craft.push(makeBox(0.085, 0.018, 0.095, x, yTop + 0.009, z, TEMPLATE_OLD, 0, -yaw, 0));
  }
  // Curved template spine lip
  craft.push(makeBox(0.50, 0.018, 0.042, tmX, yTop + 0.009, tmZ - 0.03, OAK_DARK, 0, 0.08, 0));

  // (e) Faceted lump of white carpenter's chalk (мел) + faint chalk rub patch
  craft.push(makeBox(0.068, 0.034, 0.044, 0.42, yTop + 0.017, 0.21, CHALK_WHITE, 0.08, 0.52, -0.05));
  craft.push(makeBox(0.038, 0.022, 0.030, 0.49, yTop + 0.011, 0.24, CHALK_WHITE, 0, -0.3, 0));

  // (f) Traditional wooden carpenter's mallet (киянка) angled clearly across corner
  const mX = 0.68;
  const mZ = 0.18;
  craft.push(makeBox(0.13, 0.078, 0.078, mX, yTop + 0.039, mZ, OAK_DARK, 0, 0.85, 0));
  craft.push(makeCyl(0.014, 0.018, 0.26, 8, mX - 0.09, yTop + 0.035, mZ - 0.07, BEECH, Math.PI * 0.5, 0, 0.85));

  const benchCraft = new Mesh(track(mergeColored(craft)), mats.craftWood);
  benchCraft.name = 'bench_craft';
  benchCraft.castShadow = true;
  benchCraft.receiveShadow = true;
  group.add(benchCraft);

  tagEvidence(group, 'invented', BASIS);

  const apply = (fallStage: number): void => {
    const f = clamp01(fallStage);
    if (f <= 1e-4) {
      group.position.set(BENCH_ANCHOR.x, anchorY, BENCH_ANCHOR.z);
      group.rotation.set(0, BENCH_ANCHOR.yaw, 0);
      benchCraft.position.set(0, 0, 0);
      benchCraft.rotation.set(0, 0, 0);
      return;
    }

    const k = f * f * (3 - 2 * f);
    // Bench slumps slightly on buckled end while staying strictly >= stageFloorY(z)
    const tiltZ = 0.10 * k;
    const yLift = Math.sin(tiltZ) * (BENCH_W * 0.5 + 0.7) + 0.03 * k;
    group.position.set(BENCH_ANCHOR.x, anchorY + yLift, BENCH_ANCHOR.z);
    group.rotation.set(0.03 * k, BENCH_ANCHOR.yaw, -tiltZ);

    // Loose tools slide slightly downhill along top (staying atop bench surface)
    benchCraft.position.set(0.08 * k, 0.005 * k, 0.03 * k);
    benchCraft.rotation.set(0, 0.05 * k, 0);
  };

  return { group, benchBody, benchCraft, geometries, apply };
}
