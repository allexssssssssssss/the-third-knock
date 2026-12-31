/** Articulated 19th-century counterweight fly-tackle system (`src/backstage/rigging.ts`).
 *  Overhead oak loft bridge anchored into existing fly galleries, 4 rotating grooved sheaves,
 *  continuous hemp rope branches from bridle eyes to sheaves to double head-block to counterweight
 *  arbor to floor return pulley to oak pinrail, and a movable Romantic painted scenic fragment. */
import {
  BufferAttribute,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Sphere,
  Vector3,
  type BufferGeometry,
} from 'three';
import type { Quality } from '../contracts';
import {
  applyMetricBoxUVs,
  clamp01,
  makeBackCanvasQuad,
  makeBox,
  makeCanvasQuad,
  makeCyl,
  makeLathe,
  makeStrut,
  mergeColored,
  stageFloorY,
  tagEvidence,
} from './geom';
import type { BackstageMaterials } from './materials';
import {
  RIG_Z, RIG_Z_B, PIECE_CX, PIECE_W, PIECE_H, PIECE_BOT_MIN, PIECE_BOT_MAX, RIG_TRAVEL,
  RIG_EYE_A_X, RIG_EYE_B_X, RIG_SHEAVE_R, RIG_SHEAVE_Y, RIG_HEAD_X, RIG_ARBOR_X,
  RIG_ARBOR_H, RIG_ARBOR_TOP_AT_ZERO, RIG_RETURN_Y, RIG_PINRAIL_X, RIG_PINRAIL_Y,
  RIG_PINRAIL_Z_A, RIG_PINRAIL_Z_B,
  Z_MID, EYE_HEIGHT, RAIL_DEPTH, RAIL_Z, RETURN_HEIGHT,
} from './flyLayout';
import { FlyMotion, FLY_LINKS, SNAP_A, SNAP_B } from './flyMotion';
import { addFlyStay, bindFlyStay } from './flyStay';

export {
  RIG_Z, RIG_Z_B, PIECE_CX, PIECE_W, PIECE_H, PIECE_BOT_MIN, PIECE_BOT_MAX, RIG_TRAVEL,
  RIG_EYE_A_X, RIG_EYE_B_X, RIG_SHEAVE_R, RIG_SHEAVE_Y, RIG_HEAD_X, RIG_ARBOR_X,
  RIG_ARBOR_H, RIG_ARBOR_TOP_AT_ZERO, RIG_RETURN_Y, RIG_PINRAIL_X, RIG_PINRAIL_Y,
  RIG_PINRAIL_Z_A, RIG_PINRAIL_Z_B,
};

const BASIS =
  '19th-century French counterweight fly-tackle and hemp pinrail reconstruction; invented backstage mechanism';

const ROPE_COUNT = 9;
const SHEAVE_COUNT = 4;

export interface RopeSegment {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  radius: number;
}

export interface RiggingKinematics {
  lift: number;
  pieceBotY: number;
  eyeY: number;
  arborTopY: number;
  arborBotY: number;
  sheaveAngle: number;
  totalWorkingRopeLen: number;
  ropes: readonly RopeSegment[];
}

/** Exact closed-form absolute kinematics of the fly tackle (zero drift, pure f(lift)). */
export function solveRiggingKinematics(rawLift: number): RiggingKinematics {
  const lift = clamp01(rawLift);
  const pieceBotY = PIECE_BOT_MIN + RIG_TRAVEL * lift;
  const eyeY = pieceBotY + EYE_HEIGHT;
  const arborTopY = RIG_ARBOR_TOP_AT_ZERO - RIG_TRAVEL * lift;
  const arborBotY = arborTopY - RIG_ARBOR_H;
  const sheaveAngle = -(RIG_TRAVEL * lift) / RIG_SHEAVE_R;

  const topY = RIG_SHEAVE_Y + RIG_SHEAVE_R;
  const zMid = Z_MID;

  const dropA: RopeSegment = {
    ax: RIG_EYE_A_X,
    ay: eyeY,
    az: RIG_Z,
    bx: RIG_EYE_A_X,
    by: RIG_SHEAVE_Y,
    bz: RIG_Z,
    radius: 0.022,
  };
  const dropB: RopeSegment = {
    ax: RIG_EYE_B_X,
    ay: eyeY,
    az: RIG_Z_B,
    bx: RIG_EYE_B_X,
    by: RIG_SHEAVE_Y,
    bz: RIG_Z_B,
    radius: 0.022,
  };
  const horizA: RopeSegment = {
    ax: RIG_EYE_A_X + RIG_SHEAVE_R,
    ay: topY,
    az: RIG_Z,
    bx: RIG_HEAD_X,
    by: topY,
    bz: RIG_Z,
    radius: 0.022,
  };
  const horizB: RopeSegment = {
    ax: RIG_EYE_B_X + RIG_SHEAVE_R,
    ay: topY,
    az: RIG_Z_B,
    bx: RIG_HEAD_X,
    by: topY,
    bz: RIG_Z_B,
    radius: 0.022,
  };
  const arborUpA: RopeSegment = {
    ax: RIG_ARBOR_X,
    ay: RIG_SHEAVE_Y,
    az: RIG_Z,
    bx: RIG_ARBOR_X,
    by: arborTopY,
    bz: RIG_Z,
    radius: 0.022,
  };
  const arborUpB: RopeSegment = {
    ax: RIG_ARBOR_X,
    ay: RIG_SHEAVE_Y,
    az: RIG_Z_B,
    bx: RIG_ARBOR_X,
    by: arborTopY,
    bz: RIG_Z_B,
    radius: 0.022,
  };
  const returnLine: RopeSegment = {
    ax: RIG_ARBOR_X,
    ay: arborBotY,
    az: zMid,
    bx: RIG_ARBOR_X,
    by: RIG_RETURN_Y,
    bz: zMid,
    radius: 0.021,
  };
  const haulBranch: RopeSegment = {
    ax: RIG_ARBOR_X,
    ay: RIG_RETURN_Y,
    az: zMid,
    bx: RIG_PINRAIL_X,
    by: RIG_PINRAIL_Y,
    bz: RIG_PINRAIL_Z_A,
    radius: 0.019,
  };
  const activeTieBranch: RopeSegment = {
    ax: RIG_PINRAIL_X,
    ay: RIG_PINRAIL_Y,
    az: RIG_PINRAIL_Z_B,
    bx: RIG_ARBOR_X - 0.14,
    by: arborTopY,
    bz: RIG_Z - 0.08,
    radius: 0.019,
  };

  const lenA =
    Math.abs(dropA.by - dropA.ay) +
    Math.abs(horizA.bx - horizA.ax) +
    Math.abs(arborUpA.ay - arborUpA.by);
  const lenB =
    Math.abs(dropB.by - dropB.ay) +
    Math.abs(horizB.bx - horizB.ax) +
    Math.abs(arborUpB.ay - arborUpB.by);

  return {
    lift,
    pieceBotY,
    eyeY,
    arborTopY,
    arborBotY,
    sheaveAngle,
    totalWorkingRopeLen: lenA + lenB,
    ropes: [
      dropA,
      dropB,
      horizA,
      horizB,
      arborUpA,
      arborUpB,
      returnLine,
      haulBranch,
      activeTieBranch,
    ],
  };
}

export interface RiggingBuild {
  group: Group;
  staticWood: Mesh;
  sheavesInst: InstancedMesh;
  ropesInst: InstancedMesh;
  pieceGroup: Group;
  arborMesh: Mesh;
  geometries: BufferGeometry[];
  apply(lift: number, fallStage: number): void;
}

const OAK_DARK = 0x5c3e24;
const OAK_MID = 0x7e5633;
const OAK_LIGHT = 0xa07549;
const SHEAVE_WOOD = 0x93683b;
const IRON_DARK = 0x353b42;

// Scratch math objects (zero allocations in apply())
const _up = new Vector3(0, 1, 0);
const _pA = new Vector3();
const _pB = new Vector3();
const _mid = new Vector3();
const _dir = new Vector3();
const _quat = new Quaternion();
const _scl = new Vector3();
const _mat = new Matrix4();
const _zAxis = new Vector3(0, 0, 1);

function setCylinderBetween(
  inst: InstancedMesh,
  index: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  radius: number,
): void {
  _pA.set(ax, ay, az);
  _pB.set(bx, by, bz);
  _dir.subVectors(_pB, _pA);
  const len = Math.max(0.01, _dir.length());
  _mid.addVectors(_pA, _pB).multiplyScalar(0.5);
  _dir.multiplyScalar(1 / Math.max(1e-6, len));
  _quat.setFromUnitVectors(_up, _dir);
  _scl.set(radius, len, radius);
  _mat.compose(_mid, _quat, _scl);
  inst.setMatrixAt(index, _mat);
}

export function buildRigging(mats: BackstageMaterials, quality: Quality): RiggingBuild {
  const high = quality === 'high';
  const group = new Group();
  group.name = 'backstage_rigging';

  const geometries: BufferGeometry[] = [];
  const track = (g: BufferGeometry) => {
    geometries.push(g);
    return g;
  };

  // --- 1. Static Overhead Loft Bridge, Hangers, Guide Tower, Return Housing & Pinrail ---
  const wood: BufferGeometry[] = [];
  const zMid = Z_MID;
  const floorZ = stageFloorY(zMid);

  // Main transverse loft bridge beam anchored across stage galleries (|x| <= 9.6)
  wood.push(makeBox(19.2, 0.28, 0.26, 0, 11.65, zMid, OAK_DARK));
  wood.push(makeBox(19.2, 0.14, 0.30, 0, 11.46, zMid, OAK_MID));

  // Vertical timber hangers up to existing y=14.0 fly gallery decks (zero floating!)
  for (const sx of [-1, 1]) {
    wood.push(makeBox(0.20, 2.52, 0.22, sx * 9.05, 12.82, zMid, OAK_DARK));
    wood.push(makeStrut(sx * 9.05, 11.65, zMid, sx * 7.65, 11.65, zMid, 0.14, 0.14, OAK_MID));
    // Knee braces down to existing y=8.5 fly gallery decks
    wood.push(makeStrut(sx * 9.05, 8.60, zMid, sx * 8.15, 11.55, zMid, 0.16, 0.16, OAK_MID));
  }

  // Sheave cheek housings mounted cleanly beneath the loft bridge
  const sheavePositions: ReadonlyArray<readonly [number, number]> = [
    [RIG_EYE_A_X + RIG_SHEAVE_R, RIG_Z],
    [RIG_EYE_B_X + RIG_SHEAVE_R, RIG_Z_B],
    [RIG_HEAD_X, RIG_Z],
    [RIG_HEAD_X, RIG_Z_B],
  ];
  for (const [sx, sz] of sheavePositions) {
    wood.push(makeBox(0.42, 0.16, 0.036, sx, 11.34, sz - 0.036, OAK_DARK));
    wood.push(makeBox(0.42, 0.16, 0.036, sx, 11.34, sz + 0.036, OAK_DARK));
    wood.push(makeBox(0.08, 0.36, 0.09, sx, 11.30, sz, OAK_MID));
  }

  // Vertical oak counterweight guide tower anchored flush on stage floor (y=floorZ -> 11.65)
  const towerH = 11.65 - floorZ;
  for (const gz of [RIG_Z - 0.155, RIG_Z_B + 0.155]) {
    wood.push(makeBox(0.11, towerH, 0.11, RIG_ARBOR_X, floorZ + towerH * 0.5, gz, OAK_DARK));
  }
  // Base sole plate & bumper stop flush on raked floor
  wood.push(makeBox(0.48, 0.09, 0.68, RIG_ARBOR_X, floorZ + 0.045, zMid, OAK_DARK));
  wood.push(makeBox(0.32, 0.14, 0.30, RIG_ARBOR_X, floorZ + 0.16, zMid, OAK_MID));
  // Horizontal wall tie-backs into stage-right masonry (x = 10.95)
  for (const ty of [2.8, 5.8, 8.5, 11.5]) {
    // Bear on both outboard cheeks, keeping the iron carriage's travel clear.
    for (const gz of [zMid - 0.23, zMid + 0.23]) {
      wood.push(makeBox(2.25, 0.14, 0.105, 9.82, ty, gz, OAK_MID));
    }
  }
  // Floor return pulley housing block at y = RIG_RETURN_Y
  wood.push(makeBox(0.24, RETURN_HEIGHT, 0.20, RIG_ARBOR_X, RIG_RETURN_Y, zMid, OAK_DARK));
  wood.push(makeCyl(0.11, 0.11, 0.08, 12, RIG_ARBOR_X, RIG_RETURN_Y, zMid, SHEAVE_WOOD, Math.PI * 0.5));

  // Stage-right oak pinrail & 7 turned belaying pins (leaves >1.2 m clear aisle to wall and Wing 1/2!)
  const prMinZ = -10.35;
  const prMaxZ = -8.25;
  const prLen = prMaxZ - prMinZ;
  wood.push(makeBox(0.20, 0.12, prLen, RIG_PINRAIL_X, RIG_PINRAIL_Y, zMid, OAK_DARK));
  for (const pz of [prMinZ + 0.18, prMaxZ - 0.18]) {
    const fy = stageFloorY(pz);
    const postH = RIG_PINRAIL_Y - fy;
    wood.push(makeBox(0.12, postH, 0.12, RIG_PINRAIL_X, fy + postH * 0.5, pz, OAK_DARK));
    wood.push(makeBox(0.36, 0.07, 0.28, RIG_PINRAIL_X + 0.05, fy + 0.035, pz, OAK_MID));
  }
  for (let i = 0; i < 7; i++) {
    const pz = prMinZ + 0.22 + (i / 6) * (prLen - 0.44);
    wood.push(
      makeLathe(
        [
          [0.018, -0.14],
          [0.022, -0.02],
          [0.028, 0.05],
          [0.020, 0.11],
          [0.026, 0.18],
          [0.016, 0.24],
          [0.0, 0.25],
        ],
        high ? 10 : 7,
        RIG_PINRAIL_X,
        RIG_PINRAIL_Y + 0.04,
        pz,
        OAK_LIGHT,
      ),
    );
  }

  const staticWood = new Mesh(track(applyMetricBoxUVs(mergeColored(wood), 1.5)), mats.timber);
  staticWood.name = 'rig_static_wood';
  staticWood.castShadow = true;
  staticWood.receiveShadow = true;
  group.add(staticWood);

  // --- 2. Four Rotating Grooved Wooden Sheaves (InstancedMesh, 1 draw) ---
  const sheaveProfile = makeLathe(
    [
      [0.035, -0.028],
      [RIG_SHEAVE_R, -0.028],
      [RIG_SHEAVE_R - 0.025, 0.0],
      [RIG_SHEAVE_R, 0.028],
      [0.035, 0.028],
      [0.035, -0.028],
    ],
    high ? 18 : 12,
    0,
    0,
    0,
    SHEAVE_WOOD,
    Math.PI * 0.5,
  );
  const sheavesInst = new InstancedMesh(track(sheaveProfile), mats.timber, SHEAVE_COUNT);
  sheavesInst.name = 'rig_sheaves';
  sheavesInst.castShadow = true;
  group.add(sheavesInst);

  // --- 3. Continuous Articulated Hemp Rope Runs (InstancedMesh, 1 draw) ---
  const rBuf = new CylinderGeometry(1, 1, 1, high ? 8 : 6, 1, false).toNonIndexed();
  const ropeVerts = rBuf.getAttribute('position').count;
  const ropeCols = new Float32Array(ropeVerts * 3);
  for (let i = 0; i < ropeVerts; i++) {
    ropeCols[i * 3] = 0.94;
    ropeCols[i * 3 + 1] = 0.87;
    ropeCols[i * 3 + 2] = 0.72;
  }
  rBuf.setAttribute('color', new BufferAttribute(ropeCols, 3));
  const ropesInst = new InstancedMesh(track(rBuf), mats.hempRope, ROPE_COUNT + 2 * (FLY_LINKS - 1));
  // Three caches the initial instance bounds. Cover the full travel, including
  // a direct seek into the loose pose before a rewind to rehearsal.
  ropesInst.boundingSphere = new Sphere(new Vector3(3.9, 6, zMid), 8.6);
  ropesInst.name = 'rig_ropes';
  ropesInst.castShadow = true;
  group.add(ropesInst);

  // --- 4. Movable Counterweight Arbor (iron rack + stacked counterweights, 1 draw) ---
  const arborParts: BufferGeometry[] = [
    // Bottom & top iron plate bars
    makeBox(0.32, 0.055, 0.24, 0, -RIG_ARBOR_H + 0.0275, 0, IRON_DARK),
    makeBox(0.32, 0.055, 0.24, 0, -0.0275, 0, IRON_DARK),
    // Twin vertical iron tie-rods
    makeCyl(0.016, 0.016, RIG_ARBOR_H, 8, -0.12, -RIG_ARBOR_H * 0.5, 0, IRON_DARK),
    makeCyl(0.016, 0.016, RIG_ARBOR_H, 8, 0.12, -RIG_ARBOR_H * 0.5, 0, IRON_DARK),
    // Upper shackle rings aligned with rope A / rope B
    makeBox(0.06, 0.08, 0.04, 0, 0.03, RIG_Z - zMid, IRON_DARK),
    makeBox(0.06, 0.08, 0.04, 0, 0.03, RIG_Z_B - zMid, IRON_DARK),
  ];
  const plateCount = high ? 6 : 4;
  for (let i = 0; i < plateCount; i++) {
    const py = -RIG_ARBOR_H + 0.14 + i * ((RIG_ARBOR_H - 0.30) / plateCount);
    arborParts.push(makeBox(0.28, 0.085, 0.20, 0, py, 0, i % 2 === 0 ? 0x3b4148 : 0x2d3238));
  }
  const arborMesh = new Mesh(track(mergeColored(arborParts)), mats.iron);
  arborMesh.name = 'rig_arbor';
  arborMesh.castShadow = true;
  group.add(arborMesh);

  // --- 5. Movable Lifted Romantic Scenic Fragment ---
  const pieceGroup = new Group();
  pieceGroup.name = 'rig_piece_group';
  pieceGroup.position.set(PIECE_CX, PIECE_BOT_MIN, zMid);
  group.add(pieceGroup);

  const pieceFront = new Mesh(
    track(makeCanvasQuad(PIECE_W, PIECE_H, 0, PIECE_H * 0.5, 0.025, 0, 0, 1, 1)),
    mats.paintedPiece,
  );
  pieceFront.name = 'rig_piece_front';

  const frameParts: BufferGeometry[] = [
    makeBox(PIECE_W, 0.085, RAIL_DEPTH, 0, 0.0425, RAIL_Z, OAK_DARK),
    makeBox(PIECE_W, 0.085, 0.055, 0, PIECE_H - 0.0425, -0.028, OAK_DARK),
    makeBox(0.085, PIECE_H - 0.17, 0.055, -PIECE_W * 0.5 + 0.0425, PIECE_H * 0.5, -0.028, OAK_MID),
    makeBox(0.085, PIECE_H - 0.17, 0.055, PIECE_W * 0.5 - 0.0425, PIECE_H * 0.5, -0.028, OAK_MID),
    makeBox(PIECE_W - 0.17, 0.072, 0.048, 0, PIECE_H * 0.5, -0.026, OAK_LIGHT),
    makeStrut(-PIECE_W * 0.5 + 0.09, 0.09, -0.032, 0, PIECE_H - 0.09, -0.032, 0.055, 0.035, OAK_LIGHT),
    makeStrut(PIECE_W * 0.5 - 0.09, 0.09, -0.032, 0, PIECE_H - 0.09, -0.032, 0.055, 0.035, OAK_LIGHT),
    // Corner gusset blocks matching wing reverse carpentry
    makeBox(0.18, 0.18, 0.016, -PIECE_W * 0.5 + 0.14, 0.14, -0.054, OAK_DARK),
    makeBox(0.18, 0.18, 0.016, PIECE_W * 0.5 - 0.14, 0.14, -0.054, OAK_DARK),
    makeBox(0.18, 0.18, 0.016, -PIECE_W * 0.5 + 0.14, PIECE_H - 0.14, -0.054, OAK_DARK),
    makeBox(0.18, 0.18, 0.016, PIECE_W * 0.5 - 0.14, PIECE_H - 0.14, -0.054, OAK_DARK),
    // Bridle hanging eyes on top batten at exact RIG_EYE_A_X / RIG_EYE_B_X
    makeBox(0.06, 0.11, 0.045, RIG_EYE_A_X - PIECE_CX, PIECE_H + 0.02, RIG_Z - zMid, IRON_DARK),
    makeBox(0.06, 0.11, 0.045, RIG_EYE_B_X - PIECE_CX, PIECE_H + 0.02, RIG_Z_B - zMid, IRON_DARK),
  ];

  const stayCount = addFlyStay(frameParts, high);
  let moveStay: (angle: number) => void;
  const pieceBackGeo = makeBackCanvasQuad(PIECE_W - 0.04, PIECE_H - 0.04, 0, PIECE_H * 0.5, -0.004, 0, 0, 1, 1);

  if (high) {
    const pieceBack = new Mesh(track(pieceBackGeo), mats.linenBack);
    pieceBack.name = 'rig_piece_back';
    const pieceFrame = new Mesh(track(applyMetricBoxUVs(mergeColored(frameParts), 1.2)), mats.timber);
    moveStay = bindFlyStay(pieceFrame.geometry, stayCount);
    pieceFrame.name = 'rig_piece_frame';
    pieceFrame.castShadow = true;
    pieceGroup.add(pieceFront, pieceBack, pieceFrame);
  } else {
    const pieceBack = new Mesh(track(mergeColored([pieceBackGeo, ...frameParts])), mats.linenBack);
    pieceBack.name = 'rig_piece_back';
    moveStay = bindFlyStay(pieceBack.geometry, stayCount);
    pieceGroup.add(pieceFront, pieceBack);
  }

  tagEvidence(group, 'invented', BASIS);

  const motion = new FlyMotion();
  const fixed = solveRiggingKinematics(0).ropes;

  // Keep the original nine working runs on rehearsal. The freed side uses
  // its old instance plus an adjacent spare bank, B first and then A.
  const hang = (i: 0 | 1, start: number): void => {
    const seg = fixed[i];
    let x = seg.bx, y = seg.by, z = seg.bz;
    motion.freeLine(i === 0, x, z);
    for (let k = 0; k < FLY_LINKS; ++k) {
      const px = motion.points[3 * k], py = motion.points[3 * k + 1], pz = motion.points[3 * k + 2];
      setCylinderBetween(ropesInst, k ? start + k - 1 : i, px, py, pz, x, y, z, seg.radius);
      x = px;
      y = py;
      z = pz;
    }
  };

  const apply = (lift: number, fallStage: number): void => {
    if (!motion.set(lift, fallStage)) return;
    pieceGroup.position.set(motion.x, motion.y, motion.z);
    pieceGroup.rotation.set(motion.pitch, 0, motion.roll);
    moveStay(motion.stay);
    arborMesh.position.set(RIG_ARBOR_X, motion.arborTop, zMid);

    _quat.setFromAxisAngle(_zAxis, -motion.sheaveTravel / RIG_SHEAVE_R);
    _scl.set(1, 1, 1);
    for (let i = 0; i < SHEAVE_COUNT; i++) {
      _pA.set(sheavePositions[i][0], RIG_SHEAVE_Y, sheavePositions[i][1]);
      _mat.compose(_pA, _quat, _scl);
      sheavesInst.setMatrixAt(i, _mat);
    }
    sheavesInst.instanceMatrix.needsUpdate = true;

    let count = ROPE_COUNT;
    if (motion.seconds > SNAP_B) {
      hang(1, count);
      count += FLY_LINKS - 1;
    } else {
      setCylinderBetween(ropesInst, 1, RIG_EYE_B_X, motion.eyeAY, RIG_Z_B, RIG_EYE_B_X, RIG_SHEAVE_Y, RIG_Z_B, fixed[1].radius);
    }
    if (motion.seconds > SNAP_A) {
      hang(0, count);
      count += FLY_LINKS - 1;
    } else {
      setCylinderBetween(ropesInst, 0, motion.eyeAX, motion.eyeAY, RIG_Z, RIG_EYE_A_X, RIG_SHEAVE_Y, RIG_Z, fixed[0].radius);
    }
    for (let i = 2; i < ROPE_COUNT; ++i) {
      const seg = fixed[i];
      const ay = i === 6 ? motion.arborTop - RIG_ARBOR_H : seg.ay;
      const by = i === 4 || i === 5 || i === 8 ? motion.arborTop : seg.by;
      setCylinderBetween(ropesInst, i, seg.ax, ay, seg.az, seg.bx, by, seg.bz, seg.radius);
    }
    // Clear unused matrices too, so both a rewind and an A/B jump restore
    // the same buffers as a fresh build of the intact or partly torn rig.
    if (count < ropesInst.count) ropesInst.instanceMatrix.array.fill(0, count * 16);
    ropesInst.count = count;
    ropesInst.instanceMatrix.needsUpdate = true;
  };

  // Pre-seed lift=0 pose
  apply(0, 0);

  return { group, staticWood, sheavesInst, ropesInst, pieceGroup, arborMesh, geometries, apply };
}
