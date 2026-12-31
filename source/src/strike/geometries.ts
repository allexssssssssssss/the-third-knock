/**
 * Procedural geometries and custom matte flake shader for the P18 strike system.
 * ZERO file textures, ZERO additive glow, ZERO DOM dependencies.
 */
import {
  BufferAttribute,
  BufferGeometry,
  NormalBlending,
  ShaderMaterial,
  Sphere,
  Vector3,
} from 'three';
import type { Quality } from '../contracts/index';
import { NOTCH_X, NOTCH_Y, NOTCH_Z } from './rail';

const BOUND_SPHERE = new Sphere(new Vector3(NOTCH_X, NOTCH_Y, NOTCH_Z), 1.45);

function finalize(geo: BufferGeometry): BufferGeometry {
  geo.computeVertexNormals();
  geo.boundingSphere = BOUND_SPHERE.clone();
  return geo;
}

/**
 * Curved, gently twisted wood-shaving ribbon (unit scale ≈ 1 m, scaled to mm-cm per instance).
 * `high`: 6 segments -> 12 triangles; `low`: 4 segments -> 8 triangles.
 */
export function createWoodCurlGeometry(quality: Quality): BufferGeometry {
  const segs = quality === 'high' ? 6 : 4;
  const positions: number[] = [];
  const indices: number[] = [];
  const uvs: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const angle = -0.35 + t * Math.PI * 1.48;
    const r = 0.36 + 0.14 * t;
    const cx = Math.cos(angle) * r - 0.12;
    const cy = Math.sin(angle) * r;
    const cz = (t - 0.5) * 0.42;
    const halfW = 0.14 * (0.35 + 0.65 * Math.sin(t * Math.PI));
    const twist = (t - 0.5) * 0.7;
    const tx = Math.sin(twist) * 0.35;
    const tz = Math.cos(twist);

    positions.push(cx - tx * halfW, cy, cz - tz * halfW);
    positions.push(cx + tx * halfW, cy, cz + tz * halfW);
    uvs.push(t, 0, t, 1);

    if (i < segs) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geo.setIndex(indices);
  return finalize(geo);
}

/**
 * Irregular beveled splinter wedge for fresh wood chips.
 * `high`: 10 triangles; `low`: 6 triangles.
 */
export function createWoodChipGeometry(quality: Quality): BufferGeometry {
  const positions =
    quality === 'high'
      ? new Float32Array([
          // tapered splinter prism with asymmetric nose
          -0.65, -0.10, -0.16,
           0.52, -0.08, -0.22,
           0.68,  0.00,  0.04,
           0.46,  0.11,  0.19,
          -0.58,  0.12,  0.15,
          -0.70, -0.02, -0.02,
          -0.05,  0.18, -0.04,
        ])
      : new Float32Array([
          -0.65, -0.11, -0.18,
           0.62, -0.09, -0.12,
           0.54,  0.11,  0.18,
          -0.52,  0.12,  0.16,
           0.00,  0.16, -0.02,
        ]);

  const indices =
    quality === 'high'
      ? [
          // top facet ring
          0, 5, 4,  4, 5, 6,  4, 6, 3,  3, 6, 2,  2, 6, 1,  1, 6, 0,
          // bottom faces
          0, 1, 2,  0, 2, 3,  0, 3, 4,  0, 4, 5,
        ]
      : [
          0, 1, 4,  1, 2, 4,  2, 3, 4,  3, 0, 4,
          0, 3, 2,  0, 2, 1,
        ];

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return finalize(geo);
}

/**
 * Thin irregular 5-sided speck for tarnished worn gilt micro-flakes (6 tris).
 */
export function createGiltFlakeGeometry(): BufferGeometry {
  const positions = new Float32Array([
    0.0,  0.03, 0.0,
    0.48, 0.01, -0.18,
    0.31, -0.02, 0.42,
   -0.28, 0.01, 0.46,
   -0.49, -0.02, -0.08,
   -0.16, 0.02, -0.44,
  ]);
  const indices = [
    0, 1, 2,
    0, 2, 3,
    0, 3, 4,
    0, 4, 5,
    0, 5, 1,
    1, 4, 2,
  ];
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return finalize(geo);
}

/**
 * Thin broken jagged charcoal wafer with brittle fractured rim.
 * `high`: 12 triangles; `low`: 8 triangles.
 */
export function createCharPlateGeometry(quality: Quality): BufferGeometry {
  const ringPts: [number, number, number][] =
    quality === 'high'
      ? [
          [ 0.56,  0.04, -0.12],
          [ 0.34, -0.03,  0.40],
          [ 0.02,  0.05,  0.52],
          [-0.42, -0.02,  0.34],
          [-0.58,  0.03, -0.06],
          [-0.24, -0.04, -0.46],
        ]
      : [
          [ 0.56,  0.04, -0.10],
          [ 0.16, -0.03,  0.48],
          [-0.48,  0.02,  0.26],
          [-0.30, -0.04, -0.44],
        ];
  const n = ringPts.length;
  const positions: number[] = [0, 0.07, 0, 0, -0.07, 0]; // top center = 0, bottom center = 1
  for (const [x, y, z] of ringPts) {
    positions.push(x, y, z);
  }
  const indices: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = 2 + i;
    const b = 2 + ((i + 1) % n);
    indices.push(0, b, a);
    indices.push(1, a, b);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setIndex(indices);
  return finalize(geo);
}

/**
 * Asymmetric angular charcoal crumb falling faster than dispersed ash.
 * `high`: 8 triangles; `low`: 6 triangles.
 */
export function createCharCrumbGeometry(quality: Quality): BufferGeometry {
  if (quality === 'low') {
    const positions = new Float32Array([
       0.48,  0.02,  0.00,
      -0.38,  0.06,  0.34,
      -0.30, -0.08, -0.42,
       0.04,  0.44,  0.06,
      -0.06, -0.42,  0.04,
    ]);
    const indices = [
      0, 3, 1,  1, 3, 2,  2, 3, 0,
      1, 4, 0,  2, 4, 1,  0, 4, 2,
    ];
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(positions, 3));
    geo.setIndex(indices);
    return finalize(geo);
  }
  const positions = new Float32Array([
     0.02,  0.46,  0.04, // 0 top
    -0.04, -0.44, -0.02, // 1 bottom
     0.50,  0.04,  0.08, // 2
     0.08, -0.08,  0.46, // 3
    -0.46,  0.08,  0.02, // 4
    -0.08, -0.04, -0.44, // 5
  ]);
  const indices = [
    0, 3, 2,  0, 4, 3,  0, 5, 4,  0, 2, 5,
    1, 2, 3,  1, 3, 4,  1, 4, 5,  1, 5, 2,
  ];
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return finalize(geo);
}

const MOTE_VERT = `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
attribute float aSeed;
uniform float uPixelScale;
varying float vAlpha;
varying vec3 vColor;
varying float vSeed;
void main() {
  vAlpha = aAlpha;
  vColor = aColor;
  vSeed = aSeed;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float dist = max(0.08, -mv.z);
  gl_PointSize = clamp(aSize * uPixelScale / dist, 1.0, 26.0);
  gl_Position = projectionMatrix * mv;
}
`;

const MOTE_FRAG = `
varying float vAlpha;
varying vec3 vColor;
varying float vSeed;
void main() {
  if (vAlpha <= 0.004) discard;
  vec2 q = gl_PointCoord - 0.5;
  float ang = vSeed * 6.2831853;
  float cs = cos(ang), sn = sin(ang);
  vec2 r = vec2(cs * q.x - sn * q.y, sn * q.x + cs * q.y);
  r.x *= 1.0 + 0.72 * fract(vSeed * 17.3);
  r.y *= 1.0 + 0.58 * fract(vSeed * 31.7);
  float d = length(r);
  float mask = 1.0 - smoothstep(0.06, 0.49, d);
  float a = mask * vAlpha;
  if (a <= 0.004) discard;
  gl_FragColor = vec4(vColor, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createMoteMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: MOTE_VERT,
    fragmentShader: MOTE_FRAG,
    uniforms: {
      uPixelScale: { value: 520 },
    },
    transparent: true,
    depthWrite: false,
    blending: NormalBlending,
  });
}

export type StrikeShapeKind = 'woodCurl' | 'woodChip' | 'giltFlake' | 'charPlate' | 'charCrumb';

/**
 * Pure vertex extractor returning the unique local-space (x, y, z) vertices of the
 * exact geometry used for instanced rendering, without creating GPU resources.
 */
export function getSupportVertices(kind: StrikeShapeKind, quality: Quality): Float32Array {
  let geo: BufferGeometry;
  switch (kind) {
    case 'woodCurl': geo = createWoodCurlGeometry(quality); break;
    case 'woodChip': geo = createWoodChipGeometry(quality); break;
    case 'giltFlake': geo = createGiltFlakeGeometry(); break;
    case 'charPlate': geo = createCharPlateGeometry(quality); break;
    case 'charCrumb': geo = createCharCrumbGeometry(quality); break;
  }
  const pos = geo.getAttribute('position');
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    out[i * 3] = pos.getX(i);
    out[i * 3 + 1] = pos.getY(i);
    out[i * 3 + 2] = pos.getZ(i);
  }
  geo.dispose();
  return out;
}

/**
 * Extended collision sample set: all unique geometry vertices PLUS midpoints (and
 * quarter-points on very long spans) of edges longer than 0.35 local units, so convex
 * rail crowns and chisel bevels never cut through long flat plate/chip edges.
 */
export function getCollisionSamples(kind: StrikeShapeKind, quality: Quality): Float32Array {
  let geo: BufferGeometry;
  switch (kind) {
    case 'woodCurl': geo = createWoodCurlGeometry(quality); break;
    case 'woodChip': geo = createWoodChipGeometry(quality); break;
    case 'giltFlake': geo = createGiltFlakeGeometry(); break;
    case 'charPlate': geo = createCharPlateGeometry(quality); break;
    case 'charCrumb': geo = createCharCrumbGeometry(quality); break;
  }
  const pos = geo.getAttribute('position');
  const idx = geo.getIndex();
  const coords: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    coords.push(pos.getX(i), pos.getY(i), pos.getZ(i));
  }
  if (idx) {
    const seen = new Set<number>();
    const addEdge = (a: number, b: number) => {
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      const key = lo * 1024 + hi;
      if (seen.has(key)) return;
      seen.add(key);
      const ax = pos.getX(lo), ay = pos.getY(lo), az = pos.getZ(lo);
      const bx = pos.getX(hi), by = pos.getY(hi), bz = pos.getZ(hi);
      const len = Math.hypot(bx - ax, by - ay, bz - az);
      if (len > 0.35) {
        coords.push((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
        if (len > 0.72) {
          coords.push(ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25, az * 0.75 + bz * 0.25);
          coords.push(ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75, az * 0.25 + bz * 0.75);
        }
      }
    };
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
      addEdge(a, b);
      addEdge(b, c);
      addEdge(c, a);
    }
  }
  geo.dispose();
  return new Float32Array(coords);
}

export function createMoteGeometry(
  count: number,
  sizes: Float32Array,
  colors: Float32Array,
  seeds: Float32Array,
): BufferGeometry {
  const geo = new BufferGeometry();
  const pos = new Float32Array(count * 3);
  const alpha = new Float32Array(count);
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('aAlpha', new BufferAttribute(alpha, 1));
  geo.setAttribute('aSize', new BufferAttribute(sizes, 1));
  geo.setAttribute('aColor', new BufferAttribute(colors, 3));
  geo.setAttribute('aSeed', new BufferAttribute(seeds, 1));
  geo.boundingSphere = BOUND_SPHERE.clone();
  return geo;
}
