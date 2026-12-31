/** Detailed 1873 Parisian service courtyard wall mounted flush onto real `adjoining_houses`
 *  east face (`x = -28.187`, `z ∈ [-50.95, -13.85]`, `y ∈ [0, 8.462]`) and south return (`z = -13.850`).
 *  Zero historical text/plaques, zero new people, zero THREE.Light, real chamfered masonry hierarchy. */
import { Group, Mesh, type BufferGeometry } from 'three';
import type { Quality } from '../contracts';
import {
  applyMetricBoxUVs,
  createRng,
  makeBox,
  makeCyl,
  makeSphere,
  makeStrut,
  makeTube,
  mergeColored,
} from '../brigade/geom';
import {
  makeArchVoussoirs,
  makeBeveledStone,
  makeBeveledStoneZ,
  makeFlatArchLintel,
  makeWheelGuard,
} from './geometry';
import { LANTERN_POS, type LanewayMaterials } from './materials';

export const WALL_X = -28.187;
export const CORNER_Z = -13.850;
export const DOOR_Z = -18.30;
export const WALL_TOP_Y = 8.43;
export const LANE_END_Z = -48.0;

const BASIS =
  'Artistic reconstruction of an 1873 Parisian service lane facade mounted on the existing west courtyard wall (no documented auditorium exit or signage)';

const STONE_MAIN = 0xc5b8a4;
const STONE_LIGHT = 0xd6cab6;
const STONE_WARM = 0xb9aa92;
const STONE_SOOT = 0x8d8274;
const GRANITE_BASE = 0x7a756f;
const GRANITE_DARK = 0x625d57;
const GRANITE_WET = 0x56524d;
const TIMBER_OAK = 0x564231;
const TIMBER_DARK = 0x3b2d22;
const TIMBER_WEATHER = 0x64503e;
const IRON_BLACK = 0x262a2e;
const IRON_EDGE = 0x3b4046;

export interface FacadeBuild {
  groups: Group[];
  haloMesh: Mesh;
  geometries: BufferGeometry[];
}

export function buildLanewayFacade(mats: LanewayMaterials, quality: Quality): FacadeBuild {
  const high = quality === 'high';
  const rng = createRng(18731277);
  const stoneParts: BufferGeometry[] = [];
  const graniteParts: BufferGeometry[] = [];
  const timberParts: BufferGeometry[] = [];
  const glassParts: BufferGeometry[] = [];
  const ironParts: BufferGeometry[] = [];
  const geometries: BufferGeometry[] = [];

  const track = (g: BufferGeometry) => {
    geometries.push(g);
    return g;
  };

  // --- 1. GRANITE PLINTH, THRESHOLD, WHEEL-GUARDS & SPLASH-BLOCK ---
  // Continuous beveled granite base plinth running along east wall (`z = -13.85 .. -48.0`), embedded 30 mm into wall
  const segLen = 2.8;
  for (let z = CORNER_Z - segLen * 0.5; z > LANE_END_Z; z -= segLen) {
    // Skip doorway opening gap at z = -18.30
    if (Math.abs(z - DOOR_Z) < 1.35) continue;
    const shade = rng() > 0.45 ? GRANITE_BASE : GRANITE_DARK;
    graniteParts.push(makeBeveledStone(0.145, 0.72, segLen - 0.02, 0.016, WALL_X + 0.042, 0.36, z, shade));
    // Projecting beveled water-table cap molding atop plinth
    graniteParts.push(makeBeveledStone(0.185, 0.11, segLen - 0.01, 0.014, WALL_X + 0.062, 0.765, z, GRANITE_WET));
  }
  // Plinth wrapping onto south-facing return (`z = -13.850`, `x ∈ [-29.373, -28.187]`)
  graniteParts.push(makeBeveledStoneZ(1.24, 0.72, 0.15, 0.016, -28.78, 0.36, CORNER_Z + 0.045, GRANITE_BASE));
  graniteParts.push(makeBeveledStoneZ(1.28, 0.11, 0.19, 0.014, -28.77, 0.765, CORNER_Z + 0.065, GRANITE_WET));

  // Worn granite threshold sill at service door (`y ∈ [0, 0.16]`, flush on y=0)
  graniteParts.push(makeBeveledStone(0.36, 0.16, 2.52, 0.020, WALL_X + 0.15, 0.08, DOOR_Z, GRANITE_DARK));
  graniteParts.push(makeBeveledStone(0.24, 0.09, 2.34, 0.015, WALL_X + 0.31, 0.045, DOOR_Z, GRANITE_WET));

  // Carved stone wheel-guards (`chasse-roues`) protecting both doorway jambs
  graniteParts.push(makeWheelGuard(WALL_X, DOOR_Z + 1.24, 0.64, 0.25, GRANITE_BASE));
  graniteParts.push(makeWheelGuard(WALL_X, DOOR_Z - 1.24, 0.64, 0.25, GRANITE_DARK));

  // Granite splash-block seated flush on y=0 under rainwater downspout (`z = -14.85`)
  graniteParts.push(makeBeveledStone(0.42, 0.09, 0.48, 0.018, WALL_X + 0.19, 0.045, -14.85, GRANITE_WET));

  // --- 2. CORNER QUOINS, PILASTERS, BELT COURSE, CORNICE & RELIEF ASHLAR ---
  // Alternating corner quoins (`chaînage d'angle`) wrapping both faces of `(-28.187, -13.850)`
  const quoinCount = high ? 14 : 9;
  const quoinH = (WALL_TOP_Y - 0.84) / quoinCount;
  for (let i = 0; i < quoinCount; i++) {
    const longEast = i % 2 === 0;
    const cy = 0.84 + (i + 0.5) * quoinH;
    const col = i > quoinCount - 3 ? STONE_SOOT : (i % 3 === 0 ? STONE_LIGHT : STONE_MAIN);
    const lenEast = longEast ? 0.68 : 0.40;
    const lenSouth = longEast ? 0.42 : 0.72;
    stoneParts.push(makeBeveledStone(0.115, quoinH - 0.022, lenEast, 0.016, WALL_X + 0.028, cy, CORNER_Z - lenEast * 0.5 + 0.02, col));
    stoneParts.push(makeBeveledStoneZ(lenSouth, quoinH - 0.022, 0.115, 0.016, WALL_X - lenSouth * 0.5 + 0.08, cy, CORNER_Z + 0.028, col));
  }

  // Subtle horizontal belt string-course (`bandeau`) at y = 4.46
  for (let z = CORNER_Z - 2.0; z > LANE_END_Z; z -= 4.0) {
    stoneParts.push(makeBeveledStone(0.18, 0.24, 3.96, 0.020, WALL_X + 0.06, 4.46, z, STONE_LIGHT));
  }
  stoneParts.push(makeBeveledStoneZ(1.26, 0.24, 0.18, 0.020, -28.78, 4.46, CORNER_Z + 0.06, STONE_LIGHT));

  // Projecting modillion cornice under existing slate coping (`y = 8.18..8.43`)
  stoneParts.push(makeBeveledStone(0.28, 0.24, 34.4, 0.022, WALL_X + 0.11, 8.30, -31.0, STONE_SOOT));
  const corbelCount = high ? 28 : 16;
  for (let i = 0; i < corbelCount; i++) {
    const cz = CORNER_Z - 0.6 - i * 1.18;
    stoneParts.push(makeBeveledStone(0.22, 0.16, 0.14, 0.012, WALL_X + 0.08, 8.08, cz, STONE_WARM));
  }

  // Asymmetrical pilaster bays dividing the alley rhythm (avoids monotonous flat wall)
  for (const pz of [-21.15, -29.85, -38.80]) {
    const pCourses = high ? 10 : 6;
    const ch = (8.10 - 0.82) / pCourses;
    for (let i = 0; i < pCourses; i++) {
      const cy = 0.82 + (i + 0.5) * ch;
      stoneParts.push(
        makeBeveledStone(0.145, ch - 0.02, 0.56 + (i % 2 === 0 ? 0.04 : 0), 0.015, WALL_X + 0.042, cy, pz, i % 3 === 0 ? STONE_WARM : STONE_MAIN),
      );
    }
    stoneParts.push(makeBeveledStone(0.20, 0.24, 0.68, 0.018, WALL_X + 0.07, 8.00, pz, STONE_LIGHT));
  }

  // Selective weathered protruding ashlar courses for organic hand-laid depth (no uniform grid!)
  const bandCount = high ? 46 : 24;
  for (let i = 0; i < bandCount; i++) {
    const cz = -15.2 - rng() * 29.0;
    const cy = 1.05 + rng() * 6.8;
    if (Math.abs(cz - DOOR_Z) < 1.55 && cy < 4.3) continue; // keep door frame clean
    if (Math.abs(cz - DOOR_Z) < 1.15 && cy > 4.9 && cy < 7.1) continue; // keep upper window clean
    if (Math.abs(cz - -25.4) < 1.45 && cy < 3.4) continue; // keep relieving arch clean
    const bw = 0.55 + rng() * 0.72;
    const bh = 0.30 + rng() * 0.22;
    const bd = 0.068 + rng() * 0.032; // embedded 30 mm -> projects +38..+70 mm
    const col = rng() > 0.62 ? STONE_WARM : (rng() > 0.4 ? STONE_MAIN : STONE_SOOT);
    stoneParts.push(makeBeveledStone(bd, bh, bw, 0.014, WALL_X + bd * 0.5 - 0.03, cy, cz, col));
  }

  // --- 3. PRIMARY SERVICE COURTYARD ENTRY (`z = -18.30`) ---
  // Deep molded stone jambs flanking doorway (`width 2.02 clear, height 3.55 to lintel`)
  for (const s of [-1, 1]) {
    const jz = DOOR_Z + s * 1.14;
    for (let k = 0; k < 6; k++) {
      const cy = 0.16 + (k + 0.5) * 0.58;
      stoneParts.push(
        makeBeveledStone(0.24, 0.56, k % 2 === 0 ? 0.30 : 0.24, 0.018, WALL_X + 0.09, cy, jz, k % 2 === 0 ? STONE_LIGHT : STONE_MAIN),
      );
    }
  }
  // Tapered beveled flat-arch voussoir lintel & raised keystone
  stoneParts.push(makeFlatArchLintel(WALL_X, 3.62, DOOR_Z, 2.58, 0.44, 0.21, 9, STONE_LIGHT, STONE_WARM, 0.03));
  // Subtle dark recessed backing frame seated flush behind doors
  graniteParts.push(makeBox(0.06, 3.48, 2.04, WALL_X + 0.005, 1.89, DOOR_Z, GRANITE_DARK));

  // Upper arched service window surround (`z = -18.30, y = 5.15..6.85`)
  stoneParts.push(makeBeveledStone(0.22, 0.14, 1.56, 0.016, WALL_X + 0.08, 5.12, DOOR_Z, STONE_LIGHT));
  for (const s of [-1, 1]) {
    stoneParts.push(makeBeveledStone(0.18, 1.12, 0.18, 0.015, WALL_X + 0.06, 5.74, DOOR_Z + s * 0.68, STONE_MAIN));
  }
  stoneParts.push(makeArchVoussoirs(WALL_X, 6.26, DOOR_Z, 0.60, 0.84, 0.18, 7, STONE_MAIN, STONE_LIGHT, 0.03));

  // Blind masonry relieving arches (`z = -25.40` & `z = -34.20`) for classic Parisian service-wall depth
  for (const az of [-25.40, -34.20]) {
    stoneParts.push(makeArchVoussoirs(WALL_X, 2.35, az, 0.92, 1.24, 0.15, high ? 9 : 7, STONE_WARM, STONE_LIGHT, 0.03));
    for (const s of [-1, 1]) {
      stoneParts.push(makeBeveledStone(0.12, 1.58, 0.24, 0.014, WALL_X + 0.03, 1.56, az + s * 1.08, STONE_SOOT));
    }
  }
  // Cellar vent (`soupirail`) framed in granite below relieving arch at `z = -25.40`
  graniteParts.push(makeBeveledStone(0.19, 0.11, 1.06, 0.014, WALL_X + 0.065, 0.16, -25.40, GRANITE_WET));
  graniteParts.push(makeBeveledStone(0.19, 0.11, 1.06, 0.014, WALL_X + 0.065, 0.82, -25.40, GRANITE_BASE));
  for (const s of [-1, 1]) {
    graniteParts.push(makeBeveledStone(0.19, 0.56, 0.12, 0.012, WALL_X + 0.065, 0.49, -25.40 + s * 0.47, GRANITE_DARK));
  }
  ironParts.push(makeBox(0.04, 0.56, 0.84, WALL_X + 0.03, 0.49, -25.40, IRON_BLACK));
  for (let b = -3; b <= 3; b++) {
    ironParts.push(makeCyl(0.011, 0.011, 0.58, 6, WALL_X + 0.09, 0.49, -25.40 + b * 0.115, IRON_EDGE));
  }
  ironParts.push(makeBox(0.025, 0.025, 0.88, WALL_X + 0.09, 0.49, -25.40, IRON_BLACK));

  // --- 4. PERIOD TIMBER JOINERY & WORK TRACES (`laneway_joinery`) ---
  // Double recessed timber service doors (`y ∈ [0.16, 3.00]`, clear width `2.00 m`)
  for (const s of [-1, 1]) {
    const cz = DOOR_Z + s * 0.50;
    timberParts.push(makeBox(0.09, 2.84, 0.985, WALL_X + 0.065, 1.58, cz, TIMBER_OAK));
    // Outer stiles & cross rails giving crisp shadow relief
    timberParts.push(makeBox(0.055, 2.84, 0.14, WALL_X + 0.105, 1.58, cz - 0.42, TIMBER_DARK));
    timberParts.push(makeBox(0.055, 2.84, 0.14, WALL_X + 0.105, 1.58, cz + 0.42, TIMBER_DARK));
    for (const ry of [0.34, 1.18, 2.02, 2.86]) {
      timberParts.push(makeBox(0.055, 0.15, 0.98, WALL_X + 0.105, ry, cz, TIMBER_DARK));
    }
    // Recessed beveled plank faces
    for (let p = 0; p < 4; p++) {
      const pz = cz - 0.27 + p * 0.18;
      timberParts.push(makeBox(0.028, 2.52, 0.165, WALL_X + 0.098, 1.58, pz, p % 2 === 0 ? TIMBER_WEATHER : TIMBER_OAK));
    }
  }
  // Meeting astragal bar & timber transom sill
  timberParts.push(makeBox(0.065, 2.84, 0.075, WALL_X + 0.125, 1.58, DOOR_Z, TIMBER_DARK));
  timberParts.push(makeBox(0.14, 0.11, 2.02, WALL_X + 0.095, 3.03, DOOR_Z, TIMBER_DARK));

  // Transom dark dusty glass & iron fanlight muntins (`y ∈ [3.08, 3.60]`)
  glassParts.push(makeBox(0.04, 0.54, 1.98, WALL_X + 0.055, 3.35, DOOR_Z, 0x222e38));
  for (let m = -3; m <= 3; m++) {
    ironParts.push(makeBox(0.045, 0.56, 0.032, WALL_X + 0.088, 3.35, DOOR_Z + m * 0.28, IRON_BLACK));
  }
  ironParts.push(makeBox(0.045, 0.034, 2.02, WALL_X + 0.088, 3.35, DOOR_Z, IRON_BLACK));

  // Upper louvered wooden shutters (`z = -18.30, y = 5.20..6.26`)
  for (const s of [-1, 1]) {
    const sz = DOOR_Z + s * 0.30;
    const tilt = s === 1 ? 0.08 : -0.02;
    timberParts.push(makeBox(0.07, 1.12, 0.56, WALL_X + 0.075, 5.75, sz, TIMBER_OAK, 0, tilt, 0));
    timberParts.push(makeBox(0.045, 0.08, 0.56, WALL_X + 0.10, 5.30, sz, TIMBER_DARK, 0, tilt, 0));
    timberParts.push(makeBox(0.045, 0.08, 0.56, WALL_X + 0.10, 6.20, sz, TIMBER_DARK, 0, tilt, 0));
  }
  glassParts.push(makeBox(0.04, 1.12, 1.14, WALL_X + 0.035, 5.75, DOOR_Z, 0x1e2832));

  // Work traces near threshold: stave-built oak service barrel (`z = -15.65`, flush on y=0) + leaning dunnage planks
  const bx = WALL_X + 0.36;
  const bz = -15.68;
  timberParts.push(makeCyl(0.24, 0.26, 0.38, high ? 14 : 10, bx, 0.19, bz, TIMBER_OAK));
  timberParts.push(makeCyl(0.26, 0.24, 0.38, high ? 14 : 10, bx, 0.57, bz, TIMBER_WEATHER));
  timberParts.push(makeCyl(0.225, 0.225, 0.03, high ? 14 : 10, bx, 0.745, bz, TIMBER_DARK));
  for (const hy of [0.10, 0.31, 0.45, 0.67]) {
    ironParts.push(makeCyl(hy === 0.31 || hy === 0.45 ? 0.265 : 0.248, hy === 0.31 || hy === 0.45 ? 0.265 : 0.248, 0.032, high ? 14 : 10, bx, hy, bz, IRON_BLACK, 0, 0, 0, true));
  }
  // Two low weathered oak dunnage planks leaning against plinth (`z = -16.22`), seated flush on y = 0.000
  timberParts.push(makeBox(0.045, 0.92, 0.19, WALL_X + 0.20, 0.456, -16.26, TIMBER_WEATHER, 0, 0.05, 0.24));
  timberParts.push(makeBox(0.045, 0.78, 0.16, WALL_X + 0.23, 0.382, -16.08, TIMBER_OAK, 0, -0.06, 0.29));

  // --- 5. FORGED IRONWORK, DOWNSPOUT & WALL GAS LANTERN (`laneway_ironwork`, `laneway_lantern`) ---
  // Four long tapered wrought-iron strap hinges (`pentures`) + pintles + drop-ring handle + kick plates
  for (const s of [-1, 1]) {
    for (const hy of [0.80, 2.38]) {
      ironParts.push(makeBox(0.022, 0.068, 0.74, WALL_X + 0.140, hy, DOOR_Z + s * 0.60, IRON_BLACK));
      ironParts.push(makeCyl(0.022, 0.022, 0.09, 6, WALL_X + 0.148, hy, DOOR_Z + s * 0.98, IRON_EDGE));
    }
    // Lower iron kick plate guarding wood near wet cobbles
    ironParts.push(makeBox(0.018, 0.24, 0.92, WALL_X + 0.136, 0.30, DOOR_Z + s * 0.50, IRON_BLACK));
  }
  // Iron escutcheon plate & hanging drop-ring door pull
  ironParts.push(makeBox(0.024, 0.22, 0.08, WALL_X + 0.148, 1.24, DOOR_Z + 0.14, IRON_EDGE));
  ironParts.push(makeCyl(0.055, 0.055, 0.018, 10, WALL_X + 0.165, 1.18, DOOR_Z + 0.14, IRON_EDGE, 0, 0, Math.PI * 0.5, true));

  // Cast-iron rainwater downspout (`z = -14.85`) with hopper, bolted pipe collars & discharge boot (`dauphin`)
  const dz = -14.85;
  ironParts.push(makeCyl(0.052, 0.052, 7.98, 10, WALL_X + 0.11, 4.30, dz, IRON_BLACK));
  ironParts.push(makeCyl(0.14, 0.055, 0.28, 8, WALL_X + 0.11, 8.15, dz, IRON_EDGE)); // flared hopper
  for (const cy of [1.15, 2.75, 4.35, 5.95, 7.45]) {
    ironParts.push(makeCyl(0.068, 0.068, 0.055, 10, WALL_X + 0.11, cy, dz, IRON_EDGE));
    ironParts.push(makeBox(0.12, 0.04, 0.06, WALL_X + 0.03, cy, dz, IRON_BLACK));
  }
  // Curved discharge boot spilling onto granite splash-block at y = 0.09
  ironParts.push(makeStrut(WALL_X + 0.11, 0.33, dz, WALL_X + 0.23, 0.14, dz, 0.095, 0.095, IRON_BLACK));

  // Forged S-scroll gas-lantern bracket mounted at `z = -16.65` carrying lantern at exact LANTERN_POS
  const [lx, ly, lz] = LANTERN_POS;
  ironParts.push(makeBox(0.045, 0.68, 0.11, WALL_X + 0.015, 3.04, lz, IRON_BLACK));
  ironParts.push(makeStrut(WALL_X + 0.02, 2.86, lz, lx - 0.08, 3.00, lz, 0.034, 0.034, IRON_EDGE));
  ironParts.push(
    makeTube(
      [
        [WALL_X + 0.02, 2.74, lz],
        [WALL_X + 0.22, 2.94, lz],
        [WALL_X + 0.38, 2.86, lz],
        [lx - 0.02, 3.02, lz],
      ],
      10,
      0.018,
      5,
      IRON_EDGE,
    ),
  );
  // Hexagonal gas-lantern bottom collar, 6 corner ribs, pyramidal hood & finial
  ironParts.push(makeCyl(0.12, 0.055, 0.11, 6, lx, ly - 0.19, lz, IRON_BLACK));
  ironParts.push(makeCyl(0.06, 0.21, 0.15, 6, lx, ly + 0.23, lz, IRON_BLACK));
  ironParts.push(makeCyl(0.042, 0.048, 0.12, 6, lx, ly + 0.34, lz, IRON_EDGE));
  ironParts.push(makeSphere(0.034, 8, 6, lx, ly + 0.42, lz, IRON_EDGE));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ironParts.push(
      makeStrut(
        lx + Math.cos(a) * 0.115, ly - 0.14, lz + Math.sin(a) * 0.115,
        lx + Math.cos(a) * 0.185, ly + 0.16, lz + Math.sin(a) * 0.185,
        0.018, 0.018, IRON_BLACK,
      ),
    );
  }
  // Vertical gas supply riser pipe down into plinth
  ironParts.push(makeCyl(0.016, 0.016, 2.74, 6, WALL_X + 0.045, 1.37, lz - 0.055, IRON_BLACK));

  // Lantern warm glass core & additive halo shell
  const lanternGlassGeo = track(
    mergeColored([makeCyl(0.158, 0.098, 0.28, 6, lx, ly + 0.01, lz, 0xfff2d2)]),
  );
  const lanternHaloGeo = track(
    mergeColored([makeSphere(0.88, 12, 8, lx, ly + 0.02, lz, 0xffb250)]),
  );

  // Build final merged meshes per named semantic group
  const masonryGroup = new Group();
  masonryGroup.name = 'laneway_masonry';
  const ashlarMesh = new Mesh(track(applyMetricBoxUVs(mergeColored(stoneParts), 1.8)), mats.stoneMat);
  ashlarMesh.name = 'laneway_ashlar_stone';
  ashlarMesh.castShadow = true;
  ashlarMesh.receiveShadow = true;
  const graniteMesh = new Mesh(track(applyMetricBoxUVs(mergeColored(graniteParts), 1.4)), mats.graniteMat);
  graniteMesh.name = 'laneway_granite_base';
  graniteMesh.castShadow = true;
  graniteMesh.receiveShadow = true;
  masonryGroup.add(ashlarMesh, graniteMesh);

  const joineryGroup = new Group();
  joineryGroup.name = 'laneway_joinery';
  const timberMesh = new Mesh(track(applyMetricBoxUVs(mergeColored(timberParts), 1.3)), mats.timberMat);
  timberMesh.name = 'laneway_timber_doors';
  timberMesh.castShadow = true;
  timberMesh.receiveShadow = true;
  const glassMesh = new Mesh(track(mergeColored(glassParts)), mats.glassMat);
  glassMesh.name = 'laneway_transom_glass';
  joineryGroup.add(timberMesh, glassMesh);

  const ironGroup = new Group();
  ironGroup.name = 'laneway_ironwork';
  const ironMesh = new Mesh(track(mergeColored(ironParts)), mats.ironMat);
  ironMesh.name = 'laneway_forged_iron';
  ironMesh.castShadow = true;
  ironGroup.add(ironMesh);

  const lanternGroup = new Group();
  lanternGroup.name = 'laneway_lantern';
  const lGlassMesh = new Mesh(lanternGlassGeo, mats.lanternGlassMat);
  lGlassMesh.name = 'laneway_lantern_glass';
  const haloMesh = new Mesh(lanternHaloGeo, mats.lanternHaloMat);
  haloMesh.name = 'laneway_lantern_halo';
  lanternGroup.add(lGlassMesh, haloMesh);

  const groups = [masonryGroup, joineryGroup, ironGroup, lanternGroup];
  for (const grp of groups) {
    grp.traverse((o) => {
      o.userData.evidence = 'invented';
      o.userData.basis = BASIS;
    });
  }

  return { groups, haloMesh, geometries };
}
