/** Pure geometry & chamfer helpers for A12 1873 Parisian service lane (`src/laneway`).
 *  Reuses pure primitives from `src/brigade/geom` (read-only). Zero DOM or allocations in render loops. */
import {
  BoxGeometry,
  BufferGeometry,
  ExtrudeGeometry,
  Shape,
  Vector3,
} from 'three';
import { colorizeGeo, mergeColored } from '../brigade/geom';

/** Build a real beveled/chamfered stone block (depth along X, height along Y, width along Z)
 *  with angled edge facets that catch raking gaslight and dawn sky (avoids flat sterile boxes). */
export function makeBeveledStone(
  depthX: number,
  heightY: number,
  widthZ: number,
  bevel: number,
  cx: number,
  cy: number,
  cz: number,
  colorHex: number,
): BufferGeometry {
  const b = Math.min(bevel, depthX * 0.28, heightY * 0.28, widthZ * 0.28);
  if (b <= 0.001) {
    const raw = new BoxGeometry(depthX, heightY, widthZ);
    raw.translate(cx, cy, cz);
    return colorizeGeo(raw, colorHex);
  }
  const hw = Math.max(0.002, widthZ * 0.5 - b);
  const hh = Math.max(0.002, heightY * 0.5 - b);
  const s = new Shape();
  s.moveTo(-hw, -hh);
  s.lineTo(hw, -hh);
  s.lineTo(hw, hh);
  s.lineTo(-hw, hh);
  s.closePath();

  const innerDepth = Math.max(0.002, depthX - 2 * b);
  const g = new ExtrudeGeometry(s, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 1,
    curveSegments: 1,
  });
  // Extrude runs along +Z with shape in XY; rotate so extrusion runs along +X, width along Z, height along Y
  g.translate(0, 0, -innerDepth * 0.5);
  g.rotateY(Math.PI * 0.5);
  g.translate(cx, cy, cz);
  return colorizeGeo(g, colorHex);
}

/** Build a south-facing beveled stone block (width along X, height along Y, depth along Z). */
export function makeBeveledStoneZ(
  widthX: number,
  heightY: number,
  depthZ: number,
  bevel: number,
  cx: number,
  cy: number,
  cz: number,
  colorHex: number,
): BufferGeometry {
  const b = Math.min(bevel, widthX * 0.28, heightY * 0.28, depthZ * 0.28);
  if (b <= 0.001) {
    const raw = new BoxGeometry(widthX, heightY, depthZ);
    raw.translate(cx, cy, cz);
    return colorizeGeo(raw, colorHex);
  }
  const hw = Math.max(0.002, widthX * 0.5 - b);
  const hh = Math.max(0.002, heightY * 0.5 - b);
  const s = new Shape();
  s.moveTo(-hw, -hh);
  s.lineTo(hw, -hh);
  s.lineTo(hw, hh);
  s.lineTo(-hw, hh);
  s.closePath();

  const innerDepth = Math.max(0.002, depthZ - 2 * b);
  const g = new ExtrudeGeometry(s, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 1,
    curveSegments: 1,
  });
  g.translate(cx, cy, cz - innerDepth * 0.5);
  return colorizeGeo(g, colorHex);
}

/** Build an arched ring of wedged stone voussoirs projecting +X from wallX, centered at (wallX, cy, cz). */
export function makeArchVoussoirs(
  wallX: number,
  cy: number,
  cz: number,
  innerR: number,
  outerR: number,
  depthX: number,
  count: number,
  baseColor: number,
  keystoneColor: number,
  embedX = 0.03,
): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const midIdx = Math.floor(count / 2);
  for (let i = 0; i < count; i++) {
    const isKey = i === midIdx;
    const a0 = (i / count) * Math.PI + 0.008;
    const a1 = ((i + 1) / count) * Math.PI - 0.008;
    const rIn = isKey ? innerR - 0.012 : innerR;
    const rOut = isKey ? outerR + 0.095 : outerR + (i % 2 === 0 ? 0.025 : -0.015);
    const d = isKey ? depthX + 0.055 : depthX;

    const s = new Shape();
    s.moveTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
    s.lineTo(Math.cos(a0) * rOut, Math.sin(a0) * rOut);
    s.lineTo(Math.cos(a1) * rOut, Math.sin(a1) * rOut);
    s.lineTo(Math.cos(a1) * rIn, Math.sin(a1) * rIn);
    s.closePath();

    const g = new ExtrudeGeometry(s, {
      depth: d + embedX,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.008,
      bevelSegments: 1,
    });
    g.rotateY(Math.PI * 0.5);
    g.translate(wallX - embedX, cy, cz);
    parts.push(colorizeGeo(g, isKey ? keystoneColor : baseColor));
  }
  return mergeColored(parts);
}

/** Build a tapered beveled flat-arch lintel (plate-bande) over a rectangular service doorway. */
export function makeFlatArchLintel(
  wallX: number,
  bottomY: number,
  cz: number,
  spanZ: number,
  heightY: number,
  depthX: number,
  count: number,
  baseColor: number,
  keystoneColor: number,
  embedX = 0.03,
): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const midIdx = Math.floor(count / 2);
  const segW = spanZ / count;
  for (let i = 0; i < count; i++) {
    const isKey = i === midIdx;
    const z0 = -spanZ * 0.5 + i * segW + 0.006;
    const z1 = z0 + segW - 0.012;
    const skew = ((i + 0.5) / count - 0.5) * 0.09;
    const h = isKey ? heightY + 0.11 : heightY;
    const y0 = isKey ? bottomY - 0.03 : bottomY;
    const d = isKey ? depthX + 0.048 : depthX + (i % 2 === 0 ? 0.008 : 0);

    const s = new Shape();
    s.moveTo(z0, y0);
    s.lineTo(z1, y0);
    s.lineTo(z1 + skew, y0 + h);
    s.lineTo(z0 + skew * 0.9, y0 + h);
    s.closePath();

    const g = new ExtrudeGeometry(s, {
      depth: d + embedX,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.007,
      bevelSegments: 1,
    });
    g.rotateY(Math.PI * 0.5);
    g.translate(wallX - embedX, 0, cz);
    parts.push(colorizeGeo(g, isKey ? keystoneColor : baseColor));
  }
  return mergeColored(parts);
}

/** Build a curved wrought-iron chasse-roues wheel-guard cone/egg hugging the doorway jamb base. */
export function makeWheelGuard(
  wallX: number,
  cz: number,
  heightY: number,
  radius: number,
  colorHex: number,
): BufferGeometry {
  const s = new Shape();
  s.moveTo(0, 0);
  s.lineTo(radius, 0);
  s.quadraticCurveTo(radius * 0.96, heightY * 0.62, 0.045, heightY);
  s.lineTo(0, heightY);
  s.closePath();
  const g = new ExtrudeGeometry(s, {
    depth: radius * 1.15,
    bevelEnabled: true,
    bevelThickness: 0.024,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  g.translate(0, 0, -radius * 0.575);
  // Shift up by bevelSize (0.018) so the beveled base rests flush on y = 0.000 (never sinks below paves)
  g.translate(wallX - 0.03, 0.018, cz);
  return colorizeGeo(g, colorHex);
}

/** Compute an outward-facing box normal-mapped UV scaling helper without mutating shared objects. */
export const _tmpVec = new Vector3();
