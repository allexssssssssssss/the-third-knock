/** First right-hand hero loge (Tier 1, z ∈ [3.6, 6.9]) — A2 rework.
 *  Continuous carved mahogany handrail with narrow oblique chisel gouge at SITE.notch,
 *  pale maple repair inlay in 'repaired', ornate finishes in opera/night/repaired,
 *  and a grounded structural remnant pier reaching y = -1.0 surviving through ruin! */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  OctahedronGeometry,
  TorusGeometry,
} from 'three';
import { SITE, type Quality } from '../contracts/index';
import {
  HALL_PLAN,
  createBoxGeometryAt,
  createCaughtThreadGeometry,
  createCorbelGeometry,
  createFlutedColumnGeometry,
  createHeroVelvetPadGeometry,
  createMedallionGeometry,
  createOperaSeatGeometries,
  createRepairInlayGeometry,
  createSconceGeometries,
  mergeNormalized,
} from './geometry';
import { chisel, uncutCrown } from '../finish/chisel';
import {boxSeats,registerBoxWreck} from './boxWreck';
import type { MaterialBank } from './materials';

export interface HeroBoxBuild {
  group: Group;
  notchMesh: Mesh;
  smoothCrown: BufferGeometry;
  cutCrown: BufferGeometry;
  notchThreadMesh: Mesh;
  repairInlayMesh: Mesh;
  repairPinsMesh: Mesh;
  remnantMesh: Mesh;
  dismantledRailMesh: Mesh;
  ruinSplinterMesh: Mesh;
  timberFrame: Mesh;
  timberPlankCount: number;
  timberToolsMesh: Mesh;
  finishesGroup: Group;
  geometries: BufferGeometry[];
}

function colorizeGeo(raw: BufferGeometry, hex: string): BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  raw.dispose();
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

function mergeColored(parts: BufferGeometry[]): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  for (const p of parts) {
    if (!p.getAttribute('normal')) p.computeVertexNormals();
    const pos = p.getAttribute('position');
    const nrm = p.getAttribute('normal');
    const uv = p.getAttribute('uv');
    const col = p.getAttribute('color');
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      let nx = nrm.getX(i), ny = nrm.getY(i), nzVal = nrm.getZ(i);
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

export function buildHeroBox(materials: MaterialBank, quality: Quality): HeroBoxBuild {
  const group = new Group();
  group.name = 'hero_box';

  const finishesGroup = new Group();
  finishesGroup.name = 'hero_box_finishes';
  group.add(finishesGroup);

  const geometries: BufferGeometry[] = [];
  const track = (geo: BufferGeometry): BufferGeometry => {
    geometries.push(geo);
    return geo;
  };

  const z0 = HALL_PLAN.heroZStart; // 3.6
  const z1 = HALL_PLAN.heroZEnd;   // 6.9
  const zMid = (z0 + z1) * 0.5;    // 5.25
  const zLen = z1 - z0;            // 3.3
  const xRail = SITE.notch[0];     // 7.22
  const yRail = SITE.notch[1];     // 4.05
  const zNotch = SITE.notch[2];    // 5.30
  const yFloor = 3.10;
  const ySoffit = 6.08;
  const xBack = 9.35;
  const depth = xBack - xRail;     // 2.13

  // 1. Grounded hero remnant (survives ruin & fall.hall = 1 with ZERO floating geometry!)
  // Reaches strictly down to parterre floor (y = -1.0) via two sturdy right-hand masonry/timber piers.
  const rail = chisel(z0,z1,quality);
  const remnantParts: BufferGeometry[] = [
    // Continuous turned mahogany rail meeting narrow notch collar seamlessly
    rail.plank.clone(),
    // Structural box parapet deck & floor beam supporting rail
    createBoxGeometryAt(0.14, 0.88, zLen, xRail + 0.03, yFloor + 0.44, zMid),
    createBoxGeometryAt(depth + 0.14, 0.14, zLen + 0.08, xRail + depth * 0.5, yFloor - 0.07, zMid),
    // Low side guard rail cheeks grounding rail into outer wall (open forward sightline)
    createBoxGeometryAt(0.92, 0.95, 0.10, xRail + 0.46, yFloor + 0.475, z0 + 0.05),
    createBoxGeometryAt(0.92, 0.95, 0.10, xRail + 0.46, yFloor + 0.475, z1 - 0.05),
    // Two grounded supporting corner piers down to y = SITE.floor (-1.0)
    createBoxGeometryAt(0.42, yFloor - SITE.floor, 0.42, xRail + 0.22, (yFloor + SITE.floor) * 0.5, z0 + 0.22),
    createBoxGeometryAt(0.42, yFloor - SITE.floor, 0.42, xRail + 0.22, (yFloor + SITE.floor) * 0.5, z1 - 0.22),
    // Grounded outer anchor pilaster connecting box remnant cleanly to outer wall
    createBoxGeometryAt(0.32, ySoffit - SITE.floor, 0.32, xBack - 0.16, (ySoffit + SITE.floor) * 0.5, z0 + 0.18),
    createBoxGeometryAt(0.32, ySoffit - SITE.floor, 0.32, xBack - 0.16, (ySoffit + SITE.floor) * 0.5, z1 - 0.18),
  ];
  const remnantMesh = new Mesh(track(mergeNormalized(remnantParts)), materials.darkWood);
  remnantMesh.name = 'hero_box_remnant';
  remnantMesh.castShadow = true;
  remnantMesh.receiveShadow = true;
  group.add(remnantMesh);

  // 1b. Saved 2.4 m mahogany handrail segment cradled on preservation trestle during era === 'dismantled'
  const savedRail = chisel(zNotch - 1.25,zNotch + 1.25,quality);
  savedRail.groove.dispose();
  const dismantledRailMesh = new Mesh(track(savedRail.plank), materials.darkWood);
  dismantledRailMesh.name = 'hero_dismantled_rail';
  dismantledRailMesh.visible = false;
  group.add(dismantledRailMesh);

  // 2. Narrow oblique bright heartwood chisel gouge at exact SITE.notch = [7.22, 4.05, 5.3]
  const notchGeo = track(rail.groove);
  const smoothCrown = track(uncutCrown(quality));
  materials.heroNotchWood.vertexColors = true;
  const notchMesh = new Mesh(notchGeo, materials.heroNotchWood);
  notchMesh.name = 'hero_notch';
  notchMesh.receiveShadow = true;
  group.add(notchMesh);

  // 2a. Tiny caught ivory silk thread from patron's glove (visible strictly in 'opera' at build >= 0.85)
  const threadGeo = track(createCaughtThreadGeometry(xRail, yRail, zNotch));
  const notchThreadMesh = new Mesh(threadGeo, materials.silkThreadMat);
  notchThreadMesh.name = 'hero_notch_thread';
  notchThreadMesh.visible = false;
  group.add(notchThreadMesh);

  // 2b. Pale maple repair dutchman inlay + flush brass pinning dowels (visible strictly in era === 'repaired')
  const repairGeo = track(createRepairInlayGeometry(xRail, yRail, zNotch));
  const repairInlayMesh = new Mesh(repairGeo, materials.repairInlayMat);
  repairInlayMesh.name = 'hero_notch_repair_inlay';
  repairInlayMesh.visible = false;
  group.add(repairInlayMesh);

  const pinParts: BufferGeometry[] = [
    createBoxGeometryAt(0.010, 0.010, 0.010, xRail - 0.036, yRail + 0.008, zNotch - 0.018),
    createBoxGeometryAt(0.010, 0.010, 0.010, xRail - 0.012, yRail + 0.008, zNotch + 0.016),
  ];
  const repairPinsMesh = new Mesh(track(mergeNormalized(pinParts)), materials.giltBrass);
  repairPinsMesh.name = 'hero_notch_repair_pins';
  repairPinsMesh.visible = false;
  group.add(repairPinsMesh);

  // 2c. Splintered charred fracture ends framing surviving rail remnant in ruin (zero drift on SITE.notch!)
  const splinterParts: BufferGeometry[] = [
    createBoxGeometryAt(0.06, 0.12, 0.28, xRail - 0.04, yRail - 0.04, z0 + 0.12, 0.14, 0.18, -0.08),
    createBoxGeometryAt(0.05, 0.09, 0.22, xRail + 0.05, yRail - 0.06, z0 + 0.10, -0.18, -0.12, 0.10),
    createBoxGeometryAt(0.06, 0.11, 0.26, xRail - 0.03, yRail - 0.05, z1 - 0.11, -0.12, -0.16, 0.08),
    createBoxGeometryAt(0.05, 0.08, 0.22, xRail + 0.04, yRail - 0.07, z1 - 0.09, 0.16, 0.14, -0.09),
    // Exposed snapped floor joist stubs & scorched corner brace grounding remnant
    createBoxGeometryAt(0.75, 0.16, 0.16, xRail + 0.55, yFloor - 0.08, z0 + 0.24, 0, 0.08, -0.16),
    createBoxGeometryAt(0.68, 0.16, 0.16, xRail + 0.52, yFloor - 0.08, z1 - 0.26, 0, -0.09, -0.14),
    createBoxGeometryAt(0.18, 2.2, 0.18, xRail + 0.22, yFloor - 1.15, z0 + 0.42, 0.14, 0, 0.08),
  ];
  const ruinSplinterMesh = new Mesh(track(mergeNormalized(splinterParts)), materials.charredRuinMat);
  ruinSplinterMesh.name = 'hero_box_ruin_splinter';
  ruinSplinterMesh.visible = false;
  group.add(ruinSplinterMesh);

  // 3. Intimate interior wainscoting, rear door & period chair frames (hidden in ruin/dismantled)
  const woodParts: BufferGeometry[] = [
    createBoxGeometryAt(0.06, 0.90, zLen, xBack - 0.06, yFloor + 0.45, zMid),
    createBoxGeometryAt(0.09, 0.11, zLen, xBack - 0.07, yFloor + 0.92, zMid),
    createBoxGeometryAt(0.06, 0.07, zLen, xBack - 0.06, yFloor + 0.035, zMid),
    createBoxGeometryAt(0.08, 2.12, 0.10, xBack - 0.08, yFloor + 1.06, zMid - 0.46),
    createBoxGeometryAt(0.08, 2.12, 0.10, xBack - 0.08, yFloor + 1.06, zMid + 0.46),
    createBoxGeometryAt(0.08, 0.12, 1.02, xBack - 0.08, yFloor + 2.10, zMid),
    createBoxGeometryAt(1.22, 1.48, 0.09, xRail + 1.52, yFloor + 0.74, z0 + 0.045),
    createBoxGeometryAt(1.22, 1.48, 0.09, xRail + 1.52, yFloor + 0.74, z1 - 0.045),
  ];
  const { frameGeo: seatFrame, cushionGeo: seatCush } = createOperaSeatGeometries(quality);
  for(const [x,z,angle] of boxSeats)woodParts.push(seatFrame.clone().rotateY(angle).translate(x,yFloor,z));

  const woodMesh = new Mesh(track(mergeNormalized(woodParts)), materials.darkWood);
  woodMesh.name = 'hero_box_wood';
  woodMesh.castShadow = true;
  woodMesh.receiveShadow = true;
  finishesGroup.add(woodMesh);

  // 4. Upholstered garnet velvet bolster (compressed forearm wear near notch), swags, interior walls & carpet
  const velvetParts: BufferGeometry[] = [
    createHeroVelvetPadGeometry(z0, z1, xRail, yRail, zNotch, quality),
    createBoxGeometryAt(0.08, 0.52, zLen - 0.24, xRail - 0.055, yFloor + 0.50, zMid),
    createBoxGeometryAt(0.06, ySoffit - yFloor - 0.90, zLen, xBack - 0.02, yFloor + 0.90 + (ySoffit - yFloor - 0.90) * 0.5, zMid),
    createBoxGeometryAt(depth - 0.90, ySoffit - yFloor - 1.48, 0.05, xRail + 1.56, yFloor + 1.48 + (ySoffit - yFloor - 1.48) * 0.5, z0 + 0.02),
    createBoxGeometryAt(depth - 0.90, ySoffit - yFloor - 1.48, 0.05, xRail + 1.56, yFloor + 1.48 + (ySoffit - yFloor - 1.48) * 0.5, z1 - 0.02),
    createBoxGeometryAt(0.18, ySoffit - yFloor - 0.12, 0.22, xRail + 0.14, (yFloor + ySoffit) * 0.5, z0 + 0.14),
    createBoxGeometryAt(0.18, ySoffit - yFloor - 0.12, 0.22, xRail + 0.14, (yFloor + ySoffit) * 0.5, z1 - 0.14),
    createBoxGeometryAt(0.16, 0.26, zLen - 0.10, xRail + 0.18, ySoffit - 0.15, zMid),
    // Crimson box floor carpet merged cleanly into velvetHall
    createBoxGeometryAt(depth - 0.08, 0.016, zLen - 0.06, xRail + depth * 0.5, yFloor + 0.008, zMid),
  ];
  const swagCount = quality === 'high' ? 3 : 2;
  for (let i = 0; i < swagCount; i++) {
    const sz = z0 + ((i + 0.5) / swagCount) * zLen;
    const swag = new TorusGeometry(zLen / (swagCount * 2.1), 0.078, 6, quality === 'high' ? 14 : 8, Math.PI);
    swag.rotateY(Math.PI * 0.5);
    swag.rotateX(Math.PI);
    swag.scale(1, 0.44, 1);
    swag.translate(xRail + 0.16, ySoffit - 0.18, sz);
    velvetParts.push(swag);
  }
  for(const [x,z,angle] of boxSeats)velvetParts.push(seatCush.clone().rotateY(angle).translate(x,yFloor,z));
  seatFrame.dispose();
  seatCush.dispose();

  const velvetMesh = new Mesh(track(mergeNormalized(velvetParts)), materials.velvetHall);
  velvetMesh.name = 'hero_box_velvet';
  velvetMesh.receiveShadow = true;
  finishesGroup.add(velvetMesh);

  // 5. Warm ivory relief front parapet & recessed Tier 2 soffit
  const ivoryParts: BufferGeometry[] = [
    createBoxGeometryAt(0.08, 0.88, zLen, xRail - 0.015, yFloor + 0.44, zMid),
    createBoxGeometryAt(depth - 0.12, 0.14, zLen + 0.08, xRail + 0.14 + (depth - 0.12) * 0.5, ySoffit + 0.07, zMid),
    createBoxGeometryAt(0.14, 0.08, zLen + 0.04, xRail - 0.04, yFloor + 0.84, zMid),
    createBoxGeometryAt(0.16, 0.14, zLen + 0.06, xRail - 0.03, yFloor + 0.02, zMid),
  ];
  const ivoryMesh = new Mesh(track(mergeNormalized(ivoryParts)), materials.ivoryRelief);
  ivoryMesh.name = 'hero_box_ivory';
  ivoryMesh.castShadow = true;
  ivoryMesh.receiveShadow = true;
  finishesGroup.add(ivoryMesh);

  // 6. Gilded bronze-doré inlay strips, foliate medallion, corbels, columns, sconces
  const giltParts: BufferGeometry[] = [
    createBoxGeometryAt(0.012, 0.014, zNotch - 0.032 - z0, xRail - 0.082, yRail - 0.048, (z0 + zNotch - 0.032) * 0.5),
    createBoxGeometryAt(0.012, 0.014, z1 - (zNotch + 0.032), xRail - 0.082, yRail - 0.048, (zNotch + 0.032 + z1) * 0.5),
    createBoxGeometryAt(0.035, 0.045, zLen, xRail - 0.06, yFloor + 0.78, zMid),
    createBoxGeometryAt(0.035, 0.045, zLen, xRail - 0.06, yFloor + 0.16, zMid),
    createBoxGeometryAt(0.018, 0.022, zLen - 0.18, xBack - 0.09, yFloor + 0.82, zMid),
    createBoxGeometryAt(0.21, 0.06, 0.25, xRail + 0.14, yFloor + 1.16, z0 + 0.14),
    createBoxGeometryAt(0.21, 0.06, 0.25, xRail + 0.14, yFloor + 1.16, z1 - 0.14),
    createBoxGeometryAt(0.06, 0.12, 0.04, xBack - 0.11, yFloor + 1.02, zMid - 0.34),
  ];

  const med = createMedallionGeometry(quality);
  med.rotateY(-Math.PI * 0.5);
  med.translate(xRail - 0.065, yFloor + 0.48, zMid);
  giltParts.push(med);

  const beadCount = quality === 'high' ? 22 : 12;
  for (let i = 0; i < beadCount; i++) {
    const bz = z0 + 0.14 + (i / (beadCount - 1)) * (zLen - 0.28);
    const bead = new OctahedronGeometry(0.026, 0);
    bead.translate(xRail - 0.075, yFloor + 0.84, bz);
    giltParts.push(bead);
  }

  const corbelBase = createCorbelGeometry(quality);
  for (let i = 0; i < 4; i++) {
    const cz = z0 + 0.32 + (i / 3) * (zLen - 0.64);
    const c = corbelBase.clone();
    c.rotateY(-Math.PI * 0.5);
    c.scale(0.84, 0.74, 0.84);
    c.translate(xRail - 0.02, yFloor + 0.05, cz);
    giltParts.push(c);
  }
  corbelBase.dispose();

  const colBase = createFlutedColumnGeometry(0.085, ySoffit - yFloor - 0.12, quality);
  for (const cz of [z0 + 0.05, z1 - 0.05]) {
    const col = colBase.clone();
    col.translate(xRail + 0.05, yFloor + 0.06, cz);
    giltParts.push(col);
  }
  colBase.dispose();

  const { bracketGeo: sconceB, globeGeo: sconceG } = createSconceGeometries(quality);
  const globeParts: BufferGeometry[] = [];
  for (const sz of [z0 + 0.08, z1 - 0.08]) {
    const b = sconceB.clone();
    b.rotateY(-Math.PI * 0.5);
    b.translate(xRail - 0.04, yFloor + 1.92, sz);
    giltParts.push(b);

    const g = sconceG.clone();
    g.rotateY(-Math.PI * 0.5);
    g.translate(xRail - 0.04, yFloor + 1.92, sz);
    globeParts.push(g);
  }
  sconceB.dispose();
  sconceG.dispose();

  const giltMesh = new Mesh(track(mergeNormalized(giltParts)), materials.giltBrass);
  giltMesh.name = 'hero_box_gilt';
  giltMesh.castShadow = true;
  giltMesh.receiveShadow = true;
  finishesGroup.add(giltMesh);

  // 7. Opal gaslight globes flanking hero box
  const globeMesh = new Mesh(track(mergeNormalized(globeParts)), materials.gasGlobe);
  globeMesh.name = 'hero_box_globes';
  finishesGroup.add(globeMesh);

  // 8. Structural raw carpenter's timber assembly (visible in timber / low build, incl. historyView(22))
  // Embeds hero_notch inside a continuous raw pale rail blank supported by balustrade posts & grounded shoring!
  const timberParts: BufferGeometry[] = [
    // Continuous raw pale carpenter's rail blank split strictly around the carved notch bevel
    rail.plank.clone(),
    // Outer box timber corner posts, box deck beams, and ceiling plate
    createBoxGeometryAt(0.18, ySoffit - yFloor, 0.18, xRail + 0.08, (yFloor + ySoffit) * 0.5, z0 + 0.08),
    createBoxGeometryAt(0.18, ySoffit - yFloor, 0.18, xRail + 0.08, (yFloor + ySoffit) * 0.5, z1 - 0.08),
    createBoxGeometryAt(0.20, 0.20, zLen + 0.10, xRail + 0.08, yFloor - 0.08, zMid),
    createBoxGeometryAt(0.18, 0.18, zLen + 0.08, xRail + 0.08, ySoffit + 0.02, zMid),
    createBoxGeometryAt(depth, 0.18, 0.18, xRail + depth * 0.5, yFloor - 0.08, z0 + 0.08),
    createBoxGeometryAt(depth, 0.18, 0.18, xRail + depth * 0.5, yFloor - 0.08, z1 - 0.08),
    createBoxGeometryAt(depth, 0.14, zLen, xRail + depth * 0.5, yFloor - 0.05, zMid),
    // 4 stout square timber balustrade posts supporting the blank directly under the carved scar
    createBoxGeometryAt(0.13, 0.88, 0.13, xRail, yFloor + 0.44, z0 + 0.42),
    createBoxGeometryAt(0.13, 0.88, 0.13, xRail, yFloor + 0.44, zNotch - 0.36),
    createBoxGeometryAt(0.13, 0.88, 0.13, xRail, yFloor + 0.44, zNotch + 0.36),
    createBoxGeometryAt(0.13, 0.88, 0.13, xRail, yFloor + 0.44, z1 - 0.42),
    // Mid-rail & diagonal mortised carpenter braces locking posts to deck
    createBoxGeometryAt(0.08, 0.09, zLen - 0.24, xRail, yFloor + 0.42, zMid),
    createBoxGeometryAt(0.09, 0.92, 0.09, xRail, yFloor + 0.44, zNotch - 0.72, 0.58, 0, 0),
    createBoxGeometryAt(0.09, 0.92, 0.09, xRail, yFloor + 0.44, zNotch + 0.72, -0.58, 0, 0),
    // Two sturdy grounded timber shoring posts reaching all the way to SITE.floor (-1.0)
    createBoxGeometryAt(0.28, yFloor - SITE.floor, 0.28, xRail + 0.16, (yFloor + SITE.floor) * 0.5, z0 + 0.22),
    createBoxGeometryAt(0.28, yFloor - SITE.floor, 0.28, xRail + 0.16, (yFloor + SITE.floor) * 0.5, z1 - 0.22),
    createBoxGeometryAt(0.24, ySoffit - SITE.floor, 0.24, xBack - 0.14, (ySoffit + SITE.floor) * 0.5, z0 + 0.18),
    createBoxGeometryAt(0.24, ySoffit - SITE.floor, 0.24, xBack - 0.14, (ySoffit + SITE.floor) * 0.5, z1 - 0.18),
  ];
  // The blank is the first non-indexed part of timberFrame. Retain its exact
  // span so the finished rail may take over while the supports are still present.
  const timberPlankCount = rail.plank.getIndex()?.count ?? rail.plank.getAttribute('position').count;
  rail.plank.dispose();
  const timberFrame = new Mesh(track(mergeNormalized(timberParts)), materials.freshTimber);
  timberFrame.name = 'hero_box_timber';
  timberFrame.castShadow = true;
  timberFrame.receiveShadow = true;
  group.add(timberFrame);

  // 9. Authentic 1821 carpenter tools, oak pegs, chalk layout ticks & pale wood curl shavings
  // Kept well clear of boxEye [7.91,4.66,5.65] & boxProbe [6.97,4.25,5.3]
  const toolParts: BufferGeometry[] = [
    // Low carpenter's sawhorse bench inside box rear-right (x ≈ 8.55, z ≈ 4.35)
    colorizeGeo(createBoxGeometryAt(0.32, 0.06, 1.15, 8.56, yFloor + 0.58, 4.32), '#a87d4c'),
    colorizeGeo(createBoxGeometryAt(0.06, 0.60, 0.06, 8.44, yFloor + 0.29, 3.88, 0, 0, 0.12), '#8b643b'),
    colorizeGeo(createBoxGeometryAt(0.06, 0.60, 0.06, 8.68, yFloor + 0.29, 3.88, 0, 0, -0.12), '#8b643b'),
    colorizeGeo(createBoxGeometryAt(0.06, 0.60, 0.06, 8.44, yFloor + 0.29, 4.76, 0, 0, 0.12), '#8b643b'),
    colorizeGeo(createBoxGeometryAt(0.06, 0.60, 0.06, 8.68, yFloor + 0.29, 4.76, 0, 0, -0.12), '#8b643b'),
    // Wooden carpenter's mallet resting on sawhorse
    colorizeGeo(createBoxGeometryAt(0.11, 0.09, 0.18, 8.52, yFloor + 0.65, 4.18, 0, 0.45, 0), '#7a4f2b'),
    colorizeGeo(createBoxGeometryAt(0.032, 0.032, 0.28, 8.62, yFloor + 0.64, 4.26, 0, -1.12, 0), '#c8a26e'),
    // Hand-plane & steel chisel blade on sawhorse
    colorizeGeo(createBoxGeometryAt(0.08, 0.065, 0.26, 8.58, yFloor + 0.645, 4.58, 0, -0.22, 0), '#6d4425'),
    colorizeGeo(createBoxGeometryAt(0.045, 0.08, 0.012, 8.58, yFloor + 0.675, 4.56, -0.55, -0.22, 0), '#8f969e'),
    // Ruled chalk carpenter layout dashes on raw rail blank (well off SITE.notch center)
    colorizeGeo(createBoxGeometryAt(0.014, 0.004, 0.09, xRail + 0.025, yRail + 0.006, zNotch - 0.62), '#ede7d8'),
    colorizeGeo(createBoxGeometryAt(0.09, 0.004, 0.012, xRail + 0.005, yRail + 0.006, zNotch - 0.40), '#ede7d8'),
    colorizeGeo(createBoxGeometryAt(0.09, 0.004, 0.012, xRail + 0.005, yRail + 0.006, zNotch + 0.42), '#ede7d8'),
    // Projecting square oak mortise pegs along hero box rail balustrade posts
    colorizeGeo(createBoxGeometryAt(0.16, 0.022, 0.022, xRail, yFloor + 0.84, zNotch - 0.36), '#6b4725'),
    colorizeGeo(createBoxGeometryAt(0.16, 0.022, 0.022, xRail, yFloor + 0.84, zNotch + 0.36), '#6b4725'),
    colorizeGeo(createBoxGeometryAt(0.16, 0.022, 0.022, xRail, yFloor + 0.42, zNotch - 0.36), '#6b4725'),
    colorizeGeo(createBoxGeometryAt(0.16, 0.022, 0.022, xRail, yFloor + 0.42, zNotch + 0.36), '#6b4725'),
  ];
  // Pale curled wood shavings scattered around the carpenter's rail work zone (deck & rail sill)
  const shavingSpecs: Array<[number, number, number, number]> = [
    [xRail + 0.24, yFloor + 0.018, zNotch - 0.14, 0.35],
    [xRail + 0.34, yFloor + 0.018, zNotch + 0.08, 1.12],
    [xRail + 0.18, yFloor + 0.018, zNotch + 0.26, -0.45],
    [xRail + 0.42, yFloor + 0.018, zNotch - 0.32, 0.82],
    [xRail + 0.28, yFloor + 0.018, zNotch + 0.50, -0.95],
    [xRail + 0.46, yFloor + 0.018, zNotch + 0.18, 0.22],
    [xRail + 0.02, yRail + 0.008, zNotch - 0.41, 0.60],
  ];
  for (const [sx, sy, sz, rotY] of shavingSpecs) {
    const curl = new TorusGeometry(0.032, 0.007, 4, 8, Math.PI * 1.45);
    curl.rotateX(Math.PI * 0.5 + 0.18);
    curl.rotateY(rotY);
    curl.translate(sx, sy, sz);
    toolParts.push(colorizeGeo(curl, '#ecd6a6'));
  }
  const timberToolsMesh = new Mesh(track(mergeColored(toolParts)), materials.vignetteMat);
  timberToolsMesh.name = 'hero_timber_tools';
  timberToolsMesh.visible = false;
  group.add(timberToolsMesh);

  registerBoxWreck(group,{broken:ruinSplinterMesh,timber:timberFrame,dress:finishesGroup,
    repair:repairInlayMesh,material:materials.vignetteMat,q:quality});

  return {
    group,
    notchMesh,
    smoothCrown,
    cutCrown: notchGeo,
    notchThreadMesh,
    repairInlayMesh,
    repairPinsMesh,
    remnantMesh,
    dismantledRailMesh,
    ruinSplinterMesh,
    timberFrame,
    timberPlankCount,
    timberToolsMesh,
    finishesGroup,
    geometries,
  };
}
