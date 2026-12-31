/** Site 2: Stage-right duty watch buckets/pike & manual twin-piston lever pump (x=7.84, z=-1.94).
 *  Precedent: Odéon Paris manual fire pump, water reserve and leather hose.
 *  All mechanical dimensions & linkages are reconstructed for the game variant. */
import {
  CubicBezierCurve3,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from 'three';
import {
  RAKE_ANGLE,
  clamp01,
  createRakedAnchor,
  makeBox,
  makeCyl,
  makeLathe,
  makeStrut,
  makeTube,
  mergeColored,
  smoothstep,
  tagEvidence,
} from './geom';
import type { ProtectionMaterials } from './materials';
import type { Quality } from '../contracts';
import {mountDelivery} from './delivery';
import {buildCooperage} from '../cooperage';
import {tank,waterCentre} from '../cooperage/section';

export const WATER_ANCHOR = Object.freeze({ x: 7.84, z: -1.94 });
const BASIS = 'Odéon Paris manual pump, water reserve and leather hose precedent; reconstructed mechanism';

// Exported kinematic constants for exact test verification (zero drift, pure f(time, delivery))
export const PUMP_HALF_SPAN_A = 0.24;
export const PUMP_ROD_LEN_L = 0.36;
export const PUMP_PIVOT_Y = 1.06;
export const PUMP_GLAND_TOP_Y = 0.58;
export const PUMP_PLUNGER_LEN = 0.30;
export const PUMP_STROKE_FREQ_HZ = 1.15;

export interface SideKinematics {
  rockerPinX: number;
  rockerPinY: number;
  wristX: number;
  wristY: number;
  rodMidX: number;
  rodMidY: number;
  rodAngleZ: number;
  rodLength: number;
  plungerTopY: number;
  plungerBotY: number;
}

export interface PumpKinematics {
  theta: number;
  left: SideKinematics;
  right: SideKinematics;
}

function solveSide(side: -1 | 1, theta: number): SideKinematics {
  const px = side * PUMP_HALF_SPAN_A * Math.cos(theta);
  const py = PUMP_PIVOT_Y + side * PUMP_HALF_SPAN_A * Math.sin(theta);
  const wx = side * PUMP_HALF_SPAN_A;
  const dx = px - wx;
  const dy = Math.sqrt(Math.max(1e-8, PUMP_ROD_LEN_L * PUMP_ROD_LEN_L - dx * dx));
  const wy = py - dy;
  const rodMidX = 0.5 * (px + wx);
  const rodMidY = 0.5 * (py + wy);
  const rodAngleZ = Math.atan2(py - wy, px - wx) - Math.PI * 0.5;
  return {
    rockerPinX: px,
    rockerPinY: py,
    wristX: wx,
    wristY: wy,
    rodMidX,
    rodMidY,
    rodAngleZ,
    rodLength: Math.hypot(px - wx, py - wy),
    plungerTopY: wy,
    plungerBotY: wy - PUMP_PLUNGER_LEN,
  };
}

/** Exact closed-form absolute kinematics of the twin-piston rocker pump.
 *  When delivery <= 1e-4, the pump is strictly still (theta === 0) for all time. */
export function solvePumpKinematics(time: number, rawDelivery: number): PumpKinematics {
  const d = clamp01(rawDelivery);
  let theta = 0;
  if (d > 1e-4) {
    const amp = (0.09 + 0.16 * d) * smoothstep(0, 0.05, d);
    theta = Math.sin(time * Math.PI * 2 * PUMP_STROKE_FREQ_HZ) * amp;
  }
  return {
    theta,
    left: solveSide(-1, theta),
    right: solveSide(1, theta),
  };
}

export interface WaterBuild {
  group: Group;
  watchGroup: Group;
  pumpGroup: Group;
  pumpRocker: Group;
  waterSurface: Mesh;
  pumpLocalPos: readonly [number, number, number];
  pumpLocalYaw: number;
  geometries: BufferGeometry[];
  apply(usePump: boolean, time: number, reserve: number, delivery: number, fallStage: number, isRuin: boolean): void;
}

const OAK_DARK = 0x563922;
const OAK_MID = 0x7a5434;
const OAK_LIGHT = 0x9c7249;
const OAK_STAVE = 0x89603d;
const IRON_DARK = 0x32373d;
const IRON_GUN = 0x454c54;
const BRASS_BRIGHT = 0xc99c49;
const BRASS_AGED = 0xa87f35;
const COPPER_DOME = 0xb56d42;
const LEATHER_DARK = 0x4b3324;
const LEATHER_TAR = 0x382820;

const _tmpMat = new Matrix4();
const _tmpPos = new Vector3();
const _tmpQuat = new Quaternion();
const _tmpScale = new Vector3(1, 1, 1);

function addLeatherBucket(
  bodyParts: BufferGeometry[],
  metalParts: BufferGeometry[],
  x: number,
  y: number,
  z: number,
  segs: number,
): void {
  // Tapered tarred leather body seated at local y
  bodyParts.push(
    makeLathe(
      [
        [0.0, 0.0],
        [0.105, 0.0],
        [0.135, 0.28],
        [0.125, 0.285],
        [0.098, 0.025],
      ],
      segs,
      x,
      y,
      z,
      LEATHER_TAR,
    ),
  );
  // Iron hoops + bail ears + arched bail handle
  metalParts.push(makeCyl(0.114, 0.110, 0.020, segs, x, y + 0.07, z, IRON_DARK, 0, 0, 0, true));
  metalParts.push(makeCyl(0.137, 0.133, 0.022, segs, x, y + 0.24, z, IRON_DARK, 0, 0, 0, true));
  metalParts.push(makeBox(0.022, 0.05, 0.018, x - 0.13, y + 0.285, z, IRON_GUN));
  metalParts.push(makeBox(0.022, 0.05, 0.018, x + 0.13, y + 0.285, z, IRON_GUN));
  const bailPts: Array<[number, number, number]> = [
    [x - 0.13, y + 0.30, z],
    [x - 0.09, y + 0.42, z],
    [x, y + 0.46, z],
    [x + 0.09, y + 0.42, z],
    [x + 0.13, y + 0.30, z],
  ];
  metalParts.push(makeTube(bailPts, 8, 0.008, 4, IRON_GUN));
}

function addFiremanPike(
  woodParts: BufferGeometry[],
  metalParts: BufferGeometry[],
  x: number,
  z: number,
  rx: number,
  rz: number,
): void {
  const shaft = makeCyl(0.020, 0.023, 2.38, 8, 0, 1.19, 0, OAK_MID);
  if (rx) shaft.rotateX(rx);
  if (rz) shaft.rotateZ(rz);
  const pos = shaft.getAttribute('position');
  let minY = Infinity;
  for (let i = 0; i < pos.count; i++) {
    const py = pos.getY(i);
    if (py < minY) minY = py;
  }
  const yLift = minY < 0 ? -minY : 0;
  shaft.translate(x, yLift, z);
  woodParts.push(shaft);

  const tx = (g: BufferGeometry): BufferGeometry => {
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    g.translate(x, yLift, z);
    return g;
  };
  metalParts.push(tx(makeCyl(0.025, 0.023, 0.14, 8, 0, 2.39, 0, IRON_DARK)));
  metalParts.push(tx(makeCyl(0.006, 0.020, 0.24, 6, 0, 2.57, 0, IRON_GUN)));
  // Curved forged iron hook spur (багор)
  metalParts.push(
    tx(
      makeTube(
        [
          [0, 2.40, 0],
          [0.08, 2.42, 0],
          [0.14, 2.36, 0],
          [0.12, 2.28, 0],
        ],
        8,
        0.011,
        5,
        IRON_GUN,
      ),
    ),
  );
}

export function buildWater(mats: ProtectionMaterials, quality: Quality): WaterBuild {
  const high = quality === 'high';
  const group = createRakedAnchor(WATER_ANCHOR.x, WATER_ANCHOR.z, 'protection_water');

  const watchGroup = new Group();
  watchGroup.name = 'water_watch_group';
  const pumpGroup = new Group();
  pumpGroup.name = 'water_pump_group';
  group.add(watchGroup, pumpGroup);

  const geometries: BufferGeometry[] = [];
  const track = (g: BufferGeometry) => {
    geometries.push(g);
    return g;
  };

  // --- 1. Default Duty Fire-Watch Station (buckets & fireman's pike, when water !== 'pump') ---
  const watchWood: BufferGeometry[] = [];
  const watchMetal: BufferGeometry[] = [];

  // Grounded oak bucket rack facing inward/upstage toward camera [3.48, 1.64, -2.71]
  watchWood.push(makeBox(0.11, 0.09, 1.38, -0.18, 0.045, -0.04, OAK_DARK));
  watchWood.push(makeBox(0.11, 0.09, 1.38, 0.34, 0.045, -0.04, OAK_DARK));
  for (const sz of [-0.62, 0.54]) {
    watchWood.push(makeBox(0.56, 0.075, 0.11, 0.08, 0.0375, sz, OAK_MID));
    watchWood.push(makeBox(0.09, 1.24, 0.09, 0.18, 0.62, sz, OAK_DARK));
    watchWood.push(makeStrut(0.18, 0.68, sz, -0.16, 0.08, sz, 0.07, 0.07, OAK_MID));
  }
  watchWood.push(makeBox(0.085, 0.10, 1.36, 0.18, 1.16, -0.04, OAK_MID));
  // Iron peg hooks holding hanging buckets
  for (const hz of [-0.34, 0.24]) {
    watchMetal.push(makeBox(0.14, 0.025, 0.025, 0.09, 1.16, hz, IRON_DARK));
    watchMetal.push(makeBox(0.025, 0.06, 0.025, 0.03, 1.19, hz, IRON_GUN));
  }
  // 2 hanging leather buckets on pegs + 3 resting flush on floor sill
  const bSeg = high ? 12 : 8;
  addLeatherBucket(watchWood, watchMetal, 0.03, 0.72, -0.34, bSeg);
  addLeatherBucket(watchWood, watchMetal, 0.03, 0.72, 0.24, bSeg);
  addLeatherBucket(watchWood, watchMetal, -0.22, 0.0, -0.44, bSeg);
  addLeatherBucket(watchWood, watchMetal, -0.26, 0.0, -0.02, bSeg);
  addLeatherBucket(watchWood, watchMetal, -0.16, 0.0, 0.38, bSeg);
  // Leaning fireman's pike/hook (багор) seated in notched rack cradle
  watchWood.push(makeBox(0.14, 0.06, 0.16, 0.22, 1.19, -0.70, OAK_LIGHT));
  addFiremanPike(watchWood, watchMetal, 0.26, -0.70, 0.06, 0.05);

  const watchWoodMesh = new Mesh(track(mergeColored(watchWood)), mats.oak);
  watchWoodMesh.name = 'water_watch_wood';
  watchWoodMesh.castShadow = true;
  watchWoodMesh.receiveShadow = true;
  const watchMetalMesh = new Mesh(track(mergeColored(watchMetal)), mats.iron);
  watchMetalMesh.name = 'water_watch_metal';
  watchGroup.add(watchWoodMesh, watchMetalMesh);

  // --- 2. Manual Twin-Piston Lever Pump, Coopered Tank & Leather Hose (water === 'pump') ---
  const tankX = tank.x;
  const tankZ = tank.z;
  const tankR = 0.56;
  const tankInnerR = 0.51;
  const tankSkidH = 0.10;

  const baseWood: BufferGeometry[] = [];
  const baseIron: BufferGeometry[] = [];
  const baseBrass: BufferGeometry[] = [];

  // Coopered oak water tank on dunnage skids
  for (const dz of [-0.30, 0.0, 0.30]) {
    baseWood.push(makeBox(1.04, tankSkidH, 0.12, tankX, tankSkidH * 0.5, tankZ + dz, OAK_DARK));
  }
  buildCooperage(quality,baseWood,baseIron);

  // Brass lower suction spigot & union flange exiting toward pump chest
  baseBrass.push(makeCyl(0.058, 0.058, 0.14, 10, tankX - tankR + 0.01, tankSkidH + 0.16, tankZ - 0.12, BRASS_AGED, 0, 0.22, Math.PI * 0.5));
  baseBrass.push(makeCyl(0.072, 0.072, 0.028, 10, tankX - tankR - 0.05, tankSkidH + 0.16, tankZ - 0.135, BRASS_BRIGHT, 0, 0.22, Math.PI * 0.5));

  // Tucked duty bucket pair & leaning pike beside/behind tank for continuity
  if (high) {
    addLeatherBucket(baseWood, baseIron, tankX + 0.26, 0.0, tankZ - 0.72, 8);
    addFiremanPike(baseWood, baseIron, tankX + 0.44, tankZ - 0.62, -0.04, 0.03);
  }

  // Dynamic water disk inside coopered tank (y driven strictly by service.reserve; world-horizontal at rest)
  const waterGeo = track(new CylinderGeometry(tankInnerR - 0.006, tankInnerR - 0.006, 2 * tank.cap, high ? 24 : 14));
  const waterSurface = new Mesh(waterGeo, mats.water);
  waterSurface.name = 'water_tank_water';
  waterSurface.position.set(tankX, tankSkidH + 0.60, tankZ);
  waterSurface.rotation.set(-RAKE_ANGLE, 0, 0);
  pumpGroup.add(waterSurface);

  // Manual twin-piston lever pump sub-group (rotated toward camera [3.48, 1.64, -2.71])
  const pumpLocalPos = [-0.34, 0, -0.10] as const;
  const pumpLocalYaw = 0.34;
  const pumpRig = new Group();
  pumpRig.name = 'water_pump_rig';
  pumpRig.position.set(pumpLocalPos[0], pumpLocalPos[1], pumpLocalPos[2]);
  pumpRig.rotation.y = pumpLocalYaw;
  pumpGroup.add(pumpRig);

  const rigWood: BufferGeometry[] = [];
  const rigIron: BufferGeometry[] = [];
  const rigBrass: BufferGeometry[] = [];

  // Low heavy oak sled frame grounded flush at y = 0 (width 1.06 m, depth 0.58 m)
  rigWood.push(makeBox(1.06, 0.11, 0.12, 0, 0.055, -0.22, OAK_DARK));
  // The sled sits obliquely to the three straight tank skids. Trim the
  // inboard runner at x=.465 (the other end stays at -.53) and carry the
  // last bearer to .455. This clears both the adjacent skid and the staves.
  rigWood.push(makeBox(0.995, 0.11, 0.12, -0.0325, 0.055, 0.22, OAK_DARK));
  for (const bx of [-0.42, -0.14, 0.14, 0.40]) {
    rigWood.push(makeBox(0.11, 0.09, 0.56, bx, 0.14, 0, OAK_MID));
  }
  // Pump chest wooden deck & central iron tie straps
  rigWood.push(makeBox(0.84, 0.06, 0.44, 0, 0.21, 0, OAK_STAVE));
  for (const fx of [-0.36, 0.36]) {
    rigIron.push(makeBox(0.05, 0.12, 0.58, fx, 0.15, 0, IRON_DARK));
    if (high) {
      for (const fz of [-0.22, 0.22]) {
        rigIron.push(makeCyl(0.014, 0.014, 0.03, 6, fx, 0.22, fz, IRON_GUN));
      }
    }
  }
  // Cast-iron horizontal valve box / base manifold seating both cylinders
  rigIron.push(makeBox(0.70, 0.14, 0.26, 0, 0.31, 0, IRON_DARK));
  rigIron.push(makeBox(0.74, 0.032, 0.30, 0, 0.245, 0, IRON_GUN));
  rigIron.push(makeBox(0.74, 0.032, 0.30, 0, 0.38, 0, IRON_GUN));

  // Twin vertical brass pump cylinders at exact x = ±PUMP_HALF_SPAN_A (±0.24)
  const cylSegs = high ? 16 : 10;
  for (const side of [-1, 1] as const) {
    const cx = side * PUMP_HALF_SPAN_A;
    // Brass lower flange + cylinder barrel + upper packing gland collar (втулка)
    rigBrass.push(makeCyl(0.096, 0.102, 0.034, cylSegs, cx, 0.405, 0, BRASS_AGED));
    rigBrass.push(makeCyl(0.074, 0.074, 0.18, cylSegs, cx, 0.495, 0, BRASS_BRIGHT));
    rigBrass.push(makeCyl(0.088, 0.088, 0.038, cylSegs, cx, PUMP_GLAND_TOP_Y - 0.01, 0, BRASS_AGED));
    // Packing nut studs on high detail
    if (high) {
      for (let b = 0; b < 4; b++) {
        const ba = (b / 4) * Math.PI * 2;
        rigIron.push(makeCyl(0.008, 0.008, 0.025, 6, cx + Math.cos(ba) * 0.078, PUMP_GLAND_TOP_Y + 0.012, Math.sin(ba) * 0.078, IRON_GUN));
      }
    }
  }

  // Central domed copper/brass air vessel (воздушный колпак)
  rigBrass.push(
    makeLathe(
      [
        [0.088, 0.38],
        [0.096, 0.43],
        [0.118, 0.56],
        [0.108, 0.68],
        [0.068, 0.76],
        [0.024, 0.80],
        [0.0, 0.81],
      ],
      high ? 16 : 10,
      0,
      0,
      0,
      COPPER_DOME,
    ),
  );
  // Decorative clamping strap ring around air vessel waist
  rigIron.push(makeCyl(0.122, 0.122, 0.028, cylSegs, 0, 0.56, 0, IRON_DARK, 0, 0, 0, true));

  // Forged iron A-frame fulcrum standards rising symmetrically on front/back faces to y = PUMP_PIVOT_Y (1.06)
  for (const sz of [-0.145, 0.145]) {
    rigIron.push(makeStrut(-0.18, 0.38, sz, -0.02, PUMP_PIVOT_Y, sz, 0.036, 0.028, IRON_DARK));
    rigIron.push(makeStrut(0.18, 0.38, sz, 0.02, PUMP_PIVOT_Y, sz, 0.036, 0.028, IRON_DARK));
    // Bearing boss collar around fulcrum pin
    rigBrass.push(makeCyl(0.038, 0.038, 0.044, 10, 0, PUMP_PIVOT_Y, sz, BRASS_BRIGHT, Math.PI * 0.5));
  }
  // Fulcrum axle shaft running cleanly between standards
  rigIron.push(makeCyl(0.018, 0.018, 0.36, 10, 0, PUMP_PIVOT_Y, 0, IRON_GUN, Math.PI * 0.5));
  // Lower longitudinal iron tie-rods stiffening the sled
  rigIron.push(makeCyl(0.012, 0.012, 0.76, 6, 0, 0.31, -0.155, IRON_GUN, 0, 0, Math.PI * 0.5));
  rigIron.push(makeCyl(0.012, 0.012, 0.76, 6, 0, 0.253, 0.155, IRON_GUN, 0, 0, Math.PI * 0.5));

  // Brass discharge flange & elbow exiting toward stage-left/upstage hose coil
  rigBrass.push(makeCyl(0.048, 0.048, 0.16, 10, -0.39, 0.31, -0.06, BRASS_AGED, 0, 0, Math.PI * 0.5));
  rigBrass.push(makeCyl(0.062, 0.062, 0.026, 10, -0.47, 0.31, -0.06, BRASS_BRIGHT, 0, 0, Math.PI * 0.5));
  // Turn the suction union towards the tank, just above the lower tie.
  rigBrass.push(makeCyl(0.049, 0.049, 0.14, 10, 0.17, 0.314, 0.15, BRASS_AGED, Math.PI * 0.5));

  const deliveryPts=mountDelivery(pumpRig,rigWood,rigIron,rigBrass,OAK_MID,IRON_DARK,BRASS_AGED,BRASS_BRIGHT);

  // Build static pump + tank meshes (split iron/brass on high, merged into 2 draws on low)
  const rigToGroup = new Matrix4().compose(
    new Vector3(pumpLocalPos[0], pumpLocalPos[1], pumpLocalPos[2]),
    new Quaternion().setFromAxisAngle(_yAxis, pumpLocalYaw),
    new Vector3(1, 1, 1),
  );

  const deliveryGeo = makeTube(deliveryPts, high ? 32 : 18, 0.036, high ? 8 : 6, LEATHER_DARK);
  // The straight tank and the angled sled use different axes. Seat the
  // leather inside each ferrule and leave along its normal, above the wood.
  const intake = new CubicBezierCurve3(
    new Vector3(0.103, 0.26, 0.125),
    new Vector3(-0.002, 0.26, 0.125),
    new Vector3(0.17, 0.314, 0.33).applyMatrix4(rigToGroup),
    new Vector3(0.17, 0.314, 0.215).applyMatrix4(rigToGroup),
  );
  const suctionGeo = makeTube(
    intake.getPoints(12).map(v => [v.x, v.y, v.z]),
    high ? 14 : 8,
    0.044,
    high ? 8 : 6,
    LEATHER_DARK,
  );

  if (high) {
    const baseWoodMesh = new Mesh(track(mergeColored(baseWood)), mats.oak);
    baseWoodMesh.name = 'water_tank_wood';
    baseWoodMesh.castShadow = true;
    baseWoodMesh.receiveShadow = true;
    const tankIronMesh = new Mesh(track(mergeColored(baseIron)), mats.iron);
    tankIronMesh.name = 'water_tank_iron';
    const tankBrassMesh = new Mesh(track(mergeColored(baseBrass)), mats.brass);
    tankBrassMesh.name = 'water_tank_brass';
    pumpGroup.add(baseWoodMesh, tankIronMesh, tankBrassMesh);

    const rigWoodMesh = new Mesh(track(mergeColored(rigWood)), mats.oak);
    rigWoodMesh.name = 'water_pump_base_wood';
    rigWoodMesh.castShadow = true;
    rigWoodMesh.receiveShadow = true;
    const rigIronMesh = new Mesh(track(mergeColored(rigIron)), mats.iron);
    rigIronMesh.name = 'water_pump_iron';
    const rigBrassMesh = new Mesh(track(mergeColored(rigBrass)), mats.brass);
    rigBrassMesh.name = 'water_pump_brass';
    pumpRig.add(rigWoodMesh, rigIronMesh, rigBrassMesh);

    const rigHoseMesh = new Mesh(track(deliveryGeo), mats.leather);
    rigHoseMesh.name = 'water_pump_delivery_hose';
    rigHoseMesh.castShadow = true;
    rigHoseMesh.receiveShadow = true;
    pumpRig.add(rigHoseMesh);

    const suctionMesh = new Mesh(track(suctionGeo), mats.leather);
    suctionMesh.name = 'water_pump_suction_hose';
    pumpGroup.add(suctionMesh);
  } else {
    for (const g of rigWood) g.applyMatrix4(rigToGroup);
    const mergedWood = new Mesh(track(mergeColored([...baseWood, ...rigWood])), mats.oak);
    mergedWood.name = 'water_base_wood';
    mergedWood.castShadow = true;
    mergedWood.receiveShadow = true;

    const rigMetals = [...rigIron, ...rigBrass];
    for (const g of rigMetals) g.applyMatrix4(rigToGroup);
    const mergedMetal = new Mesh(track(mergeColored([...baseIron, ...baseBrass, ...rigMetals])), mats.mixedMetal);
    mergedMetal.name = 'water_base_metal';

    deliveryGeo.applyMatrix4(rigToGroup);
    const mergedHoses = new Mesh(track(mergeColored([suctionGeo, deliveryGeo])), mats.leather);
    mergedHoses.name = 'water_hoses';
    mergedHoses.castShadow = true;
    mergedHoses.receiveShadow = true;

    pumpGroup.add(mergedWood, mergedMetal, mergedHoses);
  }

  // --- 4. Articulated Rocker Beam & Zero-Drift Kinematic Rods/Pistons ---
  const pumpRocker = new Group();
  pumpRocker.name = 'water_pump_rocker';
  pumpRocker.position.set(0, PUMP_PIVOT_Y, 0);
  pumpRig.add(pumpRocker);

  const rockerWood: BufferGeometry[] = [];
  // Iron central sleeve + twin lever sockets + long ash/oak pumping handles
  rockerWood.push(makeBox(0.62, 0.058, 0.088, 0, 0, 0, IRON_DARK));
  rockerWood.push(makeCyl(0.022, 0.022, 0.14, 8, -PUMP_HALF_SPAN_A, 0, 0, BRASS_BRIGHT, Math.PI * 0.5));
  rockerWood.push(makeCyl(0.022, 0.022, 0.14, 8, PUMP_HALF_SPAN_A, 0, 0, BRASS_BRIGHT, Math.PI * 0.5));
  // Twin extended wooden lever arms
  // Left arm keeps full straight reach; right arm terminates at a forged cranked-neck node clearing the tank.
  const gripSegs = high ? 10 : 8;
  rockerWood.push(makeBox(0.64, 0.046, 0.062, -0.58, 0.03, 0, OAK_STAVE, 0, 0, -0.09));
  rockerWood.push(makeBox(0.48, 0.046, 0.062, 0.5003, 0.0228, 0, OAK_STAVE, 0, 0, 0.09));
  // Left cross T-handle with central forged-iron T-hub collar
  rockerWood.push(makeCyl(0.032, 0.032, 0.066, gripSegs, -0.88, 0.06, 0, IRON_DARK, Math.PI * 0.5));
  rockerWood.push(makeCyl(0.026, 0.026, 0.44, gripSegs, -0.88, 0.06, 0, OAK_DARK, Math.PI * 0.5));
  // Right forged cranked-neck support node & symmetric cross T-handle (z ∈ [-0.33, +0.03])
  rockerWood.push(makeBox(0.046, 0.054, 0.070, 0.58, 0.030, 0, IRON_DARK, 0, 0, 0.09));
  rockerWood.push(makeBox(0.066, 0.056, 0.072, 0.73, 0.0435, 0, IRON_DARK, 0, 0, 0.09));
  rockerWood.push(makeStrut(0.73, 0.0435, 0, 0.88, 0.06, -0.15, 0.032, 0.036, IRON_DARK));
  rockerWood.push(makeStrut(0.58, 0.030, -0.020, 0.865, 0.058, -0.15, 0.022, 0.024, IRON_GUN));
  rockerWood.push(makeCyl(0.032, 0.032, 0.066, gripSegs, 0.88, 0.06, -0.15, IRON_DARK, Math.PI * 0.5));
  rockerWood.push(makeCyl(0.026, 0.026, 0.36, gripSegs, 0.88, 0.06, -0.15, OAK_DARK, Math.PI * 0.5));
  // Brass ferrule collars on handle sockets
  rockerWood.push(makeCyl(0.034, 0.034, 0.06, 8, -0.32, 0.0, 0, BRASS_AGED, 0, 0, Math.PI * 0.5));
  rockerWood.push(makeCyl(0.034, 0.034, 0.06, 8, 0.32, 0.0, 0, BRASS_AGED, 0, 0, Math.PI * 0.5));

  const rockerMesh = new Mesh(track(mergeColored(rockerWood)), mats.oak);
  rockerMesh.name = 'water_pump_rocker_beam';
  rockerMesh.castShadow = true;
  pumpRocker.add(rockerMesh);

  // Connecting rods & plungers: 4 named meshes on high, 1 InstancedMesh on low
  let rodLeft: Mesh | null = null;
  let rodRight: Mesh | null = null;
  let pistonLeft: Mesh | null = null;
  let pistonRight: Mesh | null = null;
  let lowLinks: InstancedMesh | null = null;

  const rodGeo = track(new CylinderGeometry(0.015, 0.015, PUMP_ROD_LEN_L, high ? 10 : 6));
  const pistonGeo = track(new CylinderGeometry(0.038, 0.038, PUMP_PLUNGER_LEN, high ? 12 : 8));

  if (high) {
    // Shift geometry origin so y=0 is top wrist pin for plungers
    pistonGeo.translate(0, -PUMP_PLUNGER_LEN * 0.5, 0);
    rodLeft = new Mesh(rodGeo, mats.kinematicMetal);
    rodLeft.name = 'pump_rod_left';
    rodRight = new Mesh(rodGeo, mats.kinematicMetal);
    rodRight.name = 'pump_rod_right';
    pistonLeft = new Mesh(pistonGeo, mats.kinematicMetal);
    pistonLeft.name = 'pump_piston_left';
    pistonRight = new Mesh(pistonGeo, mats.kinematicMetal);
    pistonRight.name = 'pump_piston_right';
    pumpRig.add(rodLeft, rodRight, pistonLeft, pistonRight);
  } else {
    // Low quality: 1 InstancedMesh draw call for all 4 moving rods & pistons
    const unitCyl = track(new CylinderGeometry(1, 1, 1, 8));
    lowLinks = new InstancedMesh(unitCyl, mats.kinematicMetal, 4);
    lowLinks.name = 'pump_kinematic_links';
    pumpRig.add(lowLinks);
  }

  tagEvidence(group, BASIS);

  const updateKinematics = (k: PumpKinematics): void => {
    pumpRocker.rotation.z = k.theta;
    if (high && rodLeft && rodRight && pistonLeft && pistonRight) {
      rodLeft.position.set(k.left.rodMidX, k.left.rodMidY, 0);
      rodLeft.rotation.z = k.left.rodAngleZ;
      rodRight.position.set(k.right.rodMidX, k.right.rodMidY, 0);
      rodRight.rotation.z = k.right.rodAngleZ;
      pistonLeft.position.set(k.left.wristX, k.left.wristY, 0);
      pistonRight.position.set(k.right.wristX, k.right.wristY, 0);
    } else if (lowLinks) {
      // 0: rod left, 1: rod right, 2: piston left, 3: piston right
      _tmpPos.set(k.left.rodMidX, k.left.rodMidY, 0);
      _tmpQuat.setFromAxisAngle(_zAxis, k.left.rodAngleZ);
      _tmpScale.set(0.015, k.left.rodLength, 0.015);
      _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
      lowLinks.setMatrixAt(0, _tmpMat);

      _tmpPos.set(k.right.rodMidX, k.right.rodMidY, 0);
      _tmpQuat.setFromAxisAngle(_zAxis, k.right.rodAngleZ);
      _tmpScale.set(0.015, k.right.rodLength, 0.015);
      _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
      lowLinks.setMatrixAt(1, _tmpMat);

      _tmpPos.set(k.left.wristX, k.left.wristY - PUMP_PLUNGER_LEN * 0.5, 0);
      _tmpQuat.identity();
      _tmpScale.set(0.038, PUMP_PLUNGER_LEN, 0.038);
      _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
      lowLinks.setMatrixAt(2, _tmpMat);

      _tmpPos.set(k.right.wristX, k.right.wristY - PUMP_PLUNGER_LEN * 0.5, 0);
      _tmpQuat.identity();
      _tmpScale.set(0.038, PUMP_PLUNGER_LEN, 0.038);
      _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
      lowLinks.setMatrixAt(3, _tmpMat);

      lowLinks.instanceMatrix.needsUpdate = true;
    }
  };

  // Pre-seed neutral pose
  updateKinematics(solvePumpKinematics(0, 0));

  const apply = (
    usePump: boolean,
    time: number,
    reserve: number,
    delivery: number,
    fallStage: number,
    isRuin: boolean,
  ): void => {
    watchGroup.visible = !usePump;
    pumpGroup.visible = usePump;

    const t = Number.isFinite(time) ? time : 0;
    const r = isRuin ? 0 : clamp01(reserve);
    const f = isRuin ? 1 : clamp01(fallStage);
    const activeDelivery = isRuin || f > 0.35 ? 0 : clamp01(delivery);

    // Water height strictly inside coopered tank bounds (floor 0.16..tank rim 1.34)
    const waterLocalY = waterCentre(r);
    waterSurface.visible = usePump && r > 0;
    waterSurface.position.y = waterLocalY;
    const rippleX = activeDelivery > 1e-4 ? Math.sin(t * 5.2) * 0.006 * activeDelivery : 0;
    const rippleZ = activeDelivery > 1e-4 ? Math.cos(t * 3.9) * 0.005 * activeDelivery : 0;
    waterSurface.rotation.set(-RAKE_ANGLE + rippleX, 0, rippleZ);

    // Exact closed-form rocker & piston kinematics (strictly frozen when delivery = 0)
    updateKinematics(solvePumpKinematics(t, activeDelivery));

    const s = f <= 0.001 ? 0 : f * f * (3 - 2 * f);
    watchGroup.rotation.set(0, 0, 0);
    watchGroup.position.set(-0.08 * s, 0, 0);
    pumpGroup.rotation.set(0, 0, 0);
    pumpGroup.position.set(-0.10 * s, 0, 0);
  };

  return {
    group,
    watchGroup,
    pumpGroup,
    pumpRocker,
    waterSurface,
    pumpLocalPos,
    pumpLocalYaw,
    geometries,
    apply,
  };
}

const _zAxis = new Vector3(0, 0, 1);
const _yAxis = new Vector3(0, 1, 0);
