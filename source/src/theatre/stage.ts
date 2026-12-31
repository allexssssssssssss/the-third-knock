/** Raked stage deck (Moynet 1/24 incline), masonry fly-tower, catwalks, gridiron,
 *  moonlit Romantic Grand Opéra layered painted wings, moonlit lakeside backdrop,
 *  and torn charred backdrop shreds for heavy stage collapse / ruin! */
import {
  Group,
  Mesh,
  PlaneGeometry,
  type BufferGeometry,
} from 'three';
import { SITE, type Quality } from '../contracts/index';
import { createBoxGeometryAt, createShearedBeamGeometry, mergeNormalized } from './geometry';
import type { MaterialBank } from './materials';

export interface StageBuild {
  group: Group;
  stageLeftWings: Group;
  stageRightWings: Group;
  stageBordersRig: Group;
  stageBackdrop: Mesh;
  tornBackdropGroup: Group;
  geometries: BufferGeometry[];
}

function stageFloorY(z: number): number {
  return -z / 24;
}

export function buildStage(materials: MaterialBank, quality: Quality): StageBuild {
  const group = new Group();
  group.name = 'stage';

  const stageLeftWings = new Group();
  stageLeftWings.name = 'stage_wings_left';
  const stageRightWings = new Group();
  stageRightWings.name = 'stage_wings_right';
  const stageBordersRig = new Group();
  stageBordersRig.name = 'stage_borders_rig';
  const tornBackdropGroup = new Group();
  tornBackdropGroup.name = 'torn_backdrop';
  tornBackdropGroup.visible = false;

  group.add(stageLeftWings, stageRightWings, stageBordersRig, tornBackdropGroup);

  const geometries: BufferGeometry[] = [];
  const track = (geo: BufferGeometry): BufferGeometry => {
    geometries.push(geo);
    return geo;
  };

  const depth = SITE.stageDepth; // 24 m
  const width = 22.0;
  const hw = width * 0.5;

  // --- 1. Raked Planked Stage Floor + Apron Deck merged cleanly (1 draw, trap seam in texture) ---
  // 'depth' is the run in plan. Using it as slope length left a slit
  // of daylight exactly where the carpenter draws the chalk line.
  const floorGeo = new PlaneGeometry(width, Math.hypot(depth,depth/24), 1, 1);
  floorGeo.rotateX(-Math.PI * 0.5);
  floorGeo.rotateX(Math.atan(1 / 24));
  floorGeo.translate(0, 0.5, -depth * 0.5);
  const apronGeo = createBoxGeometryAt(12.8, 0.14, 1.25, 0, -0.07, 0.625);
  // Match the rear planks across the joint with the level apron.
  const position=apronGeo.getAttribute('position'),uv=apronGeo.getAttribute('uv');
  for(let i=0;i<position.count;i++)uv.setXY(i,.5+position.getX(i)/width,-position.getZ(i)/depth);
  const floorMesh = new Mesh(track(mergeNormalized([floorGeo, apronGeo])), materials.stagePlanks);
  floorMesh.name = 'stage_floor';
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // --- 2. Stage House Masonry Walls & Gridiron (vent clear at SITE.stageVent = [0,17,-4]) ---
  const wallParts: BufferGeometry[] = [
    createBoxGeometryAt(0.45, 22.0, depth, -hw - 0.225, 10.0, -depth * 0.5),
    createBoxGeometryAt(0.45, 22.0, depth, hw + 0.225, 10.0, -depth * 0.5),
    createBoxGeometryAt(width + 0.9, 22.0, 0.5, 0, 10.0, -depth - 0.25),
    createBoxGeometryAt(width, 0.45, 16.0, 0, 20.8, -16.0),
    createBoxGeometryAt(7.2, 0.45, 8.0, -7.4, 20.8, -4.0),
    createBoxGeometryAt(7.2, 0.45, 8.0, 7.4, 20.8, -4.0),
  ];
  const wallsMesh = new Mesh(track(mergeNormalized(wallParts)), materials.stageMasonry);
  wallsMesh.name = 'stage_masonry_shell';
  group.add(wallsMesh);

  const timberParts: BufferGeometry[] = [];
  for (const gy of [8.5, 14.0]) {
    for (const sx of [-1, 1]) {
      timberParts.push(createBoxGeometryAt(2.2, 0.16, depth - 1.2, sx * (hw - 1.15), gy, -depth * 0.5));
      timberParts.push(createBoxGeometryAt(0.08, 1.05, depth - 1.2, sx * (hw - 2.2), gy + 0.55, -depth * 0.5));
    }
  }
  const rafterCount = quality === 'high' ? 8 : 5;
  for (let i = 0; i < rafterCount; i++) {
    const rz = -1.5 - (i / (rafterCount - 1)) * 20.5;
    if (Math.abs(rz - SITE.stageVent[2]) < 1.6) continue;
    timberParts.push(createBoxGeometryAt(width, 0.34, 0.28, 0, 19.3, rz));
  }
  // Vertical hemp fly-rigging ropes & side pinrail tie-offs running to gridiron (0 extra draws!)
  const ropeDepths = [-3.02, -7.02, -11.22, -15.42, -19.56];
  for (const rz of ropeDepths) {
    for (const rx of [-6.2, -3.1, 3.1, 6.2]) {
      timberParts.push(createBoxGeometryAt(0.032, 7.2, 0.032, rx, 15.8, rz));
    }
    timberParts.push(createBoxGeometryAt(0.036, 10.2, 0.036, -7.25, 13.8, rz));
    timberParts.push(createBoxGeometryAt(0.036, 10.2, 0.036, 7.25, 13.8, rz));
  }
  // Timber fly pinrail beams along left & right galleries
  timberParts.push(createBoxGeometryAt(0.22, 0.24, depth - 2.0, -7.35, 9.6, -depth * 0.5));
  timberParts.push(createBoxGeometryAt(0.22, 0.24, depth - 2.0, 7.35, 9.6, -depth * 0.5));
  const gridMesh = new Mesh(track(mergeNormalized(timberParts)), materials.roofTimber);
  gridMesh.name = 'stage_fly_grid';
  group.add(gridMesh);

  // --- 3. Layered Moonlit Painted Wings (clear of SITE.ignition = [-2.4, 0.5, -3.8]) ---
  const wingDepths = [-3.2, -7.2, -11.4, -15.6];
  const leftCanvas: BufferGeometry[] = [];
  const leftFrames: BufferGeometry[] = [];
  const rightCanvas: BufferGeometry[] = [];
  const rightFrames: BufferGeometry[] = [];

  for (let i = 0; i < wingDepths.length; i++) {
    const wz = wingDepths[i];
    const wy = stageFloorY(wz);
    const wingW = 3.2;
    const wingH = 10.6;
    const innerX = 5.05 - i * 0.36;

    const lPlane = new PlaneGeometry(wingW, wingH);
    lPlane.translate(-(innerX + wingW * 0.5), wy + wingH * 0.5, wz);
    leftCanvas.push(lPlane);
    leftFrames.push(createBoxGeometryAt(wingW + 0.1, 0.12, 0.12, -(innerX + wingW * 0.5), wy + 0.06, wz - 0.10));
    leftFrames.push(createBoxGeometryAt(0.12, wingH, 0.12, -(innerX + 0.06), wy + wingH * 0.5, wz - 0.10));
    leftFrames.push(createBoxGeometryAt(0.12, wingH, 0.12, -(innerX + wingW - 0.06), wy + wingH * 0.5, wz - 0.10));

    const rPlane = new PlaneGeometry(wingW, wingH);
    rPlane.scale(-1, 1, 1); // Mirror painted perspective inward for symmetry
    rPlane.translate(innerX + wingW * 0.5, wy + wingH * 0.5, wz);
    rightCanvas.push(rPlane);
    rightFrames.push(createBoxGeometryAt(wingW + 0.1, 0.12, 0.12, innerX + wingW * 0.5, wy + 0.06, wz - 0.10));
    rightFrames.push(createBoxGeometryAt(0.12, wingH, 0.12, innerX + 0.06, wy + wingH * 0.5, wz - 0.10));
    rightFrames.push(createBoxGeometryAt(0.12, wingH, 0.12, innerX + wingW - 0.06, wy + wingH * 0.5, wz - 0.10));
  }

  const lWingMesh = new Mesh(track(mergeNormalized(leftCanvas)), materials.sceneryCanvas);
  lWingMesh.name = 'stage_left_wings_canvas';
  stageLeftWings.add(lWingMesh);
  if (quality === 'high') {
    const lFrameMesh = new Mesh(track(mergeNormalized(leftFrames)), materials.freshTimber);
    lFrameMesh.name = 'stage_left_wings_frames';
    stageLeftWings.add(lFrameMesh);
  } else {
    for (const f of leftFrames) f.dispose();
  }

  const rWingMesh = new Mesh(track(mergeNormalized(rightCanvas)), materials.sceneryCanvas);
  rWingMesh.name = 'stage_right_wings_canvas';
  stageRightWings.add(rWingMesh);
  if (quality === 'high') {
    const rFrameMesh = new Mesh(track(mergeNormalized(rightFrames)), materials.freshTimber);
    rFrameMesh.name = 'stage_right_wings_frames';
    stageRightWings.add(rFrameMesh);
  } else {
    for (const f of rightFrames) f.dispose();
  }

  // Sculpted asymmetric draped overhead borders with scalloped valance curve & wooden battens
  const borderCanvas: BufferGeometry[] = [];
  const borderRig: BufferGeometry[] = [];
  for (let i = 0; i < wingDepths.length; i++) {
    const bz = wingDepths[i] + 0.18;
    const bw = 13.8 - i * 0.55;
    const bh = 2.65;
    const by = 11.45 + i * 0.18;
    const bGeo = new PlaneGeometry(bw, bh, quality === 'high' ? 16 : 10, 3);
    const pos = bGeo.getAttribute('position');
    const asymPhase = i * 1.15;
    for (let v = 0; v < pos.count; v++) {
      const px = pos.getX(v);
      const py = pos.getY(v);
      const t = (px + bw * 0.5) / bw; // 0..1 across stage width
      const edgeWeight = Math.max(0, -py / (bh * 0.5)); // 1 along bottom draped hem
      // Asymmetric sweeping swag dipping lower on alternating stage side
      const drapeDip =
        Math.sin(t * Math.PI * 2.0 + asymPhase) * 0.42 +
        Math.cos(t * Math.PI * 4.0) * 0.14 -
        Math.pow(Math.abs(t - 0.5) * 2.0, 1.8) * 0.65;
      const zFold = Math.sin(t * Math.PI * 6.0 + i) * 0.12 * edgeWeight;
      pos.setY(v, py + drapeDip * edgeWeight);
      pos.setZ(v, zFold);
    }
    bGeo.computeVertexNormals();
    bGeo.translate(0, by, bz);
    borderCanvas.push(bGeo);
    borderRig.push(createBoxGeometryAt(bw + 0.45, 0.12, 0.12, 0, by + bh * 0.5 + 0.06, bz - 0.06));
  }
  const borderMesh = new Mesh(track(mergeNormalized(borderCanvas)), materials.sceneryCanvas);
  borderMesh.name = 'stage_borders_canvas';
  const rigMesh = new Mesh(track(mergeNormalized(borderRig)), materials.freshTimber);
  rigMesh.name = 'stage_batten_rig';
  stageBordersRig.add(borderMesh, rigMesh);

  // Grand moonlit Romantic lakeside backdrop (dedicated high-res texture!)
  const backGeo = new PlaneGeometry(14.8, 12.6);
  backGeo.translate(0, stageFloorY(-19.5) + 6.3, -19.5);
  const stageBackdrop = new Mesh(track(mergeNormalized([backGeo])), materials.sceneryBackdropMat);
  stageBackdrop.name = 'stage_backdrop_moonlit';
  group.add(stageBackdrop);

  // Torn charred backdrop shreds hanging from snapped tilted batten (visible in ruin/fall.stage)
  const tornParts: BufferGeometry[] = [
    // Snapped angled batten beam
    createShearedBeamGeometry(12.4, 0.18, 0.18, -0.4, 10.6, -19.1, 0.04, 0, -0.22),
    // Jagged charred shredded strips revealing blackened masonry wall behind
    createBoxGeometryAt(2.4, 7.6, 0.08, -5.2, 6.2, -19.0, 0.06, 0.05, -0.10),
    createBoxGeometryAt(1.6, 4.8, 0.08, -2.1, 7.9, -19.0, -0.05, 0, 0.14),
    createBoxGeometryAt(1.9, 6.2, 0.08, 1.9, 6.8, -19.0, 0.08, -0.06, -0.08),
    createBoxGeometryAt(2.6, 8.8, 0.08, 5.0, 5.5, -19.0, -0.04, 0.04, 0.12),
    // Fallen sheared batten timber on stage deck
    createShearedBeamGeometry(6.8, 0.24, 0.24, 1.2, 0.72, -12.6, 0.05, 0.42, 0.02),
    createShearedBeamGeometry(5.2, 0.22, 0.22, -3.4, 0.68, -14.8, -0.04, -0.35, 0.03),
  ];
  const tornMesh = new Mesh(track(mergeNormalized(tornParts)), materials.charredRuinMat);
  tornMesh.name = 'torn_backdrop_shreds';
  tornBackdropGroup.add(tornMesh);

  return {
    group,
    stageLeftWings,
    stageRightWings,
    stageBordersRig,
    stageBackdrop,
    tornBackdropGroup,
    geometries,
  };
}
