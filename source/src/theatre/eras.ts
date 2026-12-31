/** Era props & absolute zero-allocation View state controller (A2 rework).
 *  Deep fragmented rubble piles, sheared blackened beams, orderly dismantled numbered
 *  timber site with preservation trestle at SITE.notch, deliberate repair shoring,
 *  and progressive independent destruction across roof, hall, stage, and lamp. */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  SphereGeometry,
} from 'three';
import { SITE, type Quality } from '../contracts/index';
import type { StoryView } from '../director/score';
import { stripLoss } from '../director/afterlight';
import { racks, member, pileCentre, spacers } from '../finish/racks';
import { stageMembers, stageRake } from '../worksite/stock';
import {
  HALL_PLAN,
  clamp01,
  createBoxGeometryAt,
  createRubbleMoundGeometry,
  createShearedBeamGeometry,
  mergeNormalized,
  nz,
  sampleHorseshoeArc,
} from './geometry';
import { updateMaterials, type MaterialBank } from './materials';
import type { HeroBoxBuild } from './heroBox';
import type { AuditoriumBuild } from './auditorium';
import { updateDeviceSheetGeometry, type ProsceniumBuild } from './proscenium';
import { fitRule } from './chalkRule';
import type { StageBuild } from './stage';
import type { RoofAndLampBuild } from './roofAndLamp';
import { updateVignettes, type VignettesBuild } from './vignettes';
import { updateDestruction, type DestructionBuild } from './destruction';

export interface EraPropsBuild {
  group: Group;
  timberScaffolding: Mesh;
  repairShoring: Mesh;
  repairedDetailsMesh: Mesh;
  repairedBulbsMesh: Mesh;
  dismantledSiteGroup: Group;
  ruinRubblePile: Mesh;
  ruinCharredBeams: Mesh;
  geometries: BufferGeometry[];
}

export interface TheatreState {
  materials: MaterialBank;
  heroBox: HeroBoxBuild;
  auditorium: AuditoriumBuild;
  proscenium: ProsceniumBuild;
  stage: StageBuild;
  roofAndLamp: RoofAndLampBuild;
  eraProps: EraPropsBuild;
  vignettes: VignettesBuild;
  destruction: DestructionBuild;
}

function colorizeGeo(raw: BufferGeometry, hex: string): BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  raw.dispose();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const count = g.getAttribute('position').count;
  const cols = new Float32Array(count * 3);
  const c = new Color(hex);
  for (let i = 0; i < count; i++) {
    cols[i * 3] = c.r;
    cols[i * 3 + 1] = c.g;
    cols[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new BufferAttribute(cols, 3));
  return g;
}

function mergeColoredParts(parts: BufferGeometry[]): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  for (const p of parts) {
    const pos = p.getAttribute('position');
    const nrm = p.getAttribute('normal');
    const uv = p.getAttribute('uv');
    const col = p.getAttribute('color');
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      const nx = nrm.getX(i), ny = nrm.getY(i), nzVal = nrm.getZ(i);
      const len = Math.hypot(nx, ny, nzVal) || 1;
      normals.push(nx / len, ny / len, nzVal / len);
      uvs.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
      colors.push(col ? col.getX(i) : 1, col ? col.getY(i) : 1, col ? col.getZ(i) : 1);
    }
    p.dispose();
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  out.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  out.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  out.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

export function buildEraProps(materials: MaterialBank, quality: Quality): EraPropsBuild {
  const group = new Group();
  group.name = 'era_props';
  const geometries: BufferGeometry[] = [];
  const track = (geo: BufferGeometry): BufferGeometry => {
    geometries.push(geo);
    return geo;
  };

  // --- 1. Carpenter's Timber Scaffolding (visible in 'timber' or low build) ---
  const scafParts: BufferGeometry[] = [
    createBoxGeometryAt(0.18, 12.2, 0.18, -5.2, 5.1, 12.2),
    createBoxGeometryAt(0.18, 12.2, 0.18, -3.5, 5.1, 12.2),
    createBoxGeometryAt(0.18, 12.2, 0.18, -5.2, 5.1, 14.2),
    createBoxGeometryAt(0.18, 12.2, 0.18, -3.5, 5.1, 14.2),
    createBoxGeometryAt(2.1, 0.14, 2.3, -4.35, 3.2, 13.2),
    createBoxGeometryAt(2.1, 0.14, 2.3, -4.35, 6.8, 13.2),
    createBoxGeometryAt(2.1, 0.14, 2.3, -4.35, 10.2, 13.2),
    ...stageMembers.map(b =>
      createBoxGeometryAt(b.w, b.h, b.length, b.x, b.y, b.z).rotateX(stageRake)),
  ];
  const timberScaffolding = new Mesh(track(mergeNormalized(scafParts)), materials.freshTimber);
  timberScaffolding.name = 'era_timber_scaffolding';
  timberScaffolding.visible = false;
  group.add(timberScaffolding);

  // --- 2. Deliberate Post-Fire Repair Shoring, Sole Plates & Ladder Access ---
  const shoreParts: BufferGeometry[] = [
    // Heavy sole plates resting solidly on parterre floor (y = -1.0)
    createBoxGeometryAt(1.6, 0.14, 2.6, -4.8, SITE.floor + 0.07, 14.8),
    createBoxGeometryAt(1.6, 0.14, 2.6, 4.8, SITE.floor + 0.07, 14.8),
    // Paired raking timber shores bracing rear tiers
    createBoxGeometryAt(0.24, 7.2, 0.24, -4.6, 2.4, 15.2, -0.22, 0, -0.18),
    createBoxGeometryAt(0.24, 7.2, 0.24, -5.2, 2.4, 14.2, -0.18, 0, -0.16),
    createBoxGeometryAt(0.24, 7.2, 0.24, 4.6, 2.4, 15.2, -0.22, 0, 0.18),
    createBoxGeometryAt(0.24, 7.2, 0.24, 5.2, 2.4, 14.2, -0.18, 0, 0.16),
    // Horizontal cross-bracing ledgers
    createBoxGeometryAt(1.2, 0.16, 1.4, -4.9, 1.8, 14.7),
    createBoxGeometryAt(1.2, 0.16, 1.4, 4.9, 1.8, 14.7),
    // Protective temporary framing & access ladder beside left portal jamb
    createBoxGeometryAt(0.20, 5.2, 0.20, -5.9, 1.6, 1.4),
    createBoxGeometryAt(0.20, 5.2, 0.20, -5.1, 1.6, 1.4),
    createBoxGeometryAt(0.95, 0.10, 0.12, -5.5, 0.4, 1.4),
    createBoxGeometryAt(0.95, 0.10, 0.12, -5.5, 1.4, 1.4),
    createBoxGeometryAt(0.95, 0.10, 0.12, -5.5, 2.4, 1.4),
    createBoxGeometryAt(0.95, 0.10, 0.12, -5.5, 3.4, 1.4),
  ];
  const repairShoring = new Mesh(track(mergeNormalized(shoreParts)), materials.freshTimber);
  repairShoring.name = 'era_repair_shoring';
  repairShoring.visible = false;
  group.add(repairShoring);

  // --- 2b. Restored 'repaired' Details: warm fresh velvet bolt, patched apron, replacement gilding & bulbs ---
  // Strictly NO smartphone or people geometry (Codex supplies cast).
  const repParts: BufferGeometry[] = [
    // Patched pale pine floorboards across stage apron threshold
    colorizeGeo(createBoxGeometryAt(1.6, 0.018, 0.42, 2.2, 0.01, 0.72), '#e3c898'),
    colorizeGeo(createBoxGeometryAt(1.9, 0.018, 0.36, -1.8, 0.01, 0.88), '#dcc08e'),
    // Fresh rolled burgundy velvet upholstery bolt resting beside left repair shoring
    colorizeGeo((() => {
      const roll = new CylinderGeometry(0.18, 0.18, 1.35, 10);
      roll.rotateZ(Math.PI * 0.5);
      roll.translate(-4.6, SITE.floor + 0.32, 13.4);
      return roll;
    })(), '#7e1c24'),
    // Bundle of fresh replacement gilded molding strips resting on trestle blocks
    colorizeGeo(createBoxGeometryAt(1.4, 0.10, 0.22, 4.6, SITE.floor + 0.19, 13.6, 0, 0.18, 0), '#d6ad50'),
    colorizeGeo(createBoxGeometryAt(1.3, 0.08, 0.18, 4.6, SITE.floor + 0.28, 13.6, 0, 0.14, 0), '#e2be6a'),
    // Brass base housing for warm threshold footlight bulbs & right-jamb work lantern
    colorizeGeo(createBoxGeometryAt(10.8, 0.05, 0.14, 0, 0.025, 0.94), '#8f6e2d'),
    colorizeGeo(createBoxGeometryAt(0.18, 0.08, 0.18, 5.75, 0.04, 0.55), '#b88e36'),
    colorizeGeo(createBoxGeometryAt(0.16, 0.06, 0.16, 5.75, 0.34, 0.55), '#b88e36'),
  ];
  const repairedDetailsMesh = new Mesh(track(mergeColoredParts(repParts)), materials.vignetteMat);
  repairedDetailsMesh.name = 'era_repaired_details';
  repairedDetailsMesh.visible = false;
  group.add(repairedDetailsMesh);

  const bulbParts: BufferGeometry[] = [];
  for (const bx of [-4.6, -3.2, -1.8, 1.8, 3.2, 4.6]) {
    const bulb = new SphereGeometry(0.055, 8, 6);
    bulb.translate(bx, 0.095, 0.94);
    bulbParts.push(bulb);
  }
  const lanternGlobe = new CylinderGeometry(0.065, 0.065, 0.24, 8);
  lanternGlobe.translate(5.75, 0.20, 0.55);
  bulbParts.push(lanternGlobe);
  const repairedBulbsMesh = new Mesh(track(mergeNormalized(bulbParts)), materials.gasGlobe);
  repairedBulbsMesh.name = 'era_repaired_bulbs';
  repairedBulbsMesh.visible = false;
  group.add(repairedBulbsMesh);

  // --- 3. Conscientious Dismantled Site (swept horseshoe footprint, heavy numbered crossbeams, cord & saved rail cradle) ---
  const dismantledSiteGroup = new Group();
  dismantledSiteGroup.name = 'dismantled_site';
  dismantledSiteGroup.visible = false;

  const siteGround = new Mesh(
    track(mergeNormalized([createBoxGeometryAt(26.0, 0.24, 34.0, 0, SITE.floor - 0.12, 6.0)])),
    materials.ashRubbleMat,
  );
  siteGround.name = 'dismantled_site_ground';
  siteGround.receiveShadow = true;

  // Swept chalk/stone horseshoe foundation footprint + proscenium line + staked surveyor's cord
  const fpParts: BufferGeometry[] = [
    // Proscenium chalk layout line along z = 0
    createBoxGeometryAt(14.8, 0.03, 0.14, 0, SITE.floor + 0.015, 0.0),
    // Subtle chalk tick marks along axis
    createBoxGeometryAt(0.10, 0.03, 0.55, 0, SITE.floor + 0.015, 0.0),
    createBoxGeometryAt(0.10, 0.03, 0.55, -6.30, SITE.floor + 0.015, 0.0),
    createBoxGeometryAt(0.10, 0.03, 0.55, 6.30, SITE.floor + 0.015, 0.0),
    // Taut cord line stretched between right-box corner stakes
    createBoxGeometryAt(0.024, 0.024, 10.6, 6.85, SITE.floor + 0.62, 5.4),
    createBoxGeometryAt(0.024, 0.024, 10.6, -6.85, SITE.floor + 0.62, 5.4),
  ];
  const fpArc = sampleHorseshoeArc(0.25, { zStartRight: 0.4, zEndLeft: 0.4, arcSteps: 22, flankSteps: 4 });
  for (let i = 0; i < fpArc.length - 1; i++) {
    const a = fpArc[i];
    const b = fpArc[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    fpParts.push(createBoxGeometryAt(0.16, 0.04, segLen + 0.04, (a.x + b.x) * 0.5, SITE.floor + 0.02, (a.z + b.z) * 0.5, 0, yaw, 0));
  }
  const footprintMesh = new Mesh(track(mergeNormalized(fpParts)), materials.chalkMark);
  footprintMesh.name = 'dismantled_footprint_cord';

  const numParts: BufferGeometry[] = [];
  for (const [n,[,,yaw]] of racks.entries()) {
    for (let j=0;j<12;j++) {
      numParts.push(createBoxGeometryAt(...member,...pileCentre(n,j),0,yaw));
    }
  }
  const numberedStacks = new Mesh(track(mergeNormalized(numParts)), materials.salvageNumberedMat);
  numberedStacks.name = 'dismantled_numbered_timbers';

  // Grounded dunnage sleepers, air-drying spacer stickers, pegged tenons, stakes, stone drums & saved-rail cradle
  const trestleParts: BufferGeometry[] = [
    ...spacers().map(s=>createBoxGeometryAt(...s.dims,...s.pos,0,s.yaw)),
    // Corner surveyor stakes anchoring taut cord lines
    createBoxGeometryAt(0.09, 0.78, 0.09, 6.85, SITE.floor + 0.39, 0.1),
    createBoxGeometryAt(0.09, 0.78, 0.09, 6.85, SITE.floor + 0.39, 10.7),
    createBoxGeometryAt(0.09, 0.78, 0.09, -6.85, SITE.floor + 0.39, 0.1),
    createBoxGeometryAt(0.09, 0.78, 0.09, -6.85, SITE.floor + 0.39, 10.7),
    // Grounded preservation A-frame trestle strictly holding the saved hero rail piece at SITE.notch
    createBoxGeometryAt(0.18, 5.05, 0.18, SITE.notch[0], 1.50, SITE.notch[2] - 1.1),
    createBoxGeometryAt(0.18, 5.05, 0.18, SITE.notch[0], 1.50, SITE.notch[2] + 1.1),
    createBoxGeometryAt(0.16, 0.14, 2.8, SITE.notch[0], SITE.notch[1] - 0.11, SITE.notch[2]),
    createBoxGeometryAt(1.2, 0.16, 0.18, SITE.notch[0] + 0.35, SITE.floor + 0.08, SITE.notch[2] - 1.1),
    createBoxGeometryAt(1.2, 0.16, 0.18, SITE.notch[0] + 0.35, SITE.floor + 0.08, SITE.notch[2] + 1.1),
    createBoxGeometryAt(0.12, 5.2, 0.12, SITE.notch[0] + 0.72, 1.55, SITE.notch[2] - 1.1, 0, 0, 0.14),
    createBoxGeometryAt(0.12, 5.2, 0.12, SITE.notch[0] + 0.72, 1.55, SITE.notch[2] + 1.1, 0, 0, 0.14),
    // Protective wooden chocks & inspection shelf beneath saved rail
    createBoxGeometryAt(0.24, 0.12, 0.24, SITE.notch[0], SITE.notch[1] - 0.16, SITE.notch[2] - 0.45),
    createBoxGeometryAt(0.24, 0.12, 0.24, SITE.notch[0], SITE.notch[1] - 0.16, SITE.notch[2] + 0.45),
    createBoxGeometryAt(2.4, 0.16, 2.2, -1.6, SITE.floor + 0.08, 15.8),
  ];
  for (let i = 0; i < 3; i++) {
    const drum = new CylinderGeometry(0.32, 0.34, 0.95, 10);
    drum.translate(-2.2 + i * 0.85, SITE.floor + 0.62, 15.8);
    trestleParts.push(drum);
  }
  const trestleMesh = new Mesh(track(mergeNormalized(trestleParts)), materials.freshTimber);
  trestleMesh.name = 'dismantled_trestle_and_drums';

  dismantledSiteGroup.add(siteGround, footprintMesh, numberedStacks, trestleMesh);
  group.add(dismantledSiteGroup);

  // --- 4. Deep Fragmented Masonry & Ash Rubble Pile (ruin / heavy collapse) ---
  const rubbleCenters = [
    { x: -3.8, z: 12.6, rx: 2.8, rz: 2.4, h: 1.45 },
    { x: 3.9,  z: 13.8, rx: 2.5, rz: 2.2, h: 1.25 },
    { x: 0.2,  z: 16.4, rx: 3.4, rz: 2.0, h: 1.55 },
    { x: -4.4, z: 7.4,  rx: 2.1, rz: 1.9, h: 1.05 },
    { x: -2.2, z: -6.2, rx: 2.2, rz: 2.0, h: 0.85 },
    { x: 2.6,  z: -8.6, rx: 2.4, rz: 2.1, h: 0.92 },
  ];
  const ruinRubblePile = new Mesh(
    track(createRubbleMoundGeometry(18731029, rubbleCenters, SITE.floor, quality === 'high' ? 14 : 7)),
    materials.ashRubbleMat,
  );
  ruinRubblePile.name = 'ruin_rubble_pile';
  ruinRubblePile.visible = false;
  ruinRubblePile.receiveShadow = true;
  group.add(ruinRubblePile);

  // --- 5. Jagged Sheared Blackened Roof Beams Piled Grounded Across Rubble ---
  const beamParts: BufferGeometry[] = [
    createShearedBeamGeometry(6.8, 0.34, 0.34, -4.1, 0.55, 11.8, 0.22, 0.42, -0.44),
    createShearedBeamGeometry(5.6, 0.30, 0.32, 3.8, 0.42, 13.4, -0.18, -0.36, 0.38),
    createShearedBeamGeometry(6.2, 0.32, 0.32, -0.8, 0.35, 15.6, 0.14, 0.12, -0.28),
    createShearedBeamGeometry(5.4, 0.28, 0.30, -4.6, 0.18, 7.6, -0.24, 0.65, -0.48),
    createShearedBeamGeometry(4.8, 0.30, 0.30, -2.1, -0.45, 13.8, 0.08, -0.28, 0.16),
    createShearedBeamGeometry(5.2, 0.28, 0.28, 2.2, 0.52, -7.2, 0.10, 0.48, -0.18),
  ];
  const ruinCharredBeams = new Mesh(track(mergeNormalized(beamParts)), materials.charredRuinMat);
  ruinCharredBeams.name = 'ruin_charred_beams';
  ruinCharredBeams.visible = false;
  ruinCharredBeams.castShadow = true;
  group.add(ruinCharredBeams);

  return {
    group,
    timberScaffolding,
    repairShoring,
    repairedDetailsMesh,
    repairedBulbsMesh,
    dismantledSiteGroup,
    ruinRubblePile,
    ruinCharredBeams,
    geometries,
  };
}

/** Strictly absolute, idempotent, zero-allocation state application across all eras & falls. */
export function applyTheatreView(state: TheatreState, view: Readonly<StoryView>): void {
  const { heroBox, auditorium, proscenium, stage, roofAndLamp, eraProps, vignettes, destruction, materials } = state;
  const era = view.era;
  const build = clamp01(view.build);
  const fStage = clamp01(view.fall.stage);
  const fHall = clamp01(view.fall.hall);
  const fRoof = clamp01(view.fall.roof);
  const fLamp = clamp01(view.fall.lamp);

  const isDismantled = era === 'dismantled';
  const isRuin = era === 'ruin';
  const stripped = stripLoss(view) === 1;
  const isRepaired = era === 'repaired';
  const isTimber = era === 'timber';

  updateMaterials(materials, view);

  // Progressive 1821 build stages:
  //   [0.00, 0.30)  Raw timber skeleton, carpenter tools/shavings, timber portal jamb + chalk mark
  //   [0.30, 0.55)  Masonry/stone portal frame, outer shell & lower box shells appear
  //   [0.55, 0.75)  Upper tiers, columns, dome fresco & rosette arrive
  //   [0.75, 0.85)  Seats, gilded relief ornaments & painted scenery arrive
  //   [0.85, 1.00]  Velvet swags, stalled curtain, chandelier & sconces finish the hall (non-timber)
  const stageShell = isRuin || isRepaired || build >= 0.30;
  const stageUpper = isRuin || isRepaired || build >= 0.55;
  const stageDress = isRuin || isRepaired || (!isTimber && build >= 0.75);
  const stageFinal = isRuin || isRepaired || (!isTimber && build >= 0.85);
  const rawTimberOnly = isTimber && build < 0.30;

  // --- 1. Orderly Dismantled Site hides superstructure, preserves numbered timbers & notch ---
  auditorium.group.visible = !isDismantled;
  proscenium.group.visible = !isDismantled;
  stage.group.visible = !isDismantled;
  roofAndLamp.roofGroup.visible = !isDismantled;
  roofAndLamp.lampGroup.visible = !isDismantled && stageFinal && !isTimber;
  eraProps.dismantledSiteGroup.visible = isDismantled;

  // --- 2. Hero Box & Surviving Narrow Scar ---
  const showTimber = isTimber || build < 0.85 || fHall > 0.22;
  const timberOnlyBlank = isTimber && build < 0.65;
  // The same small mesh owns the patch of wood before and after the
  // craftsman's cut. A plain theatre view always shows the historic scar.
  // Borrow the live stock material so its grain, shadow and patina continue
  // straight over the patch. Do not reset later inspection material hooks.
  const mark = heroBox.notchMesh;
  mark.visible = true;
  if (timberOnlyBlank && view.blankRail) {
    mark.geometry = heroBox.smoothCrown;
    mark.material = heroBox.timberFrame.material;
    mark.castShadow = heroBox.timberFrame.castShadow;
  } else if (mark.geometry === heroBox.smoothCrown) {
    mark.geometry = heroBox.cutCrown;
    mark.material = materials.heroNotchWood;
    mark.castShadow = false;
  }
  heroBox.notchThreadMesh.visible = !isDismantled && era === 'opera' && stageFinal && fHall < 0.15;
  heroBox.repairInlayMesh.visible = isRepaired;
  heroBox.repairPinsMesh.visible = isRepaired;
  heroBox.remnantMesh.visible = !isDismantled && !timberOnlyBlank;
  heroBox.dismantledRailMesh.visible = isDismantled;
  heroBox.ruinSplinterMesh.visible = !isDismantled && (isRuin || fHall > 0.55);
  heroBox.timberFrame.visible = !isDismantled && (isTimber || build < 0.85);
  // During the handoff the blank and the finished rail share the same vertices.
  // Show the finished plank once and keep the braces behind it, including on rewind.
  const skip = heroBox.remnantMesh.visible && heroBox.timberFrame.visible ? heroBox.timberPlankCount : 0;
  heroBox.timberFrame.geometry.setDrawRange(skip, Infinity);
  heroBox.timberToolsMesh.visible = !isDismantled && (rawTimberOnly || build < 0.35);
  heroBox.finishesGroup.visible = !isDismantled && !isTimber && stageFinal && !isRuin && fHall <= 0.55;

  // --- 3. Era Contextual Props ---
  eraProps.timberScaffolding.visible = !isDismantled && (isTimber || build < 0.75);
  eraProps.repairShoring.visible = isRepaired;
  eraProps.repairedDetailsMesh.visible = isRepaired;
  eraProps.repairedBulbsMesh.visible = isRepaired;
  // Pit debris belongs to the collapsed seating area. A stage loss can spare the house.
  const showRubble = !isDismantled && (isRuin || fHall >= 0.58);
  eraProps.ruinRubblePile.visible = showRubble;
  eraProps.ruinCharredBeams.visible = showRubble;

  // --- 4. Progressive Proscenium & Stage Build / Collapse ---
  proscenium.stoneMesh.visible = stageShell;
  fitRule(proscenium.chalkMarkMesh.geometry, stageShell);
  proscenium.velvetPierMesh.visible = stageFinal && !isTimber && !stripped;
  proscenium.giltMesh.visible = stageDress && !isTimber && !stripped;
  proscenium.prosceniumTimberFrame.visible = !isDismantled && (isTimber || build < 0.35);

  stage.stageLeftWings.visible = stageDress && !isTimber;
  stage.stageRightWings.visible = stageDress && !isTimber;
  stage.stageBordersRig.visible = stageDress && !isTimber;

  stage.stageLeftWings.position.set(nz(-fStage * 0.45), nz(-fStage * 0.65), 0);
  stage.stageLeftWings.rotation.set(0, 0, nz(fStage * 0.42));
  stage.stageRightWings.position.set(nz(fStage * 0.45), nz(-fStage * 0.72), 0);
  stage.stageRightWings.rotation.set(0, 0, nz(-fStage * 0.48));
  stage.stageBordersRig.position.set(0, nz(-fStage * 2.8), nz(fStage * 0.35));
  stage.stageBordersRig.rotation.set(nz(fStage * 0.24), 0, nz(fStage * 0.08));

  const stageRuined = isRuin || fStage > 0.45;
  proscenium.curtainMesh.visible = !isDismantled && !isTimber && stageFinal && !stageRuined;
  proscenium.curtainMesh.position.set(0, nz(-fStage * 1.4), 0);
  proscenium.curtainMesh.rotation.set(nz(fStage * 0.08), 0, nz(-fStage * 0.06));
  proscenium.scorchedDraperyMesh.visible = !isDismantled && stageRuined;

  stage.stageBackdrop.visible = stageDress && !isTimber && !stageRuined;
  stage.tornBackdropGroup.visible = stageRuined;

  // --- 5. Progressive Auditorium Build / Collapse (fall.hall) ---
  auditorium.shellMesh.visible = stageShell && (!isTimber || build >= 0.35);
  auditorium.promptBoxMesh.visible = stageShell;
  auditorium.leftHallBay.visible = stageShell && (!isTimber || build >= 0.40);
  auditorium.rearHallBay.visible = stageShell && (!isTimber || build >= 0.40);
  auditorium.upperRightHallBay.visible = stageShell && (!isTimber || build >= 0.40);

  auditorium.hallTimberFrame.visible = showTimber && !stripped;
  // Keep lower horseshoe box rhythms recognizably standing (moderate sag instead of sinking below floor)
  auditorium.leftHallBay.position.set(nz(-fHall * 0.32), nz(-fHall * 0.75), 0);
  auditorium.leftHallBay.rotation.set(0, 0, nz(-fHall * 0.08));
  auditorium.rearHallBay.position.set(0, nz(-fHall * 0.85), nz(fHall * 0.35));
  auditorium.rearHallBay.rotation.set(nz(-fHall * 0.07), 0, 0);
  auditorium.upperRightHallBay.position.set(nz(fHall * 0.25), nz(-fHall * 0.58), nz(fHall * 0.12));
  auditorium.upperRightHallBay.rotation.set(0, 0, nz(fHall * 0.06));

  const upperMissing = isRuin || fHall > 0.42 || !stageUpper || isTimber;
  auditorium.hallUpperTiers.visible = !upperMissing;
  auditorium.hallUpperTiers.position.set(0, nz(-fHall * 3.8), nz(fHall * 0.5));
  auditorium.hallUpperTiers.rotation.set(nz(-fHall * 0.18), 0, nz(fHall * 0.08));
  auditorium.hallRuinStubs.visible = isRuin || fHall > 0.35;

  const hallOrnamentsGone = isRuin || fHall > 0.45 || isTimber;
  auditorium.hallSconceBrackets.visible = !hallOrnamentsGone && stageFinal;
  auditorium.hallSconceGlobes.visible = !hallOrnamentsGone && stageFinal;
  auditorium.hallBoxSwags.visible = !hallOrnamentsGone && stageFinal;
  auditorium.hallBayOrnaments.visible = !hallOrnamentsGone && stageDress;
  auditorium.hallColumns.visible = !hallOrnamentsGone && stageUpper;

  // Impossible opening (fall.lamp = 1 with hall = stage = roof = 0) keeps stalls seats intact!
  const seatsBroken = isRuin || fHall > 0.45;
  const showIntactSeats = !seatsBroken && stageDress && !isTimber;
  auditorium.stallsSeatFrames.visible = showIntactSeats;
  auditorium.stallsSeatCushions.visible = showIntactSeats;
  auditorium.brokenSeatsGroup.visible = seatsBroken;

  // --- 6. Wide Jagged Roof Breach & Broken Blackened Rafters (fall.roof) ---
  const showDomeBase = stageUpper && !isDismantled;
  roofAndLamp.domeIntactRing.visible = showDomeBase;
  roofAndLamp.domeIntactRing.position.set(0, nz(-fRoof * 0.45), 0);
  roofAndLamp.domeIntactRing.rotation.set(0, 0, nz(fRoof * 0.03));

  roofAndLamp.domeLeftBreach.visible = showDomeBase && !isRuin && fRoof < 0.45;
  roofAndLamp.domeLeftBreach.position.set(nz(-fRoof * 1.6), nz(-fRoof * 5.2), 0);
  roofAndLamp.domeLeftBreach.rotation.set(nz(fRoof * 0.25), 0, nz(-fRoof * 0.55));

  roofAndLamp.domeRearBreach.visible = showDomeBase && !isRuin && fRoof < 0.55;
  roofAndLamp.domeRearBreach.position.set(0, nz(-fRoof * 5.6), nz(fRoof * 1.6));
  roofAndLamp.domeRearBreach.rotation.set(nz(-fRoof * 0.52), 0, nz(fRoof * 0.15));

  roofAndLamp.domeRightBreach.visible = showDomeBase && !isRuin && fRoof < 0.68;
  roofAndLamp.domeRightBreach.position.set(nz(fRoof * 1.5), nz(-fRoof * 5.0), 0);
  roofAndLamp.domeRightBreach.rotation.set(nz(fRoof * 0.20), 0, nz(fRoof * 0.48));

  const showBrokenRafters = isRuin || fRoof > 0.20;
  roofAndLamp.brokenRafters.visible = showBrokenRafters;
  roofAndLamp.roofTrusses.visible = !showBrokenRafters && (isTimber || build < 0.85 || isRepaired);

  roofAndLamp.rosetteHub.visible = showDomeBase;
  roofAndLamp.rosetteHub.position.set(SITE.rosette[0], SITE.rosette[1] - fRoof * 0.12, SITE.rosette[2]);
  roofAndLamp.rosetteHub.rotation.set(nz(fRoof * 0.04), 0, nz(-fRoof * 0.03));

  // --- 7. Chandelier Absolute Vertical Displacement (SITE.lampBottom -> SITE.lampStopBottom) ---
  const dropDist = SITE.lampBottom - SITE.lampStopBottom;
  const deltaY = fLamp === 0 ? 0 : -dropDist * fLamp;
  const lampBottomY = SITE.lampBottom + deltaY;
  roofAndLamp.lampBody.position.set(SITE.lamp[0], lampBottomY, SITE.lamp[2]);
  const sway = (1 - fLamp) * (era === 'opera' || era === 'night' ? 0.008 : 0);
  const t = Number.isFinite(view.time) ? view.time : 0;
  roofAndLamp.lampBody.rotation.set(nz(Math.sin(t * 0.55) * sway), 0, nz(Math.cos(t * 0.42) * sway));

  const crownWorldY = lampBottomY + roofAndLamp.crownLocalY;
  const chainLength = Math.max(0.05, SITE.rosette[1] - crownWorldY);
  roofAndLamp.lampChains.position.set(SITE.lamp[0], SITE.rosette[1], SITE.lamp[2]);
  roofAndLamp.lampChains.scale.set(1, chainLength, 1);
  roofAndLamp.lampChains.visible = !isDismantled && stageFinal && !isTimber;
  roofAndLamp.lampScatteredCrystals.visible = fLamp > 0.85 || isRuin;

  // --- 8. Living 3D Opera Vignettes (strictly era==='opera' && time ∈ [35, 55]) ---
  updateVignettes(vignettes, view);

  // --- 8b. Staged Prefractured Destruction Chain & Recognizable Ruin Remnants ---
  updateDestruction(destruction, view);

  // --- 9. Alternative Counterfactual Protection Device (real progressive breach & char!) ---
  const dev = view.device;
  const hw = SITE.portalWidth * 0.5;
  const sheetW = SITE.portalWidth + 0.08;
  if (dev === null) {
    proscenium.deviceGroup.visible = false;
    proscenium.deviceRightGuide.position.set(hw + 0.04, 0, 0.08);
    proscenium.deviceRightGuide.rotation.set(0, 0, 0);
    proscenium.deviceDefectMarker.scale.set(0.02, 1, 1);
    proscenium.deviceDefectMarker.visible = false;
    proscenium.deviceSheet.visible = false;
    proscenium.deviceBreachRim.visible = false;
    updateDeviceSheetGeometry(proscenium.sheetBuffers, 0.5, 0, 0, sheetW, SITE.portalHeight);
    proscenium.deviceBottomBeam.position.set(0, SITE.portalHeight, 0);
    proscenium.deviceBottomBeam.rotation.set(0, 0, 0);
    proscenium.deviceJamWedge.visible = false;
    proscenium.deviceJamWedge.position.set(hw + 0.06, SITE.portalHeight, 0.10);
  } else {
    proscenium.deviceGroup.visible = true;
    const fit = clamp01(dev.fit);
    const closure = clamp01(dev.closure);
    const breach = clamp01(dev.breach ?? 0);
    const charAmt = clamp01(dev.char ?? 0);
    const defect = 1 - fit;
    const gapY = (1 - closure) * SITE.portalHeight;

    proscenium.deviceRightGuide.position.set(hw + 0.04 + defect * 0.24, 0, 0.08);
    proscenium.deviceRightGuide.rotation.set(0, 0, nz(-defect * 0.065));

    const markerWidth = 0.02 + defect * 0.26;
    proscenium.deviceDefectMarker.scale.set(markerWidth, 1, 1);
    proscenium.deviceDefectMarker.visible = defect > 0.01;

    if (closure < 0.001) {
      proscenium.deviceSheet.visible = false;
      proscenium.deviceBreachRim.visible = false;
      updateDeviceSheetGeometry(proscenium.sheetBuffers, 0, 0, charAmt, sheetW, SITE.portalHeight);
    } else {
      proscenium.deviceSheet.visible = true;
      proscenium.deviceSheet.position.set(0, 0, 0);
      proscenium.deviceSheet.scale.set(1, 1, 1);
      updateDeviceSheetGeometry(proscenium.sheetBuffers, closure, breach, charAmt, sheetW, SITE.portalHeight);
      proscenium.deviceBreachRim.visible = breach > 1e-4;
      proscenium.deviceBreachRim.position.set(0, 0, 0);
      proscenium.deviceBreachRim.scale.set(1, 1, 1);
    }

    // Lift canted beam pivot by beamHalfW * sin(jamRot) so world Box3.min.y === gapY to < 0.0001 m!
    // Keeps device_sheet lower edge horizontal at gapY (zero fictitious extra gap under lifted end).
    const beamHalfW = (SITE.portalWidth + 0.28) * 0.5;
    if (dev.jammed) {
      const jamRot = 0.012 + defect * 0.012;
      const liftY = beamHalfW * Math.sin(jamRot);
      proscenium.deviceBottomBeam.rotation.set(0, 0, jamRot);
      proscenium.deviceBottomBeam.position.set(0, gapY + liftY, 0);
      proscenium.deviceJamWedge.visible = true;
      proscenium.deviceJamWedge.position.set(hw + 0.05 + defect * 0.14, Math.max(0.25, gapY + liftY * 2 + 0.10), 0.11);
    } else {
      proscenium.deviceBottomBeam.rotation.set(0, 0, 0);
      proscenium.deviceBottomBeam.position.set(0, gapY, 0);
      proscenium.deviceJamWedge.visible = false;
      proscenium.deviceJamWedge.position.set(hw + 0.06 + defect * 0.14, Math.max(0.25, gapY + 0.18), 0.10);
    }
  }
}
