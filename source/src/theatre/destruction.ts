/** Staged, weighty, reversible prefractured 3D destruction chain & recognizable
 *  daylight ruin remnants for THE THIRD KNOCK (A5).
 *  Zero allocations in updateDestruction(), driven strictly by fall.stage/hall/roof/lamp
 *  (never Date.now()). Every falling piece detaches from its corresponding intact zone,
 *  arcs under gravity with angular inertia, bounces/damps, and settles strictly >= SITE.floor. */
import {
  BoxGeometry,
  CylinderGeometry,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from 'three';
import { SITE, type Quality, type View } from '../contracts/index';
import { rows } from '../finish/survey';
import { brokenGilt, tornVelvet } from './debrisShapes';
import {
  clamp01,
  createBoxGeometryAt,
  createRng,
  createShearedBeamGeometry,
  mergeNormalized,
} from './geometry';
import type { MaterialBank } from './materials';

type ZoneKey = 'stage' | 'hall' | 'roof';

interface PieceTrack {
  zone: ZoneKey;
  t0: number;
  dur: number;
  startPos: [number, number, number];
  endPos: [number, number, number];
  startRot: [number, number, number];
  endRot: [number, number, number];
  scale: [number, number, number];
  tumbleAxis: [number, number, number];
  tumbleAngle: number;
  arcOut: number;
}

export interface DestructionBuild {
  debrisGroup: Group;
  timberInst: InstancedMesh;
  plasterInst: InstancedMesh;
  giltInst: InstancedMesh;
  velvetInst: InstancedMesh;
  suspendedCables: Mesh;
  ruinRemnantsGroup: Group;
  timberTracks: PieceTrack[];
  plasterTracks: PieceTrack[];
  giltTracks: PieceTrack[];
  velvetTracks: PieceTrack[];
  geometries: BufferGeometry[];
}

const _pos = new Vector3();
const _scl = new Vector3();
const _eul = new Euler();
const _qBase = new Quaternion();
const _qTumble = new Quaternion();
const _axis = new Vector3();
const _mat = new Matrix4();

// Use the same longitudinal section as supportSurfaceAt, read from the
// existing seat survey once. No temporary objects in the vertex loop.
const [pit, nextRow] = rows.filter(row => row.kind === 'pit');
const pitSlope = (nextRow.y - pit.y) / (nextRow.z - pit.z);
const risers = rows.filter(row => row.kind === 'amphitheatre');
function hallHeight(z: number): number {
  if (z <= pit.z) return SITE.floor;
  if (z <= risers[0].z) return pit.y + (z - pit.z) * pitSlope;
  for (let i = risers.length - 1; i > 0; i--) {
    if (z >= risers[i].z) return risers[i].y;
  }
  return risers[0].y;
}

/** Test the oriented profile against the floor. A single torn edge may
 * span two different risers even with its centre over the lower one. */
function seatFinish(geometry: BufferGeometry, skinVertices: number, tr: PieceTrack, u: number, matrix: Matrix4): void {
  if (u <= 0.64) return;
  const m = matrix.elements, xyz = geometry.getAttribute('position').array;
  const stage = tr.zone === 'stage';
  let support = -Infinity;
  for (let j = 0; j < 3 * skinVertices; j += 3) {
    const dy = m[1] * xyz[j] + m[5] * xyz[j+1] + m[9] * xyz[j+2];
    const z = m[14] + m[2] * xyz[j] + m[6] * xyz[j+1] + m[10] * xyz[j+2];
    support = Math.max(support, (stage ? -z / 24 : hallHeight(z)) - dy);
  }
  // Ease out the old random bedding allowance before first contact. The
  // existing impact at u=.82 and its damped rebound stay on the same clock.
  const contact = support + 0.000002;
  m[13] = Math.max(contact, m[13] + smoothstep((u - 0.64) / 0.18) * (contact - tr.endPos[1]));
}

function smoothstep(t: number): number {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
}

/** Deterministic weighty fall curve: accelerate under gravity (0..0.82), damped settle bounce (0.82..1.0). */
function evalFallMotion(track: PieceTrack, zoneFall: number, outPos: Vector3, outQ: Quaternion, outScl: Vector3): void {
  const rawU = clamp01((zoneFall - track.t0) / track.dur);
  if (rawU <= 0) {
    outPos.set(track.startPos[0], track.startPos[1], track.startPos[2]);
    _eul.set(track.startRot[0], track.startRot[1], track.startRot[2]);
    outQ.setFromEuler(_eul);
    outScl.set(track.scale[0], track.scale[1], track.scale[2]);
    return;
  }

  let fallT: number;
  let bounce = 0;
  if (rawU < 0.82) {
    const n = rawU / 0.82;
    fallT = n * n; // gravity acceleration
  } else {
    fallT = 1.0;
    const b = (rawU - 0.82) / 0.18; // 0..1 settle bounce
    bounce = Math.sin(b * Math.PI) * (1 - b) * 0.22;
  }

  const sx = track.startPos[0], sy = track.startPos[1], sz = track.startPos[2];
  const ex = track.endPos[0], ey = track.endPos[1], ez = track.endPos[2];
  // Slight horizontal outward scatter arc mid-fall
  const lateral = Math.sin(fallT * Math.PI) * track.arcOut;
  const x = sx + (ex - sx) * fallT + lateral * 0.6;
  const z = sz + (ez - sz) * fallT + lateral * 0.4;
  // Guarantee ZERO through-floor penetration at every moment
  const y = Math.max(ey, sy + (ey - sy) * fallT + bounce);

  outPos.set(x, y, z);
  const rotEase = rawU >= 1 ? 1 : smoothstep(rawU);
  _eul.set(
    track.startRot[0] + (track.endRot[0] - track.startRot[0]) * rotEase,
    track.startRot[1] + (track.endRot[1] - track.startRot[1]) * rotEase,
    track.startRot[2] + (track.endRot[2] - track.startRot[2]) * rotEase,
  );
  _qBase.setFromEuler(_eul);
  const tumble = rawU >= 1 ? 0 : Math.sin(rawU * Math.PI) * track.tumbleAngle * (1 - rawU * 0.55);
  _axis.set(track.tumbleAxis[0], track.tumbleAxis[1], track.tumbleAxis[2]).normalize();
  _qTumble.setFromAxisAngle(_axis, tumble);
  outQ.copy(_qBase).multiply(_qTumble);
  outScl.set(track.scale[0], track.scale[1], track.scale[2]);
}

function makeTracks(seed: number, kind: 'timber' | 'plaster' | 'gilt' | 'velvet', count: number): PieceTrack[] {
  const rng = createRng(seed);
  const tracks: PieceTrack[] = [];
  for (let i = 0; i < count; i++) {
    const r = rng();
    const zone: ZoneKey =
      kind === 'timber' ? (r < 0.50 ? 'roof' : r < 0.78 ? 'hall' : 'stage')
      : kind === 'plaster' ? (r < 0.55 ? 'hall' : r < 0.85 ? 'roof' : 'stage')
      : kind === 'gilt' ? (r < 0.72 ? 'hall' : 'stage')
      : (r < 0.55 ? 'hall' : 'stage');

    const t0 = 0.04 + rng() * 0.36;
    const dur = 0.36 + rng() * 0.24; // finishes strictly <= 0.96 so fall=1 has ZERO floating pieces!

    // Keep central chandelier gap around (0, 10.3) and orchestra camera [0, 0.64, 2.8] clear!
    const side = rng() > 0.5 ? 1 : -1;
    let sx = 0, sy = 0, sz = 0, ex = 0, ey = 0, ez = 0;
    if (zone === 'roof') {
      sx = side * (2.6 + rng() * 4.4);
      sy = 16.4 + rng() * 2.4;
      sz = 5.4 + rng() * 11.2;
      ex = side * (2.3 + rng() * 4.0);
      ez = 5.2 + rng() * 10.8;
    } else if (zone === 'hall') {
      // Avoid hero right box notch zone (x > 6.2, z ∈ [3.4, 7.1])
      sx = side * (5.2 + rng() * 2.0);
      sz = 7.4 + rng() * 9.8;
      if (side === -1 && rng() > 0.45) sz = 4.2 + rng() * 12.6;
      sy = 6.2 + rng() * 7.8;
      ex = side * (2.4 + rng() * 3.8);
      ez = Math.max(4.6, Math.min(16.8, sz + (rng() - 0.5) * 1.4));
    } else {
      sx = (rng() - 0.5) * 11.2;
      sy = 7.8 + rng() * 6.5;
      sz = -2.2 - rng() * 13.5;
      ex = Math.max(-6.4, Math.min(6.4, sx + (rng() - 0.5) * 1.8));
      ez = -1.6 - rng() * 13.0;
    }

    // Grounded landing height strictly >= SITE.floor (-1.0) on hall, >= stageFloorY on stage
    const baseFloor = zone === 'stage' ? -ez / 24 : SITE.floor;
    let scale: [number, number, number];
    let halfH = 0.2;
    if (kind === 'timber') {
      const len = 0.8 + rng() * 1.35;
      const th = 0.16 + rng() * 0.16;
      scale = [len, th, th * (0.9 + rng() * 0.35)];
      halfH = th * 0.9;
    } else if (kind === 'plaster') {
      const w = 0.45 + rng() * 0.75;
      const h = 0.28 + rng() * 0.38;
      scale = [w, h, 0.38 + rng() * 0.52];
      halfH = h * 0.55;
    } else if (kind === 'gilt') {
      const s = 0.42 + rng() * 0.55;
      scale = [s, s * 0.72, s * 0.45];
      halfH = s * 0.38;
    } else {
      const w = 0.65 + rng() * 0.95;
      const d = 0.42 + rng() * 0.58;
      scale = [w, 0.12 + rng() * 0.08, d];
      halfH = 0.14;
    }

    ey = baseFloor + halfH + rng() * 0.42;

    tracks.push({
      zone,
      t0,
      dur,
      startPos: [sx, sy, sz],
      endPos: [ex, ey, ez],
      startRot: [(rng() - 0.5) * 0.18, rng() * Math.PI * 2, (rng() - 0.5) * 0.18],
      endRot: [
        kind === 'timber' ? (rng() - 0.5) * 0.32 : (rng() - 0.5) * 0.65,
        rng() * Math.PI * 2,
        kind === 'timber' ? (rng() - 0.5) * 0.36 : (rng() - 0.5) * 0.65,
      ],
      scale,
      tumbleAxis: [rng() - 0.5 || 1, rng() - 0.5, rng() - 0.5],
      tumbleAngle: (1.2 + rng() * 2.4) * (rng() > 0.5 ? 1 : -1),
      arcOut: (rng() - 0.5) * 0.65,
    });
  }
  return tracks;
}

export function buildDestruction(materials: MaterialBank, quality: Quality): DestructionBuild {
  const high = quality === 'high';
  const geometries: BufferGeometry[] = [];
  const track = (g: BufferGeometry): BufferGeometry => {
    geometries.push(g);
    return g;
  };

  const debrisGroup = new Group();
  debrisGroup.name = 'destruction_debris';
  debrisGroup.visible = false;

  const timberGeo = track(createShearedBeamGeometry(3.2, 1.0, 1.0, 0, 0, 0));
  const plasterGeo = track(new BoxGeometry(1, 1, 1));
  const giltGeo = track(brokenGilt(high));
  const velvetGeo = track(tornVelvet(high));

  const timberTracks = makeTracks(187311, 'timber', high ? 32 : 20);
  const plasterTracks = makeTracks(187322, 'plaster', high ? 36 : 22);
  const giltTracks = makeTracks(187333, 'gilt', high ? 24 : 16);
  const velvetTracks = makeTracks(187344, 'velvet', high ? 26 : 16);

  const timberInst = new InstancedMesh(timberGeo, materials.roofTimber, timberTracks.length);
  timberInst.name = 'debris_timber_beams';
  const plasterInst = new InstancedMesh(plasterGeo, materials.ivoryRelief, plasterTracks.length);
  plasterInst.name = 'debris_plaster_masonry';
  const giltInst = new InstancedMesh(giltGeo, materials.giltBrass, giltTracks.length);
  giltInst.name = 'debris_gilt_ornament';
  const velvetInst = new InstancedMesh(velvetGeo, materials.velvetHall, velvetTracks.length);
  velvetInst.name = 'debris_velvet_slats';
  // Packed instance slot -> original track number, including after a seek.
  giltInst.userData.trackIds = new Uint8Array(giltTracks.length);
  velvetInst.userData.trackIds = new Uint8Array(velvetTracks.length);
  // The theatre disposes each tracked geometry once. Free the matching
  // instance buffers then, without touching the shared material bank.
  giltGeo.addEventListener('dispose', () => giltInst.dispose());
  velvetGeo.addEventListener('dispose', () => velvetInst.dispose());

  debrisGroup.add(timberInst, plasterInst, giltInst, velvetInst);

  // Snapped suspended iron counterweight cables hanging from upper breached rim & proscenium
  const cableParts: BufferGeometry[] = [];
  const cableSpecs: Array<[number, number, number, number, number]> = [
    [-5.8, 13.8, -2.4, 7.6, 0.08],
    [-4.2, 14.5, -5.2, 9.2, -0.11],
    [5.4, 14.2, -3.1, 8.1, -0.09],
    [3.8, 13.6, -6.5, 6.8, 0.14],
    [-6.2, 14.8, 8.8, 8.2, 0.06],
    [6.1, 15.1, 11.4, 7.4, -0.07],
    // The centre suspension is part of the falling fitting. Nothing is
    // fixed to the air over the oculus once the key has let go.
  ];
  for (const [cx, cy, cz, len, tilt] of cableSpecs) {
    const c = new CylinderGeometry(0.022, 0.026, len, 6);
    c.rotateZ(tilt);
    c.translate(cx, cy - len * 0.45, cz);
    cableParts.push(c);
  }
  const suspendedCables = new Mesh(track(mergeNormalized(cableParts)), materials.ironDevice);
  suspendedCables.name = 'debris_suspended_cables';
  suspendedCables.visible = false;
  debrisGroup.add(suspendedCables);

  // --- Recognizable Daylight Ruin Remnants (broken horseshoe arcade, staircase, gilt shards) ---
  const ruinRemnantsGroup = new Group();
  ruinRemnantsGroup.name = 'ruin_architecture_remnants';
  ruinRemnantsGroup.visible = false;

  const arcadeParts: BufferGeometry[] = [];
  // Broken horseshoe upper perimeter masonry piers & window lintels framing daylight sky
  const wallAngles = [0.22, 0.56, 0.92, 1.32, 1.72, 2.12, 2.52, 2.90];
  for (let i = 0; i < wallAngles.length; i++) {
    const a = wallAngles[i];
    const px = 9.1 * Math.cos(a);
    const pz = 10.3 + 10.4 * Math.sin(a);
    const yaw = Math.atan2(-px, 10.3 - pz);
    const h = 10.2 + ((i * 7) % 4) * 1.45;
    arcadeParts.push(createBoxGeometryAt(1.85, h, 0.58, px, SITE.floor + h * 0.5, pz, 0, yaw, 0));
    if (i % 2 === 0 && i < wallAngles.length - 1) {
      // Surviving broken arch lintel stub bridging bays
      arcadeParts.push(createBoxGeometryAt(2.8, 0.72, 0.48, px, SITE.floor + h - 0.55, pz, 0, yaw, (i % 4 === 0 ? -0.06 : 0.08)));
    }
  }
  // Broken grand gallery staircase at rear-left corner visible cleanly from orchestra (t=143)
  const stairCount = 11;
  for (let i = 0; i < stairCount; i++) {
    const sy = SITE.floor + 0.16 + i * 0.34;
    const sz = 14.0 + i * 0.34;
    const sx = -4.8 - (i * 0.10);
    const treadW = i > 7 ? 1.55 - (i - 7) * 0.22 : 1.75; // snapped ragged top treads
    arcadeParts.push(createBoxGeometryAt(treadW, 0.28, 0.42, sx, sy, sz, 0, 0.18, i > 8 ? -0.14 : 0));
  }
  // Grounded foreground fallen stone cornice chunks framing orchestra bottom edge (clear of SITE.orchestra!)
  arcadeParts.push(createBoxGeometryAt(1.25, 0.36, 0.62, -2.8, SITE.floor + 0.18, 6.2, 0.08, 0.42, -0.06));
  arcadeParts.push(createBoxGeometryAt(0.95, 0.32, 0.54, 2.6, SITE.floor + 0.16, 6.8, -0.05, -0.58, 0.08));
  arcadeParts.push(createBoxGeometryAt(1.10, 0.28, 0.48, -1.9, SITE.floor + 0.14, 8.1, 0.04, 1.12, -0.04));

  const ruinArcadeMesh = new Mesh(track(mergeNormalized(arcadeParts)), materials.ivoryRelief);
  ruinArcadeMesh.name = 'ruin_perimeter_arcade';
  ruinArcadeMesh.receiveShadow = true;
  ruinRemnantsGroup.add(ruinArcadeMesh);

  // Surviving gilded cornice & column fragments gleaming against dark soot/ash in daylight
  const giltShardParts: BufferGeometry[] = [
    createBoxGeometryAt(2.4, 0.22, 0.28, -6.9, 6.2, 9.6, 0.04, Math.PI * 0.45, -0.12),
    createBoxGeometryAt(1.8, 0.22, 0.26, 6.9, 6.1, 11.4, -0.06, -Math.PI * 0.42, 0.15),
    createBoxGeometryAt(2.6, 0.20, 0.26, -0.8, 9.3, 18.6, 0.08, 0.08, -0.09),
    // Fallen gilded capitals catching morning sun on the parterre floor
    createBoxGeometryAt(0.72, 0.44, 0.72, -3.4, SITE.floor + 0.22, 8.6, 0.35, 0.62, -0.28),
    createBoxGeometryAt(0.66, 0.38, 0.66, 3.2, SITE.floor + 0.19, 9.4, -0.28, -0.45, 0.22),
    createBoxGeometryAt(1.15, 0.18, 0.28, -2.4, SITE.floor + 0.12, 5.6, 0.12, 0.85, -0.08),
  ];
  const ruinGiltMesh = new Mesh(track(mergeNormalized(giltShardParts)), materials.giltBrass);
  ruinGiltMesh.name = 'ruin_gilt_fragments';
  ruinRemnantsGroup.add(ruinGiltMesh);

  const build: DestructionBuild = {
    debrisGroup,
    timberInst,
    plasterInst,
    giltInst,
    velvetInst,
    suspendedCables,
    ruinRemnantsGroup,
    timberTracks,
    plasterTracks,
    giltTracks,
    velvetTracks,
    geometries,
  };

  // Seed initial matrices deterministically
  updateInstanced(timberInst, timberTracks, 0, 0, 0);
  updateInstanced(plasterInst, plasterTracks, 0, 0, 0);
  updateInstanced(giltInst, giltTracks, 0, 0, 0);
  updateInstanced(velvetInst, velvetTracks, 0, 0, 0);

  return build;
}

function updateInstanced(
  inst: InstancedMesh,
  tracks: PieceTrack[],
  fStage: number,
  fHall: number,
  fRoof: number,
): void {
  const skinVertices: number = inst.geometry.userData.skinVertices ?? 0;
  const trackIds: Uint8Array | undefined = inst.userData.trackIds;
  let active = 0, tail = tracks.length;
  for (let i = 0; i < tracks.length; i++) {
    const tr = tracks[i];
    const zf = tr.zone === 'stage' ? fStage : tr.zone === 'hall' ? fHall : fRoof;
    evalFallMotion(tr, zf, _pos, _qBase, _scl);
    if (skinVertices) {
      // Reuse signed values already sampled for each piece. Vary fold depth
      // and the aperture of the scroll without advancing the random streams.
      _scl.y *= 1 + 0.6 * tr.tumbleAxis[0];
      _scl.z *= 1 + 0.64 * tr.tumbleAxis[1];
    }
    _mat.compose(_pos, _qBase, _scl);
    if (skinVertices) seatFinish(inst.geometry, skinVertices, tr, (zf - tr.t0) / tr.dur, _mat);
    // The undamaged zone must not shed decoration when its neighbour falls.
    // Keep unreleased pieces in the unused tail at their original poses, so
    // even the complete buffer is reproducible after an arbitrary seek.
    const slot = trackIds && zf <= tr.t0 ? --tail : active++;
    inst.setMatrixAt(slot, _mat);
    if (trackIds) trackIds[slot] = i;
  }
  if (trackIds) {
    inst.count = active;
    inst.visible = active > 0;
    // A cached sphere from a previous split-screen half may cover a wholly
    // different zone. Three reuses these bounds after the initial seeding.
    inst.computeBoundingSphere();
    if (inst.boundingBox) inst.computeBoundingBox();
  }
  inst.instanceMatrix.needsUpdate = true;
}

/** Zero-allocation deterministic destruction update across arbitrary scrub times. */
export function updateDestruction(dest: DestructionBuild, view: Readonly<View>): void {
  const isDismantled = view.era === 'dismantled';
  const isRuin = view.era === 'ruin';
  const fStage = isRuin ? Math.max(0.95, clamp01(view.fall.stage)) : clamp01(view.fall.stage);
  const fHall = isRuin ? Math.max(0.95, clamp01(view.fall.hall)) : clamp01(view.fall.hall);
  const fRoof = isRuin ? Math.max(0.95, clamp01(view.fall.roof)) : clamp01(view.fall.roof);

  const anyFall = fStage > 0.04 || fHall > 0.04 || fRoof > 0.04 || isRuin;
  dest.debrisGroup.visible = !isDismantled && anyFall;
  dest.ruinRemnantsGroup.visible = !isDismantled && (isRuin || fHall > 0.42);
  dest.suspendedCables.visible = !isDismantled && (isRuin || fRoof > 0.35 || fStage > 0.35);

  if (!dest.debrisGroup.visible) {
    if (dest.giltInst.count || dest.velvetInst.count) {
      updateInstanced(dest.giltInst, dest.giltTracks, 0, 0, 0);
      updateInstanced(dest.velvetInst, dest.velvetTracks, 0, 0, 0);
    }
    return;
  }
  updateInstanced(dest.timberInst, dest.timberTracks, fStage, fHall, fRoof);
  updateInstanced(dest.plasterInst, dest.plasterTracks, fStage, fHall, fRoof);
  updateInstanced(dest.giltInst, dest.giltTracks, fStage, fHall, fRoof);
  updateInstanced(dest.velvetInst, dest.velvetTracks, fStage, fHall, fRoof);
}
