/** Ground nozzle crew (two adult 1873 firefighters) operating a new brass lance & flexible wet linen hose at jets[2].
 *  Nozzle exit matches jets[2].start and tangent matches arcPoint(jets[2], 2, 0.0001). No new water stream is created. */
import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Group,
  Matrix4,
  Mesh,
  Object3D,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three';
import type { Quality } from '../contracts';
import { jets } from '../street/street';
import { arcPoint } from '../director/streams';
import { makeBox, makeCyl, mergeColored, smoothstep } from '../brigade/geom';
import {
  buildCrewFigure,
  tagInventedTree,
  type CrewFigureRig,
  type LanceMaterials,
} from './crewBuilder';

export const GROUND_HOSE_R = 0.041;
export const GROUND_COLLAR_R = 0.052;
export const GROUND_LANCE_LEN = 0.60;

const BRASS_MAIN = 0xdba548;
const BRASS_DARK = 0xb17d30;
const BRASS_TIP = 0xf2c26b;

export function getJet2Geometry() {
  const mouth = new Vector3(...jets[2].start);
  const aim = new Vector3(...arcPoint(jets[2], 2, 0.0001)).sub(mouth).normalize();
  const rear = mouth.clone().addScaledVector(aim, -GROUND_LANCE_LEN);
  // Place the forefinger forward of the raised coupling at d = 0.178.
  const handUpper = mouth.clone().addScaledVector(aim, -0.126);
  const handLower = mouth.clone().addScaledVector(aim, -0.44);
  return { mouth, aim, rear, handUpper, handLower };
}

interface HoseState {
  pts: Vector3[];
  normals: Vector3[];
  binormals: Vector3[];
  pinUs: number[];
  tSegs: number;
  rSegs: number;
  geo: BufferGeometry;
}

function updateGroundHose(hose: HoseState, time: number, water: number): void {
  const pos = (hose.geo.getAttribute('position') as BufferAttribute).array as Float32Array;
  const nrm = (hose.geo.getAttribute('normal') as BufferAttribute).array as Float32Array;
  const { tSegs, rSegs, pts, normals, binormals, pinUs } = hose;

  for (let i = 0; i <= tSegs; i++) {
    const u = i / tSegs;
    const p = pts[i];
    const n = normals[i];
    const b = binormals[i];
    let minPinDist = 1;
    for (let k = 0; k < pinUs.length; k++) {
      const d = Math.abs(u - pinUs[k]);
      if (d < minPinDist) minPinDist = d;
    }
    const mask = smoothstep(0.015, 0.058, minPinDist) * Math.sin(u * Math.PI);
    const pulse = Math.sin(u * 14.0 - time * 6.2831853);
    const radius = GROUND_HOSE_R + water * mask * 0.004 * pulse;
    const sway = water * mask * 0.010 * Math.sin(u * 9.0 - time * 4.8);
    const cx = p.x + b.x * sway;
    const cy = Math.max(radius + 0.002, p.y + n.y * water * mask * 0.003 * pulse);
    const cz = p.z + b.z * sway;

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
  (hose.geo.getAttribute('position') as BufferAttribute).needsUpdate = true;
  (hose.geo.getAttribute('normal') as BufferAttribute).needsUpdate = true;
}

export interface GroundCrewBuild {
  group: Group;
  nozzleman: CrewFigureRig;
  helper: CrewFigureRig;
  hoseMesh: Mesh;
  brassMesh: Mesh;
  nozzleMouth: Object3D;
  nozzleRear: Object3D;
  hoseHandL: Vector3;
  hoseHandR: Vector3;
  collarAnchors: Array<{ name: string; pos: Vector3; axis: Vector3; radius: number }>;
  geometries: BufferGeometry[];
  apply(time: number, water: number): void;
  dispose(): void;
}

export function buildGroundCrew(mats: LanceMaterials, quality: Quality): GroundCrewBuild {
  const high = quality === 'high';
  const group = new Group();
  group.name = 'ground_crew';

  const jet2 = getJet2Geometry();
  const up = new Vector3(0, 1, 0);

  // Hose path from rear of brass lance down through helper's hands and off-frame down the open western side lane (y = 0 paves)
  const curve = new CatmullRomCurve3(
    [
      jet2.rear.clone(),
      jet2.rear.clone().addScaledVector(jet2.aim, -0.14),
      new Vector3(-23.48, 0.62, -11.90),
      new Vector3(-23.86, 0.58, -11.56),
      new Vector3(-24.45, 0.20, -11.06),
      new Vector3(-25.10, 0.048, -10.55),
      new Vector3(-26.35, 0.058, -9.85), // near collar 1
      new Vector3(-28.10, 0.048, -9.18),
      new Vector3(-29.75, 0.058, -8.72), // near collar 2
      new Vector3(-32.20, 0.048, -8.25),
    ],
    false,
    'centripetal',
  );

  const realTSegs = high ? 72 : 48;
  const rSegs = high ? 10 : 7;
  const sharedSteps = 12;

  // Helper (Firefighter #2) grips hose right in front of his braced stance; collars at shared u = k/12 points
  const uHelperL = 3 / sharedSteps; // nearer nozzleman (helper's left side)
  const uHelperR = 4 / sharedSteps; // nearer ground run (helper's right side)
  const uCollar1 = 8 / sharedSteps;
  const uCollar2 = 11 / sharedSteps;

  const hoseHandR = curve.getPoint(uHelperR);
  const hoseAxisR = curve.getTangent(uHelperR).normalize();
  const hoseHandL = curve.getPoint(uHelperL);
  const hoseAxisL = curve.getTangent(uHelperL).normalize();

  const collarSpecs = [uCollar1, uCollar2].map((u, idx) => {
    const pos = curve.getPoint(u);
    pos.y = Math.max(0.057, pos.y);
    const axis = curve.getTangent(u).normalize();
    return { name: `ground_hose_collar_${idx + 1}`, pos, axis, radius: GROUND_COLLAR_R, u };
  });

  // Sample curve frames
  const pts: Vector3[] = [];
  const normals: Vector3[] = [];
  const binormals: Vector3[] = [];
  for (let i = 0; i <= realTSegs; i++) {
    const u = i / realTSegs;
    const p = curve.getPoint(u);
    for (const cs of collarSpecs) {
      if (Math.abs(u - cs.u) < 1e-6) p.copy(cs.pos);
    }
    const t = curve.getTangent(u).normalize();
    // A short straight section is trapped by each glove. Retain the same
    // centreline and let the linen flex again immediately beyond the hand.
    for (const grip of [uHelperL, uHelperR]) {
      const ring = Math.round((u - grip) * realTSegs);
      if (Math.abs(ring) !== 1) continue;
      const left = grip === uHelperL;
      t.copy(left ? hoseAxisL : hoseAxisR);
      p.copy(left ? hoseHandL : hoseHandR).addScaledVector(t, ring * 0.052);
    }
    const b = new Vector3().crossVectors(t, up);
    if (b.lengthSq() < 1e-6) b.set(1, 0, 0);
    else b.normalize();
    const n = new Vector3().crossVectors(b, t).normalize();
    pts.push(p);
    normals.push(n);
    binormals.push(b);
  }

  const vertCount = (realTSegs + 1) * (rSegs + 1);
  const posArr = new Float32Array(vertCount * 3);
  const nrmArr = new Float32Array(vertCount * 3);
  const uvArr = new Float32Array(vertCount * 2);
  const colArr = new Float32Array(vertCount * 3);
  const idxArr: number[] = [];
  for (let i = 0; i <= realTSegs; i++) {
    for (let j = 0; j <= rSegs; j++) {
      const k = i * (rSegs + 1) + j;
      uvArr[k * 2] = i / realTSegs;
      uvArr[k * 2 + 1] = j / rSegs;
      colArr[k * 3] = 0.34;
      colArr[k * 3 + 1] = 0.29;
      colArr[k * 3 + 2] = 0.24;
    }
  }
  for (let i = 0; i < realTSegs; i++) {
    for (let j = 0; j < rSegs; j++) {
      const a = i * (rSegs + 1) + j;
      const b = a + 1;
      const c = a + (rSegs + 1);
      const d = c + 1;
      idxArr.push(a, c, b, b, c, d);
    }
  }

  const hoseGeo = new BufferGeometry();
  hoseGeo.setAttribute('position', new BufferAttribute(posArr, 3));
  hoseGeo.setAttribute('normal', new BufferAttribute(nrmArr, 3));
  hoseGeo.setAttribute('uv', new BufferAttribute(uvArr, 2));
  hoseGeo.setAttribute('color', new BufferAttribute(colArr, 3));
  hoseGeo.setIndex(idxArr);

  const hoseState: HoseState = {
    pts,
    normals,
    binormals,
    pinUs: [0, uCollar1, uCollar2, 1, ...[uHelperR, uHelperL].flatMap(u => [u - 1 / realTSegs, u, u + 1 / realTSegs])],
    tSegs: realTSegs,
    rSegs,
    geo: hoseGeo,
  };
  updateGroundHose(hoseState, 0, 0);
  hoseGeo.computeBoundingBox();
  hoseGeo.computeBoundingSphere();

  const hoseMesh = new Mesh(hoseGeo, mats.brigade.hoseLinen);
  hoseMesh.name = 'ground_hose_linen';
  hoseMesh.castShadow = true;
  hoseMesh.receiveShadow = true;
  group.add(hoseMesh);

  // Brass ground lance & both tangent hose collars merged into 1 draw call
  const brassParts: BufferGeometry[] = [];
  const qLance = new Quaternion().setFromUnitVectors(up, jet2.aim);
  const addLanceCyl = (rTop: number, rBot: number, len: number, dCenter: number, col: number) => {
    const g = makeCyl(rTop, rBot, len, high ? 16 : 10, 0, 0, 0, col);
    g.applyQuaternion(qLance);
    const p = jet2.mouth.clone().addScaledVector(jet2.aim, -dCenter);
    g.translate(p.x, p.y, p.z);
    brassParts.push(g);
  };
  // Nozzle tip lip ends at exact jets[2].start
  addLanceCyl(0.036, 0.043, 0.06, 0.03, BRASS_TIP);
  addLanceCyl(0.041, 0.048, 0.14, 0.12, BRASS_MAIN);
  addLanceCyl(0.053, 0.053, 0.024, 0.19, BRASS_DARK);
  addLanceCyl(0.047, 0.055, 0.34, 0.37, BRASS_MAIN);
  addLanceCyl(0.060, 0.056, 0.075, 0.565, BRASS_DARK);
  // Side coupling lugs near rear union
  for (const s of [-1, 1]) {
    const lug = makeBox(0.020, 0.020, 0.022, s * 0.062, 0, 0, BRASS_TIP);
    lug.applyQuaternion(qLance);
    const lp = jet2.mouth.clone().addScaledVector(jet2.aim, -0.565);
    lug.translate(lp.x, lp.y, lp.z);
    brassParts.push(lug);
  }
  // Intermediate hose collars with strictly horizontal locking lugs (zero roll -> brass minY >= 0.004 m)
  const qCollar = new Quaternion();
  const lugRight = new Vector3();
  const lugUp = new Vector3();
  const lugBasis = new Matrix4();
  for (const cs of collarSpecs) {
    qCollar.setFromUnitVectors(up, cs.axis);
    const sleeve = makeCyl(GROUND_COLLAR_R, GROUND_COLLAR_R, 0.058, 14, 0, 0, 0, BRASS_MAIN);
    sleeve.applyQuaternion(qCollar);
    sleeve.translate(cs.pos.x, cs.pos.y, cs.pos.z);
    brassParts.push(sleeve);
    lugRight.crossVectors(cs.axis, up).normalize();
    lugUp.crossVectors(lugRight, cs.axis).normalize();
    lugBasis.makeBasis(lugRight, cs.axis, lugUp);
    qCollar.setFromRotationMatrix(lugBasis);
    for (const s of [-1, 1]) {
      const lug = makeBox(0.016, 0.018, 0.018, s * (GROUND_COLLAR_R + 0.005), 0, 0, BRASS_DARK);
      lug.applyQuaternion(qCollar);
      lug.translate(cs.pos.x, cs.pos.y, cs.pos.z);
      brassParts.push(lug);
    }
  }
  const brassGeo = mergeColored(brassParts);
  const brassMesh = new Mesh(brassGeo, mats.brigade.brassWet);
  brassMesh.name = 'ground_lance_brass';
  brassMesh.castShadow = true;
  group.add(brassMesh);

  // Zero-draw markers exposing nozzle mouth/rear & collars for automated tests
  const nozzleMouth = new Object3D();
  nozzleMouth.name = 'ground_nozzle_mouth';
  nozzleMouth.position.copy(jet2.mouth);
  nozzleMouth.quaternion.copy(qLance);
  const nozzleRear = new Object3D();
  nozzleRear.name = 'ground_nozzle_rear';
  nozzleRear.position.copy(jet2.rear);
  group.add(nozzleMouth, nozzleRear);
  for (const cs of collarSpecs) {
    const m = new Object3D();
    m.name = cs.name;
    m.position.copy(cs.pos);
    m.quaternion.setFromUnitVectors(up, cs.axis);
    m.userData.radius = cs.radius;
    group.add(m);
  }

  // Direction facing from nozzleman toward jet2 mouth in XZ
  const nozzleYaw = Math.atan2(-(jet2.mouth.z - (-12.30)), jet2.mouth.x - (-23.38));

  // Firefighter #1 — Nozzleman (bearded veteran, 1.78 m)
  const nozzleman = buildCrewFigure(
    {
      id: 'ground_1',
      height: 1.78,
      shoulderHalfW: 0.212,
      hipHalfW: 0.114,
      tunicColor: 0x202a3b,
      trouserColor: 0x1a202b,
      skinColor: 0xc99674,
      hairColor: 0x3b2a20,
      hasBeard: true,
      hasPouch: true,
      crestHeight: 0.105,
      leftFoot: { x: -23.16, y: 0, z: -12.66, yaw: nozzleYaw - 0.12 },
      rightFoot: { x: -23.62, y: 0, z: -12.14, yaw: nozzleYaw + 0.10 },
      leftGripRadius: 0.041 + (jet2.handUpper.distanceTo(jet2.mouth) - 0.05) * 0.007 / 0.14,
      rightGripRadius: 0.047 + (jet2.handLower.distanceTo(jet2.mouth) - 0.20) * 0.008 / 0.34,
      leftGripTaper: 0.007 / 0.14,
      rightGripTaper: 0.008 / 0.34,
    },
    mats,
    quality,
  );
  group.add(nozzleman.group);

  // Rear foot takes the weight. The forward foot clears the nozzleman's
  // heel and the left shoulder opens toward him across the running hose.
  const helperYaw = -0.66;
  const helper = buildCrewFigure(
    {
      id: 'ground_2',
      height: 1.72,
      shoulderHalfW: 0.198,
      hipHalfW: 0.108,
      tunicColor: 0x293549,
      trouserColor: 0x1e2532,
      skinColor: 0xd4a483,
      hairColor: 0x4b3526,
      hasBeard: false,
      hasPouch: false,
      crestHeight: 0.088,
      leftFoot: { x: -23.84, y: 0, z: -12.02, yaw: helperYaw + 0.38 },
      rightFoot: { x: -24.42, y: 0, z: -12.18, yaw: helperYaw - 0.48 },
      leftGripRadius: GROUND_HOSE_R,
      rightGripRadius: GROUND_HOSE_R,
    },
    mats,
    quality,
  );
  group.add(helper.group);

  // Single-pass soft ground contact shadows at y = 0.004
  const shadowParts: BufferGeometry[] = [];
  for (const [sx, sz, w, d] of [
    [-23.16, -12.66, 0.44, 0.26],
    [-23.57, -12.16, 0.44, 0.26],
    [-23.79, -12.00, 0.44, 0.26],
    [-24.40, -12.13, 0.28, 0.42],
  ]) {
    const p = new PlaneGeometry(w, d);
    p.rotateX(-Math.PI * 0.5);
    p.translate(sx, 0.004, sz);
    shadowParts.push(p.toNonIndexed());
    p.dispose();
  }
  const shadowGeo = mergeColored(shadowParts);
  const shadowMesh = new Mesh(shadowGeo, mats.brigade.shadowMat);
  shadowMesh.name = 'ground_contact_shadows';
  group.add(shadowMesh);

  tagInventedTree(group);

  // Scratch vectors
  const _p1 = new Vector3();
  const _p2 = new Vector3();
  const _kp1L = new Vector3(0.65, 0.25, -0.72).normalize();
  const _kp1R = new Vector3(0.75, 0.22, -0.62).normalize();
  const _ep1L = new Vector3(-0.35, -0.72, -0.60).normalize();
  const _ep1R = new Vector3(-0.45, -0.75, 0.48).normalize();
  const _kp2L = new Vector3(0.91, 0.24, 0.15).normalize();
  const _kp2R = new Vector3(0.34, 0.19, 0.92).normalize();
  const _ep2L = new Vector3(-0.35, -0.72, -0.60).normalize();
  const _ep2R = new Vector3(-0.55, -0.70, -0.45).normalize();
  const _thumbUp = new Vector3(0, 1, 0);
  const _hAxis1 = jet2.aim.clone();
  const _h1U = jet2.handUpper.clone();
  const _h1L = jet2.handLower.clone();

  const apply = (time: number, water: number): void => {
    const tremor = water * (Math.sin(time * 6.8 + 0.7) * 0.006 + Math.sin(time * 12.1) * 0.003);
    const breath = Math.sin(time * 1.7 + 1.1) * 0.005;

    // Nozzleman braces backward & down against high-angle jet thrust
    _p1.set(-23.38 - 0.032 * water + tremor, 0.89 - 0.020 * water + breath * 0.5, -12.32 + 0.024 * water);
    nozzleman.applyPose(
      _p1,
      nozzleYaw,
      -(0.06 + 0.04 * water),
      -(0.205 - 0.045 * water + breath),
      0.055 + 0.05 * water,
      0.0,
      0.54 + water * 0.24 + 0.024 * Math.sin(time * 1.46 + 0.35),
      0.53 + water * 0.14 + 0.023 * Math.sin(time * 1.65),
      _kp1L,
      _kp1R,
      _ep1L,
      _ep1R,
      _h1U,
      _hAxis1,
      _thumbUp,
      _h1L,
      _hAxis1,
      _thumbUp,
    );

    // The assistant follows the lead man's grip. His hips settle back
    // over the rear foot as the hose stiffens. Both hands stay planted.
    const brace = water * Math.sin(time * 2.38 - 0.31);
    _p2.set(-24.075 - 0.024 * water + tremor * 0.56, 0.774 - 0.033 * water + breath * 0.45 + 0.004 * brace,
      -12.065 - 0.015 * water + 0.005 * brace);
    helper.applyPose(
      _p2,
      helperYaw,
      -(0.10 + 0.035 * water),
      -(0.58 + 0.035 * water + breath),
      0.26 + 0.048 * water + 0.011 * brace,
      0.12 - 0.024 * water - 0.009 * brace,
      -0.23 + 0.16 * water + 0.045 * Math.sin(time * 1.65 + 0.70),
      0.48 + 0.135 * water + 0.042 * Math.sin(time * 1.87 + 0.35),
      _kp2L,
      _kp2R,
      _ep2L,
      _ep2R,
      hoseHandL,
      hoseAxisL,
      _thumbUp,
      hoseHandR,
      hoseAxisR,
      _thumbUp,
    );

    updateGroundHose(hoseState, time, water);
  };

  apply(0, 0);

  return {
    group,
    nozzleman,
    helper,
    hoseMesh,
    brassMesh,
    nozzleMouth,
    nozzleRear,
    hoseHandL,
    hoseHandR,
    collarAnchors: collarSpecs.map(({ name, pos, axis, radius }) => ({ name, pos, axis, radius })),
    geometries: [hoseGeo, brassGeo, shadowGeo],
    apply,
    dispose() {
      hoseGeo.dispose();
      brassGeo.dispose();
      shadowGeo.dispose();
      nozzleman.dispose();
      helper.dispose();
      group.clear();
    },
  };
}
