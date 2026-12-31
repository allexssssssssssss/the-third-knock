/** Zero-draw-call oblique chandelier & daylight optical shader wrapper for `SITE.notch`.
 *  Duck-typed with zero runtime `three` imports so it bundles cleanly into standalone tests
 *  and in-memory Playwright A/B injection against `c44w-long.html`. */
import type { Quality } from '../contracts';

export type NotchLightRole = 'groove' | 'rail' | 'repair';

export interface NotchUniforms {
  uNotchStory: { value: number };
  uNotchPresent: { value: number };
  uNotchLow: { value: number };
}

interface DuckMaterial {
  isMeshStandardMaterial?: boolean;
  color?: unknown;
  emissive?: unknown;
  emissiveIntensity?: number;
  metalness?: number;
  roughness?: number;
  opacity?: number;
  map?: unknown;
  bumpMap?: unknown;
  roughnessMap?: unknown;
  clone(): DuckMaterial;
  dispose(): void;
  onBeforeRender?: (...args: unknown[]) => void;
  customProgramCacheKey?: () => string;
  onBeforeCompile?: (shader: DuckShader, renderer: unknown) => void;
}

interface DuckShader {
  uniforms: Record<string, { value: unknown }>;
  vertexShader: string;
  fragmentShader: string;
}

const VERT_HEADER = 'varying vec3 vNotchPos;\n';
const VERT_BODY = '#include <begin_vertex>\nvNotchPos = position;';

function buildFragmentBody(role: NotchLightRole): string {
  const roleId = role === 'groove' ? '1' : role === 'rail' ? '2' : '3';
  return `
{
  float nlW = uNotchStory + uNotchPresent;
  if (nlW > 0.0001) {
    vec3 nlLocal = vNotchPos - vec3(7.22, 4.05, 5.30);
    if (abs(nlLocal.x + 0.008) < 0.078 && abs(nlLocal.z) < 0.075 && nlLocal.y > -0.022 && nlLocal.y < 0.014) {
      // Exact oblique V-gouge centerline from src/finish/chisel.ts: mid ≈ -0.357 * x
      float nlLine = nlLocal.z + 0.357 * nlLocal.x;
      float nlCrownY = 0.002 - 0.004 * min(1.0, (nlLocal.x / 0.058) * (nlLocal.x / 0.058));
      float nlDepth = max(0.0, nlCrownY - nlLocal.y);
      float nlEndFade = 1.0 - smoothstep(0.036, 0.056, abs(nlLocal.x + 0.008));
      float nlAA = max(0.00025, fwidth(nlLine) * mix(1.0, 1.45, uNotchLow));

      // Actual chandelier-to-notch grazing direction + view half-vector
      vec3 nlL = normalize(vec3(-0.578, 0.708, 0.400));
      vec3 nlV = normalize(cameraPosition - vNotchPos);
      vec3 nlH = normalize(nlL + nlV);
      vec3 nlN = normalize(cross(dFdx(vNotchPos), dFdy(vNotchPos)));
      if (dot(nlN, nlV) < 0.0) nlN = -nlN;
      float nlSpecBase = pow(max(0.0, dot(nlN, nlH)), 18.0);
      float nlGraze = max(0.0, dot(nlN, nlL));

      // Gate highlight strictly by actual post-Patina luminance so hand shadow dims it naturally
      float nlLuma = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
      float nlLit = smoothstep(0.008, 0.070, nlLuma);
      float nlModeMix = clamp(nlW, 0.0, 1.0);

      ${
        roleId === '1'
          ? `
      // Role 1 (hero_notch): deep narrow V-slit cavity + warm chandelier bevel catchlight on -line lip.
      float nlFloorAO = smoothstep(0.0005, 0.0038 + nlAA, nlDepth) * (0.42 + 0.58 * smoothstep(-0.004, 0.004, nlLine));
      float nlSlit = (1.0 - nlFloorAO * (0.58 * uNotchStory + 0.34 * uNotchPresent) * nlEndFade);
      outgoingLight *= nlSlit;

      // Exposed honey bevel facing the chandelier (+Z/+Y normal faces -line wall)
      float nlBevelMask = (1.0 - smoothstep(0.0020, 0.0052 + nlAA, nlDepth))
                        * (1.0 - smoothstep(-0.0028, 0.0006 + nlAA, nlLine))
                        * smoothstep(-0.0118, -0.0072, nlLine)
                        * nlEndFade;
      float nlLipGlint = nlBevelMask * (0.28 + 0.72 * nlGraze) * (0.35 + 1.15 * nlSpecBase) * nlLit;
      vec3 nlWarm = mix(vec3(1.00, 0.78, 0.48), vec3(0.96, 0.86, 0.70), clamp(uNotchPresent, 0.0, 1.0));
      outgoingLight += nlWarm * nlLipGlint * (0.26 * uNotchStory + 0.17 * uNotchPresent);

      // Subtle narrow shadow under the +line overhanging lip in story close-up
      float nlLipDark = smoothstep(0.0010, 0.0046 + nlAA, nlLine) * (1.0 - smoothstep(0.0075, 0.0112, nlLine)) * nlEndFade;
      outgoingLight *= 1.0 - 0.40 * nlLipDark * uNotchStory * nlModeMix;
      `
          : roleId === '2'
            ? `
      // Role 2 (hero_box_remnant): restrained shoulder catchlight on -line rim + soft shadow on +line lip.
      float nlTopMask = (1.0 - smoothstep(0.0008, 0.0045, nlDepth)) * nlEndFade;
      float nlOuterRim = smoothstep(-0.0195, -0.0130, nlLine) * (1.0 - smoothstep(-0.0098, -0.0058 + nlAA, nlLine)) * nlTopMask;
      float nlInnerShadow = smoothstep(0.0058, 0.0095 + nlAA, nlLine) * (1.0 - smoothstep(0.0135, 0.0195, nlLine)) * nlTopMask;
      float nlRimGlint = nlOuterRim * (0.25 + 0.75 * nlSpecBase) * nlLit;
      vec3 nlRimTone = mix(vec3(0.98, 0.76, 0.46), vec3(0.94, 0.84, 0.68), clamp(uNotchPresent, 0.0, 1.0));
      outgoingLight += nlRimTone * nlRimGlint * (0.11 * uNotchStory + 0.07 * uNotchPresent);
      outgoingLight *= 1.0 - (0.24 * uNotchStory + 0.14 * uNotchPresent) * nlInnerShadow;
      `
            : `
      // Role 3 (hero_notch_repair_inlay): subtle matching bevel response in present only.
      if (uNotchPresent > 0.0001) {
        float nlFrontEdge = nlLine + 0.024;
        float nlEdgeBand = (1.0 - smoothstep(0.0006, 0.0036 + nlAA, abs(nlFrontEdge))) * nlEndFade;
        float nlRepairGlint = nlEdgeBand * (0.30 + 0.70 * nlSpecBase) * nlLit;
        outgoingLight += vec3(0.95, 0.84, 0.68) * nlRepairGlint * 0.10 * uNotchPresent;
      }
      `
      }
    }
  }
}
`;
}

export interface WrappedBinding {
  use(active: boolean): void;
  dispose(): void;
}

export function wrapNotchMaterial(
  mesh: { material: unknown; name?: string },
  role: NotchLightRole,
  uniforms: NotchUniforms,
  q: Quality,
): WrappedBinding | null {
  const original = mesh.material as DuckMaterial | null;
  if (!original || !original.isMeshStandardMaterial || typeof original.clone !== 'function') {
    return null;
  }

  uniforms.uNotchLow.value = q === 'low' ? 1 : 0;

  const wrapped = original.clone();
  // Share dynamic color/emissive objects so theatre.apply() updates continue flowing transparently.
  if (original.color !== undefined) wrapped.color = original.color;
  if (original.emissive !== undefined) wrapped.emissive = original.emissive;

  const prevOnBeforeRender = original.onBeforeRender;
  wrapped.onBeforeRender = function (...args: unknown[]) {
    if (typeof prevOnBeforeRender === 'function') {
      prevOnBeforeRender.apply(this, args);
    }
    wrapped.emissiveIntensity = original.emissiveIntensity;
    wrapped.metalness = original.metalness;
    wrapped.roughness = original.roughness;
    wrapped.opacity = original.opacity;
    if (original.map !== undefined) wrapped.map = original.map;
    if (original.bumpMap !== undefined) wrapped.bumpMap = original.bumpMap;
    if (original.roughnessMap !== undefined) wrapped.roughnessMap = original.roughnessMap;
  };

  const prevCacheKey =
    typeof original.customProgramCacheKey === 'function'
      ? original.customProgramCacheKey.bind(original)
      : () => '';
  wrapped.customProgramCacheKey = () => `${prevCacheKey()}/ttk/notch-light/1/${role}`;

  const prevOnBeforeCompile =
    typeof original.onBeforeCompile === 'function'
      ? original.onBeforeCompile.bind(original)
      : undefined;

  const fragBlock = buildFragmentBody(role);
  wrapped.onBeforeCompile = (shader: DuckShader, renderer: unknown) => {
    // Chain upstream hooks first (Patina, A26/A27 touchShade, etc.).
    if (prevOnBeforeCompile) prevOnBeforeCompile(shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    if (!shader.vertexShader.includes('vNotchPos')) {
      shader.vertexShader = VERT_HEADER + shader.vertexShader.replace('#include <begin_vertex>', VERT_BODY);
    }
    const decl =
      'varying vec3 vNotchPos;\n' +
      'uniform float uNotchStory;\n' +
      'uniform float uNotchPresent;\n' +
      'uniform float uNotchLow;\n';
    shader.fragmentShader =
      (shader.fragmentShader.includes('vNotchPos') ? '' : decl) +
      shader.fragmentShader.replace('#include <opaque_fragment>', `${fragBlock}\n#include <opaque_fragment>`);
  };

  mesh.material = wrapped;
  let disposed = false;

  return {
    use(active: boolean) {
      // A clone has a new material id. Even at zero strength this can change
      // the sort order of coplanar details. Leave the old order untouched
      // outside the shot, without overwriting an intervening material owner.
      if (disposed) return;
      if (active && mesh.material === original) mesh.material = wrapped;
      if (!active && mesh.material === wrapped) mesh.material = original;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (mesh.material === wrapped) mesh.material = original;
      wrapped.dispose();
    },
  };
}
