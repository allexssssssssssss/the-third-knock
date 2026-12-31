/** Reverse working backs of the existing Romantic wings and backdrop from src/theatre/stage.ts.
 *  Coarse stitched linen, faded non-letter chalk marks, stiles, toggles, diagonal braces,
 *  hinged raking stage-braces anchored to floor irons and stacked cast-iron stage weights.
 *  Zero claim to represent an authentic Jeanne d'Arc set. */
import { Group, Mesh, Vector3, type BufferGeometry, type Matrix4, type Object3D } from 'three';
import { Brace, FlatBatch, FlatBearing, bindFronts, spans } from './flatBearings';
import type { Quality } from '../contracts';
import {
  RAKE_ANGLE,
  applyMetricBoxUVs,
  clamp01,
  makeBackCanvasQuad,
  makeBox,
  makeStrut,
  mergeColored,
  stageFloorY,
  tagEvidence,
} from './geom';
import type { BackstageMaterials } from './materials';

const BASIS =
  'Reconstructed reverse carpentry matched to src/theatre/stage.ts wing and backdrop planes; not claimed as an authentic 1873 Jeanne d Arc set';

export const WING_DEPTHS = [-3.2, -7.2, -11.4, -15.6] as const;
export const WING_W = 3.2;
export const WING_H = 10.6;
export const BACKDROP_Z = -19.5;
export const BACKDROP_W = 14.8;
export const BACKDROP_H = 12.6;

export function wingInnerX(index: number): number {
  return 5.05 - index * 0.36;
}

const PINE_LIGHT = 0xb58d5e;
const PINE_MID = 0x916b43;
const OAK_DARK = 0x624429;
const OAK_GUSSET = 0x7a5634;
const IRON_WEIGHT = 0x34393f;
const IRON_SHOE = 0x454b52;
const SANDBAG = 0x8e7c5d;

export interface FlatsBuild {
  group: Group;
  leftGroup: Group;
  rightGroup: Group;
  backdropGroup: Group;
  geometries: BufferGeometry[];
  apply(fallStage: number): void;
  releasePaint(): void;
}

function addWingBackside(
  side: -1 | 1,
  index: number,
  canvasParts: BufferGeometry[],
  woodParts: BufferGeometry[],
  ironParts: BufferGeometry[],
  high: boolean,
  row: FlatBearing,
  motion: Map<BufferGeometry, Matrix4>,
): void {
  const woodStart = woodParts.length;
  const wz = WING_DEPTHS[index];
  const wy = stageFloorY(wz);
  const inner = wingInnerX(index);
  const cx = side * (inner + WING_W * 0.5);
  const xMin = cx - WING_W * 0.5;
  const xMax = cx + WING_W * 0.5;
  const frameZ = wz - 0.19; // Clears stage.ts painted plane (wz) and high frame ([wz-0.16, wz-0.04])
  const frameD = 0.056;
  const stileW = 0.095;
  const innerW = WING_W - stileW * 2;

  // 1. Reverse coarse stitched linen quad facing -Z (inset cleanly inside front edges)
  canvasParts.push(
    makeBackCanvasQuad(
      WING_W - 0.08,
      WING_H - 0.08,
      cx,
      wy + WING_H * 0.5,
      wz - 0.028,
      0.01,
      0.01,
      0.99,
      0.99,
    ),
  );

  // 2. Perimeter stiles, bottom & top rails
  woodParts.push(makeBox(stileW, WING_H, frameD, xMin + stileW * 0.5, wy + WING_H * 0.5, frameZ, PINE_MID));
  woodParts.push(makeBox(stileW, WING_H, frameD, xMax - stileW * 0.5, wy + WING_H * 0.5, frameZ, PINE_MID));
  woodParts.push(makeBox(innerW, 0.11, frameD, cx, wy + 0.055, frameZ, OAK_DARK));
  woodParts.push(makeBox(innerW, 0.11, frameD, cx, wy + WING_H - 0.055, frameZ, OAK_DARK));

  // 3. Horizontal toggle bars (2.6, 5.3, 8.0 m above floor)
  const toggles = [2.6, 5.3, 8.0];
  for (const ty of toggles) {
    woodParts.push(makeBox(innerW, 0.082, frameD * 0.9, cx, wy + ty, frameZ, PINE_LIGHT));
  }

  // 4. Diagonal timber corner braces across bottom & upper bays
  woodParts.push(makeStrut(xMin + stileW, wy + 0.12, frameZ - 0.008, xMax - stileW, wy + 2.55, frameZ - 0.008, 0.068, 0.04, PINE_LIGHT));
  woodParts.push(makeStrut(xMax - stileW, wy + 5.36, frameZ - 0.008, xMin + stileW, wy + 7.94, frameZ - 0.008, 0.064, 0.038, PINE_LIGHT));
  if (high) {
    woodParts.push(makeStrut(xMin + stileW, wy + 2.66, frameZ - 0.008, xMax - stileW, wy + 5.24, frameZ - 0.008, 0.06, 0.036, PINE_MID));
  }

  // 5. Corner & toggle plywood/oak gusset plates (fastening back side of rails)
  for (const sx of [-1, 1]) {
    const gx = cx + sx * (WING_W * 0.5 - 0.16);
    for (const gy of [wy + 0.16, wy + WING_H - 0.16]) {
      woodParts.push(makeBox(0.20, 0.20, 0.018, gx, gy, frameZ - frameD * 0.5 - 0.009, OAK_GUSSET));
    }
    if (high) {
      for (const ty of toggles) {
        woodParts.push(makeBox(0.16, 0.14, 0.016, gx, wy + ty, frameZ - frameD * 0.5 - 0.008, OAK_GUSSET));
      }
    }
  }

  motion.set(canvasParts[canvasParts.length - 1], row.body);
  for (let j = woodStart; j < woodParts.length; j++) {
    if (j < woodStart + 3) {
      row.fitToe(woodParts[j]);
      woodParts[j].computeVertexNormals();
    }
    motion.set(woodParts[j], row.body);
  }

  // 6. Hinged raking timber stage-braces (опорные подкосы) with floor irons & stage weights (грузики)
  // On Wing 3 left (index=3, side=-1), shift outer brace slightly inward so it stays >1.0 m clear of workbench.
  const braceOffsets =
    side === -1 && index === 3
      ? [cx + 0.88]
      : high
        ? [cx - 0.92, cx + 0.92]
        : [cx + side * 0.65];

  for (let bi = 0; bi < braceOffsets.length; bi++) {
    const bx = braceOffsets[bi];
    const topY = wy + (bi === 0 ? 3.25 : 2.75);
    const zFoot = wz - 1.48;
    const yAt = (z: number, height: number) => stageFloorY(z) + height / Math.cos(RAKE_ANGLE);

    // Keep both ends of a solid pole attached. A sliding hook bears on
    // a guide across the lower toggle. Its shoe is bolted to the rake.
    const pinZ = zFoot + .09;
    const pin = new Vector3(bx, yAt(pinZ, .058), pinZ);
    const top = new Vector3(bx, topY, frameZ - .084);
    const brace = new Brace(top, pin);
    row.braces.push(brace);
    const guide = makeBox(.088, 1.40, .032, bx, wy + 2.71, frameZ - .044, OAK_GUSSET);
    const hook = makeBox(.16, .22, .075, bx, topY, frameZ - .0975, OAK_DARK);
    const pole = makeStrut(bx, topY, top.z, bx, pin.y, pin.z, .068, .068, PINE_LIGHT);
    woodParts.push(guide, hook, pole);
    motion.set(guide, row.body);
    motion.set(hook, brace.head);
    motion.set(pole, brace.rod);

    // The top of the iron is 28 mm above the boards, along their normal.
    // The pin sits just clear of the weights at the downstage end.
    ironParts.push(makeBox(.24, .028, .36, bx, yAt(zFoot - .03, .014), zFoot - .03, IRON_SHOE, RAKE_ANGLE));
    ironParts.push(makeBox(.105, .06, .105, bx, pin.y, pin.z, IRON_SHOE, RAKE_ANGLE));
    for (let wi = 0; wi < (high ? 3 : 2); wi++) {
      ironParts.push(makeBox(.26, .055, .22, bx, yAt(zFoot - .08, .0555 + wi * .055), zFoot - .08, IRON_WEIGHT, RAKE_ANGLE));
    }
    if (high && bi === 0) {
      const bag = makeBox(.32, .11, .20, 0, 0, 0, SANDBAG, 0, .18);
      bag.rotateX(RAKE_ANGLE).translate(bx + side * .32, yAt(zFoot - .04, .055), zFoot - .04);
      woodParts.push(bag);
    }
  }

  const cleat = makeBox(.12, .14, .045, cx, wy + .12, frameZ - .04, IRON_SHOE);
  ironParts.push(cleat);
  motion.set(cleat, row.body);
}

export function buildFlats(mats: BackstageMaterials, quality: Quality, theatre?: Object3D): FlatsBuild {
  const high = quality === 'high';
  const group = new Group();
  group.name = 'backstage_flats';

  // Preserve the original material-space origins. The merged buffers
  // describe motion about the four individual bearings on each side.
  const leftPivotZ = -9.4;
  const leftPivotX = -6.8;
  const leftPivotY = stageFloorY(leftPivotZ);
  const leftGroup = new Group();
  leftGroup.name = 'backstage_wings_left';
  leftGroup.position.set(leftPivotX, leftPivotY, leftPivotZ);

  const rightPivotZ = -9.4;
  const rightPivotX = 6.8;
  const rightPivotY = stageFloorY(rightPivotZ);
  const rightGroup = new Group();
  rightGroup.name = 'backstage_wings_right';
  rightGroup.position.set(rightPivotX, rightPivotY, rightPivotZ);

  const bdPivotY = stageFloorY(BACKDROP_Z);
  const backdropGroup = new Group();
  backdropGroup.name = 'backstage_backdrop';
  backdropGroup.position.set(0, bdPivotY, BACKDROP_Z);

  group.add(leftGroup, rightGroup, backdropGroup);

  const geometries: BufferGeometry[] = [];
  const track = (g: BufferGeometry) => {
    geometries.push(g);
    return g;
  };

  const bearings: FlatBearing[] = [], batches: FlatBatch[] = [];
  const releases: (() => void)[] = [];

  // --- 1. Reverse Left & Right Wings ---
  for (const side of [-1, 1] as const) {
    const canvasParts: BufferGeometry[] = [];
    const woodParts: BufferGeometry[] = [];
    const ironParts: BufferGeometry[] = [];

    const motion = new Map<BufferGeometry, Matrix4>();
    const rows = WING_DEPTHS.map((z, i) => new FlatBearing(side, i, wingInnerX(i), z));
    bearings.push(...rows);
    for (const row of rows) {
      addWingBackside(side, row.index, canvasParts, woodParts, ironParts, high, row, motion);
    }
    if (theatre) bindFronts(theatre, side === -1 ? 'left' : 'right', rows, batches, releases);

    const px = side === -1 ? leftPivotX : rightPivotX;
    const py = side === -1 ? leftPivotY : rightPivotY;
    const pz = side === -1 ? leftPivotZ : rightPivotZ;
    const target = side === -1 ? leftGroup : rightGroup;
    const prefix = side === -1 ? 'wings_left' : 'wings_right';

    const merge = (parts: BufferGeometry[]) => {
      const ranges = spans(parts, motion);
      for (const p of parts) p.translate(-px, -py, -pz);
      const merged = mergeColored(parts);
      batches.push(new FlatBatch(merged, ranges, target.position));
      return merged;
    };

    const canvasMesh = new Mesh(track(merge(canvasParts)), mats.linenBack);
    canvasMesh.name = `${prefix}_canvas`;
    canvasMesh.receiveShadow = true;
    target.add(canvasMesh);

    if (high) {
      const woodMesh = new Mesh(track(applyMetricBoxUVs(merge(woodParts), 1.4)), mats.timber);
      woodMesh.name = `${prefix}_wood`;
      woodMesh.castShadow = true;
      woodMesh.receiveShadow = true;

      const ironMesh = new Mesh(track(merge(ironParts)), mats.iron);
      ironMesh.name = `${prefix}_iron`;
      ironMesh.castShadow = true;
      target.add(woodMesh, ironMesh);
    } else {
      const mergedWood = new Mesh(
        track(applyMetricBoxUVs(merge([...woodParts, ...ironParts]), 1.4)),
        mats.timber,
      );
      mergedWood.name = `${prefix}_wood`;
      mergedWood.receiveShadow = true;
      target.add(mergedWood);
    }
  }

  // --- 2. Reverse Backdrop ---
  const bdCanvas: BufferGeometry[] = [];
  const bdWood: BufferGeometry[] = [];
  const bdZ = BACKDROP_Z - 0.036;

  bdCanvas.push(
    makeBackCanvasQuad(
      BACKDROP_W - 0.12,
      BACKDROP_H - 0.12,
      0,
      BACKDROP_H * 0.5,
      bdZ - BACKDROP_Z,
      0,
      0,
      1,
      1,
    ),
  );

  // Top, upper-mid, mid, lower-mid, bottom oak battens + vertical seam cleats
  const battenHeights = [0.10, 3.2, 6.4, 9.5, BACKDROP_H - 0.10];
  for (const bh of battenHeights) {
    bdWood.push(makeBox(BACKDROP_W - 0.1, 0.12, 0.085, 0, bh, -0.095, OAK_DARK));
  }
  const cleatXs = high ? [-6.8, -3.4, 0, 3.4, 6.8] : [-6.6, 0, 6.6];
  for (const cx of cleatXs) {
    bdWood.push(makeBox(0.095, BACKDROP_H - 0.24, 0.065, cx, BACKDROP_H * 0.5, -0.085, PINE_MID));
  }
  // Grounded floor chocks anchoring bottom roller batten flush on raked stage deck
  for (const cx of [-5.8, -2.0, 2.0, 5.8]) {
    bdWood.push(makeBox(0.32, 0.14, 0.36, cx, 0.07, -0.22, OAK_GUSSET));
  }

  if (high) {
    const bdCanvasMesh = new Mesh(track(mergeColored(bdCanvas)), mats.linenBack);
    bdCanvasMesh.name = 'backdrop_back_canvas';
    bdCanvasMesh.receiveShadow = true;
    const bdWoodMesh = new Mesh(track(applyMetricBoxUVs(mergeColored(bdWood), 1.8)), mats.timber);
    bdWoodMesh.name = 'backdrop_back_wood';
    bdWoodMesh.castShadow = true;
    bdWoodMesh.receiveShadow = true;
    backdropGroup.add(bdCanvasMesh, bdWoodMesh);
  } else {
    // Low quality merges battens (vertex-colored oak) into backdrop_back to hit exact 13 draws total.
    const bdMerged = new Mesh(track(mergeColored([...bdCanvas, ...bdWood])), mats.linenBack);
    bdMerged.name = 'backdrop_back';
    bdMerged.receiveShadow = true;
    backdropGroup.add(bdMerged);
  }

  tagEvidence(group, 'estimate', BASIS);

  let lastFall = -1;
  const apply = (fallStage: number): void => {
    const f = clamp01(fallStage);
    if (lastFall === f) return;
    lastFall = f;
    for (const row of bearings) row.pose(f);
    for (const batch of batches) batch.pose();

    if (f <= 1e-4) {
      backdropGroup.position.set(0, bdPivotY, BACKDROP_Z);
      backdropGroup.rotation.set(0, 0, 0);
      return;
    }
    const k = f * f * (3 - 2 * f);

    // Backdrop slumps slightly downstage (+Z) from top while staying strictly ahead of rear wall (-24.0)
    const bdTiltX = 0.14 * k;
    const bdTiltZ = 0.04 * k;
    const bdLift = Math.sin(bdTiltX) * 0.45 + Math.sin(bdTiltZ) * (BACKDROP_W * 0.5) + 0.04 * k;
    backdropGroup.position.set(0, bdPivotY + bdLift, BACKDROP_Z + 0.25 * k);
    backdropGroup.rotation.set(bdTiltX, 0, -bdTiltZ);
  };

  const releasePaint = () => {
    for (const restore of releases) restore();
    releases.length = 0;
  };
  return { group, leftGroup, rightGroup, backdropGroup, geometries, apply, releasePaint };
}
