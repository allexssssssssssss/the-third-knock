/** Procedural DataTextures, analytic gas-lantern reflected lighting (zero THREE.Light!),
 *  and wet cobblestone runoff shader for A12 1873 Parisian service lane (`src/laneway`). */
import {
  AdditiveBlending,
  Color,
  DataTexture,
  FrontSide,
  LinearFilter,
  MeshStandardMaterial,
  NoColorSpace,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  ShaderMaterial,
  UnsignedByteType,
  Vector3,
  Vector4,
  type Material,
} from 'three';
import type { Quality } from '../contracts';
import { clamp01, createRng } from '../brigade/geom';

export const MATERIAL_BASIS =
  '1873 Parisian service lane limestone, granite, aged oak, forged iron, gas lantern and wet paving estimates';

export const LANTERN_POS = Object.freeze([-27.68, 3.22, -16.65] as const);

export interface LaneUniforms {
  laneCue: { value: Vector4 }; // x=night(0..1), y=flicker, z=water(0..1), w=attack(0..1)
  laneLantern: { value: Vector3 };
  laneTime: { value: number };
}

export interface LanewayMaterials {
  stoneMat: MeshStandardMaterial;
  graniteMat: MeshStandardMaterial;
  timberMat: MeshStandardMaterial;
  ironMat: MeshStandardMaterial;
  glassMat: MeshStandardMaterial;
  lanternGlassMat: MeshStandardMaterial;
  lanternHaloMat: ShaderMaterial;
  wetRunoffMat: ShaderMaterial;
  uniforms: LaneUniforms;
  textures: DataTexture[];
  all: Material[];
  dispose(): void;
}

function byte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

function makeTex(data: Uint8Array, size: number, srgb: boolean, rx = 1, ry = 1): DataTexture {
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  tex.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  tex.flipY = false;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Weathered Parisian limestone ashlar + mortar joints, mineral flecks, damp runs & soot. */
function buildLimestoneTextures(size: number): { map: DataTexture; rough: DataTexture } {
  const c = new Uint8Array(size * size * 4);
  const r = new Uint8Array(size * size * 4);
  const rng = createRng(18731201);
  const rows = 6;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = Math.floor(v * rows);
    const fy = v * rows - row;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const ux = u * 3 + (row % 2) * 0.5;
      const col = Math.floor(ux);
      const fx = ux - col;
      const mortar = fy < 0.045 || fy > 0.965 || fx < 0.025 || fx > 0.975;
      const hash = Math.sin(row * 17.31 + col * 53.77) * 43758.5453;
      const blockTone = 0.88 + (hash - Math.floor(hash)) * 0.20;
      const streak = Math.sin(u * 19.0 + Math.sin(v * 9.0) * 0.45) * 0.5 + 0.5;
      const pore = Math.sin(u * 77.0 + v * 31.0) * Math.cos(u * 43.0 - v * 61.0) * 0.5 + 0.5;
      const grain = (rng() - 0.5) * 20;
      const damp = clamp01((streak > 0.66 ? 0.22 : 0) + (1 - v) * 0.14);
      const idx = (y * size + x) * 4;
      if (mortar) {
        const lum = 0.64 + (rng() - 0.5) * 0.08;
        c[idx] = byte(186 * lum);
        c[idx + 1] = byte(178 * lum);
        c[idx + 2] = byte(166 * lum);
        r[idx] = r[idx + 1] = r[idx + 2] = byte(232);
      } else {
        const lum = (blockTone * (0.86 + pore * 0.14)) * (1 - damp * 0.24);
        c[idx] = byte(222 * lum + grain * 0.7);
        c[idx + 1] = byte(214 * lum + grain * 0.65);
        c[idx + 2] = byte(198 * lum + grain * 0.6);
        const rv = byte(clamp01(0.84 - damp * 0.36 + (pore - 0.5) * 0.08) * 255);
        r[idx] = r[idx + 1] = r[idx + 2] = rv;
      }
      c[idx + 3] = 255;
      r[idx + 3] = 255;
    }
  }
  return { map: makeTex(c, size, true), rough: makeTex(r, size, false) };
}

/** Aged oiled/weathered 1873 oak plank joinery texture + roughness map. */
function buildTimberTextures(size: number): { map: DataTexture; rough: DataTexture } {
  const c = new Uint8Array(size * size * 4);
  const r = new Uint8Array(size * size * 4);
  const rng = createRng(18731202);
  const planks = 7;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const pIdx = Math.floor(u * planks);
      const fu = u * planks - pIdx;
      const seam = fu < 0.04 || fu > 0.96;
      const hash = Math.sin(pIdx * 31.7 + 4.1) * 43758.5453;
      const plankTone = 0.84 + (hash - Math.floor(hash)) * 0.28;
      const fiber = Math.sin((u * 90 + Math.sin(v * 14 + pIdx) * 0.6) * Math.PI) * 0.5 + 0.5;
      const n = (rng() - 0.5) * 18;
      const wear = Math.max(0, 1 - v * 2.2) * 0.18;
      const idx = (y * size + x) * 4;
      if (seam) {
        c[idx] = byte(68);
        c[idx + 1] = byte(62);
        c[idx + 2] = byte(56);
        r[idx] = r[idx + 1] = r[idx + 2] = byte(230);
      } else {
        const lum = plankTone * (0.78 + fiber * 0.22) * (1 - wear);
        c[idx] = byte(204 * lum + n);
        c[idx + 1] = byte(186 * lum + n * 0.9);
        c[idx + 2] = byte(162 * lum + n * 0.8);
        const rv = byte(clamp01(0.76 - fiber * 0.12 - wear * 0.25) * 255);
        r[idx] = r[idx + 1] = r[idx + 2] = rv;
      }
      c[idx + 3] = 255;
      r[idx + 3] = 255;
    }
  }
  return { map: makeTex(c, size, true), rough: makeTex(r, size, false) };
}

/** Inject analytic local gas-lantern bounce + subtle opposite fire glow (ZERO THREE.Light added!). */
function attachLanternBounce(mat: MeshStandardMaterial, uniforms: LaneUniforms, key: string): void {
  mat.customProgramCacheKey = () => `laneway_${key}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.laneCue = uniforms.laneCue;
    shader.uniforms.laneLantern = uniforms.laneLantern;
    shader.vertexShader =
      `varying vec3 vLaneWorldPos;\nvarying vec3 vLaneWorldNrm;\n` +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vLaneWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
         vLaneWorldNrm = normalize(mat3(modelMatrix) * objectNormal);`,
      );
    shader.fragmentShader =
      `uniform vec4 laneCue;\nuniform vec3 laneLantern;\nvarying vec3 vLaneWorldPos;\nvarying vec3 vLaneWorldNrm;\n` +
      shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
         float lnNight = laneCue.x;
         float lnFlick = laneCue.y;
         if (lnNight > 0.001) {
           vec3 lnN = normalize(vLaneWorldNrm);
           vec3 toLamp = laneLantern - vLaneWorldPos;
           float lnDist2 = dot(toLamp, toLamp);
           vec3 lnDir = toLamp * inversesqrt(max(0.01, lnDist2));
           // Downward-biased hood cone so the upper eaves stay softly shadowed
           float hood = smoothstep(0.68, -0.15, lnDir.y);
           float lnAtt = lnNight * lnFlick * (0.65 + 0.55 * hood) / (1.0 + 0.145 * lnDist2);
           float lnDiff = max(0.0, dot(lnN, lnDir));
           vec3 lnCol = vec3(1.55, 0.90, 0.36) * lnAtt * (0.28 + 0.92 * lnDiff);
           reflectedLight.directDiffuse += lnCol * diffuseColor.rgb * (1.0 - metalnessFactor * 0.5);

           // Soft reflected fire glow bouncing across the lane from the burning theatre side (+X/-Z)
           vec3 firePos = vec3(-13.0, 9.5, -18.5);
           vec3 toFire = firePos - vLaneWorldPos;
           float fDist2 = dot(toFire, toFire);
           vec3 fDir = toFire * inversesqrt(max(0.1, fDist2));
           float fAtt = lnNight * (0.65 + 0.35 * laneCue.w) * 14.0 / (16.0 + fDist2);
           float fDiff = max(0.0, dot(lnN, fDir));
           reflectedLight.directDiffuse += vec3(0.95, 0.36, 0.12) * fAtt * fDiff * diffuseColor.rgb;
         }`,
      );
  };
}

export function createLanewayMaterials(q: Quality): LanewayMaterials {
  const high = q === 'high';
  const stoneTex = buildLimestoneTextures(high ? 512 : 256);
  const timberTex = buildTimberTextures(high ? 256 : 128);

  const uniforms: LaneUniforms = {
    laneCue: { value: new Vector4(1, 1, 1, 1) },
    laneLantern: { value: new Vector3(...LANTERN_POS) },
    laneTime: { value: 0 },
  };

  const stoneMat = new MeshStandardMaterial({
    color: 0xffffff,
    map: stoneTex.map,
    roughnessMap: stoneTex.rough,
    vertexColors: true,
    roughness: 1.0,
    metalness: 0.02,
  });
  attachLanternBounce(stoneMat, uniforms, 'stone');

  const graniteMat = new MeshStandardMaterial({
    color: 0xffffff,
    map: stoneTex.map,
    roughnessMap: stoneTex.rough,
    vertexColors: true,
    roughness: 0.90,
    metalness: 0.05,
  });
  attachLanternBounce(graniteMat, uniforms, 'granite');

  const timberMat = new MeshStandardMaterial({
    color: 0xffffff,
    map: timberTex.map,
    roughnessMap: timberTex.rough,
    vertexColors: true,
    roughness: 1.0,
    metalness: 0.04,
  });
  attachLanternBounce(timberMat, uniforms, 'timber');

  const ironMat = new MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.78,
  });
  attachLanternBounce(ironMat, uniforms, 'iron');

  const glassMat = new MeshStandardMaterial({
    color: 0x26323c,
    roughness: 0.16,
    metalness: 0.28,
  });

  const lanternGlassMat = new MeshStandardMaterial({
    color: 0xfff0cc,
    emissive: new Color(0xffb452),
    emissiveIntensity: 3.2,
    roughness: 0.22,
    metalness: 0.05,
  });

  const lanternHaloMat = new ShaderMaterial({
    uniforms: { laneCue: uniforms.laneCue },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: FrontSide,
    forceSinglePass: true,
    vertexShader: `
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec4 laneCue;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        float p = max(0.0, dot(normalize(vNormalV), normalize(vViewPos)));
        float glow = pow(p, 2.8) * laneCue.x * laneCue.y * 0.42;
        if (glow < 0.002) discard;
        gl_FragColor = vec4(1.0, 0.62, 0.22, glow);
      }
    `,
  });

  // Cobblestone-jointed wet runoff, downspout trickle, plinth contact AO & A11 boot contact shadows
  const wetRunoffMat = new ShaderMaterial({
    uniforms: {
      laneCue: uniforms.laneCue,
      laneLantern: uniforms.laneLantern,
      laneTime: uniforms.laneTime,
    },
    transparent: true,
    depthWrite: false,
    side: FrontSide,
    forceSinglePass: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: `
      attribute float patchKind;
      attribute vec2 patchUv;
      varying float vKind;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vKind = patchKind;
        vUv = patchUv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec4 laneCue;
      uniform vec3 laneLantern;
      uniform float laneTime;
      varying float vKind;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float rnd12(vec2 p) {
        vec3 g = fract(vec3(p.xyx) * 0.1031);
        g += dot(g, g.yzx + 33.33);
        return fract((g.x + g.y) * g.z);
      }
      float fleck12(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(rnd12(i), rnd12(i + vec2(1.0, 0.0)), f.x),
          mix(rnd12(i + vec2(0.0, 1.0)), rnd12(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        float night = laneCue.x;
        float flick = laneCue.y;
        float water = laneCue.z;
        float attack = laneCue.w;

        // Exact cobblestone joint grid from src/street/surface.ts
        vec2 q = vWorldPos.xz * vec2(2.7, 4.9);
        q += 0.042 * vec2(fleck12(q * 0.93), fleck12(q * 2.76));
        q.x += 0.5 * mod(floor(q.y), 2.0);
        vec2 ef = abs(fract(q) - 0.5);
        float joints = smoothstep(0.34, 0.519, max(ef.x, ef.y) + 0.20 * min(ef.x, ef.y) * min(ef.x, ef.y));
        float n = fleck12(vWorldPos.xz * 2.8) * 0.6 + fleck12(vWorldPos.xz * 9.5) * 0.4;

        // Kind 3: A11 firefighter boot soft radial contact shadows (gated by attack > 0.32)
        if (vKind > 2.5) {
          float gate = step(0.321, attack);
          vec2 d = vUv * 2.0 - 1.0;
          float r2 = dot(d, d);
          if (r2 >= 1.0 || gate < 0.5) discard;
          float a = pow(1.0 - r2, 1.85) * 0.62 * (0.75 + 0.25 * night);
          gl_FragColor = vec4(0.02, 0.018, 0.018, a);
          return;
        }

        // Kind 2: permanent plinth/threshold/wheel-guard/barrel contact AO
        if (vKind > 1.5) {
          float edge = clamp(1.0 - vUv.x, 0.0, 1.0);
          float a = pow(edge, 1.7) * 0.52 * (0.72 + 0.28 * n);
          if (a < 0.005) discard;
          gl_FragColor = vec4(0.025, 0.022, 0.020, a);
          return;
        }

        // Kind 0: hose/nozzle spilled runoff (gated by attack & water); Kind 1: downspout damp trickle
        float isHose = step(vKind, 0.5);
        float wetMask = isHose > 0.5
          ? (smoothstep(0.32, 0.48, attack) * (0.28 + 0.72 * water))
          : 0.68;

        // Soft irregular ribbon falloff keeping cobblestone crowns partially matte (never a solid sheet)
        float across = abs(vUv.y * 2.0 - 1.0);
        float ends = smoothstep(0.0, 0.09, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
        float puddleBreak = smoothstep(0.28, 0.74, n + (1.0 - across) * 0.52 + joints * 0.26);
        float film = (1.0 - smoothstep(0.45, 0.99, across + (0.5 - n) * 0.32)) * ends * puddleBreak * wetMask;
        if (film < 0.01) discard;

        // Subtle warm gas-lantern specular & fire bounce reflection inside wet joints
        vec3 viewDir = normalize(cameraPosition - vWorldPos + vec3(0.0001));
        vec3 toLamp = normalize(laneLantern - vWorldPos);
        vec3 halfL = normalize(viewDir + toLamp);
        float specL = pow(max(0.0, halfL.y), 24.0) * night * flick;
        float distAtt = 1.0 / (1.0 + 0.045 * dot(laneLantern.xz - vWorldPos.xz, laneLantern.xz - vWorldPos.xz));
        float glint = (0.16 + 0.84 * joints) * (0.45 + 0.55 * sin(laneTime * 2.6 + vWorldPos.x * 9.0 + vWorldPos.z * 7.0) * water);

        vec3 duskSky = vec3(0.11, 0.14, 0.18) * (1.0 - night * 0.35);
        vec3 lampRefl = vec3(1.15, 0.66, 0.24) * specL * distAtt * (0.8 + 1.4 * glint);
        vec3 fireRefl = vec3(0.62, 0.20, 0.06) * night * (0.28 + 0.72 * joints) * (0.35 + 0.65 * water) * 0.55;
        vec3 col = mix(vec3(0.04, 0.04, 0.045), duskSky + lampRefl + fireRefl, 0.65 + 0.35 * joints);
        float alpha = film * (0.42 + 0.28 * joints);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const all: Material[] = [
    stoneMat,
    graniteMat,
    timberMat,
    ironMat,
    glassMat,
    lanternGlassMat,
    lanternHaloMat,
    wetRunoffMat,
  ];
  for (const m of all) {
    m.userData.evidence = 'estimate';
    m.userData.basis = MATERIAL_BASIS;
  }

  const textures = [stoneTex.map, stoneTex.rough, timberTex.map, timberTex.rough];

  return {
    stoneMat,
    graniteMat,
    timberMat,
    ironMat,
    glassMat,
    lanternGlassMat,
    lanternHaloMat,
    wetRunoffMat,
    uniforms,
    textures,
    all,
    dispose() {
      for (const m of all) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
