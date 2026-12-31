/** Site 3: Masonry firewall over the proscenium arch (z=-0.92, y=16.30..22.65).
 *  Precedent: Albert Cavos, 1847 (masonry firewall above the proscenium arch).
 *  Bedded on the proscenium stone back (z=-0.625), clear of curtain/drape (z=-0.35),
 *  protection_device (z=+0.08), first stage rafter (z=-1.5), and chandelier (z=+10.3). */
import { Group, Mesh, type BufferGeometry } from 'three';
import {
  applyMetricBoxUVs,
  clamp01,
  makeBox,
  makeCyl,
  makeStrut,
  mergeColored,
  tagEvidence,
} from './geom';
import type { ProtectionMaterials } from './materials';
import type { Quality } from '../contracts';

export const ATTIC_Z = -0.92;
const BASIS = 'Albert Cavos 1847 proscenium attic masonry firewall description; reconstructed partition';

export interface AtticBuild {
  group: Group;
  openGroup: Group;
  wallGroup: Group;
  survivingWall: Mesh;
  breachCrown: Mesh;
  geometries: BufferGeometry[];
  apply(hasPartition: boolean, fallRoof: number, isRuin: boolean): void;
}

const STONE_WARM = 0xb8a58c;
const STONE_BAND = 0xd2c3aa;
const STONE_COPING = 0xa8967f;
const STONE_DARK = 0x8d7d69;
const OAK_BEAM = 0x6f4d30;
const OAK_BRACE = 0x8a613c;
const IRON_DARK = 0x353b42;

/** Pitched roof height ceiling matching SectionHouse slope (22.43 at x=0 -> 18.66 at |x|=9.82). */
function roofProfileY(x: number): number {
  const ax = Math.min(9.6, Math.abs(x));
  return 22.48 - (ax / 9.82) * 3.2;
}

export function buildAttic(mats: ProtectionMaterials, quality: Quality): AtticBuild {
  const high = quality === 'high';
  const group = new Group();
  group.name = 'protection_attic';

  const openGroup = new Group();
  openGroup.name = 'attic_open_group';
  const wallGroup = new Group();
  wallGroup.name = 'attic_wall_group';
  group.add(openGroup, wallGroup);

  const geometries: BufferGeometry[] = [];
  const track = (g: BufferGeometry) => {
    geometries.push(g);
    return g;
  };

  // --- 1. Shared Stone Bearing Sill sitting cleanly across proscenium arch top ---
  const sillParts: BufferGeometry[] = [
    makeBox(19.2, 0.34, 0.44, 0, 16.44, ATTIC_Z, STONE_BAND),
    makeBox(19.6, 0.14, 0.50, 0, 16.64, ATTIC_Z, STONE_COPING),
    // The portal head ends at z=-.625, y=16.55. Close the 75 mm recess
    // behind the lower course and turn the bedding over the top of the head.
    // Both ends stop inside the loft rails. The two stage faces stay put.
    makeBox(16.28, .270, .082, 0, 16.425, -.664, STONE_BAND),
    makeBox(16.32, .027, .085, 0, 16.5615, -.6495, STONE_COPING),
  ];
  const sillMesh = new Mesh(track(applyMetricBoxUVs(mergeColored(sillParts), 2.4)), mats.masonry);
  sillMesh.name = 'attic_sill_masonry';
  sillMesh.castShadow = true;
  sillMesh.receiveShadow = true;
  group.add(sillMesh);

  // --- 2. Open Attic State (visible when attic !== 'partition'): wide central smoke passage ---
  const openWood: BufferGeometry[] = [];
  const openIron: BufferGeometry[] = [];

  // Flank timber king-post piers & braces leaving x ∈ [-6.2, +6.2], y ∈ [16.7, 20.6] completely OPEN
  for (const sx of [-1, 1]) {
    openWood.push(makeBox(0.28, 3.35, 0.28, sx * 6.55, 18.38, ATTIC_Z, OAK_BEAM));
    openWood.push(makeBox(0.26, 2.75, 0.26, sx * 8.95, 18.08, ATTIC_Z, OAK_BEAM));
    // Inclined rafters framing outer slope
    openWood.push(makeStrut(sx * 9.3, 19.35, ATTIC_Z, sx * 0.2, 22.12, ATTIC_Z, 0.28, 0.24, OAK_BEAM));
    // High collar beam knee braces staying well above smoke throat
    openWood.push(makeStrut(sx * 6.55, 18.6, ATTIC_Z, sx * 4.5, 20.78, ATTIC_Z, 0.20, 0.18, OAK_BRACE));
    openWood.push(makeStrut(sx * 8.95, 18.2, ATTIC_Z, sx * 6.55, 19.85, ATTIC_Z, 0.18, 0.18, OAK_BRACE));
    // Side inspection catwalk plank ledge (clear of first stage rafter at z=-1.5)
    openWood.push(makeBox(2.45, 0.10, 0.56, sx * 7.80, 16.74, ATTIC_Z - 0.10, OAK_BRACE));
    // Forged iron stirrup straps at pier joints
    openIron.push(makeBox(0.32, 0.08, 0.32, sx * 6.55, 16.82, ATTIC_Z, IRON_DARK));
    openIron.push(makeBox(0.32, 0.08, 0.32, sx * 6.55, 19.95, ATTIC_Z, IRON_DARK));
  }
  // High horizontal tie/collar beam & central king-post stub right beneath roof ridge
  openWood.push(makeBox(9.2, 0.26, 0.24, 0, 20.78, ATTIC_Z, OAK_BEAM));
  openWood.push(makeBox(0.24, 1.32, 0.22, 0, 21.48, ATTIC_Z, OAK_BRACE));
  openIron.push(makeBox(0.30, 0.34, 0.28, 0, 20.82, ATTIC_Z, IRON_DARK));

  if (high) {
    const openTrussMesh = new Mesh(track(mergeColored(openWood)), mats.oak);
    openTrussMesh.name = 'attic_open_trusses';
    const openIronMesh = new Mesh(track(mergeColored(openIron)), mats.iron);
    openIronMesh.name = 'attic_open_iron';
    openGroup.add(openTrussMesh, openIronMesh);
  } else {
    const mergedOpen = new Mesh(track(mergeColored([...openWood, ...openIron])), mats.oak);
    mergedOpen.name = 'attic_open_trusses';
    openGroup.add(mergedOpen);
  }

  // --- 3. Masonry Firewall State (visible when attic === 'partition') ---
  const wallSurviving: BufferGeometry[] = [];
  const wallCrown: BufferGeometry[] = [];
  const wallIron: BufferGeometry[] = [];
  const wallT = 0.36;

  // 3a. Surviving lower masonry base & stepped side piers (stays standing charred in ruin!)
  // Base continuous running-bond coursed masonry across full 18.8 m span (solidly overlaps shoulders)
  wallSurviving.push(makeBox(18.8, 2.52, wallT, 0, 17.94, ATTIC_Z, STONE_WARM));
  // Jagged stepped surviving upper shoulder courses above central lower wall (continuous, zero slits)
  wallSurviving.push(makeBox(4.0, 0.78, wallT, -6.2, 19.44, ATTIC_Z, STONE_DARK));
  wallSurviving.push(makeBox(3.4, 0.56, wallT, -3.1, 19.32, ATTIC_Z, STONE_WARM));
  wallSurviving.push(makeBox(3.2, 0.48, wallT, 3.3, 19.28, ATTIC_Z, STONE_DARK));
  wallSurviving.push(makeBox(3.9, 0.82, wallT, 6.4, 19.46, ATTIC_Z, STONE_WARM));
  wallSurviving.push(makeBox(3.4, 0.36, wallT, 0.1, 19.24, ATTIC_Z, STONE_WARM));
  // Outer surviving buttress piers reaching higher against masonry side walls
  for (const sx of [-1, 1]) {
    wallSurviving.push(makeBox(1.55, 3.25, wallT + 0.14, sx * 8.65, 18.33, ATTIC_Z, STONE_DARK));
    // Intermediate projecting pilasters visible on both -Z (stage) and +Z (hall) sides
    wallSurviving.push(makeBox(0.76, 2.75, wallT + 0.20, sx * 4.45, 18.08, ATTIC_Z, STONE_BAND));
  }
  // One recessed mortar bed and contiguous wedge-shaped voussoirs.
  // All visible stone joints now run towards the spring line, in either
  // direction of view. There are no isolated boxes sticking out of the bond.
  const dressed: BufferGeometry[] = [];
  function stone(g: BufferGeometry) {
    // A single interior patch of one block in the 4-by-10 masonry map.
    // Keep the same draw call as the brick wall without horizontal mortar
    // lines cutting straight through each dressed wedge.
    const uv = g.getAttribute('uv');
    for (let i=0; i<uv.count; ++i) uv.setXY(i, .018 + uv.getX(i)*.22, .014 + uv.getY(i)*.081);
    dressed.push(g);
  }
  const span=3.19, rise=1.531, spring=16.71, joints=high ? 25 : 17;
  function wedge(i: number, grout: boolean) {
    const key = !grout && i === (joints-1)/2;
    const gauge = key ? .344 : .283;
    const relief = grout ? .019 : key ? .055 : .036 + .002*(i%3);
    const tint = grout ? 0x776451 : key ? 0xf2e4c7 : [0xccb9a0,0xd7c8af,0xd2bfa3,0xcbb89d][i%4];
    const g = makeBox(1, 1, wallT+2*relief, 0, 0, ATTIC_Z, tint);
    const p = g.getAttribute('position');
    for(let v=0;v<p.count;v++){
      const right = p.getX(v)>0, inner=p.getY(v)>0;
      // Moving along the arch is locally +X. Inward is locally +Y.
      const edge=i+Number(right);
      const cut=grout||edge===0||edge===joints ? 0 : (right ? -.003 : .003);
      const a = Math.PI*edge/joints + cut;
      const thickness=inner ? gauge : 0;
      const y = spring+(rise-thickness)*Math.sin(a)+(key&&!inner ? .033 : 0);
      p.setXY(v,(span-thickness)*Math.cos(a),y);
    }
    g.computeVertexNormals();
    stone(g);
  }
  for(let i=0;i<joints;i++){wedge(i,true);wedge(i,false)}
  // A horizontal course of dressed blocks above the arch carries the ties.
  const blocks=17, stride=18.95/blocks;
  stone(makeBox(18.95,.18,.486,0,18.42,ATTIC_Z,0x796651));
  for(let i=0;i<blocks;i++){
    stone(makeBox(stride-.012,.18,.52,(i-8)*stride,18.42,ATTIC_Z,i%2 ? 0xccb69a : STONE_BAND));
  }

  // 3b. Upper gable breach crown (seals cleanly to pitched roof slope; collapses in ruin / heavy fall.roof)
  const sliceCount = high ? 13 : 9;
  const xMin = -9.4;
  const xMax = 9.4;
  const sliceW = (xMax - xMin) / sliceCount;
  for (let i = 0; i < sliceCount; i++) {
    const cx = xMin + (i + 0.5) * sliceW;
    const yBot = 19.02;
    const yTop = roofProfileY(cx) + 0.14;
    const h = Math.max(0.25, yTop - yBot);
    const col = i % 2 === 0 ? STONE_WARM : STONE_DARK;
    wallCrown.push(makeBox(sliceW + 0.02, h, wallT - 0.02, cx, yBot + h * 0.5, ATTIC_Z, col));
    // Raked coping stone cap sealing roof ridge junction
    wallCrown.push(makeBox(sliceW + 0.06, 0.18, wallT + 0.14, cx, yTop + 0.07, ATTIC_Z, STONE_COPING));
  }
  // Stepped ridge masonry crest rising above the roof slope
  wallCrown.push(makeBox(2.2, 0.38, wallT + 0.12, 0, 22.62, ATTIC_Z, STONE_BAND));

  // 3c. Forged iron fire-inspection hatch (closed, zero text) & wall tie-anchor S-plates
  for (const sideZ of [-1, 1]) {
    const fz = ATTIC_Z + sideZ * (wallT * 0.5 + 0.04);
    // Closed riveted iron inspection door on left pier (x = -5.65, y = 17.55)
    wallIron.push(makeBox(0.92, 1.38, 0.05, -5.65, 17.46, fz, IRON_DARK));
    wallIron.push(makeBox(1.04, 1.50, 0.02, -5.65, 17.46, fz - sideZ * 0.02, 0x262b30));
    wallIron.push(makeBox(0.88, 0.07, 0.07, -5.65, 17.85, fz + sideZ * 0.02, 0x4b5259));
    wallIron.push(makeBox(0.88, 0.07, 0.07, -5.65, 17.08, fz + sideZ * 0.02, 0x4b5259));
    wallIron.push(makeBox(0.08, 0.16, 0.08, -5.32, 17.46, fz + sideZ * 0.03, 0x4b5259));
    // Each plate is bedded against the face, with a forged central
    // washer and a square nut. The centre of the arch stays clear.
    const face = ATTIC_Z + sideZ*.26;
    for (const tx of [-7.6, -2.4, 0, 2.4, 7.6]) {
      wallIron.push(makeBox(.123,.128,.018,tx,18.42,face+sideZ*.009,IRON_DARK));
      wallIron.push(makeCyl(.039,.041,.012,high?12:8,tx,18.42,face+sideZ*.024,0x584639,sideZ*Math.PI/2));
      wallIron.push(makeBox(.044,.044,.025,tx,18.42,face+sideZ*.0425,0x201c19,0,0,Math.PI/4));
    }
  }

  const bonds = applyMetricBoxUVs(mergeColored(wallSurviving), 2.2);
  const survivingWall = new Mesh(track(mergeColored([bonds,...dressed])), mats.masonry);
  survivingWall.name = 'attic_wall_surviving';
  survivingWall.castShadow = true;
  survivingWall.receiveShadow = true;

  const breachCrown = new Mesh(track(applyMetricBoxUVs(mergeColored(wallCrown), 2.2)), mats.masonry);
  breachCrown.name = 'attic_wall_breach_crown';
  breachCrown.castShadow = true;

  const wallIronMesh = new Mesh(track(mergeColored(wallIron)), mats.iron);
  wallIronMesh.name = 'attic_wall_iron';
  wallGroup.add(survivingWall, breachCrown, wallIronMesh);

  tagEvidence(group, BASIS);

  const apply = (hasPartition: boolean, fallRoof: number, isRuin: boolean): void => {
    openGroup.visible = !hasPartition;
    wallGroup.visible = hasPartition;

    const f = isRuin ? 1 : clamp01(fallRoof);
    // In fire/ruin: the lower masonry partition remains substantially standing (charred),
    // while the upper gable breach crown fractures and collapses past fall.roof > 0.55.
    if (f <= 0.001) {
      breachCrown.visible = hasPartition;
      breachCrown.position.set(0, 0, 0);
      breachCrown.rotation.set(0, 0, 0);
      openGroup.rotation.set(0, 0, 0);
      openGroup.position.set(0, 0, 0);
    } else if (f >= 0.55 || isRuin) {
      breachCrown.visible = false;
      openGroup.rotation.set(0.18 * f, 0, -0.09 * f);
      openGroup.position.set(0, -0.45 * f, 0);
    } else {
      const k = (f / 0.55) * (f / 0.55);
      breachCrown.visible = hasPartition;
      breachCrown.position.set(0, -0.55 * k, -0.14 * k);
      breachCrown.rotation.set(-0.08 * k, 0, 0.04 * k);
      openGroup.rotation.set(0.10 * k, 0, -0.05 * k);
      openGroup.position.set(0, -0.18 * k, 0);
    }
  };

  return { group, openGroup, wallGroup, survivingWall, breachCrown, geometries, apply };
}
