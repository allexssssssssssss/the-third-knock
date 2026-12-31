/** Full Salle Le Peletier horseshoe auditorium — A2 rework.
 *  Intimate divided boxes with painted faux-AO interiors, alternating velvet swags,
 *  collapsible upper balconies (Tiers 3–4 vanish in heavy fall.hall / ruin),
 *  grounded charred ruin stubs, and overturned broken seats! */
import {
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
import { SITE, type Quality } from '../contracts/index';
import {
  HALL_PLAN,
  createAnnularFloor,
  orchestraRail,
  orchestraReturnZ,
  createBoxGeometryAt,
  createBoxSwagGeometry,
  createCorbelGeometry,
  createFlutedColumnGeometry,
  createMedallionGeometry,
  createOperaSeatGeometries,
  createRng,
  createRibbonStrip,
  createSconceGeometries,
  createShearedBeamGeometry,
  mergeNormalized,
  sampleFlank,
  sampleHorseshoeArc,
  type Point2D,
} from './geometry';
import type { MaterialBank } from './materials';

export interface AuditoriumBuild {
  group: Group;
  shellMesh: Mesh;
  promptBoxMesh: Mesh;
  leftHallBay: Group;
  rearHallBay: Group;
  upperRightHallBay: Group;
  hallUpperTiers: Group;
  hallRuinStubs: Mesh;
  hallTimberFrame: Group;
  hallBayOrnaments: InstancedMesh;
  hallColumns: InstancedMesh;
  hallSconceBrackets: InstancedMesh;
  hallSconceGlobes: InstancedMesh;
  hallBoxSwags: InstancedMesh;
  stallsSeatFrames: InstancedMesh;
  stallsSeatCushions: InstancedMesh;
  brokenSeatsGroup: Group;
  geometries: BufferGeometry[];
}

interface TierSpec {
  id: number;
  yFloor: number;
  yRail: number;
  ySoffit: number;
  offset: number;
  depth: number;
}

const TIERS: readonly TierSpec[] = [
  { id: 0, yFloor: -0.05, yRail: 0.90,  ySoffit: 3.00,  offset: -0.10, depth: 2.05 }, // Baignoires
  { id: 1, yFloor: 3.10,  yRail: 4.05,  ySoffit: 6.08,  offset: 0.00,  depth: 2.13 }, // Tier 1 (Hero right box cutout)
  { id: 2, yFloor: 6.22,  yRail: 7.15,  ySoffit: 9.18,  offset: 0.18,  depth: 2.10 }, // Tier 2
  { id: 3, yFloor: 9.32,  yRail: 10.25, ySoffit: 12.28, offset: 0.36,  depth: 2.05 }, // Tier 3 (upper collapsible)
  { id: 4, yFloor: 12.42, yRail: 13.30, ySoffit: 15.60, offset: 0.52,  depth: 1.98 }, // Tier 4 (upper collapsible)
];

function offsetPolyline(pts: ReadonlyArray<Point2D>, dist: number): Point2D[] {
  return pts.map((p) => ({
    x: p.x - p.nx * dist,
    z: p.z - p.nz * dist,
    nx: p.nx,
    nz: p.nz,
    u: p.u,
  }));
}

function sampleAtU(pts: ReadonlyArray<Point2D>, targetU: number): Point2D {
  for (let i = 0; i < pts.length - 1; i++) {
    if (targetU >= pts[i].u && targetU <= pts[i + 1].u) {
      const span = pts[i + 1].u - pts[i].u || 1;
      const t = (targetU - pts[i].u) / span;
      return {
        x: pts[i].x + (pts[i + 1].x - pts[i].x) * t,
        z: pts[i].z + (pts[i + 1].z - pts[i].z) * t,
        nx: pts[i].nx + (pts[i + 1].nx - pts[i].nx) * t,
        nz: pts[i].nz + (pts[i + 1].nz - pts[i].nz) * t,
        u: targetU,
      };
    }
  }
  return pts[pts.length - 1];
}

function buildTierSegment(
  pts: Point2D[],
  tier: TierSpec,
  scallopCount: number,
  outIvory: BufferGeometry[],
  outVelvet: BufferGeometry[],
  outWood: BufferGeometry[],
  outTimber: BufferGeometry[],
  outGilt: BufferGeometry[] | null,
  medallionMatrices: Matrix4[],
  corbelMatrices: Matrix4[],
  columnMatrices: Matrix4[],
  sconceMatrices: Matrix4[],
  swagMatrices: Matrix4[],
): void {
  if (pts.length < 2) return;
  const outerPts = offsetPolyline(pts, tier.depth);
  const railInPts = offsetPolyline(pts, 0.05);
  const totalU = pts[pts.length - 1].u || 1;
  const up = new Vector3(0, 1, 0);
  const q = new Quaternion();
  const s = new Vector3(1, 1, 1);
  const yawFromNormal = (nx: number, nzVal: number) => Math.atan2(nx, nzVal);

  // Scalloped ivory relief parapet front + floor + soffit
  outIvory.push(createRibbonStrip(pts, tier.yFloor, tier.yRail - 0.12, true, 0.4, 1.1, 0.05, scallopCount));
  outIvory.push(createAnnularFloor(pts, outerPts, tier.yFloor, true));
  outIvory.push(createAnnularFloor(pts, outerPts, tier.ySoffit, false));

  // Plush satin garnet velvet cushion strip + painted-AO box interior back wall
  outVelvet.push(createRibbonStrip(offsetPolyline(pts, -0.02), tier.yRail - 0.24, tier.yRail - 0.08, true, 0.5, 1.0, 0.04, scallopCount));

  // Hand-worn dark mahogany handrail crest band
  outWood.push(createRibbonStrip(railInPts, tier.yRail - 0.08, tier.yRail, true, 0.35, 1.0));
  outWood.push(createAnnularFloor(offsetPolyline(pts, -0.04), offsetPolyline(pts, 0.12), tier.yRail, true));

  // Intimate sloped loge partition dividers separating every bay into distinct private boxes!
  for (let i = 0; i <= scallopCount; i++) {
    const p = sampleAtU(pts, (i / scallopCount) * totalU);
    const yaw = yawFromNormal(p.nx, p.nz);
    const midX = p.x - p.nx * (tier.depth * 0.52);
    const midZ = p.z - p.nz * (tier.depth * 0.52);
    outWood.push(
      createBoxGeometryAt(0.09, tier.ySoffit - tier.yFloor - 0.06, tier.depth - 0.18, midX, (tier.yFloor + tier.ySoffit) * 0.5, midZ, 0, yaw, 0),
    );
  }

  // Optional gilt bands for upper tiers
  if (outGilt) {
    outGilt.push(createRibbonStrip(offsetPolyline(pts, -0.03), tier.yRail - 0.13, tier.yRail - 0.08, true, 0.5, 1.0));
    outGilt.push(createRibbonStrip(offsetPolyline(pts, -0.03), tier.yFloor + 0.02, tier.yFloor + 0.08, true, 0.5, 1.0));
  }

  // Substantial 1821 rough-sawn structural timber skeleton ribs, ledgers, joists & braces
  for (let i = 0; i < pts.length; i += Math.max(1, Math.floor(pts.length / 5))) {
    const p = pts[i];
    const yaw = yawFromNormal(p.nx, p.nz);
    // Inner structural upright post & outer wall stud
    outTimber.push(createBoxGeometryAt(0.18, tier.ySoffit - tier.yFloor + 0.08, 0.18, p.x - p.nx * 0.16, (tier.yFloor + tier.ySoffit) * 0.5, p.z - p.nz * 0.16, 0, yaw, 0));
    outTimber.push(createBoxGeometryAt(0.16, tier.ySoffit - tier.yFloor + 0.08, 0.16, p.x - p.nx * (tier.depth - 0.18), (tier.yFloor + tier.ySoffit) * 0.5, p.z - p.nz * (tier.depth - 0.18), 0, yaw, 0));
    // Transverse floor joist reaching into outer wall
    outTimber.push(createBoxGeometryAt(0.16, 0.18, tier.depth - 0.12, p.x - p.nx * (tier.depth * 0.5), tier.yFloor + 0.04, p.z - p.nz * (tier.depth * 0.5), 0, yaw, 0));
    // Diagonal timber knee brace on alternate posts
    if (i % 2 === 0 && tier.id <= 3) {
      outTimber.push(createBoxGeometryAt(0.11, 1.45, 0.11, p.x - p.nx * 0.42, tier.yFloor + 0.65, p.z - p.nz * 0.42, 0.62, yaw, 0));
    }
  }
  // Curved horizontal construction ledger beams spanning each tier bay
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const mx = (a.x + b.x) * 0.5;
    const mz = (a.z + b.z) * 0.5;
    const mnx = (a.nx + b.nx) * 0.5;
    const mnz = (a.nz + b.nz) * 0.5;
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    outTimber.push(createBoxGeometryAt(0.16, 0.18, segLen + 0.08, mx - mnx * 0.18, tier.yFloor + 0.05, mz - mnz * 0.18, 0, yaw, 0));
    outTimber.push(createBoxGeometryAt(0.12, 0.14, segLen + 0.08, mx - mnx * 0.16, tier.yRail - 0.04, mz - mnz * 0.16, 0, yaw, 0));
  }
  // Raw timber plank catwalk deck (no finished velvet/ivory/carpet)
  outTimber.push(createAnnularFloor(pts, offsetPolyline(pts, tier.depth - 0.08), tier.yFloor + 0.02, true));
  // Rough outer timber sheathing wall so raw 1821 hall reads fully enclosed & unfinished
  if (tier.id >= 0) {
    outTimber.push(createRibbonStrip(offsetPolyline(pts, tier.depth + 0.02), tier.yFloor, tier.ySoffit + 0.12, true, 0.45, 0.45));
  }

  // Foliate medallions (centered on bays)
  for (let i = 0; i < scallopCount; i++) {
    const p = sampleAtU(pts, ((i + 0.5) / scallopCount) * totalU);
    q.setFromAxisAngle(up, yawFromNormal(p.nx, p.nz));
    medallionMatrices.push(new Matrix4().compose(new Vector3(p.x + p.nx * 0.04, tier.yFloor + 0.45, p.z + p.nz * 0.04), q, s));

    // Alternating plush velvet box swag valances on Tiers 1–3!
    if (tier.id >= 1 && tier.id <= 3 && (i + tier.id) % 2 === 0) {
      const bayScaleX = Math.min(1.25, (totalU / scallopCount) * 0.54);
      swagMatrices.push(
        new Matrix4().compose(
          new Vector3(p.x - p.nx * 0.12, tier.ySoffit - 0.18, p.z - p.nz * 0.12),
          q,
          new Vector3(bayScaleX, 0.92, 1.0),
        ),
      );
    }
  }

  // Gilded S-scroll corbels under parapet
  const corbelCount = Math.max(2, scallopCount);
  for (let i = 0; i < corbelCount; i++) {
    const p = sampleAtU(pts, ((i + 0.5) / corbelCount) * totalU);
    q.setFromAxisAngle(up, yawFromNormal(p.nx, p.nz));
    corbelMatrices.push(new Matrix4().compose(new Vector3(p.x - p.nx * 0.04, tier.yFloor + 0.06, p.z - p.nz * 0.04), q, new Vector3(0.82, 0.72, 0.82)));
  }

  // Fluted dividing columns
  for (let i = 0; i <= scallopCount; i++) {
    const p = sampleAtU(pts, (i / scallopCount) * totalU);
    q.setFromAxisAngle(up, yawFromNormal(p.nx, p.nz));
    const scaleY = (tier.ySoffit - tier.yFloor) / 3.0;
    columnMatrices.push(
      new Matrix4().compose(
        new Vector3(p.x - p.nx * 0.14, tier.yFloor + 0.05, p.z - p.nz * 0.14),
        q,
        new Vector3(tier.id === 4 ? 1.15 : 0.85, scaleY * 0.96, tier.id === 4 ? 1.15 : 0.85),
      ),
    );
  }

  // Twin-arm brass gaslight sconces on alternate bays (Tiers 1–3)
  if (tier.id >= 1 && tier.id <= 3) {
    for (let i = 1; i < scallopCount; i += 2) {
      const p = sampleAtU(pts, (i / scallopCount) * totalU);
      q.setFromAxisAngle(up, yawFromNormal(p.nx, p.nz));
      sconceMatrices.push(new Matrix4().compose(new Vector3(p.x + p.nx * 0.03, tier.yFloor + 1.92, p.z + p.nz * 0.03), q, s));
    }
  }
}

export function buildAuditorium(materials: MaterialBank, quality: Quality): AuditoriumBuild {
  const group = new Group();
  group.name = 'auditorium';

  const leftHallBay = new Group();
  leftHallBay.name = 'hall_bay_left';
  const rearHallBay = new Group();
  rearHallBay.name = 'hall_bay_rear';
  const upperRightHallBay = new Group();
  upperRightHallBay.name = 'hall_bay_upper_right';
  const hallUpperTiers = new Group();
  hallUpperTiers.name = 'hall_upper_tiers';
  const hallTimberFrame = new Group();
  hallTimberFrame.name = 'hall_timber_frame';
  const brokenSeatsGroup = new Group();
  brokenSeatsGroup.name = 'broken_seats';
  brokenSeatsGroup.visible = false;

  group.add(leftHallBay, rearHallBay, upperRightHallBay, hallUpperTiers, hallTimberFrame, brokenSeatsGroup);

  const geometries: BufferGeometry[] = [];
  const track = (geo: BufferGeometry): BufferGeometry => {
    geometries.push(geo);
    return geo;
  };

  const arcSteps = quality === 'high' ? 28 : 18;
  const flankSteps = quality === 'high' ? 6 : 4;

  // --- 1. Static Parterre Floor, Outer Shell (painted faux-AO box interiors) & Orchestra Pit ---
  const parterreMesh = new Mesh(
    track(mergeNormalized([createBoxGeometryAt(18.6, 0.16, 21.8, 0, SITE.floor - 0.08, 10.6)])),
    materials.parterreFloor,
  );
  parterreMesh.name = 'auditorium_parterre_floor';
  parterreMesh.receiveShadow = true;
  group.add(parterreMesh);

  // Outer acoustic shell using painted velvet-door box interior wallpaper with corner AO
  const outerShellPts = sampleHorseshoeArc(2.35, {
    zStartRight: 0.85,
    zEndLeft: 0.85,
    arcSteps,
    flankSteps,
  });
  const shellParts: BufferGeometry[] = [
    createRibbonStrip(outerShellPts, SITE.floor, 16.4, true, 0.34, 0.30),
    createBoxGeometryAt(3.6, 17.5, 0.5, -8.3, 7.75, -0.05),
    createBoxGeometryAt(3.6, 17.5, 0.5, 8.3, 7.75, -0.05),
    // Returns behind the two avant-scène boxes. They meet the shell at
    // z=.85, beyond the guide rails, without swallowing a stage doorway.
    createBoxGeometryAt(.46, 17.5, 1.26, -8.12, 7.75, .69),
    createBoxGeometryAt(.46, 17.5, 1.26, 8.12, 7.75, .69),
  ];
  const shellMesh = new Mesh(track(mergeNormalized(shellParts)), materials.boxInteriorMat);
  shellMesh.name = 'auditorium_outer_shell';
  group.add(shellMesh);

  // Solid apron flank skirts sealing narrow sky gap beside orchestra apron at build = 0
  const apronWood: BufferGeometry[] = [
    createBoxGeometryAt(12.8, 1.14, 0.18, 0, SITE.floor + 0.55, 1.22),
    createBoxGeometryAt(4.2, 1.14, 1.50, -7.8, SITE.floor + 0.55, 0.55),
    createBoxGeometryAt(4.2, 1.14, 1.50, 7.8, SITE.floor + 0.55, 0.55),
    ...orchestraRail(11.6, 1.20, 0.22, SITE.floor + 0.60, 3.85),
    ...[-5.8,5.8].map(x=>createBoxGeometryAt(.22,1.20,orchestraReturnZ+.045-1.145,x,SITE.floor+.60,(orchestraReturnZ+.045+1.145)/2)),
    createBoxGeometryAt(1.15, 0.24, 0.90, 0, SITE.floor + 0.12, 3.22),
  ];
  for (const sx of [-4.2, -3.1, -2.0, -1.0, 1.0, 2.0, 3.1, 4.2]) {
    apronWood.push(createBoxGeometryAt(0.05, 0.72, 0.05, sx, SITE.floor + 0.36, 2.25));
    apronWood.push(createBoxGeometryAt(0.46, 0.30, 0.04, sx, SITE.floor + 0.78, 2.25, -0.45));
  }
  const apronWoodMesh = new Mesh(track(mergeNormalized(apronWood)), materials.darkWood);
  apronWoodMesh.name = 'auditorium_orchestra_wood';
  group.add(apronWoodMesh);

  // Prompter's hood at exact SITE.promptBox = [0, 0.26, 0.65]
  const hoodBody = new CylinderGeometry(0.46, 0.50, 0.78, quality === 'high' ? 14 : 9, 1, false, 0, Math.PI);
  hoodBody.rotateZ(Math.PI * 0.5);
  hoodBody.scale(1.0, 0.86, 1.0);
  hoodBody.translate(SITE.promptBox[0], SITE.promptBox[1] - 0.14, SITE.promptBox[2] - 0.02);
  const hoodBase = createBoxGeometryAt(0.84, 0.16, 0.72, SITE.promptBox[0], 0.08, SITE.promptBox[2]);
  const hoodRim = createBoxGeometryAt(0.88, 0.06, 0.06, SITE.promptBox[0], SITE.promptBox[1] + 0.04, SITE.promptBox[2] + 0.30);
  const promptBoxMesh = new Mesh(track(mergeNormalized([hoodBody, hoodBase, hoodRim])), materials.darkWood);
  promptBoxMesh.name = 'prompt_box';
  promptBoxMesh.castShadow = true;
  promptBoxMesh.receiveShadow = true;
  group.add(promptBoxMesh);

  // --- 2. Instanced Empty Opera Stalls Seats + Overturned Broken Seats for Ruin ---
  const { frameGeo: seatFrameGeo, cushionGeo: seatCushionGeo } = createOperaSeatGeometries(quality);
  track(seatFrameGeo);
  track(seatCushionGeo);

  const seatMatrices: Matrix4[] = [];
  const rowCount = quality === 'high' ? 11 : 8;
  const zFirstRow = 5.1;
  const rowSpacing = quality === 'high' ? 0.96 : 1.25;
  const qSeat = new Quaternion();
  const upVec = new Vector3(0, 1, 0);
  const seatScale = new Vector3(1, 1, 1);

  for (let r = 0; r < rowCount; r++) {
    const zBase = zFirstRow + r * rowSpacing;
    const maxAbsX = r < 5 ? 5.65 : Math.max(2.6, 5.65 - (r - 5) * 0.48);
    const cols = quality === 'high' ? 9 : 6;
    for (const side of [-1, 1]) {
      for (let c = 0; c < cols; c++) {
        const x = side * (1.42 + (c / Math.max(1, cols - 1)) * (maxAbsX - 1.42));
        const curveZ = zBase + (x * x) * 0.025;
        if (curveZ > 16.5 || Math.abs(x) < 1.35) continue;
        const yaw = Math.atan2(-x, -curveZ - 1.5);
        qSeat.setFromAxisAngle(upVec, yaw + Math.PI);
        seatMatrices.push(new Matrix4().compose(new Vector3(x, SITE.floor, curveZ), qSeat, seatScale));
      }
    }
  }

  const stallsSeatFrames = new InstancedMesh(seatFrameGeo, materials.giltBrass, seatMatrices.length);
  stallsSeatFrames.name = 'stalls_seat_frames';
  const stallsSeatCushions = new InstancedMesh(seatCushionGeo, materials.velvetHall, seatMatrices.length);
  stallsSeatCushions.name = 'stalls_seat_cushions';
  for (let i = 0; i < seatMatrices.length; i++) {
    stallsSeatFrames.setMatrixAt(i, seatMatrices[i]);
    stallsSeatCushions.setMatrixAt(i, seatMatrices[i]);
  }
  stallsSeatFrames.instanceMatrix.needsUpdate = true;
  stallsSeatCushions.instanceMatrix.needsUpdate = true;
  group.add(stallsSeatFrames, stallsSeatCushions);

  // Broken/overturned seats shown during ruin or heavy collapse (100% grounded on SITE.floor)
  const rng = createRng(187309);
  const brokenCount = Math.min(48, Math.floor(seatMatrices.length * 0.45));
  const brokenFrames = new InstancedMesh(seatFrameGeo, materials.charredRuinMat, brokenCount);
  brokenFrames.name = 'broken_seat_frames';
  const brokenCushions = new InstancedMesh(seatCushionGeo, materials.ashRubbleMat, brokenCount);
  brokenCushions.name = 'broken_seat_cushions';
  const tmpEuler = new Euler();
  const tmpQ = new Quaternion();
  const tmpPos = new Vector3();
  const tmpM = new Matrix4();
  for (let i = 0; i < brokenCount; i++) {
    const src = seatMatrices[(i * 2) % seatMatrices.length];
    tmpPos.setFromMatrixPosition(src);
    // Keep central chandelier drop aisle clear & tip most seats over realistically
    tmpEuler.set(
      (rng() > 0.35 ? 1.15 : 0.25) * (rng() > 0.5 ? 1 : -1),
      rng() * Math.PI * 2,
      (rng() - 0.5) * 1.1,
    );
    tmpQ.setFromEuler(tmpEuler);
    tmpM.compose(
      new Vector3(tmpPos.x + (rng() - 0.5) * 0.28, SITE.floor + 0.22 + rng() * 0.16, tmpPos.z + (rng() - 0.5) * 0.24),
      tmpQ,
      new Vector3(0.95, 0.92, 0.95),
    );
    brokenFrames.setMatrixAt(i, tmpM);
    brokenCushions.setMatrixAt(i, tmpM);
  }
  brokenFrames.instanceMatrix.needsUpdate = true;
  brokenCushions.instanceMatrix.needsUpdate = true;
  brokenSeatsGroup.add(brokenFrames, brokenCushions);

  // --- 3. Scalloped Tiers 0–2 (3 bays) + Collapsible Upper Balconies Tiers 3–4 ---
  const medGeo = createMedallionGeometry(quality);
  const corbelGeo = createCorbelGeometry(quality);
  corbelGeo.scale(0.82, 0.72, 0.82);
  corbelGeo.translate(0, -0.39, -0.08); // Combine medallion + S-scroll corbel beneath each bay = -1 draw!
  const bayOrnamentGeo = track(mergeNormalized([medGeo, corbelGeo]));
  const colGeo = track(createFlutedColumnGeometry(0.11, 3.0, quality));
  const swagGeo = track(createBoxSwagGeometry(quality));
  const { bracketGeo: sconceBGeo, globeGeo: sconceGGeo } = createSconceGeometries(quality);
  track(sconceBGeo);
  track(sconceGGeo);

  const bayBuilders = [
    { name: 'left', parent: leftHallBay, ivory: [] as BufferGeometry[], velvet: [] as BufferGeometry[], wood: [] as BufferGeometry[] },
    { name: 'rear', parent: rearHallBay, ivory: [] as BufferGeometry[], velvet: [] as BufferGeometry[], wood: [] as BufferGeometry[] },
    { name: 'right', parent: upperRightHallBay, ivory: [] as BufferGeometry[], velvet: [] as BufferGeometry[], wood: [] as BufferGeometry[] },
  ];
  const upperIvory: BufferGeometry[] = [];
  const upperVelvet: BufferGeometry[] = [];
  const upperGilt: BufferGeometry[] = [];
  const timberParts: BufferGeometry[] = [];

  const allMed: Matrix4[] = [];
  const allCorb: Matrix4[] = [];
  const allCol: Matrix4[] = [];
  const allSc: Matrix4[] = [];
  const allSwags: Matrix4[] = [];

  for (const tier of TIERS) {
    const isUpper = tier.id >= 3;
    const leftPts = sampleFlank(-1, HALL_PLAN.centerZ, HALL_PLAN.flankStartZ, tier.offset, flankSteps);
    const rearPts = sampleHorseshoeArc(tier.offset, {
      includeRightFlank: false,
      includeLeftFlank: false,
      thetaStart: 0,
      thetaEnd: Math.PI,
      arcSteps,
    });

    if (!isUpper) {
      buildTierSegment(leftPts, tier, 4, bayBuilders[0].ivory, bayBuilders[0].velvet, bayBuilders[0].wood, timberParts, null, allMed, allCorb, allCol, allSc, allSwags);
      buildTierSegment(rearPts, tier, quality === 'high' ? 10 : 7, bayBuilders[1].ivory, bayBuilders[1].velvet, bayBuilders[1].wood, timberParts, null, allMed, allCorb, allCol, allSc, allSwags);
      if (tier.id === 1) {
        const rightAftPts = sampleFlank(1, HALL_PLAN.heroZEnd, HALL_PLAN.centerZ, tier.offset, Math.max(2, Math.floor(flankSteps / 2)));
        buildTierSegment(rightAftPts, tier, 2, bayBuilders[2].ivory, bayBuilders[2].velvet, bayBuilders[2].wood, timberParts, null, allMed, allCorb, allCol, allSc, allSwags);
      } else {
        const rightPts = sampleFlank(1, HALL_PLAN.flankStartZ, HALL_PLAN.centerZ, tier.offset, flankSteps);
        buildTierSegment(rightPts, tier, 4, bayBuilders[2].ivory, bayBuilders[2].velvet, bayBuilders[2].wood, timberParts, null, allMed, allCorb, allCol, allSc, allSwags);
      }
    } else {
      const rightPts = sampleFlank(1, HALL_PLAN.flankStartZ, HALL_PLAN.centerZ, tier.offset, flankSteps);
      buildTierSegment(leftPts, tier, 4, upperIvory, upperVelvet, upperVelvet, timberParts, upperGilt, allMed, allCorb, allCol, allSc, allSwags);
      buildTierSegment(rearPts, tier, quality === 'high' ? 10 : 7, upperIvory, upperVelvet, upperVelvet, timberParts, upperGilt, allMed, allCorb, allCol, allSc, allSwags);
      buildTierSegment(rightPts, tier, 4, upperIvory, upperVelvet, upperVelvet, timberParts, upperGilt, allMed, allCorb, allCol, allSc, allSwags);
    }
  }

  for (const bay of bayBuilders) {
    if (bay.ivory.length > 0) {
      const m = new Mesh(track(mergeNormalized(bay.ivory)), materials.ivoryRelief);
      m.name = `hall_${bay.name}_ivory`;
      m.castShadow = true;
      m.receiveShadow = true;
      bay.parent.add(m);
    }
    if (bay.velvet.length > 0) {
      const m = new Mesh(track(mergeNormalized(bay.velvet)), materials.velvetHall);
      m.name = `hall_${bay.name}_velvet`;
      m.receiveShadow = true;
      bay.parent.add(m);
    }
    if (bay.wood.length > 0) {
      const m = new Mesh(track(mergeNormalized(bay.wood)), materials.darkWood);
      m.name = `hall_${bay.name}_wood`;
      bay.parent.add(m);
    }
  }

  // Collapsible upper balconies (Tiers 3 & 4) — vanish on heavy fall.hall / ruin!
  const uIvory = new Mesh(track(mergeNormalized(upperIvory)), materials.ivoryRelief);
  uIvory.name = 'hall_upper_ivory';
  const uVelvet = new Mesh(track(mergeNormalized(upperVelvet)), materials.velvetHall);
  uVelvet.name = 'hall_upper_velvet';
  hallUpperTiers.add(uIvory, uVelvet);
  if (quality === 'high') {
    const uGilt = new Mesh(track(mergeNormalized(upperGilt)), materials.giltBrass);
    uGilt.name = 'hall_upper_gilt';
    hallUpperTiers.add(uGilt);
  } else {
    for (const g of upperGilt) g.dispose();
  }

  // Grounded charred masonry piers & sheared floor joist stubs left where upper balconies collapsed
  const stubParts: BufferGeometry[] = [];
  const stubPts = sampleHorseshoeArc(2.05, { includeRightFlank: true, includeLeftFlank: true, arcSteps: 10, flankSteps: 3 });
  for (let i = 0; i < stubPts.length; i += 2) {
    const p = stubPts[i];
    if (p.x > 6.6 && p.z < 7.2) continue; // keep hero right box completely clear
    const yaw = Math.atan2(p.nx, p.nz);
    stubParts.push(createBoxGeometryAt(0.45, 9.5 + (i % 3) * 1.4, 0.55, p.x, 3.7 + (i % 3) * 0.7, p.z, 0, yaw, 0));
    stubParts.push(createShearedBeamGeometry(1.5, 0.22, 0.22, p.x + p.nx * 0.65, 9.3, p.z + p.nz * 0.65, 0, -yaw + Math.PI * 0.5, (i % 2 === 0 ? -0.18 : 0.14)));
  }
  const hallRuinStubs = new Mesh(track(mergeNormalized(stubParts)), materials.charredRuinMat);
  hallRuinStubs.name = 'hall_ruin_stubs';
  hallRuinStubs.visible = false;
  group.add(hallRuinStubs);

  const makeInstanced = (name: string, geo: BufferGeometry, mat: typeof materials.giltBrass, mats: Matrix4[]) => {
    const inst = new InstancedMesh(geo, mat, mats.length);
    inst.name = name;
    for (let i = 0; i < mats.length; i++) inst.setMatrixAt(i, mats[i]);
    inst.instanceMatrix.needsUpdate = true;
    rearHallBay.add(inst);
    return inst;
  };

  const hallBayOrnaments = makeInstanced('hall_bay_ornaments', bayOrnamentGeo, materials.giltBrass, allMed);
  const hallColumns = makeInstanced('hall_columns', colGeo, materials.giltBrass, allCol);
  const hallSconceBrackets = makeInstanced('hall_sconce_brackets', sconceBGeo, materials.giltBrass, allSc);
  const hallSconceGlobes = makeInstanced('hall_sconce_globes', sconceGGeo, materials.gasGlobe, allSc);
  const hallBoxSwags = makeInstanced('hall_box_swags', swagGeo, materials.velvetHall, allSwags);

  // Add raw timber staging posts connecting hero side flank into main hall ring
  const extraTimber: BufferGeometry[] = [];
  for (const tz of [3.8, 5.25, 6.7]) {
    extraTimber.push(createBoxGeometryAt(0.20, 12.6, 0.20, 9.25, 5.3, tz));
  }
  const timberMesh = new Mesh(track(mergeNormalized([...timberParts, ...extraTimber])), materials.freshTimber);
  timberMesh.name = 'hall_timber_ribs';
  hallTimberFrame.add(timberMesh);

  return {
    group,
    shellMesh,
    promptBoxMesh,
    leftHallBay,
    rearHallBay,
    upperRightHallBay,
    hallUpperTiers,
    hallRuinStubs,
    hallTimberFrame,
    hallBayOrnaments,
    hallColumns,
    hallSconceBrackets,
    hallSconceGlobes,
    hallBoxSwags,
    stallsSeatFrames,
    stallsSeatCushions,
    brokenSeatsGroup,
    geometries,
  };
}
