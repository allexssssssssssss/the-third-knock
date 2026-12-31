import { BufferGeometry, Float32BufferAttribute } from 'three';

type Surface = (u: number, v: number) => [number, number, number];

/** One indexed shell per batch. Longitudinal u runs from 0 to 1, transverse
 * v from -1 to +1. The cut edges have separate normals from the two faces. */
function strip(length: number, width: number, thickness: number, surface: Surface): BufferGeometry {
  const xyz: number[] = [], uv: number[] = [], indices: number[] = [];
  const stride = width + 1, face = stride * (length + 1);
  for (let i = 0; i <= length; i++) {
    for (let j = 0; j <= width; j++) {
      const u = i / length, v = j / width;
      const [x, y, z] = surface(u, v * 2 - 1);
      xyz.push(x, y, z);
      uv.push(u, v * 0.26);
    }
  }
  for (let a = 0; a < face; a++) {
    xyz.push(xyz[a*3], xyz[a*3+1] - thickness, xyz[a*3+2]);
    uv.push(uv[a*2], uv[a*2+1]);
  }
  // Follow the winding of the upper skin. Each rim quad shares an edge
  // with both skins, but no normals with either, even along a torn end.
  function rim(a: number, b: number): void {
    const n = xyz.length / 3;
    for (const p of [a, a + face, b, b + face]) {
      xyz.push(xyz[p*3], xyz[p*3+1], xyz[p*3+2]);
    }
    uv.push(0, 0, 0, thickness, 0.16, 0, 0.16, thickness);
    indices.push(n, n+1, n+2, n+2, n+1, n+3);
  }
  for (let i = 0; i < length; i++) {
    for (let j = 0; j < width; j++) {
      const a = i * stride + j, b = a + stride, c = a + face, d = b + face;
      indices.push(a, a+1, b, b, a+1, b+1, c, d, c+1, d, d+1, c+1);
      if (i === 0) rim(a, a+1);
      if (i === length-1) rim(b+1, b);
      if (j === 0) rim(b, a);
      if (j === width-1) rim(a+1, b+1);
    }
  }
  const geometry = new BufferGeometry();
  // The rest of the vertices are duplicates for hard-edged rim normals.
  geometry.userData.skinVertices = 2 * face;
  geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** A sheared end, a deep split at the other and a gathered hem. The folds
 * cross the strip obliquely to catch the light as the whole piece tumbles. */
export function tornVelvet(high: boolean): BufferGeometry {
  return strip(high ? 7 : 5, high ? 4 : 3, 0.026, (u, v) => {
    const wave = 2 * Math.PI * u;
    const notch = 0.14 * Math.max(0, 1 - Math.abs(v - 0.45) * 2.2);
    // Both cuts recede into the original length so a torn tongue cannot
    // reach the swept space in front of the stage after it has landed.
    const x = u - 0.5 + (u === 0 ? 0.056 + 0.035*v + 0.021*Math.cos(7*v) : 0)
      - (u === 1 ? notch + 0.011 * (1 + v) : 0);
    const y = 0.33 * Math.sin(wave + 0.9*v) + 0.16 * Math.cos(5.1*v + 2.3*u)
      + 0.17 * v * Math.cos(wave * 0.5);
    const z = 0.044 * Math.sin(wave - 0.7) + v * (0.117 - 0.037*u + 0.018*Math.cos(2*wave));
    return [x, y, z];
  });
}

/** A broken gilded scroll with an open centre and a raised central rib.
 * The outer cut swells into a leaf, then narrows towards the hooked tip. */
export function brokenGilt(high: boolean): BufferGeometry {
  return strip(high ? 10 : 6, 2, 0.046, (u, v) => {
    const angle = 4.64 * u - 2.35;
    const leaf = Math.sin(Math.PI * u);
    const breadth = 0.058 * (1 - u) + 0.022 + 0.057 * leaf;
    const r = 0.46 - 0.24 * u - breadth * v;
    return [r * Math.cos(angle) - 0.02,
      0.055 * (1 - Math.abs(v)) + 0.041 * Math.sin(angle * 1.6),
      1.36 * r * Math.sin(angle) + 0.07];
  });
}
