/** A14 — Deterministic procedural textures & period lighting materials (`src/boxpassage/materials.ts`).
 *  Zero THREE.Light, zero DOM, zero external images. Texture memory <= 1.25 MiB (including mipmaps) on high.
 *  1821 (age=0) renders clean limewash plaster & warm early honey-amber flame light (no gas rigging implied).
 *  1873 (age=1) renders aged parchment, repaint patches, per-shade varied soot plumes & warmer gas-ivory light. */
import {
  AdditiveBlending,
  DataTexture,
  FrontSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  UnsignedByteType,
  Vector3,
  Vector4,
  type Material,
} from 'three';
import type { Quality } from '../contracts';
import { createRng } from '../brigade/geom';
import { castShadow, packWallContact } from './mascaron';
import {
  DOOR_TOP_Y,
  DOOR_WALL_OUTER_X,
  DOOR_Z_MAX,
  DOOR_Z_MIN,
  DOOR_WALL_INNER_X,
  EAST_WALL_INNER_X,
  FLOOR_Y,
  NORTH_WALL_INNER_Z,
  SCONCE_POSITIONS_Z,
  SOUTH_WALL_INNER_Z,
} from './collision';

const SOOT_CELLS = 12;

export interface PassageUniforms {
  /** (age, door, lamps, smoke) all clamped 0..1 */
  uCue: { value: Vector4 };
  /** (fallback soot, use local strip, reserved, reserved) */
  uSoot: { value: Vector4 };
  uSootStrip: { value: Float32Array };
  /** Sconce burner-pair world coordinates (east wall) */
  uSconces: { value: Vector3[] };
}

export interface PassageMaterials {
  uniforms: PassageUniforms;
  plasterMat: MeshStandardMaterial;
  woodMat: MeshStandardMaterial;
  floorMat: MeshStandardMaterial;
  runnerMat: MeshStandardMaterial;
  brassMat: MeshStandardMaterial;
  ironMat: MeshStandardMaterial;
  darkMat: MeshStandardMaterial;
  globeMat: MeshStandardMaterial;
  flameMat: MeshBasicMaterial;
  haloMat: MeshBasicMaterial;
  smokeMat: MeshBasicMaterial;
  textureBytes: number;
  all: Material[];
  dispose(): void;
}

const MAT_BASIS_ARCH =
  'Estimate: period Parisian wood/plaster corridor finish (no surviving box-passage paint chips or fixtures)';
const MAT_BASIS_LIGHT =
  'Estimate: analytic warm sconce wall pools, doorway spill, patina, per-shade soot plumes, translucent frosted tulip shades, flame cores & edge-zeroed halos (zero THREE.Light; no gas rigging implied for 1821)';

function hash2(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function tileableNoise(u: number, v: number, freq: number, seed: number, along = freq): number {
  const x = u * freq;
  const y = v * along;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix % freq) + freq) % freq;
  const x1 = (x0 + 1) % freq;
  const y0 = ((iy % along) + along) % along;
  const y1 = (y0 + 1) % along;
  const n00 = hash2(x0, y0, seed);
  const n10 = hash2(x1, y0, seed);
  const n01 = hash2(x0, y1, seed);
  const n11 = hash2(x1, y1, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function fbmTileable(u: number, v: number, baseFreq: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let f = baseFreq;
  let norm = 0;
  for (let o = 0; o < 4; o++) {
    sum += tileableNoise(u, v, f, seed + o * 31) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / norm;
}

function makeTexture(data: Uint8Array, size: number, srgb: boolean): DataTexture {
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  if (srgb) tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Generate tileable lime-plaster albedo & roughness maps. */
function genPlasterMaps(albedoSize: number, roughSize: number): { albedo: DataTexture; rough: DataTexture; bytes: number } {
  const aData = new Uint8Array(albedoSize * albedoSize * 4);
  for (let y = 0; y < albedoSize; y++) {
    const v = y / albedoSize;
    for (let x = 0; x < albedoSize; x++) {
      const u = x / albedoSize;
      const macro = fbmTileable(u, v, 4, 101);
      const grain = fbmTileable(u, v, 16, 202);
      const trowel = tileableNoise(u, v * 0.6 + 0.2, 8, 303);
      const shade = 0.87 + macro * 0.11 + (grain - 0.5) * 0.06 + (trowel - 0.5) * 0.03;
      const i = (y * albedoSize + x) * 4;
      aData[i] = Math.min(255, Math.max(0, Math.round(244 * shade)));
      aData[i + 1] = Math.min(255, Math.max(0, Math.round(236 * shade)));
      aData[i + 2] = Math.min(255, Math.max(0, Math.round(218 * shade)));
      aData[i + 3] = 255;
    }
  }
  const rData = new Uint8Array(roughSize * roughSize * 4);
  for (let y = 0; y < roughSize; y++) {
    const v = y / roughSize;
    for (let x = 0; x < roughSize; x++) {
      const u = x / roughSize;
      const n = fbmTileable(u, v, 8, 404);
      const g = Math.min(255, Math.max(0, Math.round((0.80 + n * 0.16) * 255)));
      const i = (y * roughSize + x) * 4;
      rData[i] = g;
      rData[i + 1] = g;
      rData[i + 2] = g;
      rData[i + 3] = 255;
    }
  }
  packWallContact(rData, roughSize);
  return {
    albedo: makeTexture(aData, albedoSize, true),
    rough: makeTexture(rData, roughSize, false),
    bytes: aData.byteLength + rData.byteLength,
  };
}

/** Tangential-cut walnut. Follow irregular growth contours across a shallow
 * crotch rather than printing stripes on the assembled leaf. All fields wrap,
 * including the pore direction and the long bend towards the heart. */
function genWoodMaps(albedoSize: number, roughSize: number): { albedo: DataTexture; rough: DataTexture; bytes: number } {
  const aData = new Uint8Array(albedoSize * albedoSize * 4);
  const byte = (value: number) => Math.min(255, Math.max(0, Math.round(value)));
  for (let y = 0; y < albedoSize; y++) {
    const v = y / albedoSize;
    const sweep = 0.035 * (tileableNoise(0, v, 1, 501, 3) - 0.5);
    for (let x = 0; x < albedoSize; x++) {
      const u = x / albedoSize;
      const bend = 0.157 * (tileableNoise(u, v, 3, 502, 2) - 0.5)
        + 0.024 * (tileableNoise(u, v, 7, 503, 4) - 0.5)
        + 0.006 * (tileableNoise(u, v, 21, 504, 7) - 0.5);
      const across = u + sweep + bend;
      const dx = u - 0.286, dy = v - 0.43;
      const falloff = Math.max(0, 1 - 15 * dx * dx - 5.8 * dy * dy);
      const fan = Math.sqrt(0.00028 + (dx + bend) * (dx + bend) + 0.11 * dy * dy);
      const course = across + falloff * falloff * (0.8 * fan - 0.096 + 0.21 * dy);
      const figure = tileableNoise(fan + 0.20 * dy + sweep * 0.33, v, 82, 509, 4);
      const heart = tileableNoise(course, v, 7, 505, 2);
      const ribbon = tileableNoise(course, v, 21, 506, 3);
      const grain = tileableNoise(course, v, 72, 507, 5);
      const dark = Math.max(0, 0.412 - grain);
      const vein = Math.max(0, 0.36 - tileableNoise(course, v, 62, 508, 4));
      const shade = 202 + 61 * (heart - 0.5) + 44 * (ribbon - 0.5) + 24 * (grain - 0.5)
        + 86 * falloff * (figure - 0.51) - 315 * dark * dark - 245 * vein * vein;
      const i = (y * albedoSize + x) * 4;
      aData[i] = byte(shade + 5 - vein * 40);
      aData[i + 1] = byte(shade - 2 + 22 * vein + (ribbon - 0.5) * 11);
      aData[i + 2] = byte(shade - 16 - 45 * vein + (heart - 0.5) * 16);
      aData[i + 3] = 255;
    }
  }
  // Pack the finer open pores into unused channels of the same roughness
  // map. A short, slightly staggered dash can catch light on just one lip.
  const rData = new Uint8Array(roughSize * roughSize * 4);
  for (let y = 0; y < roughSize; y++) {
    const v = y / roughSize;
    for (let x = 0; x < roughSize; x++) {
      const u = x / roughSize;
      const s = u + 0.017 * (tileableNoise(u, v, 6, 705, 5) - 0.5);
      const pore = tileableNoise(s, v, 94, 706, 35);
      const wear = tileableNoise(s, v, 41, 707, 6);
      const i = (y * roughSize + x) * 4;
      rData[i] = byte(64 + 210 * Math.max(0, 0.47 - pore) + 44 * (0.5 - wear));
      rData[i + 1] = byte(189 + 47 * (0.5 - wear) + 48 * (0.5 - pore));
      rData[i + 2] = byte(128 + 175 * (pore - 0.5) + 68 * (wear - 0.5));
      rData[i + 3] = 255;
    }
  }
  const rough = makeTexture(rData, roughSize, false);
  rough.repeat.set(2.71, 3.13);
  return {
    albedo: makeTexture(aData, albedoSize, true), rough,
    bytes: aData.byteLength + rData.byteLength,
  };
}

/** Generate waxed oak floorboards with crisp seams and plank tonal variation. */
function genFloorMaps(albedoSize: number, roughSize: number): { albedo: DataTexture; rough: DataTexture; bytes: number } {
  const rng = createRng(1821);
  const numPlanks = 8;
  const plankTone = new Float32Array(numPlanks);
  const plankJoint = new Float32Array(numPlanks);
  for (let p = 0; p < numPlanks; p++) {
    plankTone[p] = 0.84 + rng() * 0.28;
    plankJoint[p] = (p * 0.37 + rng() * 0.25) % 1.0;
  }

  const aData = new Uint8Array(albedoSize * albedoSize * 4);
  for (let y = 0; y < albedoSize; y++) {
    const v = y / albedoSize;
    for (let x = 0; x < albedoSize; x++) {
      const u = x / albedoSize;
      const pf = u * numPlanks;
      const pIdx = Math.floor(pf) % numPlanks;
      const pu = pf - Math.floor(pf);
      const seamSide = pu < 0.045 || pu > 0.955;
      const jointDist = Math.abs(((v - plankJoint[pIdx] + 1.5) % 1.0) - 0.5);
      const seamEnd = jointDist < 0.008;
      const warp = fbmTileable(u, v, 6, 808) * 0.06;
      const grain = 0.5 + 0.5 * Math.sin((pu * 6 + warp * 12) * Math.PI * 2);
      const fine = fbmTileable(u, v, 16, 909);
      let shade = plankTone[pIdx] * (0.86 + grain * 0.1 + (fine - 0.5) * 0.1);
      if (seamSide || seamEnd) shade *= 0.34;
      const i = (y * albedoSize + x) * 4;
      aData[i] = Math.min(255, Math.max(0, Math.round(234 * shade)));
      aData[i + 1] = Math.min(255, Math.max(0, Math.round(212 * shade)));
      aData[i + 2] = Math.min(255, Math.max(0, Math.round(182 * shade)));
      aData[i + 3] = 255;
    }
  }
  const rData = new Uint8Array(roughSize * roughSize * 4);
  for (let y = 0; y < roughSize; y++) {
    const v = y / roughSize;
    for (let x = 0; x < roughSize; x++) {
      const u = x / roughSize;
      const pf = u * numPlanks;
      const pu = pf - Math.floor(pf);
      const seam = pu < 0.045 || pu > 0.955;
      const n = fbmTileable(u, v, 8, 1010);
      const rv = seam ? 0.94 : 0.46 + n * 0.24;
      const g = Math.min(255, Math.max(0, Math.round(rv * 255)));
      const i = (y * roughSize + x) * 4;
      rData[i] = g;
      rData[i + 1] = g;
      rData[i + 2] = g;
      rData[i + 3] = 255;
    }
  }
  return {
    albedo: makeTexture(aData, albedoSize, true),
    rough: makeTexture(rData, roughSize, false),
    bytes: aData.byteLength + rData.byteLength,
  };
}

// These two materials are shared by the rotating door and the static
// passage. Object space keeps tool marks, wear and hardware contact on the
// leaf. Smoke and the five light directions continue to use world space.
const polish = `
if (vPassCut.x < 0.1) {
  // Seams between stiles and cross-rails. Fade a subpixel joint at distance.
  float across = abs(vPassCut.z + 0.4345);
  float pitch = max(fwidth(vPassCut.z), 0.0003);
  float joint = 1.0 - smoothstep(0.00045, 0.0018 + pitch * 0.35, abs(across - 0.3245));
  diffuseColor.rgb *= 1.0 - 0.58 * joint * min(1.0, 0.0025 / pitch);

  if (vPassCut.x > -0.021) {
    vec2 d = vPassCut.zy - vec2(-0.770,4.10);
    vec2 press = (d - vec2(0.057,0.010)) * vec2(8.7, 7.4);
    c68Rub = (1.0 - smoothstep(0.30, 1.14, dot(press,press))) * (0.36 + 0.50 * uCue.x);
    diffuseColor.rgb *= 1.0 + c68Rub * vec3(0.23,0.17,0.085);

    // Small contact shadows under the edge of the plate and grip. Their
    // penumbra opens towards the end of the cantilever.
    float lockWidth = mix(0.016, 0.027, 1.0 - smoothstep(0.0, 0.037, abs(d.y)));
    lockWidth += 0.018 * (1.0 - smoothstep(0.010, 0.031, abs(d.y - 0.126)));
    vec2 edge = max(vec2(abs(d.x) - lockWidth, abs(d.y - 0.043) - 0.139), vec2(0.0));
    float seating = 1.0 - smoothstep(0.0, 0.011, length(edge));
    vec2 lever = d - vec2(clamp(d.x,0.0,0.084), -0.015);
    float under = 1.0 - smoothstep(0.004, 0.030, length(lever));
    diffuseColor.rgb *= (1.0 - 0.46 * seating) * (1.0 - 0.37 * under);
  }
}`;

const poreShade = `
#ifdef USE_ROUGHNESSMAP
  diffuseColor.rgb *= 1.0 - (texelRoughness.r - 0.32) * 0.82;
  roughnessFactor = max(0.32, roughnessFactor - c68Rub * 0.18);
#endif`;

const poreNormals = `
#ifdef USE_ROUGHNESSMAP
  // Across-grain derivative in view space, including the mirrored veneer.
  vec3 acrossCut = cross(dFdy(-vViewPosition), normal) * dFdx(vRoughnessMapUv.x)
                 + cross(normal, dFdx(-vViewPosition)) * dFdy(vRoughnessMapUv.x);
  float ridge = (texelRoughness.b - 0.502) * 0.106 * (1.0 - c68Rub);
  normal = normalize(normal + acrossCut * inversesqrt(max(1e-18,dot(acrossCut,acrossCut))) * ridge);
#endif`;

const hardware = `
bool c68Lock = vPassCut.x > -0.0021 && vPassCut.x < 0.06 && vPassCut.z < -0.67
  && vPassCut.y > 3.99 && vPassCut.y < 4.30;
if (c68Lock) {
  float turned = smoothstep(0.005, 0.024, vPassCut.x);
  float brushing = a14Noise(vPassCut.yz * vec2(342.0,127.0));
  diffuseColor.rgb *= (0.88 + 0.17 * brushing) * mix(0.77,1.04,turned);
  // Two darkened screw slots, set into the standing escutcheon.
  vec2 a = vPassCut.yz - vec2(4.173,-0.770);
  vec2 b = vPassCut.yz - vec2(4.023,-0.770);
  float slot = min(max(abs(a.x + 0.40*a.y), length(a) - 0.0026),
                   max(abs(b.x - 0.66*b.y), length(b) - 0.0026));
  diffuseColor.rgb *= 0.30 + 0.70 * smoothstep(0.0004,0.00155,slot);
}`;

// A soft travelling reflection of the existing five sconces in the turning.
// No new lamp, no reflection in the unlit passage or on the other brass.
const glint = `
if (c68Lock) {
  vec3 sight = normalize(cameraPosition - vPassPos);
  vec3 reflection = reflect(-sight,N);
  float polish = smoothstep(0.004,0.012,vPassCut.x);
  float spec = 0.0;
  for (int i = 0; i < 5; i++) {
    vec3 toL = uSconces[i] - vPassPos;
    float angle = max(0.0,dot(reflection,normalize(toL)));
    spec += (0.82 * pow(angle, 92.0) + 0.24 * pow(angle, 15.0)) /
            (1.0 + 0.18 * dot(toL,toL));
  }
  analytic *= 0.35 + 0.22 * polish + 0.21 * N.y;
  vec3 tint = sqrt(max(diffuseColor.rgb,vec3(0.0))) * mix(sconceCol,vec3(1.0),0.36);
  totalEmissiveRadiance += tint * spec * (0.25 + 0.96 * polish) * lamps * (1.0 - a14Film);
}`;

/** Patch a MeshStandardMaterial with analytic wall sconces, close-range shade wall bloom,
 *  golden doorway spill, 1821->1873 aging/repaint/scuff/palm-rub patina, per-shade varied soot plumes,
 *  filmic highlight shoulder (prevents white blowout on chair rails/lintels), and upper smoke haze. */
function patchCorridorMaterial(
  mat: MeshStandardMaterial,
  uniforms: PassageUniforms,
  cacheKey: string,
  options: { isPlaster?: boolean; isWood?: boolean; isFloor?: boolean; isBrass?: boolean; isGlobe?: boolean; emitScale?: number },
): void {
  const leaf = options.isWood || options.isBrass;
  const cut = leaf ? 'varying vec3 vPassCut;' : '';
  mat.customProgramCacheKey = () => `a14_passage_${cacheKey}_strip${leaf ? '_c68' : ''}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCue = uniforms.uCue;
    shader.uniforms.uSoot = uniforms.uSoot;
    shader.uniforms.uSootStrip = uniforms.uSootStrip;
    shader.uniforms.uSconces = uniforms.uSconces;
    shader.uniforms.uIsPlaster = { value: options.isPlaster ? 1.0 : 0.0 };
    shader.uniforms.uIsWood = { value: options.isWood ? 1.0 : 0.0 };
    shader.uniforms.uIsFloor = { value: options.isFloor ? 1.0 : 0.0 };
    shader.uniforms.uIsBrass = { value: options.isBrass ? 1.0 : 0.0 };
    shader.uniforms.uEmitScale = { value: options.emitScale ?? 1.0 };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vPassPos;
varying vec3 vPassNrm;
${cut}`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vec4 a14Wp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  a14Wp = instanceMatrix * a14Wp;
#endif
a14Wp = modelMatrix * a14Wp;
vPassPos = a14Wp.xyz;
${leaf ? 'vPassCut = position;' : ''}
vPassNrm = normalize( mat3( modelMatrix ) * objectNormal );`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec4 uCue;
uniform vec4 uSoot;
uniform float uSootStrip[${SOOT_CELLS}];
uniform vec3 uSconces[5];
uniform float uIsPlaster;
uniform float uIsWood;
uniform float uIsFloor;
uniform float uIsBrass;
uniform float uEmitScale;
varying vec3 vPassPos;
varying vec3 vPassNrm;
${cut}

// Centre-based sampling as in passageReading. Hold the first and last half cell constant.
float a14SootAt(float z) {
  if (uSoot.y < 0.5) return uSoot.x;
  float cell = clamp((z - ${NORTH_WALL_INNER_Z.toFixed(2)}) * ${SOOT_CELLS.toFixed(1)} / ${(SOUTH_WALL_INNER_Z - NORTH_WALL_INNER_Z).toFixed(2)} - 0.5, 0.0, ${(SOOT_CELLS - 1).toFixed(1)});
  int i = int(cell);
  return mix(uSootStrip[i], uSootStrip[min(i + 1, ${SOOT_CELLS - 1})], fract(cell));
}
float a14Hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float a14Noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(a14Hash(i), a14Hash(i + vec2(1.0, 0.0)), f.x),
    mix(a14Hash(i + vec2(0.0, 1.0)), a14Hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}`,
      );

    // The frosted tulips keep their own lighting. Smoke collects near their open rims.
    if (options.isGlobe) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
if (uSoot.y > 0.5) {
  float deposit = a14SootAt(vPassPos.z);
  float fleck = a14Noise(vPassPos.xz * 26.0 + vPassPos.y * 5.0);
  float rim = smoothstep(4.94, 5.04, vPassPos.y + 0.024 * (fleck - 0.5));
  float glassFilm = deposit * (0.13 + 0.54 * rim) * (0.66 + 0.34 * fleck);
  diffuseColor.rgb *= 1.0 - glassFilm;
  totalEmissiveRadiance *= 1.0 - glassFilm;
  roughnessFactor = mix(roughnessFactor, 0.91, glassFilm);
}`,
      );
      return;
    }

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float a14Film = 0.0;
${options.isWood ? 'float c68Rub = 0.0;' + polish : options.isBrass ? hardware : ''}
{
  float age = uCue.x;
  float sootAmt = a14SootAt(vPassPos.z);
  float pN = a14Noise(vPassPos.zy * 1.9 + vPassPos.xy * 1.1);
  float fN = a14Noise(vPassPos.zy * 5.8 + 4.3);

  // Subtle yellowing & repaint patches on ivory lime plaster (clean 1821 -> aged 1873)
  if (uIsPlaster > 0.5) {
    vec3 agedTint = vec3(0.83, 0.76, 0.61);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * agedTint, age * 0.76);
    float patchMask = smoothstep(0.56, 0.73, a14Noise(vPassPos.zy * 0.85 + vec2(1.7, 3.1)));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.11, 1.08, 1.00), age * patchMask * 0.44);
    diffuseColor.rgb *= (1.0 - age * 0.09 * (1.0 - fN));
    ${options.isPlaster ? castShadow : ''}
  }

  // Slight varnish darkening & patina on wood dado and doors
  if (uIsWood > 0.5) {
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.76, 0.68, 0.58), age * 0.52);
  }

  // Brass tarnish from bright 1821 gilt to warm rubbed antique brass by 1873
  if (uIsBrass > 0.5) {
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.64, 0.49), age * 0.58);
  }

  // Baseboard grime & foot-scuffing rising from floor y=3.10 (zero at age=0, soot=0)
  float scuffH = 1.0 - smoothstep(${FLOOR_Y.toFixed(2)}, ${(FLOOR_Y + 0.34).toFixed(2)}, vPassPos.y);
  float scuff = scuffH * (0.35 + 0.65 * pN) * (age * 0.46 + sootAmt * 0.32);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.068, 0.052), clamp(scuff, 0.0, 0.68));

  // Floor wear lane down the center & near the hero threshold
  if (uIsFloor > 0.5) {
    float lane = exp(-pow((vPassPos.x - 10.65) / 0.58, 2.0));
    float threshWear = exp(-dot(vPassPos.xz - vec2(9.75, 5.25), vPassPos.xz - vec2(9.75, 5.25)) / 0.45);
    float wear = clamp((lane * 0.25 + threshWear * 0.48) * age, 0.0, 0.55);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.68, 0.60, 0.50), wear);
  }

  // Palm-rub darkening around hero door lever handle (9.455, 4.10, 4.915)
  float dPalm = ${leaf ? 'vPassCut.x < 0.1 ? length(vPassCut - vec3(0.0,4.10,-0.770)) : ' : ''}length(vPassPos - vec3(9.455, 4.10, 4.915));
  float palm = exp(-dPalm * dPalm / 0.055) * (0.0 + 0.90 * age);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.35, 0.28), clamp(palm * 0.68, 0.0, 0.62));

  // Varied twin soot plumes strictly following individual shades (ZERO soot at age=0, soot=0)
  float sootDrive = clamp(age * 0.45 + sootAmt * 0.55, 0.0, 1.0);
  if (sootDrive > 0.001) {
    float plumeTotal = 0.0;
    float dx = vPassPos.x - 12.08;
    float nearEast = exp(-dx * dx / 0.14);
    for (int i = 0; i < 5; i++) {
      vec3 sp = uSconces[i];
      float fi = float(i);
      float hL = 0.65 + 0.52 * a14Hash(vec2(fi, 2.3));
      float hR = 0.65 + 0.52 * a14Hash(vec2(fi, 7.9));
      float driftL = (a14Hash(vec2(fi, 4.1)) - 0.5) * 0.07;
      float driftR = (a14Hash(vec2(fi, 9.4)) - 0.5) * 0.07;
      float strL = 0.68 + 0.48 * a14Hash(vec2(fi, 11.2));
      float strR = 0.68 + 0.48 * a14Hash(vec2(fi, 13.8));

      float dy = vPassPos.y - (sp.y + 0.11);
      float upL = smoothstep(-0.04, 0.20, dy) * (1.0 - smoothstep(0.32 * hL, 1.05 * hL, dy));
      float upR = smoothstep(-0.04, 0.20, dy) * (1.0 - smoothstep(0.32 * hR, 1.05 * hR, dy));
      float spL = 0.058 + max(0.0, dy) * 0.18;
      float spR = 0.058 + max(0.0, dy) * 0.18;
      float dzL = vPassPos.z - (sp.z - 0.135 + driftL * max(0.0, dy));
      float dzR = vPassPos.z - (sp.z + 0.135 + driftR * max(0.0, dy));
      float pL = upL * exp(-dzL * dzL / (spL * spL)) * strL;
      float pR = upR * exp(-dzR * dzR / (spR * spR)) * strR;
      plumeTotal += nearEast * (pL + pR) * (0.58 + 0.42 * fN);
    }
    float sootFactor = clamp(plumeTotal * sootDrive * 0.62, 0.0, 0.72);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.052, 0.043, 0.035), sootFactor);
  }

  // Subtle upper-ceiling smoke soot darkening
  float ceilSoot = smoothstep(5.35, 6.08, vPassPos.y) * (age * 0.22 + sootAmt * 0.36) * (0.75 + 0.25 * pN);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.065, 0.055), clamp(ceilSoot, 0.0, 0.55));

  // A broken film hangs high on the plaster and gathers at cornices and on brasswork.
  // Multiply the local deposit last so neither edge nor grain can dirty an untouched cell.
  if (uSoot.y > 0.5 && sootAmt > 0.0 && uIsFloor < 0.5) {
    float drift = a14Noise(vPassPos.xz * vec2(4.6, 2.8) + vPassPos.y * vec2(0.8, 0.35));
    float height = smoothstep(3.75, 5.89, vPassPos.y + (pN - 0.5) * 0.34);
    float wall = min(abs(vPassPos.x - ${DOOR_WALL_INNER_X.toFixed(2)}), abs(vPassPos.x - ${EAST_WALL_INNER_X.toFixed(2)}));
    float corner = (1.0 - smoothstep(0.025, 0.39, wall)) * height;
    float veil = 0.07 + 0.24 * height + 0.13 * corner + 0.17 * uIsBrass + 0.09 * scuffH;
    a14Film = sootAmt * veil * (0.42 + 0.34 * drift + 0.16 * pN + 0.08 * fN);
    diffuseColor.rgb *= 1.0 - a14Film * vec3(0.89, 0.94, 0.98);
  }
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
${options.isWood ? poreShade : options.isBrass ? 'if (c68Lock) roughnessFactor = mix(0.46,0.30,smoothstep(0.004,0.020,vPassCut.x));' : ''}
if (a14Film > 0.0) roughnessFactor = mix(roughnessFactor, 0.96, a14Film);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
${options.isWood ? poreNormals : ''}`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
if (a14Film > 0.0) metalnessFactor *= 1.0 - a14Film;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  float age = uCue.x;
  float doorOpen = uCue.y;
  float lamps = uCue.z;
  float smoke = uCue.w;
  vec3 N = normalize(vPassNrm);
  vec3 analytic = vec3(0.0);

  // 1. Five twin wall sconces: 1821 softer honey-amber -> 1873 warmer brighter gas-ivory
  vec3 sconceCol = mix(vec3(1.00, 0.58, 0.22), vec3(1.00, 0.74, 0.38), age);
  float sconceGain = mix(0.82, 1.24, age);
  for (int i = 0; i < 5; i++) {
    vec3 sp = uSconces[i];
    vec3 toL = sp - vPassPos;
    float dist = length(toL);
    vec3 L = toL / max(dist, 0.001);
    float ndl = max(dot(N, L), 0.0);
    float wrap = 0.24 + 0.76 * ndl;
    float att = 1.0 / (1.0 + 0.62 * dist * dist + 0.09 * dist * dist * dist);
    analytic += sconceCol * (att * wrap * sconceGain);

    // Close-range dual-shade wall-wash bloom straight onto the east plaster behind each glass tulip
    float dxW = abs(vPassPos.x - 12.08);
    if (dxW < 0.24) {
      float wallMask = exp(-dxW * dxW / 0.009) * max(-N.x, 0.0);
      vec2 pL = vec2(vPassPos.z - (sp.z - 0.135), vPassPos.y - (sp.y + 0.02));
      vec2 pR = vec2(vPassPos.z - (sp.z + 0.135), vPassPos.y - (sp.y + 0.02));
      float bL = exp(-dot(pL, pL) / 0.062);
      float bR = exp(-dot(pR, pR) / 0.062);
      analytic += sconceCol * (wallMask * (bL + bR) * 0.78 * sconceGain);
    }
  }
  analytic *= lamps;

  // 2. Soft warm transitional twilight bounce along corridor
  float midLift = (0.06 + 0.09 * lamps) * mix(0.92, 1.04, age);
  analytic += vec3(0.66, 0.54, 0.40) * midLift * (0.48 + 0.52 * smoothstep(3.10, 5.60, vPassPos.y));

  // 3. Auditorium golden spill light pouring through open hero doorway [4.84, 5.66] x [3.10, 5.14]
  vec3 hallSrc = vec3(${(DOOR_WALL_OUTER_X - 0.55).toFixed(2)}, 4.58, 5.25);
  float gateDoor = smoothstep(0.02, 0.28, doorOpen) * (0.28 + 0.72 * lamps);
  if (gateDoor > 0.001 && vPassPos.x >= ${(DOOR_WALL_OUTER_X - 0.02).toFixed(2)}) {
    vec3 ray = vPassPos - hallSrc;
    float rx = max(ray.x, 0.001);
    float tPlane = (${DOOR_WALL_OUTER_X.toFixed(2)} - hallSrc.x) / rx;
    if (tPlane > 0.0 && tPlane <= 1.02) {
      vec3 hit = hallSrc + ray * tPlane;
      float hz = min(smoothstep(${(DOOR_Z_MIN - 0.16).toFixed(2)}, ${(DOOR_Z_MIN + 0.06).toFixed(2)}, hit.z),
                     1.0 - smoothstep(${(DOOR_Z_MAX - 0.06).toFixed(2)}, ${(DOOR_Z_MAX + 0.16).toFixed(2)}, hit.z));
      float hy = min(smoothstep(${(FLOOR_Y - 0.08).toFixed(2)}, ${(FLOOR_Y + 0.05).toFixed(2)}, hit.y),
                     1.0 - smoothstep(${(DOOR_TOP_Y - 0.10).toFixed(2)}, ${(DOOR_TOP_Y + 0.16).toFixed(2)}, hit.y));
      float distH = length(ray);
      float attH = 1.0 / (1.0 + 0.24 * distH * distH);
      vec3 lh = normalize(-ray);
      float ndlH = 0.28 + 0.72 * max(dot(N, lh), 0.0);
      float shaft = hz * hy * attH * ndlH * gateDoor;
      analytic += vec3(1.00, 0.78, 0.42) * (shaft * 3.60);
    }
  }

  // Gentle filmic shoulder prevents white stripe blowout on horizontal chair rails & lintels
  analytic = analytic / (1.0 + analytic * 0.28);
  ${options.isBrass ? glint : ''}
  totalEmissiveRadiance += diffuseColor.rgb * analytic * uEmitScale;

  // 4. Upper-ceiling smoke haze scattering & softening
  float smokeLayer = smoothstep(4.25, 5.95, vPassPos.y) * smoke;
  totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(0.20, 0.16, 0.12), smokeLayer * 0.48);
}`,
      );
  };
}

export function createPassageMaterials(quality: Quality): PassageMaterials {
  const albedoSize = quality === 'high' ? 256 : 128;
  const roughSize = quality === 'high' ? 128 : 64;

  const plasterMaps = genPlasterMaps(albedoSize, roughSize);
  const woodMaps = genWoodMaps(albedoSize, roughSize);
  const floorMaps = genFloorMaps(albedoSize, roughSize);

  const uniforms: PassageUniforms = {
    uCue: { value: new Vector4(0, 1, 1, 0) },
    uSoot: { value: new Vector4(0, 0, 0, 0) },
    uSootStrip: { value: new Float32Array(SOOT_CELLS) },
    uSconces: {
      value: SCONCE_POSITIONS_Z.map((z) => new Vector3(11.88, 4.94, z)),
    },
  };

  const plasterMat = new MeshStandardMaterial({
    name: 'mat_passage_plaster',
    color: 0xffffff,
    vertexColors: true,
    map: plasterMaps.albedo,
    roughnessMap: plasterMaps.rough,
    roughness: 0.92,
    metalness: 0.0,
    side: FrontSide,
  });
  patchCorridorMaterial(plasterMat, uniforms, 'plaster', { isPlaster: true, emitScale: 0.72 });

  const woodMat = new MeshStandardMaterial({
    name: 'mat_passage_wood',
    color: 0xffffff,
    vertexColors: true,
    map: woodMaps.albedo,
    roughnessMap: woodMaps.rough,
    roughness: 0.78,
    metalness: 0.03,
    side: FrontSide,
  });
  patchCorridorMaterial(woodMat, uniforms, 'wood', { isWood: true, emitScale: 0.66 });

  const floorMat = new MeshStandardMaterial({
    name: 'mat_passage_floor',
    color: 0xffffff,
    vertexColors: true,
    map: floorMaps.albedo,
    roughnessMap: floorMaps.rough,
    roughness: 0.62,
    metalness: 0.04,
    side: FrontSide,
  });
  patchCorridorMaterial(floorMat, uniforms, 'floor', { isFloor: true, emitScale: 0.72 });

  const runnerMat = new MeshStandardMaterial({
    name: 'mat_passage_runner',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.95,
    metalness: 0.0,
    side: FrontSide,
  });
  patchCorridorMaterial(runnerMat, uniforms, 'runner', { isFloor: true, emitScale: 0.60 });

  const brassMat = new MeshStandardMaterial({
    name: 'mat_passage_brass',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.86,
    side: FrontSide,
  });
  patchCorridorMaterial(brassMat, uniforms, 'brass', { isBrass: true, emitScale: 0.78 });

  const ironMat = new MeshStandardMaterial({
    name: 'mat_passage_iron',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.66,
    metalness: 0.62,
    side: FrontSide,
  });
  patchCorridorMaterial(ironMat, uniforms, 'iron', { emitScale: 0.36 });

  const darkMat = new MeshStandardMaterial({
    name: 'mat_passage_dark',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.0,
    side: FrontSide,
  });
  patchCorridorMaterial(darkMat, uniforms, 'dark', { emitScale: 0.14 });

  // Translucent frosted tulip glass shade so the burning flame core shines cleanly from inside
  const globeMat = new MeshStandardMaterial({
    name: 'mat_passage_globe',
    color: 0xfff3d8,
    vertexColors: true,
    emissive: 0xffb358,
    emissiveIntensity: 0.85,
    roughness: 0.42,
    metalness: 0.0,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    side: FrontSide,
    forceSinglePass: true,
  });
  patchCorridorMaterial(globeMat, uniforms, 'globe', { isGlobe: true });

  // Small incandescent burning point inside each tulip shade (warm amber 1821 -> ivory gas 1873)
  const flameMat = new MeshBasicMaterial({
    name: 'mat_passage_flame',
    color: 0xfff6d8,
    side: FrontSide,
  });

  // Strictly edge-zeroed soft additive halo (zero across outer 26% of sphere profile -> NO disc!)
  const haloMat = new MeshBasicMaterial({
    name: 'mat_passage_halo',
    color: 0xff9f38,
    transparent: true,
    opacity: 0.28,
    blending: AdditiveBlending,
    depthWrite: false,
    side: FrontSide,
    forceSinglePass: true,
  });
  haloMat.customProgramCacheKey = () => 'a14_passage_edge_zero_halo';
  haloMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vHaloN;
varying vec3 vHaloV;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec4 hWp = modelMatrix * vec4(transformed, 1.0);
vHaloN = normalize(mat3(modelMatrix) * normal);
vHaloV = normalize(cameraPosition - hWp.xyz);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vHaloN;
varying vec3 vHaloV;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `float hDot = clamp(dot(normalize(vHaloN), normalize(vHaloV)), 0.0, 1.0);
float hFade = smoothstep(0.26, 0.96, hDot);
float hSoft = hFade * hFade * hFade * hFade;
gl_FragColor.rgb *= hSoft;
gl_FragColor.a *= hSoft;
#include <dithering_fragment>`,
      );
  };

  const smokeMat = new MeshBasicMaterial({
    name: 'mat_passage_smoke',
    color: 0x463d34,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: FrontSide,
    forceSinglePass: true,
  });

  const all: Material[] = [
    plasterMat,
    woodMat,
    floorMat,
    runnerMat,
    brassMat,
    ironMat,
    darkMat,
    globeMat,
    flameMat,
    haloMat,
    smokeMat,
  ];
  for (const m of all) {
    m.userData.evidence = 'estimate';
    m.userData.basis =
      m === globeMat || m === flameMat || m === haloMat || m === smokeMat ? MAT_BASIS_LIGHT : MAT_BASIS_ARCH;
  }

  const textures = [
    plasterMaps.albedo,
    plasterMaps.rough,
    woodMaps.albedo,
    woodMaps.rough,
    floorMaps.albedo,
    floorMaps.rough,
  ];

  return {
    uniforms,
    plasterMat,
    woodMat,
    floorMat,
    runnerMat,
    brassMat,
    ironMat,
    darkMat,
    globeMat,
    flameMat,
    haloMat,
    smokeMat,
    textureBytes: plasterMaps.bytes + woodMaps.bytes + floorMaps.bytes,
    all,
    dispose: () => {
      for (const m of all) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
