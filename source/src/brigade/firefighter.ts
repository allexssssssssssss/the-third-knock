/** Articulated 1873 Parisian sapeurs-pompiers adult firefighter builder (`src/brigade/firefighter.ts`).
 *  Sculpted faces readable in profile (eyes, brow, projecting nose, cheekbones, jaw, beard on veteran),
 *  gleaming brass casque helmets with sweeping crest, double-breasted dark wool tunics with crimson piping,
 *  leather belts & boots, volumetric gripping hands wrapped cleanly around the pump T-handle,
 *  and zero-allocation coupled full-body IK (weight transfer, torso pitch/twist, zero foot slip, zero palm error). */
import { Group, Matrix4, Mesh, Object3D, PlaneGeometry, Quaternion, Vector3, type BufferGeometry as BG } from 'three';
import type { Quality } from '../contracts';
import {
  clamp,
  createLoftedGeo,
  ellipseRing,
  makeBox,
  makeCyl,
  makeSphere,
  makeTube,
  mergeColored,
  orientLimbBetween,
  solveTwoBoneIK,
  tagEvidence,
} from './geom';
import type { BrigadeMaterials } from './materials';
import { HANDLE_R } from './pump';

export const WRIST_OFFSET = 0.064;

const BASIS =
  'Original fictional 1873 Paris sapeurs-pompiers firefighters (dark wool tunic, brass casque, leather equipment); invented reconstruction';

export interface FirefighterSpec {
  id: 'left' | 'right';
  facing: 1 | -1; // +1 faces +X (left firefighter), -1 faces -X (right firefighter)
  height: number;
  shoulderHalfW: number;
  hipHalfW: number;
  tunicColor: number;
  trouserColor: number;
  skinColor: number;
  hairColor: number;
  hasBeard: boolean;
  crestHeight: number;
  leftFoot: readonly [number, number]; // world [x, z] at y = 0
  rightFoot: readonly [number, number]; // world [x, z] at y = 0
  neutralPelvisX: number;
  neutralPelvisZ: number;
  pelvisY: number;
  pelvisYaw: number;
}

export const LEFT_FIREFIGHTER_SPEC: FirefighterSpec = Object.freeze({
  id: 'left',
  facing: 1,
  height: 1.78,
  shoulderHalfW: 0.212,
  hipHalfW: 0.114,
  tunicColor: 0x202a3b,
  trouserColor: 0x1a202b,
  skinColor: 0xc99674,
  hairColor: 0x3b2a20,
  hasBeard: true,
  crestHeight: 0.105,
  leftFoot: [-1.42, -0.20] as const,
  rightFoot: [-1.74, 0.18] as const,
  neutralPelvisX: -1.56,
  neutralPelvisZ: -0.01,
  pelvisY: 0.90,
  pelvisYaw: -0.06,
});

export const RIGHT_FIREFIGHTER_SPEC: FirefighterSpec = Object.freeze({
  id: 'right',
  facing: -1,
  height: 1.72,
  shoulderHalfW: 0.198,
  hipHalfW: 0.108,
  tunicColor: 0x283447,
  trouserColor: 0x1d2431,
  skinColor: 0xd4a483,
  hairColor: 0x4b3526,
  hasBeard: false,
  crestHeight: 0.088,
  leftFoot: [1.72, 0.18] as const,
  rightFoot: [1.40, -0.20] as const,
  neutralPelvisX: 1.54,
  neutralPelvisZ: -0.01,
  pelvisY: 0.87,
  pelvisYaw: 0.06,
});

const CRIMSON_PIPING = 0x7a1e25;
const SLEEVE_SHADOW = 0x11151d;
const LEATHER_DARK = 0x281c16;
const GLOVE_MAIN = 0x9c6b42;
const GLOVE_LIGHT = 0xb88456;
const GLOVE_DARK = 0x6c4526;
const GLOVE_CUFF = 0x4b2f1b;
const BRASS_TRIM = 0xdcb452;
const HELMET_GOLD = 0xe6c366;
const EYE_DARK = 0x1e1816;
const EYE_WHITE = 0xcfbda8;

export interface FirefighterBuild {
  group: Group;
  contacts: {
    leftPalm: Object3D;
    rightPalm: Object3D;
    leftBoot: Object3D;
    rightBoot: Object3D;
  };
  geometries: BG[];
  apply(handleLeftWorld: Vector3, handleRightWorld: Vector3, strokeNorm: number, effort: number): void;
}

/** Sculpted adult 19th-century face readable cleanly in profile (+X forward, +Y up, +Z right). */
function buildHeadAndHelmet(
  spec: FirefighterSpec,
  mats: BrigadeMaterials,
  high: boolean,
  track: (g: BG) => BG,
): Group {
  const g = new Group();
  g.name = `ff_${spec.id}_head`;

  const skin: BG[] = [];
  const hair: BG[] = [];
  const brass: BG[] = [];
  const leather: BG[] = [];

  const seg = high ? 20 : 12;

  // Tapered muscular neck extending solidly into the jaw/skull base (zero step!)
  const neckRings = [
    ellipseRing(seg, -0.015, 0.068, 0.066, -0.008, 0),
    ellipseRing(seg, 0.048, 0.056, 0.054, -0.002, 0),
    ellipseRing(seg, 0.132, 0.058, 0.054, 0.006, 0),
  ];
  skin.push(createLoftedGeo(neckRings, spec.skinColor, true, true));

  // Smooth anatomical lofted head with natural jaw -> cheekbones -> brow -> cranium contour
  const sculptRing = (y: number, rx: number, rz: number, ox: number, cheekBulge: number, browBulge: number) => {
    const ring = ellipseRing(seg, y, rx, rz, ox, 0);
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // Softly flare zygomatic cheekbones around front-side angles (±40..65°)
      if (cheekBulge > 0 && ca > 0.15) {
        const cb = Math.pow(Math.sin(Math.abs(a) * 1.4), 2) * cheekBulge * ca;
        ring[i].x += cb * 0.008;
        ring[i].z += Math.sign(sa) * cb * 0.006;
      }
      if (browBulge > 0 && ca > 0.4) {
        ring[i].x += browBulge * Math.pow(ca, 2) * 0.010;
      }
    }
    return ring;
  };
  const headRings = [
    sculptRing(0.088, 0.060, 0.050, 0.024, 0, 0),      // smooth chin point
    sculptRing(0.118, 0.080, 0.070, 0.018, 0.15, 0),   // jawline
    sculptRing(0.155, 0.092, 0.082, 0.013, 0.65, 0),   // mouth / lower cheek
    sculptRing(0.180, 0.096, 0.086, 0.009, 1.0, 0),    // cheekbones (скулы)
    sculptRing(0.208, 0.097, 0.087, 0.004, 0.25, 1.0), // brow ridge
    sculptRing(0.246, 0.096, 0.087, -0.006, 0, 0.2),   // forehead / temple
    sculptRing(0.282, 0.072, 0.066, -0.010, 0, 0),     // upper skull
  ];
  skin.push(createLoftedGeo(headRings, spec.skinColor, true, true));

  // Tapered organic nose bridge seated seamlessly into brow down to sculpted nose tip
  skin.push(makeSphere(0.0155, 10, 8, 0.099, 0.185, 0, spec.skinColor, 1.35, 1.95, 0.72));
  skin.push(makeSphere(0.0135, 10, 8, 0.111, 0.166, 0, spec.skinColor, 1.05, 0.86, 0.90));

  // Clearly readable recessed eyes, dark irises, eyebrows & ears
  for (const sz of [-1, 1]) {
    skin.push(makeSphere(0.019, 8, 6, -0.006, 0.175, sz * 0.087, spec.skinColor, 0.60, 1.25, 0.48));
    skin.push(makeSphere(0.0115, 8, 6, 0.096, 0.194, sz * 0.032, EYE_WHITE, 0.68, 0.64, 0.95));
    hair.push(makeSphere(0.0076, 7, 5, 0.102, 0.194, sz * 0.032, EYE_DARK));
    // Distinct brow line framing eye socket
    hair.push(makeBox(0.016, 0.0085, 0.032, 0.099, 0.210, sz * 0.033, spec.hairColor, sz * 0.10, 0, 0));
  }

  // Hair strictly tucked up/back under rear helmet rim (keeps forehead & eyes fully exposed!)
  hair.push(makeSphere(0.084, high ? 12 : 8, 8, -0.044, 0.214, 0, spec.hairColor, 0.78, 0.82, 0.96));

  if (spec.hasBeard) {
    // Veteran curved French sapeur-pompier mustache + contoured jaw beard
    hair.push(makeTube([[0.098, 0.147, -0.038], [0.110, 0.150, 0], [0.098, 0.147, 0.038]], 10, 0.0095, 6, spec.hairColor));
    hair.push(makeSphere(0.056, 10, 8, 0.058, 0.118, 0, spec.hairColor, 1.02, 0.86, 1.04));
  } else {
    // Natural softly sculpted lips hugging jaw curve (zero protruding strip!)
    skin.push(makeSphere(0.020, 8, 6, 0.093, 0.142, 0, 0xb67c63, 0.52, 0.36, 1.05));
  }

  // --- 1873 Brass Casque Helmet ---
  const hSeg = high ? 20 : 12;
  brass.push(makeSphere(0.118, hSeg, 10, -0.006, 0.248, 0, HELMET_GOLD, 1.07, 0.98, 0.96));
  brass.push(makeCyl(0.120, 0.124, 0.024, hSeg, -0.006, 0.230, 0, BRASS_TRIM, 0, 0, -0.05));
  // Front & rear sloping visors
  brass.push(makeBox(0.088, 0.013, 0.172, 0.106, 0.224, 0, HELMET_GOLD, 0, 0, -0.32));
  brass.push(makeBox(0.086, 0.013, 0.184, -0.114, 0.214, 0, HELMET_GOLD, 0, 0, 0.42));
  // Sweeping arched central brass crest/comb (cimier)
  const ch = spec.crestHeight;
  const combPts: Array<[number, number, number]> = [
    [0.095, 0.268, 0],
    [0.070, 0.308 + ch * 0.72, 0],
    [0.004, 0.322 + ch, 0],
    [-0.076, 0.300 + ch * 0.68, 0],
    [-0.122, 0.238, 0],
  ];
  brass.push(makeTube(combPts, high ? 18 : 12, 0.020, 7, HELMET_GOLD));
  brass.push(makeBox(0.165, ch * 0.85, 0.016, -0.01, 0.300 + ch * 0.42, 0, BRASS_TRIM, 0, 0, 0.12));
  // Rounded sculptural front crest shield (zero text, no boxy slab)
  brass.push(makeSphere(0.036, 10, 8, 0.114, 0.268, 0, BRASS_TRIM, 0.38, 0.96, 0.88));
  // Leather chinstrap descending neatly along jaw edge
  for (const sz of [-1, 1]) {
    const strapPts: Array<[number, number, number]> = [
      [0.004, 0.224, sz * 0.113],
      [0.030, 0.156, sz * 0.088],
      [0.056, 0.098, sz * 0.044],
      [0.062, 0.088, 0],
    ];
    leather.push(makeTube(strapPts, 10, 0.0075, 5, LEATHER_DARK));
    brass.push(makeSphere(0.013, 6, 5, 0.006, 0.224, sz * 0.118, BRASS_TRIM));
  }

  if (high) {
    const skinMesh = new Mesh(track(mergeColored(skin)), mats.skinMat);
    skinMesh.name = `ff_${spec.id}_face`;
    skinMesh.castShadow = true;
    const hairMesh = new Mesh(track(mergeColored(hair)), mats.woolCloth);
    hairMesh.name = `ff_${spec.id}_hair`;
    const helmMesh = new Mesh(track(mergeColored(brass)), mats.helmetBrass);
    helmMesh.name = `ff_${spec.id}_helmet`;
    helmMesh.castShadow = true;
    const strapMesh = new Mesh(track(mergeColored(leather)), mats.leatherWet);
    strapMesh.name = `ff_${spec.id}_chinstrap`;
    g.add(skinMesh, hairMesh, helmMesh, strapMesh);
  } else {
    // Low quality merges vertex-colored hair & chinstrap into face (keeps brass helmet gleaming, saves 4 draws).
    const faceMesh = new Mesh(track(mergeColored([...skin, ...hair, ...leather])), mats.skinMat);
    faceMesh.name = `ff_${spec.id}_face`;
    faceMesh.castShadow = true;
    const helmMesh = new Mesh(track(mergeColored(brass)), mats.helmetBrass);
    helmMesh.name = `ff_${spec.id}_helmet`;
    helmMesh.castShadow = true;
    g.add(faceMesh, helmMesh);
  }
  return g;
}

/** Volumetric adult gloved gripping hand wrapped cleanly around a radius 0.022 m crossbar running along Z.
 *  Origin (0, 0, 0) sits right on the bar centerline; palm & wrist contact markers live inside hand! */
function buildGrippingHand(
  sideLabel: 'L' | 'R',
  spec: FirefighterSpec,
  mats: BrigadeMaterials,
  high: boolean,
  track: (g: BG) => BG,
): { hand: Group; palmContact: Object3D; wristContact: Object3D } {
  const hand = new Group();
  hand.name = `ff_${spec.id}_hand_${sideLabel}`;

  const parts: BG[] = [];
  const gripR = HANDLE_R + 0.0085; // fingers hug outer bar surface cleanly
  const seg = high ? 10 : 7;

  // Sculpted leather-gloved metacarpal palm & back of hand (smooth rounded contours, zero boxy corners!)
  parts.push(makeSphere(0.039, seg, 8, -gripR - 0.015, 0.004, 0, GLOVE_MAIN, 0.68, 0.88, 1.12));
  // Smooth rounded dorsal metacarpal bridge uniting the four knuckles
  parts.push(makeSphere(0.037, seg, 7, -gripR - 0.011, 0.017, 0, GLOVE_LIGHT, 0.64, 0.48, 1.06));
  // Darker inner palm pad & thenar cushion catching crisp shadow against handle
  parts.push(makeSphere(0.021, seg, 6, -gripR - 0.017, -0.022, sideLabel === 'L' ? 0.021 : -0.021, GLOVE_DARK, 0.92, 0.96, 1.10));

  // Tapered leather wrist & fitted dark gauntlet cuff collar bridging seamlessly into the sleeve mouth
  parts.push(makeCyl(0.027, 0.031, 0.044, seg, -gripR - 0.032, 0.001, 0, GLOVE_MAIN, 0, 0, Math.PI * 0.5));
  parts.push(makeCyl(0.034, 0.036, 0.026, seg, -WRIST_OFFSET + 0.010, 0.0, 0, GLOVE_CUFF, 0, 0, Math.PI * 0.5));
  parts.push(makeCyl(0.037, 0.037, 0.007, seg, -WRIST_OFFSET + 0.020, 0.0, 0, GLOVE_LIGHT, 0, 0, Math.PI * 0.5));

  // 4 cohesive articulated gloved fingers wrapping top -> front -> under side of handle
  const zOffsets = [-0.027, -0.009, 0.009, 0.027];
  const fRads = [0.0098, 0.0104, 0.0098, 0.0088];
  for (let i = 0; i < 4; i++) {
    const fz = zOffsets[i];
    const r = fRads[i];
    const pts: Array<[number, number, number]> = [
      [-gripR - 0.002, 0.026, fz],
      [-0.001, gripR + 0.0045, fz],
      [gripR + 0.0035, 0.001, fz],
      [0.008, -gripR - 0.0025, fz],
    ];
    parts.push(makeTube(pts, high ? 10 : 6, r, 7, GLOVE_MAIN));
    // Distinct sculpted MCP & PIP knuckle highlights readable under raking side light
    parts.push(makeSphere(r * 1.12, 8, 6, -gripR + 0.000, 0.026, fz, GLOVE_LIGHT, 1.0, 0.86, 0.96));
    parts.push(makeSphere(r * 1.06, 8, 6, 0.008, gripR + 0.004, fz, GLOVE_LIGHT, 0.96, 0.88, 0.96));
  }

  // Opposed thick gloved thumb wrapping across the lower-side face
  const thumbSign = sideLabel === 'L' ? 1 : -1;
  const thumbPts: Array<[number, number, number]> = [
    [-gripR - 0.010, -0.016, thumbSign * 0.032],
    [-0.008, -gripR - 0.007, thumbSign * 0.023],
    [0.018, -gripR + 0.002, thumbSign * 0.004],
  ];
  parts.push(makeTube(thumbPts, high ? 8 : 5, 0.0115, 6, GLOVE_MAIN));

  const mesh = new Mesh(track(mergeColored(parts)), mats.leatherWet);
  mesh.name = `ff_${spec.id}_hand_${sideLabel}_mesh`;
  mesh.castShadow = true;
  hand.add(mesh);

  // Exact control point inside the figure's hand coordinate frame
  const palmContact = new Object3D();
  palmContact.name = `contact_${spec.id}_${sideLabel === 'L' ? 'left' : 'right'}_palm`;
  palmContact.position.set(0, 0, 0);
  hand.add(palmContact);

  // Exact revolute wrist pivot inside hand coordinate frame matching WRIST_OFFSET
  const wristContact = new Object3D();
  wristContact.name = `contact_${spec.id}_${sideLabel === 'L' ? 'left' : 'right'}_wrist`;
  wristContact.position.set(-WRIST_OFFSET, 0, 0);
  hand.add(wristContact);

  return { hand, palmContact, wristContact };
}

/** Tapered lofted limb segment running along local +Y from y = 0 to y = len. */
function buildLimbMesh(
  name: string,
  len: number,
  rStart: number,
  rMid: number,
  rEnd: number,
  colorHex: number,
  cuffColorHex: number | null,
  mat: BrigadeMaterials['woolCloth'],
  high: boolean,
  track: (g: BG) => BG,
): Mesh {
  const seg = high ? 12 : 8;
  const parts: BG[] = [];
  const rings = [
    ellipseRing(seg, -0.024, rStart * 0.90, rStart * 0.90),
    ellipseRing(seg, len * 0.14, rStart, rStart * 0.97),
    ellipseRing(seg, len * 0.50, rMid, rMid * 0.95),
    ellipseRing(seg, len * 0.86, rEnd, rEnd * 0.96),
    ellipseRing(seg, len + (cuffColorHex !== null ? 0.008 : 0.018), rEnd * 0.90, rEnd * 0.90),
  ];
  parts.push(createLoftedGeo(rings, colorHex, true, true));
  // Smooth rounded joint caps at both ends so bent elbows/knees/shoulders never show flat rims
  parts.push(makeSphere(rStart * 0.90, seg, 6, 0, 0, 0, colorHex));
  parts.push(makeSphere(cuffColorHex !== null ? rEnd * 0.84 : rEnd * 0.88, seg, 6, 0, cuffColorHex !== null ? len - 0.010 : len, 0, colorHex));
  if (cuffColorHex !== null) {
    // Crisp crimson cuff piping + recessed dark sleeve-mouth shadow rim meeting the leather glove cuff
    parts.push(makeCyl(rEnd * 1.12, rEnd * 1.07, 0.036, seg, 0, len - 0.032, 0, cuffColorHex));
    parts.push(makeCyl(rEnd * 1.01, rEnd * 1.05, 0.014, seg, 0, len - 0.007, 0, SLEEVE_SHADOW));
  }
  const mesh = new Mesh(track(mergeColored(parts)), mat);
  mesh.name = name;
  mesh.castShadow = true;
  return mesh;
}

/** Grounded period leather work-boot resting flush on y = 0 facing +X (rotated by spec.facing). */
function addBoot(
  parts: BG[],
  x: number,
  z: number,
  yaw: number,
  high: boolean,
): void {
  const tx = (g: BG) => {
    g.rotateY(yaw);
    g.translate(x, 0, z);
    return g;
  };
  // Flat leather sole + low heel flush on y = 0
  parts.push(tx(makeBox(0.28, 0.028, 0.112, 0.055, 0.014, 0, LEATHER_DARK)));
  parts.push(tx(makeBox(0.088, 0.044, 0.108, -0.040, 0.022, 0, LEATHER_DARK)));
  // Rounded leather vamp / toe box
  parts.push(tx(makeSphere(0.056, high ? 10 : 7, 7, 0.125, 0.048, 0, LEATHER_DARK, 1.35, 0.72, 0.92)));
  // Mid-calf boot shaft centered tightly around ankle socket (0, 0.12, 0)
  parts.push(tx(makeCyl(0.066, 0.056, 0.17, high ? 12 : 8, 0.0, 0.105, 0, LEATHER_DARK)));
}

export function buildFirefighter(
  spec: FirefighterSpec,
  mats: BrigadeMaterials,
  quality: Quality,
): FirefighterBuild {
  const high = quality === 'high';
  const group = new Group();
  group.name = `firefighter_${spec.id}`;

  const geometries: BG[] = [];
  const track = (g: BG) => {
    geometries.push(g);
    return g;
  };

  // --- 1. Static Grounded Leather Boots + Contact Shadows ---
  const bootParts: BG[] = [];
  const bootYaw = spec.facing === 1 ? -0.10 : Math.PI + 0.10;
  addBoot(bootParts, spec.leftFoot[0], spec.leftFoot[1], bootYaw, high);
  addBoot(bootParts, spec.rightFoot[0], spec.rightFoot[1], bootYaw * -1 + (spec.facing === 1 ? 0 : Math.PI * 2), high);
  const bootsMesh = new Mesh(track(mergeColored(bootParts)), mats.leatherWet);
  bootsMesh.name = `ff_${spec.id}_boots`;
  bootsMesh.castShadow = true;
  bootsMesh.receiveShadow = true;
  group.add(bootsMesh);

  // Soft boot contact shadows at y = 0.004
  const shParts: BG[] = [];
  for (const [fx, fz] of [spec.leftFoot, spec.rightFoot]) {
    const p = new PlaneGeometry(0.42, 0.24);
    p.rotateX(-Math.PI * 0.5);
    p.translate(fx + spec.facing * 0.05, 0.004, fz);
    shParts.push(p.toNonIndexed());
    p.dispose();
  }
  const shMesh = new Mesh(track(mergeColored(shParts)), mats.shadowMat);
  shMesh.name = `ff_${spec.id}_boot_shadows`;
  group.add(shMesh);

  // Exact planted boot control points inside figure root (y = 0)
  const leftBootMarker = new Object3D();
  leftBootMarker.name = `contact_${spec.id}_left_boot`;
  leftBootMarker.position.set(spec.leftFoot[0], 0, spec.leftFoot[1]);
  const rightBootMarker = new Object3D();
  rightBootMarker.name = `contact_${spec.id}_right_boot`;
  rightBootMarker.position.set(spec.rightFoot[0], 0, spec.rightFoot[1]);
  group.add(leftBootMarker, rightBootMarker);

  // --- 2. Articulated Pelvis, Torso & Head ---
  const pelvis = new Group();
  pelvis.name = `ff_${spec.id}_pelvis`;
  group.add(pelvis);

  const spine = new Group();
  spine.name = `ff_${spec.id}_spine`;
  spine.position.set(0, 0.06, 0);
  pelvis.add(spine);

  const tSeg = high ? 16 : 10;
  const clothParts: BG[] = [];
  // Double-breasted 1873 wool tunic skirt flaring over hips -> tailored waist -> broad chest -> shoulders
  const torsoRings = [
    ellipseRing(tSeg, -0.17, 0.145, 0.188),
    ellipseRing(tSeg, -0.02, 0.128, 0.164),
    ellipseRing(tSeg, 0.16, 0.132, 0.168),
    ellipseRing(tSeg, 0.34, 0.156, 0.214),
    ellipseRing(tSeg, 0.45, 0.148, spec.shoulderHalfW + 0.015),
    ellipseRing(tSeg, 0.50, 0.082, 0.088),
  ];
  clothParts.push(createLoftedGeo(torsoRings, spec.tunicColor, true, true));
  // Standing crimson-piped uniform collar
  clothParts.push(makeCyl(0.082, 0.088, 0.058, tSeg, 0, 0.505, 0, CRIMSON_PIPING));
  // Crimson hem/cuff front trim hugging chest contour without protruding at collar
  clothParts.push(makeBox(0.020, 0.36, 0.024, 0.143, 0.25, 0, CRIMSON_PIPING, 0, 0, -0.06));
  // Softly contoured rounded shoulder rolls seated high & inward (zero clipping into upper arm caps)
  for (const sz of [-1, 1]) {
    clothParts.push(
      makeSphere(0.048, 10, 7, 0.0, 0.482, sz * (spec.shoulderHalfW - 0.042), CRIMSON_PIPING, 1.08, 0.32, 0.82),
    );
  }

  const torsoMesh = new Mesh(track(mergeColored(clothParts)), mats.woolCloth);
  torsoMesh.name = `ff_${spec.id}_torso`;
  torsoMesh.castShadow = true;
  spine.add(torsoMesh);

  // Leather waist belt, cross-strap & brass double-breasted buttons
  const leatherParts: BG[] = [];
  leatherParts.push(makeCyl(0.148, 0.150, 0.058, tSeg, 0, 0.08, 0, LEATHER_DARK, 0, 0, 0, false));
  // Diagonal cross-strap lying cleanly flat across tunic chest
  leatherParts.push(makeTube([[0.128, 0.08, -0.10], [0.142, 0.28, -0.02], [0.02, 0.47, 0.09], [-0.142, 0.28, 0.04], [-0.128, 0.08, -0.09]], 14, 0.013, 5, LEATHER_DARK));
  // Veteran leather utility belt pouch for clearer silhouette differentiation
  if (spec.hasBeard) {
    leatherParts.push(makeBox(0.075, 0.088, 0.046, 0.01, 0.035, 0.168, LEATHER_DARK));
    leatherParts.push(makeBox(0.079, 0.032, 0.050, 0.01, 0.068, 0.168, GLOVE_CUFF));
  }
  const leatherMesh = new Mesh(track(mergeColored(leatherParts)), mats.leatherWet);
  leatherMesh.name = `ff_${spec.id}_leather`;
  spine.add(leatherMesh);

  const btnParts: BG[] = [];
  // Brass belt buckle
  btnParts.push(makeBox(0.022, 0.068, 0.068, 0.148, 0.08, 0, BRASS_TRIM));
  // Epaulette brass collar buttons seated cleanly atop shoulder rolls
  for (const sz of [-1, 1]) {
    btnParts.push(makeSphere(0.0095, 6, 5, 0.0, 0.495, sz * (spec.shoulderHalfW - 0.028), BRASS_TRIM));
  }
  // Double-breasted brass button rows
  for (const by of [0.18, 0.26, 0.34, 0.41]) {
    for (const bz of [-0.052, 0.052]) {
      btnParts.push(makeSphere(0.011, 6, 5, 0.148 + (by - 0.18) * 0.06, by, bz, BRASS_TRIM));
    }
  }
  const btnMesh = new Mesh(track(mergeColored(btnParts)), mats.brassWet);
  btnMesh.name = `ff_${spec.id}_buttons`;
  spine.add(btnMesh);

  // Head & gleaming brass helmet
  const head = buildHeadAndHelmet(spec, mats, high, track);
  head.position.set(0.01, 0.50, 0);
  spine.add(head);

  // --- 3. Articulated Legs (Thighs + Shins) ---
  const thighLen = 0.46;
  const shinLen = 0.44;
  const thighL = buildLimbMesh(`ff_${spec.id}_thigh_L`, thighLen, 0.095, 0.082, 0.068, spec.trouserColor, null, mats.woolCloth, high, track);
  const shinL = buildLimbMesh(`ff_${spec.id}_shin_L`, shinLen, 0.068, 0.062, 0.054, spec.trouserColor, null, mats.woolCloth, high, track);
  const thighR = buildLimbMesh(`ff_${spec.id}_thigh_R`, thighLen, 0.095, 0.082, 0.068, spec.trouserColor, null, mats.woolCloth, high, track);
  const shinR = buildLimbMesh(`ff_${spec.id}_shin_R`, shinLen, 0.068, 0.062, 0.054, spec.trouserColor, null, mats.woolCloth, high, track);
  group.add(thighL, shinL, thighR, shinR);

  // --- 4. Articulated Arms (Upper Arms + Forearms + Volumetric Gripping Hands) ---
  const upperArmLen = 0.33;
  const forearmLen = 0.31;
  const upperArmL = buildLimbMesh(`ff_${spec.id}_uarm_L`, upperArmLen, 0.072, 0.062, 0.053, spec.tunicColor, null, mats.woolCloth, high, track);
  const forearmL = buildLimbMesh(`ff_${spec.id}_farm_L`, forearmLen, 0.054, 0.050, 0.045, spec.tunicColor, CRIMSON_PIPING, mats.woolCloth, high, track);
  const upperArmR = buildLimbMesh(`ff_${spec.id}_uarm_R`, upperArmLen, 0.072, 0.062, 0.053, spec.tunicColor, null, mats.woolCloth, high, track);
  const forearmR = buildLimbMesh(`ff_${spec.id}_farm_R`, forearmLen, 0.054, 0.050, 0.045, spec.tunicColor, CRIMSON_PIPING, mats.woolCloth, high, track);
  group.add(upperArmL, forearmL, upperArmR, forearmR);

  const gripL = buildGrippingHand('L', spec, mats, high, track);
  const gripR = buildGrippingHand('R', spec, mats, high, track);
  group.add(gripL.hand, gripR.hand);

  tagEvidence(group, BASIS);

  // Scratch vectors (zero alloc in apply)
  const _hipL = new Vector3();
  const _hipR = new Vector3();
  const _ankleL = new Vector3();
  const _ankleR = new Vector3();
  const _kneeL = new Vector3();
  const _kneeR = new Vector3();
  const _shoulderL = new Vector3();
  const _shoulderR = new Vector3();
  const _wristL = new Vector3();
  const _wristR = new Vector3();
  const _elbowL = new Vector3();
  const _elbowR = new Vector3();
  const _kneePole = new Vector3(spec.facing, 0.15, 0).normalize();
  const _elbowPoleL = new Vector3(-spec.facing * 0.58, -0.78, -spec.facing * 0.28).normalize();
  const _elbowPoleR = new Vector3(-spec.facing * 0.58, -0.78, spec.facing * 0.28).normalize();
  const _ref = new Vector3(0, 0, 1);
  const _handQuat = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), spec.facing === 1 ? 0 : Math.PI);
  const _handRotZ = new Quaternion();
  const _spineToGroup = new Matrix4();

  const apply = (
    handleLeftWorld: Vector3,
    handleRightWorld: Vector3,
    strokeNorm: number,
    effort: number,
  ): void => {
    // strokeNorm > 0 when LEFT handle is DOWN (theta > 0) and RIGHT handle is UP.
    // localPress > 0 = pressing DOWN, < 0 = pulling UP.
    const localPress = spec.facing * strokeNorm;
    const push = localPress * effort;

    // Coupled pelvis weight shift & drop (authentic full-body leverage!)
    const px = spec.neutralPelvisX + spec.facing * (0.045 * push);
    const py = spec.pelvisY - 0.055 * Math.max(0, push) - 0.015 * effort * (1 - Math.abs(push));
    const pz = spec.neutralPelvisZ;
    pelvis.position.set(px, py, pz);
    pelvis.rotation.set(0, (spec.facing === 1 ? 0 : Math.PI) + spec.pelvisYaw + 0.04 * push, 0);

    // Torso leans forward on downstroke, upright/slight arch on upstroke
    const pitch = -(0.20 + 0.17 * push); // negative local Z rotation pitches +X torso forward/down!
    spine.rotation.set(0.03 * push, -0.05 * push, pitch);

    // Head stabilizes gaze directly toward pump/fire ahead (subtle difference between veteran and younger firefighter)
    head.rotation.set(0, 0.02 * push, -pitch * (spec.hasBeard ? 0.72 : 0.78) + (spec.hasBeard ? 0.05 : 0.02));

    pelvis.updateMatrix();
    spine.updateMatrix();
    _spineToGroup.multiplyMatrices(pelvis.matrix, spine.matrix);

    // Compute hip & shoulder joints strictly in figure-local space (= brigade.root space)
    // In pelvis local coords, LEFT is always -Z and RIGHT is always +Z for both facing +X and -X.
    _hipL.set(0, -0.02, -spec.hipHalfW).applyMatrix4(pelvis.matrix);
    _hipR.set(0, -0.02, spec.hipHalfW).applyMatrix4(pelvis.matrix);
    _ankleL.set(spec.leftFoot[0], 0.095, spec.leftFoot[1]);
    _ankleR.set(spec.rightFoot[0], 0.095, spec.rightFoot[1]);

    // Leg IK (zero foot slip!)
    solveTwoBoneIK(_hipL, _ankleL, _kneePole, thighLen, shinLen, _kneeL);
    solveTwoBoneIK(_hipR, _ankleR, _kneePole, thighLen, shinLen, _kneeR);
    orientLimbBetween(thighL, _hipL, _kneeL, _ref);
    orientLimbBetween(shinL, _kneeL, _ankleL, _ref);
    orientLimbBetween(thighR, _hipR, _kneeR, _ref);
    orientLimbBetween(shinR, _kneeR, _ankleR, _ref);

    // Shoulder joints inside moving spine (local -Z is left, +Z is right)
    _shoulderL.set(0.0, 0.435, -spec.shoulderHalfW).applyMatrix4(_spineToGroup);
    _shoulderR.set(0.0, 0.435, spec.shoulderHalfW).applyMatrix4(_spineToGroup);

    // Treat each T-handle as a revolute joint along local Z so the gloved hand rotates naturally to meet forearm angle (< 25 deg bend)
    gripL.hand.position.copy(handleLeftWorld);
    solveTwoBoneIK(_shoulderL, handleLeftWorld, _elbowPoleL, upperArmLen, forearmLen + WRIST_OFFSET, _elbowL);
    const angleL = clamp(Math.atan2(handleLeftWorld.y - _elbowL.y, spec.facing * (handleLeftWorld.x - _elbowL.x)), -0.94, 0.94);
    gripL.hand.quaternion.copy(_handQuat).multiply(_handRotZ.setFromAxisAngle(_ref, angleL));
    _wristL.set(-WRIST_OFFSET, 0, 0).applyQuaternion(gripL.hand.quaternion).add(handleLeftWorld);
    solveTwoBoneIK(_shoulderL, _wristL, _elbowPoleL, upperArmLen, forearmLen, _elbowL);
    orientLimbBetween(upperArmL, _shoulderL, _elbowL, _ref);
    orientLimbBetween(forearmL, _elbowL, _wristL, _ref);

    gripR.hand.position.copy(handleRightWorld);
    solveTwoBoneIK(_shoulderR, handleRightWorld, _elbowPoleR, upperArmLen, forearmLen + WRIST_OFFSET, _elbowR);
    const angleR = clamp(Math.atan2(handleRightWorld.y - _elbowR.y, spec.facing * (handleRightWorld.x - _elbowR.x)), -0.94, 0.94);
    gripR.hand.quaternion.copy(_handQuat).multiply(_handRotZ.setFromAxisAngle(_ref, angleR));
    _wristR.set(-WRIST_OFFSET, 0, 0).applyQuaternion(gripR.hand.quaternion).add(handleRightWorld);
    solveTwoBoneIK(_shoulderR, _wristR, _elbowPoleR, upperArmLen, forearmLen, _elbowR);
    orientLimbBetween(upperArmR, _shoulderR, _elbowR, _ref);
    orientLimbBetween(forearmR, _elbowR, _wristR, _ref);
  };

  return {
    group,
    contacts: {
      leftPalm: gripL.palmContact,
      rightPalm: gripR.palmContact,
      leftBoot: leftBootMarker,
      rightBoot: rightBootMarker,
    },
    geometries,
    apply,
  };
}
