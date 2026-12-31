/** Jewel-toned elliptical painted sky dome (8 radial panels split into 4 breachable zones),
 *  gilded perimeter cove, dramatic broken blackened roof rafters opening bare sky,
 *  ornate central rosette at SITE.rosette = [0, 18.25, 10.3],
 *  and dense sparkling bronze-doré & crystal chandelier with strictly vertical chains. */
import {
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  TorusGeometry,
  Vector3,
} from 'three';
import { SITE, type Quality } from '../contracts/index';
import {
  HALL_PLAN,
  createBoxGeometryAt,
  createChandelierGeometries,
  createRng,
  createRibbonStrip,
  createShearedBeamGeometry,
  mergeNormalized,
  sampleHorseshoeArc,
} from './geometry';
import type { MaterialBank } from './materials';

export interface RoofAndLampBuild {
  roofGroup: Group;
  domeIntactRing: Group;
  domeLeftBreach: Group;
  domeRearBreach: Group;
  domeRightBreach: Group;
  roofTrusses: Mesh;
  brokenRafters: Mesh;
  rosetteHub: Mesh;
  lampGroup: Group;
  lampBody: Group;
  lampChains: Mesh;
  lampScatteredCrystals: InstancedMesh;
  crownLocalY: number;
  geometries: BufferGeometry[];
}

function buildDomeSector(
  thetaStart: number,
  thetaEnd: number,
  steps: number,
  rings: number,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  yRim: number,
  yCrown: number,
  rOculus: number,
): BufferGeometry {
  const quads = steps * rings;
  const positions = new Float32Array(quads * 6 * 3);
  const normals = new Float32Array(quads * 6 * 3);
  const uvs = new Float32Array(quads * 6 * 2);

  const evalPt = (t: number, rNorm: number): [number, number, number, number, number] => {
    const r = rOculus + (1 - rOculus) * rNorm;
    const x = cx + rx * r * Math.cos(t);
    const z = cz + rz * r * Math.sin(t);
    const y = yRim + (yCrown - yRim) * Math.sqrt(Math.max(0, 1 - rNorm * rNorm));
    const u = 0.5 + 0.48 * r * Math.cos(t);
    const v = 0.5 + 0.48 * r * Math.sin(t);
    return [x, y, z, u, v];
  };

  let pIdx = 0;
  let uIdx = 0;
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const ab = new Vector3();
  const ac = new Vector3();
  const n = new Vector3();

  for (let i = 0; i < steps; i++) {
    const t0 = thetaStart + (i / steps) * (thetaEnd - thetaStart);
    const t1 = thetaStart + ((i + 1) / steps) * (thetaEnd - thetaStart);
    for (let j = 0; j < rings; j++) {
      const r0 = j / rings;
      const r1 = (j + 1) / rings;
      const p0 = evalPt(t0, r0);
      const p1 = evalPt(t1, r0);
      const p2 = evalPt(t1, r1);
      const p3 = evalPt(t0, r1);

      a.set(p0[0], p0[1], p0[2]);
      b.set(p1[0], p1[1], p1[2]);
      c.set(p2[0], p2[1], p2[2]);
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      n.crossVectors(ab, ac).normalize();
      const flip = n.y > 0;
      if (flip) n.negate();
      const verts = flip ? [p0, p2, p1, p0, p3, p2] : [p0, p1, p2, p0, p2, p3];

      for (let k = 0; k < 6; k++) {
        positions[pIdx] = verts[k][0];
        positions[pIdx + 1] = verts[k][1];
        positions[pIdx + 2] = verts[k][2];
        normals[pIdx] = n.x;
        normals[pIdx + 1] = n.y;
        normals[pIdx + 2] = n.z;
        uvs[uIdx] = verts[k][3];
        uvs[uIdx + 1] = verts[k][4];
        pIdx += 3;
        uIdx += 2;
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  geo.setAttribute('normal', new BufferAttribute(normals, 3));
  geo.setAttribute('uv', new BufferAttribute(uvs, 2));
  return geo;
}

export function buildRoofAndLamp(materials: MaterialBank, quality: Quality): RoofAndLampBuild {
  const roofGroup = new Group();
  roofGroup.name = 'roof_assembly';

  const domeIntactRing = new Group();
  domeIntactRing.name = 'dome_intact_ring';
  const domeLeftBreach = new Group();
  domeLeftBreach.name = 'dome_left_breach';
  const domeRearBreach = new Group();
  domeRearBreach.name = 'dome_rear_breach';
  const domeRightBreach = new Group();
  domeRightBreach.name = 'dome_right_breach';
  roofGroup.add(domeIntactRing, domeLeftBreach, domeRearBreach, domeRightBreach);

  const geometries: BufferGeometry[] = [];
  const track = (geo: BufferGeometry): BufferGeometry => {
    geometries.push(geo);
    return geo;
  };

  const cx = SITE.rosette[0]; // 0
  const cy = SITE.rosette[1]; // 18.25
  const cz = SITE.rosette[2]; // 10.3

  // --- 1. Gilded Perimeter Cornice & Forward Spandrels (wide central sky hole stays OPEN!) ---
  const covePts = sampleHorseshoeArc(0.55, {
    zStartRight: HALL_PLAN.avantStartZ,
    zEndLeft: HALL_PLAN.avantStartZ,
    arcSteps: quality === 'high' ? 28 : 18,
    flankSteps: quality === 'high' ? 6 : 4,
  });
  const corniceParts: BufferGeometry[] = [
    createRibbonStrip(covePts, 15.60, 16.45, true, 0.35, 0.8),
  ];
  const rimTorus = new TorusGeometry(8.9, 0.24, quality === 'high' ? 8 : 5, quality === 'high' ? 32 : 20);
  rimTorus.rotateX(Math.PI * 0.5);
  rimTorus.scale(0.95, 1.0, 1.12);
  rimTorus.translate(cx, 16.42, cz);
  corniceParts.push(rimTorus);
  corniceParts.push(createBoxGeometryAt(3.8, 0.14, 5.2, -7.8, 16.36, 2.2));
  corniceParts.push(createBoxGeometryAt(3.8, 0.14, 5.2, 7.8, 16.36, 2.2));

  const corniceMesh = new Mesh(track(mergeNormalized(corniceParts)), materials.giltBrass);
  corniceMesh.name = 'roof_perimeter_cornice';
  domeIntactRing.add(corniceMesh);

  // --- 2. 8-Panel Jewel-Toned Allegorical Dome (ALL 8 sectors breach progressively!) ---
  const stepsPerPanel = quality === 'high' ? 6 : 4;
  const rings = quality === 'high' ? 5 : 3;
  const intactPanels: BufferGeometry[] = [];
  const leftBreachPanels: BufferGeometry[] = [];
  const rearBreachPanels: BufferGeometry[] = [];
  const rightBreachPanels: BufferGeometry[] = [];

  for (let i = 0; i < 8; i++) {
    const t0 = (i / 8) * Math.PI * 2;
    const t1 = ((i + 1) / 8) * Math.PI * 2;
    const panel = buildDomeSector(t0, t1, stepsPerPanel, rings, cx, cz, 8.6, 10.2, 16.38, 18.48, 0.24);
    if (i === 2 || i === 3) rearBreachPanels.push(panel);
    else if (i === 4 || i === 5 || i === 6) leftBreachPanels.push(panel);
    else if (i === 0 || i === 7) rightBreachPanels.push(panel);
    else intactPanels.push(panel); // single narrow forward apron panel stays framing the sky breach
  }

  const intactMesh = new Mesh(track(mergeNormalized(intactPanels)), materials.domeFresco);
  intactMesh.name = 'dome_fresco_intact';
  domeIntactRing.add(intactMesh);

  const leftBreachMesh = new Mesh(track(mergeNormalized(leftBreachPanels)), materials.domeFresco);
  leftBreachMesh.name = 'dome_fresco_left_breach';
  domeLeftBreach.add(leftBreachMesh);

  const rearBreachMesh = new Mesh(track(mergeNormalized(rearBreachPanels)), materials.domeFresco);
  rearBreachMesh.name = 'dome_fresco_rear_breach';
  domeRearBreach.add(rearBreachMesh);

  const rightBreachMesh = new Mesh(track(mergeNormalized(rightBreachPanels)), materials.domeFresco);
  rightBreachMesh.name = 'dome_fresco_right_breach';
  domeRightBreach.add(rightBreachMesh);

  // --- 3. Intact Roof Trusses (timber/build/repair) ---
  const trussParts: BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const tz = 4.2 + i * 3.1;
    if (Math.abs(tz - cz) > 2.2) {
      trussParts.push(createBoxGeometryAt(18.0, 0.36, 0.28, 0, 18.55, tz));
    }
    trussParts.push(createBoxGeometryAt(9.8, 0.32, 0.26, -4.4, 19.65, tz, 0, 0, 0.24));
    trussParts.push(createBoxGeometryAt(9.8, 0.32, 0.26, 4.4, 19.65, tz, 0, 0, -0.24));
  }
  trussParts.push(createBoxGeometryAt(0.36, 0.42, 18.2, 0, 20.85, 10.6));
  trussParts.push(createBoxGeometryAt(0.28, 0.30, 18.2, -5.8, 18.95, 10.6));
  trussParts.push(createBoxGeometryAt(0.28, 0.30, 18.2, 5.8, 18.95, 10.6));

  const roofTrusses = new Mesh(track(mergeNormalized(trussParts)), materials.roofTimber);
  roofTrusses.name = 'roof_timber_trusses';
  roofGroup.add(roofTrusses);

  // --- 3b. Dramatic Exposed Broken Blackened Rafters Framing Bare Sky Breach ---
  const brokenParts: BufferGeometry[] = [
    // Snapped cantilevered rafters sticking jaggedly into the open sky hole
    createShearedBeamGeometry(5.6, 0.32, 0.34, -6.4, 17.6, 5.6, 0.04, 0.08, 0.28),
    createShearedBeamGeometry(4.8, 0.30, 0.32, -6.8, 17.2, 9.8, -0.05, -0.10, -0.22),
    createShearedBeamGeometry(6.1, 0.32, 0.34, -6.1, 17.8, 14.0, 0.06, 0.04, -0.34),
    createShearedBeamGeometry(5.2, 0.30, 0.32, 6.4, 17.7, 6.4, -0.04, -0.06, -0.26),
    createShearedBeamGeometry(4.4, 0.32, 0.32, 6.9, 17.3, 12.2, 0.06, 0.08, 0.24),
    createShearedBeamGeometry(5.4, 0.28, 0.30, 0.4, 17.4, 17.1, 0.32, Math.PI * 0.48, 0.14),
    // Broken charred purlins spanning edges only (center sky completely open!)
    createShearedBeamGeometry(12.2, 0.28, 0.32, -7.2, 16.9, 10.8, 0, Math.PI * 0.5, 0.06),
    createShearedBeamGeometry(10.6, 0.28, 0.32, 7.2, 17.0, 10.2, 0, Math.PI * 0.5, -0.08),
  ];
  const brokenRafters = new Mesh(track(mergeNormalized(brokenParts)), materials.charredRuinMat);
  brokenRafters.name = 'roof_broken_rafters';
  brokenRafters.visible = false;
  roofGroup.add(brokenRafters);

  // --- 4. Decorated Central Rosette Hub at exact SITE.rosette = [0, 18.25, 10.3] ---
  const rosParts: BufferGeometry[] = [];
  const seg = quality === 'high' ? 30 : 16;
  const rOuter = new TorusGeometry(2.30, 0.18, 7, seg);
  rOuter.rotateX(Math.PI * 0.5);
  rosParts.push(rOuter);
  const rMid = new TorusGeometry(1.52, 0.12, 6, seg);
  rMid.rotateX(Math.PI * 0.5);
  rMid.translate(0, 0.04, 0);
  rosParts.push(rMid);
  const rInner = new TorusGeometry(0.68, 0.09, 6, seg);
  rInner.rotateX(Math.PI * 0.5);
  rInner.translate(0, 0.06, 0);
  rosParts.push(rInner);
  const spokeCount = quality === 'high' ? 16 : 10;
  for (let i = 0; i < spokeCount; i++) {
    const a = (i / spokeCount) * Math.PI * 2;
    rosParts.push(createBoxGeometryAt(0.08, 0.12, 2.25, Math.sin(a) * 1.12, 0.04, Math.cos(a) * 1.12, 0, a, 0));
  }
  const boss = new CylinderGeometry(0.42, 0.52, 0.24, quality === 'high' ? 16 : 10);
  boss.translate(0, -0.02, 0);
  rosParts.push(boss);

  const rosetteHub = new Mesh(track(mergeNormalized(rosParts)), materials.giltBrass);
  rosetteHub.name = 'rosette_hub';
  rosetteHub.position.set(cx, cy, cz);
  roofGroup.add(rosetteHub);

  // --- 5. Dense Sparkling Brass & Crystal Chandelier (9.45 -> -0.86) ---
  const lampGroup = new Group();
  lampGroup.name = 'lamp_assembly';

  const chand = createChandelierGeometries(quality);
  track(chand.frameGeo);
  track(chand.prismGeo);
  track(chand.globeGeo);
  track(chand.chainsGeo);

  const lampBody = new Group();
  lampBody.name = 'lamp_body';
  lampBody.position.set(SITE.lamp[0], SITE.lampBottom, SITE.lamp[2]);

  const frameMesh = new Mesh(chand.frameGeo, materials.giltBrass);
  frameMesh.name = 'lamp_brass_frame';
  frameMesh.castShadow = true;
  lampBody.add(frameMesh);

  const prismInst = new InstancedMesh(chand.prismGeo, materials.crystal, chand.prismMatrices.length);
  prismInst.name = 'lamp_crystal_prisms';
  for (let i = 0; i < chand.prismMatrices.length; i++) prismInst.setMatrixAt(i, chand.prismMatrices[i]);
  prismInst.instanceMatrix.needsUpdate = true;
  lampBody.add(prismInst);

  const globeInst = new InstancedMesh(chand.globeGeo, materials.gasGlobe, chand.globeMatrices.length);
  globeInst.name = 'lamp_gas_globes';
  for (let i = 0; i < chand.globeMatrices.length; i++) globeInst.setMatrixAt(i, chand.globeMatrices[i]);
  globeInst.instanceMatrix.needsUpdate = true;
  lampBody.add(globeInst);

  lampGroup.add(lampBody);

  const lampChains = new Mesh(chand.chainsGeo, materials.ironDevice);
  lampChains.name = 'lamp_chains';
  lampChains.position.set(SITE.lamp[0], SITE.rosette[1], SITE.lamp[2]);
  lampChains.scale.y = SITE.rosette[1] - (SITE.lampBottom + chand.crownLocalY);
  lampGroup.add(lampChains);

  const scatterCount = quality === 'high' ? 110 : 48;
  const lampScatteredCrystals = new InstancedMesh(chand.prismGeo, materials.crystal, scatterCount);
  lampScatteredCrystals.name = 'lamp_scattered_crystals';
  lampScatteredCrystals.visible = false;
  const rng = createRng(18731028);
  const q = new Quaternion();
  const euler = new Euler();
  const s = new Vector3();
  const tmpM = new Matrix4();
  for (let i = 0; i < scatterCount; i++) {
    const angle = rng() * Math.PI * 2;
    const rad = 0.50 + Math.pow(rng(), 0.72) * 2.55;
    euler.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    q.setFromEuler(euler);
    const sc = 0.45 + rng() * 0.90;
    s.set(sc, sc * 1.15, sc);
    tmpM.compose(
      new Vector3(SITE.lamp[0] + Math.cos(angle) * rad, SITE.floor + 0.03, SITE.lamp[2] + Math.sin(angle) * rad),
      q,
      s,
    );
    lampScatteredCrystals.setMatrixAt(i, tmpM);
  }
  lampScatteredCrystals.instanceMatrix.needsUpdate = true;
  lampGroup.add(lampScatteredCrystals);

  return {
    roofGroup,
    domeIntactRing,
    domeLeftBreach,
    domeRearBreach,
    domeRightBreach,
    roofTrusses,
    brokenRafters,
    rosetteHub,
    lampGroup,
    lampBody,
    lampChains,
    lampScatteredCrystals,
    crownLocalY: chand.crownLocalY,
    geometries,
  };
}
