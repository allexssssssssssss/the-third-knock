/** Shared articulated 1873 Parisian sapeurs-pompiers firefighter builder for A11 (`src/lance`).
 *  Uses a 14-bone flat Skeleton shared across 4 rigidly weighted SkinnedMeshes (wool, leather, brass, skin)
 *  so each adult firefighter renders in only 4 draw calls with full close-up sculptural detail,
 *  exact bone-space contact markers, and zero-allocation 3D revolute-cylinder arm IK. */
import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  Group,
  Matrix4,
  Object3D,
  Quaternion,
  Ray,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Vector3,
  type Material,
} from 'three';
import type { Quality } from '../contracts';
import {
  createLoftedGeo,
  ellipseRing,
  makeBox,
  makeCyl,
  makeSphere,
  makeTube,
  mergeColored,
  orientLimbBetween,
  solveTwoBoneIK,
} from '../brigade/geom';
import {
  createBrigadeMaterials,
  disposeBrigadeMaterials,
  type BrigadeMaterials,
} from '../brigade/materials';

export const CREW_BASIS =
  'Original fictional 1873 Paris sapeurs-pompiers nozzle crew (dark wool tunic, brass casque, leather equipment); invented placement';
export const MATERIAL_BASIS =
  '1873 Paris sapeurs-pompiers wool, leather, brass, skin and wet linen PBR material estimates';

export const THIGH_LEN = 0.46;
export const SHIN_LEN = 0.44;
export const UPPER_ARM_LEN = 0.33;
export const FOREARM_LEN = 0.31;

const CRIMSON_PIPING = 0x7a1e25;
const SLEEVE_SHADOW = 0x11151d;
const LEATHER_DARK = 0x281c16;
const GLOVE_MAIN = 0x9c6b42;
const GLOVE_LIGHT = 0xb88456;
export const BELT_EYE = [0.020, 0.074, 0.196] as const;
const GLOVE_CUFF = 0x4b2f1b;
const BRASS_TRIM = 0xdcb452;
const HELMET_GOLD = 0xe6c366;
const EYE_DARK = 0x1e1816;
const EYE_WHITE = 0xcfbda8;

export const BONE = {
  root: 0,
  pelvis: 1,
  spine: 2,
  head: 3,
  thighL: 4,
  shinL: 5,
  thighR: 6,
  shinR: 7,
  uarmL: 8,
  farmL: 9,
  handL: 10,
  uarmR: 11,
  farmR: 12,
  handR: 13,
} as const;

export interface LanceMaterials {
  brigade: BrigadeMaterials;
  all: Material[];
  dispose(): void;
}

export function createLanceMaterials(q: Quality): LanceMaterials {
  const brigade = createBrigadeMaterials(q);
  const all: Material[] = [
    brigade.woodWet,
    brigade.brassWet,
    brigade.helmetBrass,
    brigade.ironWet,
    brigade.hoseLinen,
    brigade.woolCloth,
    brigade.leatherWet,
    brigade.skinMat,
    brigade.waterMat,
    brigade.shadowMat,
  ];
  for (const m of all) {
    m.userData.evidence = 'estimate';
    m.userData.basis = MATERIAL_BASIS;
  }
  return {
    brigade,
    all,
    dispose() {
      disposeBrigadeMaterials(brigade);
    },
  };
}

export function tagInventedTree(root: Object3D, basis = CREW_BASIS): void {
  root.traverse((o) => {
    o.userData.evidence = 'invented';
    o.userData.basis = basis;
  });
}

export interface FootPlacement {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface CrewFigureSpec {
  id: string;
  height: number;
  shoulderHalfW: number;
  hipHalfW: number;
  tunicColor: number;
  trouserColor: number;
  skinColor: number;
  hairColor: number;
  hasBeard: boolean;
  hasPouch: boolean;
  crestHeight: number;
  leftFoot: FootPlacement;
  rightFoot: FootPlacement;
  leftGripRadius: number;
  rightGripRadius: number;
  leftGripTaper?: number;
  rightGripTaper?: number;
}

export interface CrewFigureRig {
  group: Group;
  bones: Bone[];
  skeleton: Skeleton;
  skinnedMeshes: SkinnedMesh[];
  geometries: BufferGeometry[];
  leftWristOffset: number;
  rightWristOffset: number;
  contacts: {
    leftPalm: Object3D;
    rightPalm: Object3D;
    leftWrist: Object3D;
    rightWrist: Object3D;
    leftBoot: Object3D;
    rightBoot: Object3D;
  };
  applyPose(
    pelvisPos: Vector3,
    pelvisRotY: number,
    pelvisPitch: number,
    spinePitch: number,
    spineYaw: number,
    spineRoll: number,
    headPitch: number,
    headYaw: number,
    kneePoleL: Vector3,
    kneePoleR: Vector3,
    elbowPoleL: Vector3,
    elbowPoleR: Vector3,
    leftGripPos: Vector3,
    leftGripAxis: Vector3,
    leftThumbHint: Vector3,
    rightGripPos: Vector3,
    rightGripAxis: Vector3,
    rightThumbHint: Vector3,
  ): void;
  dispose(): void;
}

interface BoundPart {
  geo: BufferGeometry;
  boneIndex: number;
}

function mergeSkinnedParts(parts: BoundPart[]): BufferGeometry {
  let total = 0;
  for (const p of parts) total += p.geo.getAttribute('position').count;
  const skinIndices = new Uint16Array(total * 4);
  const skinWeights = new Float32Array(total * 4);
  let cursor = 0;
  const rawGeos: BufferGeometry[] = [];
  for (const p of parts) {
    const cnt = p.geo.getAttribute('position').count;
    for (let i = 0; i < cnt; i++) {
      const k = (cursor + i) * 4;
      skinIndices[k] = p.boneIndex;
      skinWeights[k] = 1;
    }
    cursor += cnt;
    rawGeos.push(p.geo);
  }
  const merged = mergeColored(rawGeos);
  merged.setAttribute('skinIndex', new BufferAttribute(skinIndices, 4));
  merged.setAttribute('skinWeight', new BufferAttribute(skinWeights, 4));
  merged.boundingBox = null;
  merged.boundingSphere = new Sphere(new Vector3(0, 1.0, 0), 3.0);
  return merged;
}

function addBootGeo(target: BoundPart[], foot: FootPlacement, high: boolean): void {
  const tx = (g: BufferGeometry) => {
    g.rotateY(foot.yaw);
    g.translate(foot.x, foot.y, foot.z);
    return g;
  };
  // A flat welt contacts the tread from the heel to the ball. Shape
  // the toe and heel in plan as well as in elevation.
  const last = [
    [-0.085, 0], [-0.081, -0.031], [-0.065, -0.050], [-0.024, -0.054],
    [0.030, -0.047], [0.087, -0.056], [0.145, -0.056], [0.177, -0.041],
    [0.189, -0.018], [0.189, 0.019], [0.177, 0.041], [0.145, 0.056],
    [0.087, 0.056], [0.030, 0.047], [-0.024, 0.054], [-0.065, 0.050], [-0.081, 0.031],
  ];
  const upper = (h: number, width: number, heel: number, toe: number) => last.map(([x, z]) =>
    ({ x: x * (x > 0 ? toe : heel), y: h, z: width * z }));
  target.push({ geo: tx(createLoftedGeo([
    upper(0, 1, 1, 1), upper(0.020, 1.025, 1.01, 1.005), upper(0.026, 0.99, 0.99, 1),
  ], LEATHER_DARK)), boneIndex: BONE.root });
  target.push({ geo: tx(createLoftedGeo([
    upper(0.023, 0.97, 0.99, 0.99), upper(0.050, 0.98, 0.97, 0.98),
    upper(0.076, 0.95, 0.93, 0.89), upper(0.090, 0.89, 0.87, 0.54),
    upper(0.127, 0.84, 0.76, 0.31),
  ], 0x30201a)), boneIndex: BONE.root });
  // Snug period ankle work-boot shaft with rounded upper cuff seal (zero open rim gap at angled shins)
  target.push({ geo: tx(makeCyl(0.062, 0.056, 0.135, high ? 12 : 8, 0.0, 0.086, 0, LEATHER_DARK)), boneIndex: BONE.root });
  target.push({ geo: tx(makeSphere(0.062, high ? 10 : 7, 6, 0.0, 0.118, 0, LEATHER_DARK, 1.0, 0.65, 0.96)), boneIndex: BONE.root });
}

function buildLimbParts(
  len: number,
  rStart: number,
  rMid: number,
  rEnd: number,
  colorHex: number,
  cuffColorHex: number | null,
  high: boolean,
): BufferGeometry {
  const seg = high ? 12 : 8;
  const parts: BufferGeometry[] = [];
  const rings = [
    ellipseRing(seg, -0.024, rStart * 0.90, rStart * 0.90),
    ellipseRing(seg, len * 0.14, rStart, rStart * 0.97),
    ellipseRing(seg, len * 0.50, rMid, rMid * 0.95),
    ellipseRing(seg, len * 0.86, rEnd, rEnd * 0.96),
    ellipseRing(seg, len + (cuffColorHex !== null ? 0.008 : 0.018), rEnd * 0.90, rEnd * 0.90),
  ];
  parts.push(createLoftedGeo(rings, colorHex, true, true));
  parts.push(makeSphere(rStart * 0.90, seg, 6, 0, 0, 0, colorHex));
  parts.push(makeSphere(cuffColorHex !== null ? rEnd * 0.84 : rEnd * 0.88, seg, 6, 0, cuffColorHex !== null ? len - 0.010 : len, 0, colorHex));
  if (cuffColorHex !== null) {
    parts.push(makeCyl(rEnd * 1.12, rEnd * 1.07, 0.036, seg, 0, len - 0.032, 0, cuffColorHex));
    parts.push(makeCyl(rEnd * 1.01, rEnd * 1.05, 0.014, seg, 0, len - 0.007, 0, SLEEVE_SHADOW));
  }
  return mergeColored(parts);
}

/** Palm in a cylinder frame. The fingertips have separate arcs, with the
 * index and little finger closing less than the middle fingers. Each ring
 * follows the taper at its own Z. This keeps the lining against the brass
 * without displacing the rigid wrist or paying for a finger rig per frame. */
function buildHandGeo(side: 'L' | 'R', gripRadius: number, taper: number, high: boolean): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const wrist = gripRadius + 0.042;
  const thumb = side === 'L' ? 1 : -1;
  const seg = high ? 12 : 8;
  const surface = (z: number) => gripRadius - taper * z;
  const ring = (angle: number, z: number, thickness: number, halfWidth: number, gap: number, count: number) =>
    Array.from({ length: count }, (_, i) => {
      const a = Math.PI * 2 * i / count;
      const along = z + halfWidth * Math.sin(a);
      const radius = surface(along) + gap + thickness * (1 + Math.cos(a));
      return { x: -Math.cos(angle) * radius, y: Math.sin(angle) * radius, z: along };
    });

  // Broad heel, hollow palm and raised metacarpals, narrowing at the knuckles.
  parts.push(createLoftedGeo([
    ring(-0.55, 0.010 * thumb, 0.004, 0.015, 0.008, seg),
    ring(-0.39, 0.005 * thumb, 0.015, 0.030, 0.002, seg),
    ring(-0.21, 0.002 * thumb, 0.020, 0.038, 0.0002, seg),
    ring(0.00, 0, 0.020, 0.041, -0.0005, seg),
    ring(0.25, 0, 0.017, 0.042, -0.0005, seg),
    ring(0.48, 0, 0.014, 0.041, -0.0003, seg),
    ring(0.65, 0, 0.011, 0.039, 0.0004, seg),
    ring(0.76, 0, 0.007, 0.034, 0.002, seg),
  ], GLOVE_MAIN));

  // The welt and cuff overlap the palm and the sleeve even at full recoil.
  parts.push(makeCyl(0.027, 0.031, 0.031, seg, -wrist + 0.006, 0, 0, GLOVE_MAIN, 0, 0, Math.PI / 2));
  parts.push(makeCyl(0.034, 0.036, 0.024, seg, -wrist + 0.006, 0, 0, GLOVE_CUFF, 0, 0, Math.PI / 2));
  parts.push(makeCyl(0.037, 0.037, 0.005, seg, -wrist + 0.016, 0, 0, GLOVE_LIGHT, 0, 0, Math.PI / 2));

  // Distal pads close the tips. Raised intermediate joints give a broken
  // silhouette and the thumb opposes the fingers on the far side.
  const digit = (base: number, travel: number, startZ: number, endZ: number, pad: number, opposed = false) => {
    const n = high ? 14 : 10;
    const rings = Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n, at = base + travel * t;
      const joint = Math.exp(-((t - 0.43) ** 2) * 135) + 0.65 * Math.exp(-((t - 0.74) ** 2) * 160);
      const cap = i === n ? 0.24 : i === n - 1 ? 0.83 : 1;
      const width = pad * (1.06 - 0.19 * t + 0.08 * joint) * cap;
      const z = startZ + (endZ - startZ) * t;
      return ring(at, z, width * (1.06 + 0.12 * joint), width,
        -0.00065 + 0.0010 * joint + (1 - cap) * pad + (opposed ? 0.0006 : 0), high ? 8 : 6);
    });
    parts.push(createLoftedGeo(rings, opposed ? GLOVE_LIGHT : GLOVE_MAIN));
  };
  const lengths = [0.089, 0.096, 0.087, 0.071];
  const pads = [0.0111, 0.0114, 0.0107, 0.0098];
  const offsets = [0.028, 0.009, -0.010, -0.028];
  for (let i = 0; i < 4; i++) {
    const z = thumb * offsets[i];
    digit(0.54, lengths[i] / (surface(z) + pads[i]), z, z * 0.92 + thumb * 0.002, pads[i]);
  }
  digit(-0.23, -0.082 / (gripRadius + 0.012), thumb * 0.029, thumb * 0.007, 0.0135, true);
  return mergeColored(parts);
}

function addHeadParts(
  spec: CrewFigureSpec,
  high: boolean,
  skinParts: BoundPart[],
  woolParts: BoundPart[],
  brassParts: BoundPart[],
  leatherParts: BoundPart[],
): void {
  const seg = high ? 20 : 12;
  const skin: BufferGeometry[] = [];
  const hair: BufferGeometry[] = [];
  const brass: BufferGeometry[] = [];
  const leather: BufferGeometry[] = [];

  // Seat the neck in the collar. The skull turns at its base, so lifting
  // the chin cannot pivot the neck out of the coat or behind the shoulders.
  skinParts.push({
    boneIndex: BONE.spine,
    geo: createLoftedGeo([
      ellipseRing(seg, 0.487, 0.068, 0.066, 0.003, 0),
      ellipseRing(seg, 0.545, 0.062, 0.058, 0.007, 0),
      ellipseRing(seg, 0.608, 0.061, 0.056, 0.014, 0),
      ellipseRing(seg, 0.635, 0.054, 0.051, 0.016, 0),
    ], spec.skinColor),
  });

  // Sculpted head with chin, jawline, cheekbones, brow & cranium
  const sculptRing = (y: number, rx: number, rz: number, ox: number, cheek: number, brow: number) => {
    const ring = ellipseRing(seg, y, rx, rz, ox, 0);
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      if (cheek > 0 && ca > 0.15) {
        const cb = Math.pow(Math.sin(Math.abs(a) * 1.4), 2) * cheek * ca;
        ring[i].x += cb * 0.008;
        ring[i].z += Math.sign(sa) * cb * 0.006;
      }
      if (brow > 0 && ca > 0.4) ring[i].x += brow * Math.pow(ca, 2) * 0.010;
    }
    return ring;
  };
  skin.push(
    createLoftedGeo(
      [
        sculptRing(0.088, 0.060, 0.050, 0.024, 0, 0),
        sculptRing(0.118, 0.080, 0.070, 0.018, 0.15, 0),
        sculptRing(0.155, 0.092, 0.082, 0.013, 0.65, 0),
        sculptRing(0.180, 0.096, 0.086, 0.009, 1.0, 0),
        sculptRing(0.208, 0.097, 0.087, 0.004, 0.25, 1.0),
        sculptRing(0.246, 0.096, 0.087, -0.006, 0, 0.2),
        sculptRing(0.282, 0.072, 0.066, -0.010, 0, 0),
      ],
      spec.skinColor,
      true,
      true,
    ),
  );

  // Nose bridge & tip
  skin.push(makeSphere(0.0155, 10, 8, 0.099, 0.185, 0, spec.skinColor, 1.35, 1.95, 0.72));
  skin.push(makeSphere(0.0135, 10, 8, 0.111, 0.166, 0, spec.skinColor, 1.05, 0.86, 0.90));

  for (const sz of [-1, 1]) {
    skin.push(makeSphere(0.019, 8, 6, -0.006, 0.175, sz * 0.087, spec.skinColor, 0.60, 1.25, 0.48));
    const irisLift = spec.hasBeard ? 0.0018 : -0.0006;
    skin.push(makeSphere(0.0115, 8, 6, 0.097, 0.194, sz * 0.032, EYE_WHITE, 0.67, 0.44, 1.07));
    hair.push(makeSphere(0.0052, 7, 5, 0.103, 0.194 + irisLift, sz * 0.032, EYE_DARK, 0.56, 0.94, 1.0));
    hair.push(makeTube([[0.104, 0.202, sz * 0.017], [0.103, 0.206, sz * 0.034], [0.092, 0.204, sz * 0.052]], 5, 0.0045, 5, spec.hairColor));
    hair.push(makeSphere(0.021, 7, 5, -0.003, 0.205, sz * 0.077, spec.hairColor, 1.5, 0.85, 0.62));
  }
  // Hair tucked back under helmet rim
  hair.push(makeSphere(0.084, high ? 12 : 8, 8, -0.044, 0.214, 0, spec.hairColor, 0.78, 0.82, 0.96));
  if (spec.hasBeard) {
    hair.push(makeTube([[0.098, 0.147, -0.038], [0.110, 0.150, 0], [0.098, 0.147, 0.038]], 10, 0.0095, 6, spec.hairColor));
    // Moustache, chin and sideburns meet the planes of the jaw.
    hair.push(createLoftedGeo([
      ellipseRing(12, 0.078, 0.024, 0.024, 0.048),
      ellipseRing(12, 0.093, 0.047, 0.055, 0.045),
      ellipseRing(12, 0.117, 0.063, 0.072, 0.041),
      ellipseRing(12, 0.135, 0.057, 0.067, 0.042),
    ], spec.hairColor));
    for (const sz of [-1, 1]) {
      hair.push(makeTube([[0.003, 0.204, sz * 0.080], [0.016, 0.154, sz * 0.078],
        [0.031, 0.130, sz * 0.065], [0.068, 0.118, sz * 0.048]], 7, 0.010, 6, spec.hairColor));
    }
  } else {
    skin.push(makeSphere(0.020, 8, 6, 0.093, 0.142, 0, 0xb67c63, 0.52, 0.36, 1.05));
  }

  // 1873 Brass Casque Helmet
  const hSeg = high ? 20 : 12;
  // Open helmet bowl above the brows. A full sphere encloses the eyes.
  brass.push(createLoftedGeo([
    ellipseRing(hSeg, 0.222, 0.119, 0.112, -0.006),
    ellipseRing(hSeg, 0.258, 0.119, 0.112, -0.006),
    ellipseRing(hSeg, 0.295, 0.110, 0.100, -0.008),
    ellipseRing(hSeg, 0.328, 0.090, 0.078, -0.009),
    ellipseRing(hSeg, 0.353, 0.055, 0.048, -0.011),
    ellipseRing(hSeg, 0.363, 0.018, 0.012, -0.011),
  ], HELMET_GOLD, false));
  brass.push(makeCyl(0.120, 0.124, 0.024, hSeg, -0.006, 0.230, 0, BRASS_TRIM, 0, 0, -0.05));
  brass.push(makeBox(0.082, 0.010, 0.168, 0.106, 0.226, 0, HELMET_GOLD, 0, 0, -0.18));
  brass.push(makeBox(0.086, 0.013, 0.184, -0.114, 0.214, 0, HELMET_GOLD, 0, 0, 0.42));
  const ch = spec.crestHeight;
  brass.push(
    makeTube(
      [
        [0.095, 0.268, 0],
        [0.070, 0.308 + ch * 0.72, 0],
        [0.004, 0.322 + ch, 0],
        [-0.076, 0.300 + ch * 0.68, 0],
        [-0.122, 0.238, 0],
      ],
      high ? 18 : 12,
      0.020,
      7,
      HELMET_GOLD,
    ),
  );
  brass.push(makeBox(0.165, ch * 0.85, 0.016, -0.01, 0.300 + ch * 0.42, 0, BRASS_TRIM, 0, 0, 0.12));
  brass.push(makeSphere(0.036, 10, 8, 0.114, 0.268, 0, BRASS_TRIM, 0.38, 0.96, 0.88));

  for (const sz of [-1, 1]) {
    leather.push(
      makeTube(
        [
          [0.004, 0.224, sz * 0.113],
          [0.030, 0.156, sz * 0.088],
          [0.056, 0.098, sz * 0.044],
          [0.062, 0.088, 0],
        ],
        10,
        0.0075,
        5,
        LEATHER_DARK,
      ),
    );
    brass.push(makeSphere(0.013, 6, 5, 0.006, 0.224, sz * 0.118, BRASS_TRIM));
  }

  skinParts.push({ geo: mergeColored(skin), boneIndex: BONE.head });
  woolParts.push({ geo: mergeColored(hair), boneIndex: BONE.head });
  brassParts.push({ geo: mergeColored(brass), boneIndex: BONE.head });
  leatherParts.push({ geo: mergeColored(leather), boneIndex: BONE.head });
}

export function buildCrewFigure(
  spec: CrewFigureSpec,
  mats: LanceMaterials,
  quality: Quality,
): CrewFigureRig {
  const high = quality === 'high';
  const group = new Group();
  group.name = `ff_${spec.id}`;

  // 14 flat bones directly under figure group (identity bind pose -> zero compounding errors)
  const boneNames = [
    'root', 'pelvis', 'spine', 'head',
    'thighL', 'shinL', 'thighR', 'shinR',
    'uarmL', 'farmL', 'handL', 'uarmR', 'farmR', 'handR',
  ];
  const bones = boneNames.map((n) => {
    const b = new Bone();
    b.name = `bone_${spec.id}_${n}`;
    group.add(b);
    return b;
  });
  const bindInverses = bones.map(() => new Matrix4());
  const skeleton = new Skeleton(bones, bindInverses);

  const woolParts: BoundPart[] = [];
  const leatherParts: BoundPart[] = [];
  const brassParts: BoundPart[] = [];
  const skinParts: BoundPart[] = [];

  // Static grounded boots on root bone
  addBootGeo(leatherParts, spec.leftFoot, high);
  addBootGeo(leatherParts, spec.rightFoot, high);

  // Torso (spine bone)
  const tSeg = high ? 16 : 10;
  const cloth: BufferGeometry[] = [];
  cloth.push(
    createLoftedGeo(
      [
        ellipseRing(tSeg, -0.17, 0.145, 0.188),
        ellipseRing(tSeg, -0.02, 0.128, 0.164),
        ellipseRing(tSeg, 0.16, 0.132, 0.168),
        ellipseRing(tSeg, 0.34, 0.156, 0.214),
        ellipseRing(tSeg, 0.45, 0.148, spec.shoulderHalfW + 0.015),
        ellipseRing(tSeg, 0.50, 0.082, 0.088),
      ],
      spec.tunicColor,
      true,
      true,
    ),
  );
  // Sample the actual triangulated coat at both resolutions. A single
  // chest radius leaves a visible air gap beneath the lower row of studs.
  const panel = cloth[0].getAttribute('position');
  const ray = new Ray(new Vector3(), new Vector3(-1, 0, 0));
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3();
  const front = (y: number, z: number) => {
    ray.origin.set(0.3, y, z);
    for (let i = 0; i < panel.count; i += 3) {
      a.fromBufferAttribute(panel, i);
      b.fromBufferAttribute(panel, i + 1);
      c.fromBufferAttribute(panel, i + 2);
      if (ray.intersectTriangle(a, b, c, false, hit) && hit.x > 0) return hit.x;
    }
    throw new Error('Tunic attachment outside the chest panel');
  };
  cloth.push(makeCyl(0.082, 0.088, 0.058, tSeg, 0, 0.505, 0, CRIMSON_PIPING));
  // A folded placket follows the change in slope at the chest.
  cloth.push(createLoftedGeo([0.07, 0.16, 0.34, 0.45, 0.488].map(y =>
    ellipseRing(8, y, 0.004, 0.009, front(y, 0), 0)), CRIMSON_PIPING));
  for (const sz of [-1, 1]) {
    cloth.push(makeSphere(0.048, 10, 7, 0.0, 0.477, sz * (spec.shoulderHalfW - 0.042), CRIMSON_PIPING, 1.08, 0.32, 0.82));
  }

  const belt: BufferGeometry[] = [];
  belt.push(createLoftedGeo([
    ellipseRing(tSeg, 0.050, 0.135, 0.171),
    ellipseRing(tSeg, 0.055, 0.139, 0.175),
    ellipseRing(tSeg, 0.105, 0.140, 0.176),
    ellipseRing(tSeg, 0.110, 0.136, 0.172),
  ], LEATHER_DARK));
  // The shoulder sling has a flattened cross section. Seat its edges in
  // the wool, carry it over the shoulder, and return down the back.
  const strap = [[0.081, 0.080], [0.16, 0.099], [0.26, 0.119], [0.34, 0.135], [0.45, 0.148], [0.466, 0.150]];
  const sling = strap.map(([y, z]) => ellipseRing(8, y, 0.009, 0.020, front(y, z), z));
  for (const u of [0.64, 0, -0.64]) {
    sling.push(ellipseRing(8, 0, 0.009, 0.020, 0, 0.150).map(({ x, z }) => ({
      x: 0.063 * u + u * x, y: 0.483 - 0.019 * u * u + x * Math.sqrt(1 - u * u), z,
    })));
  }
  for (const [y, z] of [...strap].reverse()) sling.push(ellipseRing(8, y, -0.009, 0.020, -front(y, z), z));
  belt.push(createLoftedGeo(sling, LEATHER_DARK));
  if (spec.hasPouch) {
    belt.push(makeBox(0.075, 0.088, 0.046, 0.01, 0.035, 0.168, LEATHER_DARK));
    belt.push(makeBox(0.079, 0.032, 0.050, 0.01, 0.068, 0.168, GLOVE_CUFF));
  }
  leatherParts.push({ geo: mergeColored(belt), boneIndex: BONE.spine });

  const btns: BufferGeometry[] = [];
  btns.push(makeBox(0.021, 0.058, 0.062, 0.142, 0.08, 0, BRASS_TRIM));
  for (const sz of [-1, 1]) btns.push(makeSphere(0.0095, 6, 5, 0, 0.489, sz * (spec.shoulderHalfW - 0.028), BRASS_TRIM));
  for (const by of [0.18, 0.26, 0.34, 0.41]) {
    for (const bz of [-0.052, 0.052]) btns.push(makeSphere(0.011, 8, 5, front(by, bz) + 0.006, by, bz, BRASS_TRIM, 0.87, 1, 1));
  }
  if (spec.id === 'ladder') {
    // Brass swivel through the side flange of the belt, also used by
    // the moving safety line in ladderCrew.
    btns.push(makeSphere(0.019, 10, 7, ...BELT_EYE, BRASS_TRIM));
  }
  woolParts.push({ geo: mergeColored(cloth), boneIndex: BONE.spine });
  brassParts.push({ geo: mergeColored(btns), boneIndex: BONE.spine });

  // Head & helmet
  addHeadParts(spec, high, skinParts, woolParts, brassParts, leatherParts);

  // Limbs
  woolParts.push({ geo: buildLimbParts(THIGH_LEN, 0.095, 0.082, 0.068, spec.trouserColor, null, high), boneIndex: BONE.thighL });
  woolParts.push({ geo: buildLimbParts(SHIN_LEN, 0.068, 0.062, 0.054, spec.trouserColor, null, high), boneIndex: BONE.shinL });
  woolParts.push({ geo: buildLimbParts(THIGH_LEN, 0.095, 0.082, 0.068, spec.trouserColor, null, high), boneIndex: BONE.thighR });
  woolParts.push({ geo: buildLimbParts(SHIN_LEN, 0.068, 0.062, 0.054, spec.trouserColor, null, high), boneIndex: BONE.shinR });
  woolParts.push({ geo: buildLimbParts(UPPER_ARM_LEN, 0.072, 0.062, 0.053, spec.tunicColor, null, high), boneIndex: BONE.uarmL });
  woolParts.push({ geo: buildLimbParts(FOREARM_LEN, 0.054, 0.050, 0.045, spec.tunicColor, CRIMSON_PIPING, high), boneIndex: BONE.farmL });
  woolParts.push({ geo: buildLimbParts(UPPER_ARM_LEN, 0.072, 0.062, 0.053, spec.tunicColor, null, high), boneIndex: BONE.uarmR });
  woolParts.push({ geo: buildLimbParts(FOREARM_LEN, 0.054, 0.050, 0.045, spec.tunicColor, CRIMSON_PIPING, high), boneIndex: BONE.farmR });

  // Gloved hands hugging exact cylinder radii
  const leftWristOffset = spec.leftGripRadius + 0.042;
  const rightWristOffset = spec.rightGripRadius + 0.042;
  leatherParts.push({ geo: buildHandGeo('L', spec.leftGripRadius, spec.leftGripTaper ?? 0, high), boneIndex: BONE.handL });
  leatherParts.push({ geo: buildHandGeo('R', spec.rightGripRadius, spec.rightGripTaper ?? 0, high), boneIndex: BONE.handR });

  const woolGeo = mergeSkinnedParts(woolParts);
  const leatherGeo = mergeSkinnedParts(leatherParts);
  const brassGeo = mergeSkinnedParts(brassParts);
  const skinGeo = mergeSkinnedParts(skinParts);

  const makeSkinned = (name: string, geo: BufferGeometry, mat: Material) => {
    const sm = new SkinnedMesh(geo, mat);
    sm.name = `ff_${spec.id}_${name}`;
    sm.castShadow = true;
    sm.receiveShadow = name !== 'brass';
    sm.bind(skeleton, new Matrix4());
    sm.frustumCulled = false;
    group.add(sm);
    return sm;
  };

  const skinnedMeshes = [
    makeSkinned('wool', woolGeo, mats.brigade.woolCloth),
    makeSkinned('leather', leatherGeo, mats.brigade.leatherWet),
    makeSkinned('brass', brassGeo, mats.brigade.helmetBrass),
    makeSkinned('skin', skinGeo, mats.brigade.skinMat),
  ];

  // Zero-draw contact markers attached directly to bones
  const makeMarker = (parent: Object3D, name: string, x = 0, y = 0, z = 0) => {
    const m = new Object3D();
    m.name = name;
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const contacts = {
    leftPalm: makeMarker(bones[BONE.handL], `contact_${spec.id}_left_palm`),
    rightPalm: makeMarker(bones[BONE.handR], `contact_${spec.id}_right_palm`),
    leftWrist: makeMarker(bones[BONE.handL], `contact_${spec.id}_left_wrist`, -leftWristOffset, 0, 0),
    rightWrist: makeMarker(bones[BONE.handR], `contact_${spec.id}_right_wrist`, -rightWristOffset, 0, 0),
    leftBoot: makeMarker(bones[BONE.root], `contact_${spec.id}_left_boot`, spec.leftFoot.x, spec.leftFoot.y, spec.leftFoot.z),
    rightBoot: makeMarker(bones[BONE.root], `contact_${spec.id}_right_boot`, spec.rightFoot.x, spec.rightFoot.y, spec.rightFoot.z),
  };

  // Pre-allocated math scratch objects (zero alloc in applyPose)
  const _spineLocal = new Matrix4();
  const _spineWorld = new Matrix4();
  const _skullBase = new Vector3();
  const _hipL = new Vector3();
  const _hipR = new Vector3();
  const _ankleL = new Vector3(spec.leftFoot.x, spec.leftFoot.y + 0.095, spec.leftFoot.z);
  const _ankleR = new Vector3(spec.rightFoot.x, spec.rightFoot.y + 0.095, spec.rightFoot.z);
  const _kneeL = new Vector3();
  const _kneeR = new Vector3();
  const _shoulderL = new Vector3();
  const _shoulderR = new Vector3();
  const _elbowL = new Vector3();
  const _elbowR = new Vector3();
  const _wristL = new Vector3();
  const _wristR = new Vector3();
  const _xAx = new Vector3();
  const _yAx = new Vector3();
  const _zAx = new Vector3();
  const _fDir = new Vector3();
  const _basis = new Matrix4();
  const _ref = new Vector3(0, 0, 1);
  const _qTmp = new Quaternion();

  const solveArmToCylinder = (
    shoulder: Vector3,
    gripPos: Vector3,
    cylAxis: Vector3,
    thumbHint: Vector3,
    elbowPole: Vector3,
    wristOffset: number,
    outElbow: Vector3,
    outWrist: Vector3,
    uarmBone: Bone,
    farmBone: Bone,
    handBone: Bone,
  ) => {
    _zAx.copy(cylAxis).normalize();
    if (_zAx.dot(thumbHint) < 0) _zAx.negate();

    // 1. Preliminary elbow solve using extended forearm length to find natural sagittal hand angle
    solveTwoBoneIK(shoulder, gripPos, elbowPole, UPPER_ARM_LEN, FOREARM_LEN + wristOffset, outElbow);
    _fDir.subVectors(gripPos, outElbow);
    _xAx.copy(_fDir).addScaledVector(_zAx, -_fDir.dot(_zAx));
    if (_xAx.lengthSq() < 1e-6) _xAx.crossVectors(_zAx, _ref);
    if (_xAx.lengthSq() < 1e-6) _xAx.set(1, 0, 0);
    _xAx.normalize();

    // 2. Orthonormal hand frame with local +Z along cylinder axis and -X pointing straight back along forearm
    _yAx.crossVectors(_zAx, _xAx).normalize();
    _basis.makeBasis(_xAx, _yAx, _zAx);
    handBone.position.copy(gripPos);
    handBone.quaternion.setFromRotationMatrix(_basis);

    // 3. Exact wrist pocket & final 2-bone arm IK
    outWrist.copy(gripPos).addScaledVector(_xAx, -wristOffset);
    solveTwoBoneIK(shoulder, outWrist, elbowPole, UPPER_ARM_LEN, FOREARM_LEN, outElbow);
    orientLimbBetween(uarmBone, shoulder, outElbow, _ref);
    orientLimbBetween(farmBone, outElbow, outWrist, _ref);
  };

  const applyPose = (
    pelvisPos: Vector3,
    pelvisRotY: number,
    pelvisPitch: number,
    spinePitch: number,
    spineYaw: number,
    spineRoll: number,
    headPitch: number,
    headYaw: number,
    kneePoleL: Vector3,
    kneePoleR: Vector3,
    elbowPoleL: Vector3,
    elbowPoleR: Vector3,
    leftGripPos: Vector3,
    leftGripAxis: Vector3,
    leftThumbHint: Vector3,
    rightGripPos: Vector3,
    rightGripAxis: Vector3,
    rightThumbHint: Vector3,
  ) => {
    const bPelvis = bones[BONE.pelvis];
    bPelvis.position.copy(pelvisPos);
    bPelvis.rotation.set(0, pelvisRotY, pelvisPitch);
    bPelvis.updateMatrix();

    // Spine anchored atop pelvis
    const bSpine = bones[BONE.spine];
    _spineLocal.compose(
      _fDir.set(0, 0.06, 0),
      _qTmp.setFromEuler(bSpine.rotation.set(spineRoll, spineYaw, spinePitch)),
      _xAx.set(1, 1, 1),
    );
    _spineWorld.multiplyMatrices(bPelvis.matrix, _spineLocal);
    _spineWorld.decompose(bSpine.position, bSpine.quaternion, bSpine.scale);

    // Pitch and yaw describe the sight line in the crew frame. The
    // shoulder roll carries through at reduced amplitude to keep the gaze
    // on the job as the pelvis takes the thrust.
    const bHead = bones[BONE.head];
    _skullBase.set(0.014, 0.608, 0).applyMatrix4(_spineWorld);
    bHead.rotation.set(spineRoll * 0.42, headYaw, headPitch, 'YZX');
    bHead.position.set(0.004, -0.125, 0).applyQuaternion(bHead.quaternion).add(_skullBase);

    // Hip joints from pelvis (local -Z = left, +Z = right)
    _hipL.set(0, -0.02, -spec.hipHalfW).applyMatrix4(bPelvis.matrix);
    _hipR.set(0, -0.02, spec.hipHalfW).applyMatrix4(bPelvis.matrix);
    solveTwoBoneIK(_hipL, _ankleL, kneePoleL, THIGH_LEN, SHIN_LEN, _kneeL);
    solveTwoBoneIK(_hipR, _ankleR, kneePoleR, THIGH_LEN, SHIN_LEN, _kneeR);
    orientLimbBetween(bones[BONE.thighL], _hipL, _kneeL, _ref);
    orientLimbBetween(bones[BONE.shinL], _kneeL, _ankleL, _ref);
    orientLimbBetween(bones[BONE.thighR], _hipR, _kneeR, _ref);
    orientLimbBetween(bones[BONE.shinR], _kneeR, _ankleR, _ref);

    // Shoulder joints from spine
    _shoulderL.set(0, 0.435, -spec.shoulderHalfW).applyMatrix4(_spineWorld);
    _shoulderR.set(0, 0.435, spec.shoulderHalfW).applyMatrix4(_spineWorld);

    solveArmToCylinder(
      _shoulderL, leftGripPos, leftGripAxis, leftThumbHint, elbowPoleL, leftWristOffset,
      _elbowL, _wristL, bones[BONE.uarmL], bones[BONE.farmL], bones[BONE.handL],
    );
    solveArmToCylinder(
      _shoulderR, rightGripPos, rightGripAxis, rightThumbHint, elbowPoleR, rightWristOffset,
      _elbowR, _wristR, bones[BONE.uarmR], bones[BONE.farmR], bones[BONE.handR],
    );
  };

  return {
    group,
    bones,
    skeleton,
    skinnedMeshes,
    geometries: [woolGeo, leatherGeo, brassGeo, skinGeo],
    leftWristOffset,
    rightWristOffset,
    contacts,
    applyPose,
    dispose() {
      for (const g of [woolGeo, leatherGeo, brassGeo, skinGeo]) g.dispose();
      skeleton.dispose();
      group.clear();
    },
  };
}
