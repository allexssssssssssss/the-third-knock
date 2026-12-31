/** A15 — Standalone 1873 Rue Drouot Opera Library room (`src/libraryroom/index.ts`).
 *  Local Y-up meters, floor y=0, eye height y=1.59 m. Owns its own lights inside `root`.
 *  Zero external dependencies, zero timers/rAF, zero text/scores, zero accumulation in `apply`. */
import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  PointLight,
  Box3, BufferAttribute, BufferGeometry, Mesh, Sphere, Vector3,
} from 'three';
import type { Quality } from '../contracts';
import { clamp01 } from '../brigade/geom';
import {
  ADMIN_DOOR_H,
  ADMIN_DOOR_W,
  ADMIN_DOOR_X,
  CAMERA_RADIUS,
  CHAIR_X,
  CHAIR_Z,
  DESK_CX,
  DESK_CZ,
  DESK_D,
  DESK_H,
  DESK_W,
  EYE_Y,
  LAMP_BASE_Y,
  LAMP_X,
  LAMP_Z,
  ROOM_H,
  ROOM_HALF_D,
  ROOM_HALF_W,
  WIN_CX,
  WIN_SILL_Y,
  WIN_TOP_Y,
  WIN_W,
  canWalkLibrary,
  libraryViews,
  type LibraryView,
} from './layout';
import { createLibraryMaterials } from './materials';
import { reflectLamp } from './lampLight';
import { createLibraryExterior } from './room';
import { createCurlingSheetAndShadow } from './props';
import { libraryMeshes, prepareLibrary, validLibraryData, type LibraryData } from './prepare';
export type { LibraryData } from './prepare';

export interface LibraryRoom {
  root: Group;
  /** `dawn` in [0, 1] (0 = smoky night, 1 = pale morning); `seconds` = absolute time. */
  apply(dawn: number, seconds: number): void;
  dispose(): void;
}

const ROOT_BASIS =
  'Artistic interpretation of the surviving 1873 Opera administrative library wing on rue Drouot (exact floor, plan, furniture & view undocumented)';
const LIGHT_BASIS =
  'Estimate: balanced cold/ember window light vs warm emerald-shaded desk oil lamp (owned inside root)';

// Pre-allocated color endpoints for zero-allocation deterministic interpolation
const _hemiSkyNight = new Color(0x7d8cb8);
const _hemiSkyMorn = new Color(0xc7d9ed);
const _hemiGndNight = new Color(0x563f2e);
const _hemiGndMorn = new Color(0x746452);

const _winKeyNight = new Color(0xdf824b); // smoky distant fire-lit glow on horizon
const _winKeyMorn = new Color(0xdceaff); // cool crisp Parisian morning daylight
const _winFillNight = new Color(0x6478a6);
const _winFillMorn = new Color(0xc2d5ea);

const _lampNight = new Color(0xffb45c);
const _lampMorn = new Color(0xffcb80);
const _smokeNightA = new Color(0x9a6d56);
const _smokeMornA = new Color(0xc8ccd0);
const _smokeNightB = new Color(0x6e5954);
const _smokeMornB = new Color(0xb4bcc4);

export function createLibraryRoom(quality: Quality, prepared?: LibraryData): LibraryRoom {
  const root = new Group();
  root.name = 'library_room';
  root.userData.evidence = 'invented';
  root.userData.basis = ROOT_BASIS;

  const data = validLibraryData(quality, prepared) ? prepared : prepareLibrary(quality);
  const mats = createLibraryMaterials(quality, data.maps);
  mats.textureBytes += reflectLamp(mats.brassMat, mats.skyUniforms.uDawn);
  const arch = createLibraryExterior(mats);
  const sheet = createCurlingSheetAndShadow(mats);
  const geos: BufferGeometry[] = [...arch.extraGeos, sheet.sheetGeo, sheet.shGeo];

  libraryMeshes.forEach(([, material, name, tile], i) => {
    const { position, normal, uv, color, bounds } = data.meshes[i];
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(position, 3));
    g.setAttribute('normal', new BufferAttribute(normal, 3));
    g.setAttribute('uv', new BufferAttribute(uv, 2));
    g.setAttribute('color', new BufferAttribute(color, 3));
    if (tile) g.attributes.uv.needsUpdate = true;
    g.boundingBox = new Box3(new Vector3().fromArray(bounds), new Vector3().fromArray(bounds, 3));
    g.boundingSphere = new Sphere(g.boundingBox.getCenter(new Vector3()), bounds[6]);
    const mesh = new Mesh(g, mats[material]);
    mesh.name = name;
    mesh.userData.evidence = 'estimate';
    mesh.userData.basis = ROOT_BASIS;
    geos.push(g);
    root.add(mesh);
  });
  root.add(sheet.sheetMesh, sheet.shadowMesh, arch.skyMesh, arch.smokeMeshA, arch.smokeMeshB);

  // ── OWN SELF-CONTAINED LIGHTING (zero external lights required!) ──
  const hemi = new HemisphereLight(0x6d7aa8, 0x3a281d, 0.72);
  hemi.name = 'lib_hemi_light';
  hemi.userData.evidence = 'estimate';
  hemi.userData.basis = LIGHT_BASIS;

  const winKey = new DirectionalLight(0xdf824b, 0.85);
  winKey.name = 'lib_window_key';
  winKey.position.set(WIN_CX - 0.6, 3.2, -5.2);
  winKey.target.position.set(DESK_CX, 0.78, DESK_CZ + 0.6);
  winKey.userData.evidence = 'estimate';
  winKey.userData.basis = LIGHT_BASIS;
  winKey.target.userData.evidence = 'estimate';
  winKey.target.userData.basis = LIGHT_BASIS;

  const winFill = new PointLight(0x6478a6, 4.2, 10.5, 1.35);
  winFill.name = 'lib_window_fill';
  winFill.position.set(WIN_CX, 2.05, -2.05);
  winFill.userData.evidence = 'estimate';
  winFill.userData.basis = LIGHT_BASIS;

  const deskLamp = new PointLight(0xffb45c, 4.8, 7.2, 1.55);
  deskLamp.name = 'lib_desk_lamp_light';
  deskLamp.position.set(LAMP_X, LAMP_BASE_Y + 0.42, LAMP_Z);
  deskLamp.userData.evidence = 'estimate';
  deskLamp.userData.basis = LIGHT_BASIS;

  root.add(hemi, winKey, winKey.target, winFill, deskLamp);

  root.userData.textureBytes = mats.textureBytes;

  let disposed = false;

  const apply = (rawDawn: number, rawSeconds: number): void => {
    if (disposed) return;
    const d = clamp01(rawDawn);
    const t = Number.isFinite(rawSeconds) ? rawSeconds : 0;

    // Gentle deterministic oil-lamp breathing (no global clock / no accumulation)
    const breathe = 1.0 + 0.028 * Math.sin(t * 5.3) + 0.016 * Math.cos(t * 8.7);

    // 1. Lights smoothly shift from warm amber night + smoky ember window to balanced pale morning daylight
    hemi.color.copy(_hemiSkyNight).lerp(_hemiSkyMorn, d);
    hemi.groundColor.copy(_hemiGndNight).lerp(_hemiGndMorn, d);
    hemi.intensity = 0.88 + 0.36 * d;

    winKey.color.copy(_winKeyNight).lerp(_winKeyMorn, d);
    winKey.intensity = 0.62 + 1.05 * d;

    winFill.color.copy(_winFillNight).lerp(_winFillMorn, d);
    winFill.intensity = 3.6 + 1.6 * d;

    deskLamp.color.copy(_lampNight).lerp(_lampMorn, d);
    deskLamp.intensity = (5.4 - 3.0 * d) * breathe;

    mats.lampShadeMat.emissiveIntensity = (0.48 - 0.26 * d) * breathe;
    mats.flameMat.color.setHex(d > 0.6 ? 0xffe9b5 : 0xfff3c8);

    // 2. Exterior sky gradient & deterministic drifting smoke layers
    mats.skyUniforms.uDawn.value = d;
    mats.smokeMatA.color.copy(_smokeNightA).lerp(_smokeMornA, d);
    mats.smokeMatA.opacity = 0.52 - 0.24 * d;
    mats.smokeTexA.offset.x = ((t * 0.014) % 1 + 1) % 1;

    mats.smokeMatB.color.copy(_smokeNightB).lerp(_smokeMornB, d);
    mats.smokeMatB.opacity = 0.44 - 0.20 * d;
    mats.smokeTexB.offset.x = ((t * 0.008 + 0.37) % 1 + 1) % 1;

    // 3. Soft corner draft flutter on the blank cream desk sheet
    sheet.update(t);
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    root.visible = false;
    for (const g of geos) g.dispose();
    mats.dispose();
    root.clear();
    root.removeFromParent();
  };

  apply(0, 0);

  return { root, apply, dispose };
}

export {
  libraryViews,
  canWalkLibrary,
  ROOM_HALF_W,
  ROOM_HALF_D,
  ROOM_H,
  EYE_Y,
  CAMERA_RADIUS,
  WIN_CX,
  WIN_W,
  WIN_SILL_Y,
  WIN_TOP_Y,
  ADMIN_DOOR_X,
  ADMIN_DOOR_W,
  ADMIN_DOOR_H,
  DESK_CX,
  DESK_CZ,
  DESK_W,
  DESK_D,
  DESK_H,
  LAMP_X,
  LAMP_Z,
  LAMP_BASE_Y,
  CHAIR_X,
  CHAIR_Z,
  type LibraryView,
};
