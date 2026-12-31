/** A33 · Warm vestibule depth inside the open central arcade (`lower[3]`).
 *  Artistic hypothesis only — not claimed as a documented 1821 fixture.
 *
 *  Public API:
 *    createThresholdLight(parent: Object3D, q: Quality) -> { root, update, dispose }
 *
 *  Budget:
 *    - 3 merged meshes (<= 3 draw calls total, castShadow = false)
 *    - ~1,100 tris High, ~600 tris Low (limit: 6,000 / 3,200)
 *    - 0 new THREE.Light instances, 0 shadow passes, 0 texture lookups
 *    - Strictly inactive (0 draws, invisible) outside opening && [38.46, 41.17) */
import {
  AdditiveBlending,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { Quality } from '../contracts';
import {
  buildBounceGeometry,
  buildFixtureGeometry,
  buildLanternCoreGeometry,
  COLUMN_SCONCE_POS,
  isThresholdActive,
  LANTERN_POS,
  REAR_SCONCE_POS,
  thresholdStrength,
  USHER_XZ,
} from './geometry';

export {
  ARCH_HALF_W,
  ARCH_X,
  COLUMN_POS,
  COLUMN_SCONCE_POS,
  FLOOR_Y,
  isThresholdActive,
  LANTERN_POS,
  REAR_SCONCE_POS,
  THRESHOLD_WINDOW_END,
  THRESHOLD_WINDOW_START,
  thresholdStrength,
  TOP_STEP_Y,
  USHER_XZ,
} from './geometry';

const BOUNCE_VS = `
  attribute float aKind;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec2 vUv;
  varying float vKind;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vUv = uv;
    vKind = aKind;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const BOUNCE_FS = `
  uniform float uStrength;
  uniform vec3 uLantern;
  uniform vec3 uColSconce;
  uniform vec3 uRearSconce;
  uniform vec2 uUsher;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec2 vUv;
  varying float vKind;

  float hash21(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float stoneGrain(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float falloff(vec3 p, vec3 n, vec3 src, float radius) {
    vec3 toL = src - p;
    float d2 = dot(toL, toL);
    float d = sqrt(max(d2, 0.0001));
    float ndl = max(0.0, dot(n, toL / d));
    return ndl / (1.0 + d2 / (radius * radius));
  }

  void main() {
    vec3 p = vWorld;
    vec3 n = normalize(vNormalW);

    float lMain = falloff(p, n, uLantern, 2.55);
    float lCol = falloff(p, n, uColSconce, 1.85);
    float lRear = falloff(p, n, uRearSconce, 2.35);

    // Subtle procedural ashlar stone grain (zero texture lookups)
    float grain = 0.84 + 0.16 * stoneGrain(vec2(p.x + p.z * 0.72, p.y) * 2.8);
    float edgeU = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
    float edgeV = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.88, 1.0, vUv.y));

    float energy = 0.0;
    vec3 tint = vec3(1.0, 0.56, 0.19);

    if (vKind < 0.5) {
      // 0: Right inner stone reveal of lower[3] — warm amber side-light, no white clipping
      float edgeStop = smoothstep(0.0, 0.24, vUv.x) * (1.0 - smoothstep(0.78, 1.0, vUv.x)) * edgeV;
      energy = (lMain * 1.15 + lCol * 0.40 + 0.18) * edgeStop * grain;
      tint = mix(vec3(0.95, 0.40, 0.11), vec3(1.0, 0.56, 0.19), clamp(lMain * 1.1, 0.0, 1.0));
    } else if (vKind < 1.5) {
      // 1: Arch transom soffit underside — soft warm upward lantern bounce
      energy = (lMain * 1.05 + 0.10) * edgeU * edgeV * grain;
      tint = vec3(1.0, 0.52, 0.16);
    } else if (vKind < 2.5) {
      // 2: Vestibule interior floor — inviting amber pool + sightline sheen,
      //    preserving a crisp contact-shadow dip around usher's feet.
      float ushDist = length(p.xz - uUsher);
      float usherShadow = mix(0.24, 1.0, smoothstep(0.20, 0.72, ushDist));
      float depthFade = smoothstep(0.0, 0.18, vUv.y) * (1.0 - smoothstep(0.74, 1.0, vUv.y));
      float sideFade = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
      float streak = exp(-pow((p.z + 1.15 - (p.x - 0.55) * 0.42) / 1.30, 2.0));
      energy = (lMain * 1.95 + lCol * 0.90 + lRear * 0.65 + 0.26 * streak) * edgeU * depthFade * sideFade * usherShadow * grain;
      tint = mix(vec3(0.96, 0.42, 0.12), vec3(1.0, 0.60, 0.22), clamp(lMain * 1.2, 0.0, 1.0));
    } else if (vKind < 3.5) {
      // 3: Short warm reflection on the upper threshold step ONLY (no street carpet)
      float stepFall = (1.0 - smoothstep(0.06, 0.86, vUv.y)) * smoothstep(0.0, 0.22, vUv.x) * (1.0 - smoothstep(0.78, 1.0, vUv.x));
      energy = (lMain * 0.85 + 0.09) * stepFall * grain;
      tint = vec3(1.0, 0.48, 0.14);
    } else if (vKind < 4.5) {
      // 4: Real interior vestibule column catch-light wrap
      float colWrap = smoothstep(0.0, 0.26, vUv.x) * (1.0 - smoothstep(0.74, 1.0, vUv.x));
      float colH = smoothstep(0.02, 0.18, vUv.y) * (1.0 - smoothstep(0.72, 1.0, vUv.y));
      energy = (lMain * 1.25 + lCol * 1.65 + 0.28) * colWrap * colH * grain;
      tint = vec3(1.0, 0.60, 0.22);
    } else {
      // 5: Rear vestibule wall & real doors_in_lobby doorway depth wash
      float wallMask = smoothstep(0.0, 0.24, vUv.x) * (1.0 - smoothstep(0.76, 1.0, vUv.x))
                     * smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.68, 1.0, vUv.y));
      // Warm amber depth framing the real lobby doorway around x = +10.4
      float doorGlow = exp(-pow((p.x - 9.0) / 1.9, 2.0)) * exp(-pow((p.y - 2.1) / 1.75, 2.0));
      energy = (lCol * 1.05 + lRear * 1.55 + 0.72 * doorGlow) * wallMask * grain;
      tint = mix(vec3(0.84, 0.32, 0.08), vec3(1.0, 0.56, 0.19), clamp(doorGlow + lRear, 0.0, 1.0));
    }

    // Match StreetStage exterior fog attenuation
    float dist = length(p - cameraPosition);
    float fog = exp(-0.0069 * dist);
    vec3 col = tint * energy * fog * uStrength;
    if (dot(col, vec3(1.0)) < 0.001) discard;
    gl_FragColor = vec4(col, 1.0);
  }
`;

export interface ThresholdLightHandle {
  root: Group;
  update(opening: boolean, storyTime: number): void;
  dispose(): void;
}

const HYPOTHESIS_META = {
  evidence: 'invented',
  basis: 'A33 artistic hypothesis: warm vestibule lantern, sconce and stone bounce inside open central arch lower[3] (not claimed as documented 1821 fixture).',
} as const;

export function createThresholdLight(parent: Object3D, q: Quality): ThresholdLightHandle {
  const root = new Group();
  root.name = 'threshold_light';
  root.visible = false;
  root.userData = { ...HYPOTHESIS_META };
  parent.add(root);

  let built = false;
  let disposed = false;
  let bounceMat: ShaderMaterial | undefined;
  let fixtureMat: MeshStandardMaterial | undefined;
  let coreMat: MeshBasicMaterial | undefined;
  const geometries: Array<{ dispose(): void }> = [];

  function ensureBuilt() {
    if (built) return;
    built = true;

    const fixGeo = buildFixtureGeometry(q);
    fixtureMat = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.55,
    });
    const fixMesh = new Mesh(fixGeo, fixtureMat);
    fixMesh.name = 'threshold_arch_details';
    fixMesh.castShadow = false;
    fixMesh.receiveShadow = false;
    fixMesh.userData = { ...HYPOTHESIS_META };

    const bounceGeo = buildBounceGeometry(q);
    bounceMat = new ShaderMaterial({
      vertexShader: BOUNCE_VS,
      fragmentShader: BOUNCE_FS,
      uniforms: {
        uStrength: { value: 0 },
        uLantern: { value: new Vector3(...LANTERN_POS) },
        uColSconce: { value: new Vector3(...COLUMN_SCONCE_POS) },
        uRearSconce: { value: new Vector3(...REAR_SCONCE_POS) },
        uUsher: { value: new Vector2(USHER_XZ[0], USHER_XZ[1]) },
      },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const bounceMesh = new Mesh(bounceGeo, bounceMat);
    bounceMesh.name = 'threshold_surface_bounce';
    bounceMesh.castShadow = false;
    bounceMesh.receiveShadow = false;
    bounceMesh.renderOrder = 1;
    bounceMesh.userData = { ...HYPOTHESIS_META };

    const coreGeo = buildLanternCoreGeometry(q);
    coreMat = new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const coreMesh = new Mesh(coreGeo, coreMat);
    coreMesh.name = 'threshold_lantern_core';
    coreMesh.castShadow = false;
    coreMesh.receiveShadow = false;
    coreMesh.renderOrder = 2;
    coreMesh.userData = { ...HYPOTHESIS_META };

    geometries.push(fixGeo, bounceGeo, coreGeo);
    root.add(fixMesh, bounceMesh, coreMesh);
  }

  function update(opening: boolean, storyTime: number): void {
    if (disposed) return;
    if (!isThresholdActive(opening, storyTime)) {
      if (root.visible) root.visible = false;
      return;
    }
    ensureBuilt();
    const s = thresholdStrength(storyTime);
    if (bounceMat) bounceMat.uniforms.uStrength.value = s;
    if (coreMat) coreMat.opacity = s;
    root.visible = true;
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    root.visible = false;
    root.removeFromParent();
    for (const g of geometries) g.dispose();
    geometries.length = 0;
    fixtureMat?.dispose();
    bounceMat?.dispose();
    coreMat?.dispose();
    fixtureMat = undefined;
    bounceMat = undefined;
    coreMat = undefined;
    root.clear();
  }

  return { root, update, dispose };
}
