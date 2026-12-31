/** Hero 1873 firefighter mounted on scaling ladder 1 (x = 13 m) operating the real brass lance of jets[1].
 *  Reads exact ladder rung coordinates from `src/street/street.ts` and barrel coordinates from `src/director/hoseLine.ts`
 *  without duplicating the ladder, hose, or brass nozzle. */
import { BufferAttribute, Color, CylinderGeometry, Group, Mesh, Quaternion, Vector3, type BufferGeometry } from 'three';
import type { Quality } from '../contracts';
import { jets } from '../street/street';
import { arcPoint } from '../director/streams';
import { makeSphere, makeTube, mergeColored } from '../brigade/geom';
import {
  BELT_EYE,
  BONE,
  buildCrewFigure,
  tagInventedTree,
  type CrewFigureRig,
  type LanceMaterials,
} from './crewBuilder';

// Exact geometry constants of ladder 1 from `src/street/street.ts` (read-only reference)
export const LADDER_X = 13;
export const LADDER_BASE_Y = 0.06;
export const LADDER_TOP_Y = 13.54;
export const LADDER_BASE_Z = 12.64;
export const LADDER_CONTACT_Z = 0.604;
export const LADDER_RAIL_HALF_X = 0.274;
export const LADDER_RUNG_COUNT = Math.ceil(Math.hypot(LADDER_TOP_Y, LADDER_BASE_Z - LADDER_CONTACT_Z) / 0.37); // 49
export const LADDER_RUNG_HALF_W = 0.3055;
export const LADDER_RUNG_HALF_H = 0.032;
export const LADDER_RUNG_HALF_D = 0.037;
// On the left stile between rungs 36 and 37, away from both mortises.
export const LADDER_LEFT_GRIP_Y = 10.075;
const BARREL_GRIP = 0.80;

export function ladderRungCenter(i: number, out = new Vector3()): Vector3 {
  const t = i / LADDER_RUNG_COUNT;
  return out.set(
    LADDER_X,
    LADDER_BASE_Y + (LADDER_TOP_Y - LADDER_BASE_Y) * t,
    LADDER_BASE_Z + (LADDER_CONTACT_Z - LADDER_BASE_Z) * t,
  );
}

export function ladderRailZ(y: number): number {
  return LADDER_BASE_Z - ((y - LADDER_BASE_Y) * (LADDER_BASE_Z - LADDER_CONTACT_Z)) / (LADDER_TOP_Y - LADDER_BASE_Y);
}

// Exact real brass lance stations from `src/director/hoseLine.ts` (read-only reference)
export function getJet1BrassGeometry() {
  const mouth = new Vector3(...jets[1].start);
  const aim = new Vector3(...arcPoint(jets[1], 1, 0.0001)).sub(mouth).normalize();
  const at = (d: number) => mouth.clone().addScaledVector(aim, -d);
  const rear = at(0.316).add(new Vector3(0, 0, -0.104));
  const tip = at(0.14);
  const barrelAxis = tip.clone().sub(rear).normalize();
  // Leave the wrist on the first taper, below the change of axis.
  const rightGripPos = rear.clone().lerp(tip, BARREL_GRIP);
  return { mouth, aim, rear, tip, barrelAxis, rightGripPos };
}

export const LADDER_RIGHT_RUNG = 33;
export const LADDER_LEFT_RUNG = 34;

export interface LadderCrewBuild {
  group: Group;
  figure: CrewFigureRig;
  railAnchor: Vector3;
  nozzleGripPos: Vector3;
  nozzleGripAxis: Vector3;
  leftRailGripPos: Vector3;
  leftRailGripAxis: Vector3;
  geometries: BufferGeometry[];
  apply(time: number, water: number): void;
  dispose(): void;
}

// A fixed-length line between two swivels. Solve the chord of a circular
// arc with equal links. The slack lies in the vertical plane through the
// two eyes, and is taken up as the body leans back under water pressure.
function makeSafetyLine() {
  const length = 0.382, links = 10, sides = 8;
  const geo = new CylinderGeometry(0.012, 0.012, 1, sides, links);
  geo.translate(0, 0.5, 0);
  const p = geo.getAttribute('position'), n = geo.getAttribute('normal');
  const flat = p.clone(), normal = n.clone();
  const tint = new Color(0x2c1d15);
  const colours = new BufferAttribute(new Float32Array(p.count * 3), 3);
  for (let i = 0; i < p.count; i++) colours.setXYZ(i, tint.r, tint.g, tint.b);
  geo.setAttribute('color', colours);
  const bow = new Vector3(), q = new Quaternion(), tmp = new Vector3();
  const sin = new Float64Array(links + 1), cos = new Float64Array(links + 1);
  const bend = (span: number, rotation: Quaternion) => {
    // Local Y is the chord. Orthogonal projection picks the low side.
    bow.set(0, -1, 0).applyQuaternion(q.copy(rotation).invert());
    bow.y = 0;
    bow.normalize();
    let lo = 0, hi = Math.PI / 2;
    for (let j = 0; j < 17; j++) {
      const a = (lo + hi) / 2;
      if (length * Math.sin(a) > span * links * Math.sin(a / links)) lo = a;
      else hi = a;
    }
    const angle = (lo + hi) / 2;
    const radius = span * 0.5 / Math.sin(angle);
    for (let k = 0; k <= links; k++) {
      const a = angle * (2 * k / links - 1);
      sin[k] = Math.sin(a);
      cos[k] = Math.cos(a);
    }
    for (let i = 0; i < p.count; i++) {
      const k = Math.round(flat.getY(i) * links);
      const s = sin[k], c = cos[k];
      const x = flat.getX(i), z = flat.getZ(i), across = x * bow.x + z * bow.z;
      const sag = radius * (c - cos[0]) + (c - 1) * across;
      p.setXYZ(i, x + bow.x * sag, 0.5 + (radius + across) * s / span, z + bow.z * sag);
      const nx = normal.getX(i), ny = normal.getY(i), nz = normal.getZ(i);
      const toward = nx * bow.x + nz * bow.z;
      const tilt = (c - 1) * toward - ny * s;
      // Compensate for the inverse transpose of the mesh's span scale.
      tmp.set(nx + bow.x * tilt, (ny * c + toward * s) * span, nz + bow.z * tilt).normalize();
      n.setXYZ(i, tmp.x, tmp.y, tmp.z);
    }
    p.needsUpdate = n.needsUpdate = true;
  };
  return { geo, bend };
}

export function buildLadderCrew(mats: LanceMaterials, quality: Quality): LadderCrewBuild {
  const group = new Group();
  group.name = 'ladder_crew';

  const rungR = ladderRungCenter(LADDER_RIGHT_RUNG);
  const rungL = ladderRungCenter(LADDER_LEFT_RUNG);
  const railDir = new Vector3(0, LADDER_TOP_Y - LADDER_BASE_Y, LADDER_CONTACT_Z - LADDER_BASE_Z).normalize();
  const jet1 = getJet1BrassGeometry();

  const leftRailGripY = LADDER_LEFT_GRIP_Y;
  const leftRailGripPos = new Vector3(LADDER_X - LADDER_RAIL_HALF_X, leftRailGripY, ladderRailZ(leftRailGripY));
  const railAnchorY = 10.088;
  const railAnchor = new Vector3(LADDER_X + LADDER_RAIL_HALF_X, railAnchorY, ladderRailZ(railAnchorY));

  // Put the ankle projection inside the tread, just behind its centre.
  const rightFoot = { x: LADDER_X + 0.107, y: rungR.y + LADDER_RUNG_HALF_H, z: rungR.z + 0.023, yaw: Math.PI * 0.5 - 0.31 };
  const leftFoot = { x: LADDER_X - 0.107, y: rungL.y + LADDER_RUNG_HALF_H, z: rungL.z + 0.023, yaw: Math.PI * 0.5 + 0.36 };

  const figure = buildCrewFigure(
    {
      id: 'ladder',
      height: 1.78,
      shoulderHalfW: 0.212,
      hipHalfW: 0.114,
      tunicColor: 0x1e2839,
      trouserColor: 0x181f2a,
      skinColor: 0xc99674,
      hairColor: 0x3b2a20,
      hasBeard: true,
      hasPouch: true,
      crestHeight: 0.105,
      leftFoot,
      rightFoot,
      leftGripRadius: 0.055 - 0.007 * (leftRailGripY - LADDER_BASE_Y) / (LADDER_TOP_Y - LADDER_BASE_Y),
      rightGripRadius: 0.056 - BARREL_GRIP * 0.008,
      rightGripTaper: 0.008 / jet1.rear.distanceTo(jet1.tip),
    },
    mats,
    quality,
  );
  group.add(figure.group);

  // A closed loop in the transverse plane of the inclined stile. The
  // tether terminates on the outboard swivel instead of inside the wood.
  const outward = new Vector3(0, -railDir.z, railDir.y);
  const railEye = railAnchor.clone().addScaledVector(outward, 0.073);
  const wrap = Array.from({ length: 12 }, (_, i) => {
    const angle = i * Math.PI / 6;
    const p = railAnchor.clone().addScaledVector(outward, Math.cos(angle) * 0.0603);
    p.x += Math.sin(angle) * 0.0603;
    return p.toArray();
  });
  const strapLoopGeo = mergeColored([
    makeTube(wrap, 24, 0.0105, 8, 0x342319, true),
    makeSphere(0.019, 10, 7, railEye.x, railEye.y, railEye.z, 0xdcb452),
  ]);
  const strapLoop = new Mesh(strapLoopGeo, mats.brigade.leatherWet);
  strapLoop.name = 'ladder_rail_loop';
  strapLoop.castShadow = true;
  group.add(strapLoop);

  // Dynamic tether span from right hip to rail anchor (scaled along local +Y, zero alloc)
  const { geo: tetherGeo, bend } = makeSafetyLine();
  const tetherMesh = new Mesh(tetherGeo, mats.brigade.leatherWet);
  tetherMesh.name = 'ladder_safety_tether';
  tetherMesh.castShadow = true;
  group.add(tetherMesh);

  tagInventedTree(group);

  // Pre-allocated scratch vectors
  const _pelvisPos = new Vector3();
  const _hipAnchor = new Vector3();
  const _tetherDir = new Vector3();
  const _up = new Vector3(0, 1, 0);
  const _qTether = new Quaternion();
  // Knees open alongside the stiles. A street-facing pole bends both
  // legs away from their toes and sends the raised thigh behind the hip.
  const _kneePoleL = new Vector3(-1, 0.20, -0.15).normalize();
  const _kneePoleR = new Vector3(1, 0.20, -0.15).normalize();
  const _elbowPoleL = new Vector3(-0.78, -0.44, 0.44).normalize();
  const _elbowPoleR = new Vector3(0.86, 0.38, 0.34).normalize();
  const _leftThumbHint = new Vector3(0, 1, 0);
  const _rightThumbHint = new Vector3(0, 1, 0);
  const _rightGripPos = jet1.rightGripPos.clone();
  const _rightGripAxis = jet1.barrelAxis.clone();

  const apply = (time: number, water: number): void => {
    const tremor = water * (Math.sin(time * 7.2) * 0.008 + Math.sin(time * 11.8) * 0.004);
    const breath = Math.sin(time * 1.9) * 0.006;

    // Taller athletic stance firmly on the street (+Z) side of the ladder, clear of every oak rung
    _pelvisPos.set(
      LADDER_X + 0.06 + tremor * 0.5,
      10.02 - 0.018 * water + breath * 0.6,
      4.16 + 0.030 * water + tremor,
    );
    const pelvisRotY = Math.PI * 0.5 + 0.14; // faces -Z toward burning facade, slightly left toward nozzle
    const pelvisPitch = -(0.08 + 0.03 * water);
    const spinePitch = -(0.28 - 0.04 * water + breath * 1.5);
    const spineYaw = 0.06;
    const spineRoll = -0.04;
    // Lead the gaze from the mouth toward the far side of the arc.
    const sight = Math.sin(time * 1.26 + 0.22);
    const headPitch = 0.41 + 0.22 * water + 0.024 * sight - tremor * 0.55;
    const headYaw = 2.00 + 0.155 * water + 0.035 * Math.sin(time * 1.41);

    figure.applyPose(
      _pelvisPos,
      pelvisRotY,
      pelvisPitch,
      spinePitch,
      spineYaw,
      spineRoll,
      headPitch,
      headYaw,
      _kneePoleL,
      _kneePoleR,
      _elbowPoleL,
      _elbowPoleR,
      leftRailGripPos,
      railDir,
      _leftThumbHint,
      _rightGripPos,
      _rightGripAxis,
      _rightThumbHint,
    );

    // Each end stays centred in the corresponding brass swivel.
    const spine = figure.bones[BONE.spine];
    _hipAnchor.set(...BELT_EYE).applyQuaternion(spine.quaternion).add(spine.position);
    _tetherDir.subVectors(railEye, _hipAnchor);
    const len = _tetherDir.length();
    tetherMesh.position.copy(_hipAnchor);
    tetherMesh.scale.set(1, Math.max(0.01, len), 1);
    tetherMesh.quaternion.copy(_qTether.setFromUnitVectors(_up, _tetherDir.normalize()));
    bend(len, _qTether);
  };

  apply(0, 0);

  return {
    group,
    figure,
    railAnchor,
    nozzleGripPos: _rightGripPos,
    nozzleGripAxis: _rightGripAxis,
    leftRailGripPos,
    leftRailGripAxis: railDir,
    geometries: [strapLoopGeo, tetherGeo],
    apply,
    dispose() {
      strapLoopGeo.dispose();
      tetherGeo.dispose();
      figure.dispose();
      group.clear();
    },
  };
}
