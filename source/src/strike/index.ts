/**
 * THE THIRD KNOCK · P18 Physical Strike Response (`src/strike/index.ts`).
 *
 * Distinct real-time Three.js physical reactions at the three family baton
 * contacts on SITE.notch = [7.22, 4.05, 5.3]:
 *   - Hit 0 (1821 timber): fresh golden wood curls, irregular chips & fine dust.
 *   - Hit 1 (1873 opera):  restrained dull dust & sparse worn gilt micro-flakes.
 *   - Hit 2 (ruin):        matte broken black char plates, crumbling crumbs & light grey ash.
 *
 * Direct random-access precomputed deterministic tracks (no integration on seek,
 * zero allocations in `apply()`, zero DOM/window/random/texture-file dependencies).
 * Invented artistic-engineering theatre mechanic, not real fire-science measurements.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Material,
  Matrix4,
  MeshStandardMaterial,
  Object3D,
  Points,
  Quaternion,
  Vector3,
  type ShaderMaterial,
} from 'three';
import type { Quality } from '../contracts/index';
import {
  createCharCrumbGeometry,
  createCharPlateGeometry,
  createGiltFlakeGeometry,
  createMoteGeometry,
  createMoteMaterial,
  createWoodChipGeometry,
  createWoodCurlGeometry,
} from './geometries';
import {
  MOTE_STRIDE,
  RIGID_STRIDE,
  buildAllTracks,
  type HitTrack,
  type MoteTrack,
  type RigidTrack,
} from './physics';
import { STRIKE_DURATION } from './rail';

export { STRIKE_DURATION };
export type StrikeHit = 0 | 1 | 2;

export interface StrikeSystem {
  readonly root: Group;
  apply(hit: StrikeHit, elapsed: number): void;
  dispose(): void;
}

export interface StrikeHitMetrics {
  readonly hit: StrikeHit;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly trackBytes: number;
  readonly rigidCount: number;
  readonly moteCount: number;
}

export interface StrikeMetrics {
  readonly quality: Quality;
  readonly trackBytes: number;
  readonly maxDrawCalls: number;
  readonly maxTriangles: number;
  readonly hits: readonly [StrikeHitMetrics, StrikeHitMetrics, StrikeHitMetrics];
}

const BASIS_TEXT =
  'Deterministic analytical physics response (120 Hz rigid / 90 Hz mote tracks, 360 Hz substeps) ' +
  'against src/finish/chisel.ts rail, hero_box_remnant parapet, and src/director/actors.ts baton trajectory.';

function tagEvidence(obj: Object3D, detail: string): void {
  obj.userData.evidence = 'invented';
  obj.userData.basis = detail;
}

function triCountOf(geo: BufferGeometry): number {
  const idx = geo.getIndex();
  if (idx) return Math.floor(idx.count / 3);
  const pos = geo.getAttribute('position');
  return pos ? Math.floor(pos.count / 3) : 0;
}

const metricsMap = new WeakMap<StrikeSystem, StrikeMetrics>();

/** Read-only internal/test telemetry for a created strike system instance. */
export function getStrikeMetrics(system: StrikeSystem): StrikeMetrics | undefined {
  return metricsMap.get(system);
}

interface RigidBinding {
  readonly mesh: InstancedMesh;
  readonly track: RigidTrack;
}

interface MoteBinding {
  readonly points: Points;
  readonly track: MoteTrack;
  readonly posAttr: BufferAttribute;
  readonly alphaAttr: BufferAttribute;
}

interface HitBinding {
  readonly group: Group;
  readonly rigids: readonly RigidBinding[];
  readonly motes: MoteBinding | null;
}

export function createStrike(
  quality: Quality,
  providedTracks?: readonly [HitTrack, HitTrack, HitTrack],
): StrikeSystem {
  const root = new Group();
  root.name = 'strike_response';
  root.visible = false;
  tagEvidence(root, BASIS_TEXT);

  const tracks: readonly [HitTrack, HitTrack, HitTrack] = providedTracks ?? buildAllTracks(quality);

  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const instancedMeshes: InstancedMesh[] = [];
  const colorScratch = new Color();

  const registerGeo = (g: BufferGeometry) => {
    geometries.push(g);
    return g;
  };
  const registerMat = <T extends Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  function makeInstanced(name: string, geo: BufferGeometry, mat: Material, track: RigidTrack, detail: string): RigidBinding {
    const mesh = new InstancedMesh(geo, mat, track.count);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    tagEvidence(mesh, detail);
    for (let i = 0; i < track.count; i++) {
      colorScratch.setRGB(track.baseColor[i * 3]!, track.baseColor[i * 3 + 1]!, track.baseColor[i * 3 + 2]!);
      mesh.setColorAt(i, colorScratch);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    instancedMeshes.push(mesh);
    return { mesh, track };
  }

  function makeMotes(name: string, mat: ShaderMaterial, track: MoteTrack, detail: string): MoteBinding {
    const geo = registerGeo(createMoteGeometry(track.count, track.sizes, track.colors, track.seeds));
    const points = new Points(geo, mat);
    points.name = name;
    points.frustumCulled = false;
    points.renderOrder = 4;
    tagEvidence(points, detail);
    const posAttr = geo.getAttribute('position') as BufferAttribute;
    const alphaAttr = geo.getAttribute('aAlpha') as BufferAttribute;
    return { points, track, posAttr, alphaAttr };
  }

  // Materials (no file textures, no lights, matte char, warm wood catching workshop rim light)
  const curlMat = registerMat(
    new MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.44,
      metalness: 0.04,
      side: DoubleSide,
    }),
  );
  const chipMat = registerMat(
    new MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.56,
      metalness: 0.02,
      flatShading: true,
    }),
  );
  const giltMat = registerMat(
    new MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.34,
      metalness: 0.72,
      side: DoubleSide,
    }),
  );
  const charPlateMat = registerMat(
    new MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.93,
      metalness: 0.0,
      flatShading: true,
      side: DoubleSide,
    }),
  );
  const charCrumbMat = registerMat(
    new MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
      flatShading: true,
    }),
  );
  const moteMat = registerMat(createMoteMaterial());

  // --- Hit 0: 1821 fresh wood curls + splinter chips + (high) fine pale wood dust ---
  const hit0Group = new Group();
  hit0Group.name = 'strike_hit_0';
  hit0Group.visible = false;
  tagEvidence(hit0Group, '1821 timber baton contact: fresh wood curls, splinter chips, and fine sawdust.');
  const curlGeo = registerGeo(createWoodCurlGeometry(quality));
  const chipGeo = registerGeo(createWoodChipGeometry(quality));
  const hit0Rigids = [
    makeInstanced('strike_wood_curls', curlGeo, curlMat, tracks[0].groups[0]!, '1821 curled wood shavings.'),
    makeInstanced('strike_wood_chips', chipGeo, chipMat, tracks[0].groups[1]!, '1821 irregular wood chips.'),
  ];
  for (const r of hit0Rigids) hit0Group.add(r.mesh);
  const hit0Motes = tracks[0].motes
    ? makeMotes('strike_wood_dust', moteMat, tracks[0].motes, '1821 fine pale wood dust.')
    : null;
  if (hit0Motes) hit0Group.add(hit0Motes.points);
  root.add(hit0Group);

  // --- Hit 1: 1873 restrained dull dust + sparse worn gilt specks ---
  const hit1Group = new Group();
  hit1Group.name = 'strike_hit_1';
  hit1Group.visible = false;
  tagEvidence(hit1Group, '1873 opera baton contact: restrained dull dust and worn gilt micro-flakes.');
  const giltGeo = registerGeo(createGiltFlakeGeometry());
  const hit1Rigids = [
    makeInstanced('strike_gilt_flakes', giltGeo, giltMat, tracks[1].groups[0]!, '1873 tarnished worn gilt specks.'),
  ];
  hit1Group.add(hit1Rigids[0]!.mesh);
  const hit1Motes = makeMotes('strike_opera_dust', moteMat, tracks[1].motes!, '1873 restrained dull dust.');
  hit1Group.add(hit1Motes.points);
  root.add(hit1Group);

  // --- Hit 2: ruin matte broken char plates + crumbs + light grey ash ---
  const hit2Group = new Group();
  hit2Group.name = 'strike_hit_2';
  hit2Group.visible = false;
  tagEvidence(hit2Group, 'Post-fire ruin baton contact: matte char plates, crumbling crumbs, and grey ash.');
  const charPlateGeo = registerGeo(createCharPlateGeometry(quality));
  const charCrumbGeo = registerGeo(createCharCrumbGeometry(quality));
  const hit2Rigids = [
    makeInstanced('strike_char_plates', charPlateGeo, charPlateMat, tracks[2].groups[0]!, 'Broken matte black char wafers.'),
    makeInstanced('strike_char_crumbs', charCrumbGeo, charCrumbMat, tracks[2].groups[1]!, 'Faster-falling charcoal crumbs.'),
  ];
  for (const r of hit2Rigids) hit2Group.add(r.mesh);
  const hit2Motes = makeMotes('strike_ruin_ash', moteMat, tracks[2].motes!, 'Dispersed light grey ash.');
  hit2Group.add(hit2Motes.points);
  root.add(hit2Group);

  const bindings: readonly [HitBinding, HitBinding, HitBinding] = [
    { group: hit0Group, rigids: hit0Rigids, motes: hit0Motes },
    { group: hit1Group, rigids: hit1Rigids, motes: hit1Motes },
    { group: hit2Group, rigids: hit2Rigids, motes: hit2Motes },
  ];

  // Pre-allocated scratch math objects (ZERO allocations inside `apply()`)
  const posScratch = new Vector3();
  const quatScratch = new Quaternion();
  const scaleScratch = new Vector3();
  const matScratch = new Matrix4();

  // Compute exact metrics
  const hitMetrics = bindings.map((b, i): StrikeHitMetrics => {
    let triangles = 0;
    let rigidCount = 0;
    let drawCalls = b.motes ? 1 : 0;
    for (const r of b.rigids) {
      drawCalls += 1;
      rigidCount += r.track.count;
      triangles += triCountOf(r.mesh.geometry) * r.track.count;
    }
    return Object.freeze({
      hit: i as StrikeHit,
      drawCalls,
      triangles,
      trackBytes: tracks[i]!.byteLength,
      rigidCount,
      moteCount: b.motes ? b.motes.track.count : 0,
    });
  }) as [StrikeHitMetrics, StrikeHitMetrics, StrikeHitMetrics];

  const metrics: StrikeMetrics = Object.freeze({
    quality,
    trackBytes: hitMetrics[0].trackBytes + hitMetrics[1].trackBytes + hitMetrics[2].trackBytes,
    maxDrawCalls: Math.max(hitMetrics[0].drawCalls, hitMetrics[1].drawCalls, hitMetrics[2].drawCalls),
    maxTriangles: Math.max(hitMetrics[0].triangles, hitMetrics[1].triangles, hitMetrics[2].triangles),
    hits: Object.freeze(hitMetrics) as unknown as readonly [StrikeHitMetrics, StrikeHitMetrics, StrikeHitMetrics],
  });

  let disposed = false;

  function hideAll(): void {
    root.visible = false;
    hit0Group.visible = false;
    hit1Group.visible = false;
    hit2Group.visible = false;
  }

  function applyRigid(binding: RigidBinding, elapsed: number): void {
    const { mesh, track } = binding;
    const data = track.data;
    const bs = track.baseScale;
    const frames = track.frames;
    const f = elapsed * track.fps;
    const i0 = Math.min(frames - 1, Math.floor(f));
    const i1 = Math.min(frames - 1, i0 + 1);
    const u = f - i0;
    const invU = 1 - u;
    const matArr = mesh.instanceMatrix.array as Float32Array;
    const count = track.count;

    for (let i = 0; i < count; i++) {
      const base = i * frames * RIGID_STRIDE;
      const o0 = base + i0 * RIGID_STRIDE;
      const o1 = base + i1 * RIGID_STRIDE;

      posScratch.set(
        data[o0]! * invU + data[o1]! * u,
        data[o0 + 1]! * invU + data[o1 + 1]! * u,
        data[o0 + 2]! * invU + data[o1 + 2]! * u,
      );

      let q0x = data[o0 + 3]!;
      let q0y = data[o0 + 4]!;
      let q0z = data[o0 + 5]!;
      let q0w = data[o0 + 6]!;
      let q1x = data[o1 + 3]!;
      let q1y = data[o1 + 4]!;
      let q1z = data[o1 + 5]!;
      let q1w = data[o1 + 6]!;
      // Shortest-arc hemisphere flip
      if (q0x * q1x + q0y * q1y + q0z * q1z + q0w * q1w < 0) {
        q1x = -q1x;
        q1y = -q1y;
        q1z = -q1z;
        q1w = -q1w;
      }
      const qx = q0x * invU + q1x * u;
      const qy = q0y * invU + q1y * u;
      const qz = q0z * invU + q1z * u;
      const qw = q0w * invU + q1w * u;
      const qInv = 1 / (Math.hypot(qx, qy, qz, qw) || 1);
      quatScratch.set(qx * qInv, qy * qInv, qz * qInv, qw * qInv);

      const sf = data[o0 + 7]! * invU + data[o1 + 7]! * u;
      const sOff = i * 3;
      scaleScratch.set(bs[sOff]! * sf, bs[sOff + 1]! * sf, bs[sOff + 2]! * sf);

      matScratch.compose(posScratch, quatScratch, scaleScratch);
      matScratch.toArray(matArr, i * 16);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  function applyMotes(binding: MoteBinding, elapsed: number): void {
    const { track, posAttr, alphaAttr } = binding;
    const data = track.data;
    const frames = track.frames;
    const f = elapsed * track.fps;
    const i0 = Math.min(frames - 1, Math.floor(f));
    const i1 = Math.min(frames - 1, i0 + 1);
    const u = f - i0;
    const invU = 1 - u;
    const posArr = posAttr.array as Float32Array;
    const alpArr = alphaAttr.array as Float32Array;
    const count = track.count;

    for (let i = 0; i < count; i++) {
      const base = i * frames * MOTE_STRIDE;
      const o0 = base + i0 * MOTE_STRIDE;
      const o1 = base + i1 * MOTE_STRIDE;
      const pOff = i * 3;
      posArr[pOff] = data[o0]! * invU + data[o1]! * u;
      posArr[pOff + 1] = data[o0 + 1]! * invU + data[o1 + 1]! * u;
      posArr[pOff + 2] = data[o0 + 2]! * invU + data[o1 + 2]! * u;
      alpArr[i] = data[o0 + 3]! * invU + data[o1 + 3]! * u;
    }
    posAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
  }

  const system: StrikeSystem = {
    root,
    apply(hit: StrikeHit, elapsed: number): void {
      if (disposed) {
        hideAll();
        return;
      }
      if (
        (hit !== 0 && hit !== 1 && hit !== 2) ||
        typeof elapsed !== 'number' ||
        !Number.isFinite(elapsed) ||
        elapsed < 0 ||
        elapsed > STRIKE_DURATION
      ) {
        hideAll();
        return;
      }

      // Unconditionally restore visibility even after external `root.visible = false`
      root.visible = true;
      hit0Group.visible = hit === 0;
      hit1Group.visible = hit === 1;
      hit2Group.visible = hit === 2;

      const binding = bindings[hit];
      for (let k = 0; k < binding.rigids.length; k++) {
        applyRigid(binding.rigids[k]!, elapsed);
      }
      if (binding.motes) {
        applyMotes(binding.motes, elapsed);
      }
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      hideAll();
      for (const im of instancedMeshes) im.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };

  metricsMap.set(system, metrics);
  return system;
}
