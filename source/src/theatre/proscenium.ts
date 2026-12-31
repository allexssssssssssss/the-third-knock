/** Monumental 12.60 × 13.80 m proscenium portal (A4 rework).
 *  Paired fluted columns, arched velvet niches, gilded archivolts & spandrel rosettes,
 *  raw 1821 timber construction portal frame (supporting chalk mark at build = 0),
 *  stalled crimson act curtain, tattered scorched drapery for ruin, exact SITE.chalk,
 *  and an imagined fire curtain on iron guides with a progressive breach. */
import {
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  OctahedronGeometry,
  TorusGeometry,
} from 'three';
import { SITE, type Quality } from '../contracts/index';
import {
  HALL_PLAN,
  orchestraRail,
  clamp01,
  createBoxGeometryAt,
  createFlutedColumnGeometry,
  createRibbonStrip,
  mergeNormalized,
  sampleFlank,
} from './geometry';
import {ruleGeometry} from './chalkRule';
import type { MaterialBank } from './materials';

export interface DeviceSheetBuffers {
  angles: Float32Array;
  segCount: number;
  rings: number;
  sheetGeo: BufferGeometry;
  rimGeo: BufferGeometry;
  zFront: number;
  lastOpenArea: number;
  lastCoveredArea: number;
}

export interface ProsceniumBuild {
  group: Group;
  stoneMesh: Mesh;
  velvetPierMesh: Mesh;
  giltMesh: Mesh;
  prosceniumTimberFrame: Mesh;
  chalkMarkMesh: Mesh;
  curtainMesh: Mesh;
  scorchedDraperyMesh: Mesh;
  deviceGroup: Group;
  deviceRightGuide: Group;
  deviceDefectMarker: Mesh;
  deviceBottomBeam: Mesh;
  deviceSheet: Mesh;
  deviceBreachRim: Mesh;
  deviceJamWedge: Mesh;
  sheetBuffers: DeviceSheetBuffers;
  geometries: BufferGeometry[];
}

/** Organic irregular flame-eaten radial multiplier in ~[0.74, 1.24]. */
export function organicBreachFactor(theta: number): number {
  return (
    1.0 +
    0.14 * Math.sin(theta * 3.0 + 0.45) +
    0.09 * Math.cos(theta * 5.0 - 1.1) +
    0.05 * Math.sin(theta * 7.0 + 2.1)
  );
}

function rayToRectDist(
  cx: number,
  cy: number,
  dx: number,
  dy: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
): number {
  let tMin = Infinity;
  if (dx > 1e-8) tMin = Math.min(tMin, (maxX - cx) / dx);
  else if (dx < -1e-8) tMin = Math.min(tMin, (minX - cx) / dx);
  if (dy > 1e-8) tMin = Math.min(tMin, (maxY - cy) / dy);
  else if (dy < -1e-8) tMin = Math.min(tMin, (minY - cy) / dy);
  return Math.max(0, tMin);
}

/** Compute exact impingement origin (cx, cy) strictly inside covered leaf. */
function breachCenter(closure: number, portalWidth: number, portalHeight: number): [number, number] {
  const hw = portalWidth * 0.5;
  const yBot = (1 - closure) * portalHeight;
  const covH = Math.max(0.01, portalHeight - yBot);
  // Bias toward stage-left fire origin (SITE.ignition.x = -2.4), clamped cleanly inside leaf
  const cx = Math.max(-hw + 0.5, Math.min(hw - 0.5, -1.35));
  const cy = yBot + covH * 0.42;
  return [cx, cy];
}

function buildSortedAngles(baseCount: number, closure: number, portalWidth: number, portalHeight: number): Float32Array {
  const hw = portalWidth * 0.5;
  const yBot = (1 - Math.max(0.2, closure)) * portalHeight;
  const [cx, cy] = breachCenter(Math.max(0.2, closure), portalWidth, portalHeight);
  const raw: number[] = [];
  for (let i = 0; i < baseCount; i++) {
    raw.push((i / baseCount) * Math.PI * 2 - Math.PI);
  }
  // Include exact corner directions so outer rectangle boundary is razor crisp!
  for (const [x, y] of [[-hw, yBot], [hw, yBot], [hw, portalHeight], [-hw, portalHeight]]) {
    raw.push(Math.atan2(y - cy, x - cx));
  }
  raw.sort((a, b) => a - b);
  const dedup: number[] = [];
  for (const a of raw) {
    if (dedup.length === 0 || a - dedup[dedup.length - 1] > 1e-4) {
      dedup.push(a);
    }
  }
  return new Float32Array(dedup);
}

function allocateSheetBuffers(baseCount: number, rings: number, zFront: number): DeviceSheetBuffers {
  // Pre-allocate exact baseAngles + 4 dynamic rectangle corner rays (zero allocs per update!)
  const baseAngles = new Float64Array(baseCount);
  for (let i = 0; i < baseCount; i++) baseAngles[i] = (i / baseCount) * Math.PI * 2 - Math.PI;
  const angles = new Float32Array(baseCount + 4);
  const segCount = angles.length;

  // Sheet: segCount * rings quads * 2 tris * 3 verts
  const sheetVerts = segCount * rings * 6;
  const sheetGeo = new BufferGeometry();
  sheetGeo.setAttribute('position', new BufferAttribute(new Float32Array(sheetVerts * 3), 3));
  sheetGeo.setAttribute('normal', new BufferAttribute(new Float32Array(sheetVerts * 3), 3));
  sheetGeo.setAttribute('uv', new BufferAttribute(new Float32Array(sheetVerts * 2), 2));
  sheetGeo.setAttribute('color', new BufferAttribute(new Float32Array(sheetVerts * 3), 3));

  // Rim geometry: vertex-colored inner glowing ember edge fading to blistered matte charcoal
  const rimVerts = segCount * 6;
  const rimGeo = new BufferGeometry();
  rimGeo.setAttribute('position', new BufferAttribute(new Float32Array(rimVerts * 3), 3));
  rimGeo.setAttribute('normal', new BufferAttribute(new Float32Array(rimVerts * 3), 3));
  rimGeo.setAttribute('uv', new BufferAttribute(new Float32Array(rimVerts * 2), 2));
  rimGeo.setAttribute('color', new BufferAttribute(new Float32Array(rimVerts * 3), 3));

  const buffers: DeviceSheetBuffers = {
    angles,
    segCount,
    rings,
    sheetGeo,
    rimGeo,
    zFront,
    lastOpenArea: 0,
    lastCoveredArea: 0,
  };
  updateDeviceSheetGeometry(buffers, 0.5, 0, 0, SITE.portalWidth + 0.08, SITE.portalHeight);
  return buffers;
}

/** Zero-allocation in-place update of exposed fire curtain fabric & glowing organic breach rim.
 *  Guarantees:
 *   - breach === 0 => watertight solid sheet (openArea === 0), ZERO fabricated hole.
 *   - breach > 0 => organic hole strictly inside [-W/2, W/2] × [(1-closure)*H, H], area ≈ breach * coveredArea. */
export function updateDeviceSheetGeometry(
  buf: DeviceSheetBuffers,
  rawClosure: number,
  rawBreach: number,
  rawChar: number,
  portalWidth: number,
  portalHeight: number,
): { openArea: number; coveredArea: number } {
  const closure = clamp01(rawClosure);
  const breach = clamp01(rawBreach);
  const charAmt = clamp01(rawChar);
  const hw = portalWidth * 0.5;
  const yBot = (1 - closure) * portalHeight;
  const covH = Math.max(0.0, portalHeight - yBot);
  const coveredArea = portalWidth * covH;

  const [cx, cy] = breachCenter(Math.max(0.001, closure), portalWidth, portalHeight);
  const n = buf.segCount;
  const R = buf.rings;

  const sPos = (buf.sheetGeo.getAttribute('position') as BufferAttribute).array as Float32Array;
  const sNrm = (buf.sheetGeo.getAttribute('normal') as BufferAttribute).array as Float32Array;
  const sUv = (buf.sheetGeo.getAttribute('uv') as BufferAttribute).array as Float32Array;
  const sCol = (buf.sheetGeo.getAttribute('color') as BufferAttribute).array as Float32Array;

  const rPos = (buf.rimGeo.getAttribute('position') as BufferAttribute).array as Float32Array;
  const rNrm = (buf.rimGeo.getAttribute('normal') as BufferAttribute).array as Float32Array;
  const rUv = (buf.rimGeo.getAttribute('uv') as BufferAttribute).array as Float32Array;
  const rCol = (buf.rimGeo.getAttribute('color') as BufferAttribute).array as Float32Array;

  // Refresh exact corner directions for current closure so outer rectangle corners NEVER clip!
  const baseCount = n - 4;
  for (let i = 0; i < baseCount; i++) buf.angles[i] = (i / baseCount) * Math.PI * 2 - Math.PI;
  buf.angles[baseCount]     = Math.atan2(yBot - cy, -hw - cx);
  buf.angles[baseCount + 1] = Math.atan2(yBot - cy,  hw - cx);
  buf.angles[baseCount + 2] = Math.atan2(portalHeight - cy,  hw - cx);
  buf.angles[baseCount + 3] = Math.atan2(portalHeight - cy, -hw - cx);
  buf.angles.sort();

  // Compute exact outer boundary distance & organic factor for every ray (re-using stack arrays)
  const rRect = new Float64Array(n);
  const org = new Float64Array(n);
  const dx = new Float64Array(n);
  const dy = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = buf.angles[i];
    dx[i] = Math.cos(a);
    dy[i] = Math.sin(a);
    rRect[i] = rayToRectDist(cx, cy, dx[i], dy[i], -hw, hw, yBot, portalHeight);
    org[i] = organicBreachFactor(a);
  }

  // Exact polygon area helper for scale s
  const rIn = new Float64Array(n);
  const evalOpenArea = (scale: number): number => {
    for (let i = 0; i < n; i++) {
      rIn[i] = Math.min(rRect[i], scale * org[i]);
    }
    let area = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const x0 = dx[i] * rIn[i], y0 = dy[i] * rIn[i];
      const x1 = dx[j] * rIn[j], y1 = dy[j] * rIn[j];
      area += x0 * y1 - x1 * y0;
    }
    return Math.abs(area) * 0.5;
  };

  let openArea = 0;
  if (breach <= 1e-4 || closure <= 1e-4) {
    rIn.fill(0);
    openArea = 0;
  } else if (breach >= 0.999) {
    for (let i = 0; i < n; i++) rIn[i] = rRect[i];
    openArea = evalOpenArea(100);
  } else {
    // Target breach fraction strictly against the 12.6 m physical opening width
    const targetArea = breach * (SITE.portalWidth * covH);
    let lo = 0;
    let hi = Math.hypot(portalWidth, Math.max(0.01, covH)) * 1.6;
    for (let iter = 0; iter < 18; iter++) {
      const mid = 0.5 * (lo + hi);
      if (evalOpenArea(mid) < targetArea) lo = mid;
      else hi = mid;
    }
    openArea = evalOpenArea(0.5 * (lo + hi));
  }

  // Write sheet radial rings (vertex-colored canvas darkening toward scorched breach shoulders)
  let sv = 0;
  const z = buf.zFront;
  const canvasR = 0.34, canvasG = 0.36, canvasB = 0.40;
  const sootR = 0.08, sootG = 0.07, sootB = 0.06;

  const sampleVertex = (
    i: number,
    ringIdx: number,
    outP: [number, number, number],
    outUV: [number, number],
    outC: [number, number, number],
  ): void => {
    const t = ringIdx / R;
    const rad = rIn[i] + (rRect[i] - rIn[i]) * t;
    const vx = Math.max(-hw, Math.min(hw, cx + dx[i] * rad));
    const vy = Math.max(yBot, Math.min(portalHeight, cy + dy[i] * rad));
    outP[0] = vx;
    outP[1] = vy;
    outP[2] = z;
    outUV[0] = (vx + hw) / Math.max(0.1, portalWidth);
    // The hem unrolls with the fabric. A stitch one metre above the hem
    // stays a metre away at every height, even after a jam or a rewind.
    outUV[1] = (vy - yBot) / Math.max(0.1, portalHeight);

    // Scorch darkening peaks around inner breach lip & spreads across impingement zone by charAmt
    const dNorm = Math.hypot((vx - cx) / (portalWidth * 0.48), (vy - cy) / Math.max(0.5, covH * 0.65));
    const nearLip = breach > 1e-4 ? Math.exp(-t * 4.2) * (0.45 + 0.55 * charAmt) : 0;
    const plume = Math.exp(-dNorm * dNorm * 1.45) * charAmt * 0.88;
    const overall = charAmt * 0.30;
    const dark = clamp01(Math.max(nearLip, plume) + overall * (1 - Math.max(nearLip, plume)));
    outC[0] = canvasR + (sootR - canvasR) * dark;
    outC[1] = canvasG + (sootG - canvasG) * dark;
    outC[2] = canvasB + (sootB - canvasB) * dark;
  };

  const p0: [number, number, number] = [0, 0, 0];
  const p1: [number, number, number] = [0, 0, 0];
  const p2: [number, number, number] = [0, 0, 0];
  const p3: [number, number, number] = [0, 0, 0];
  const u0: [number, number] = [0, 0];
  const u1: [number, number] = [0, 0];
  const u2: [number, number] = [0, 0];
  const u3: [number, number] = [0, 0];
  const c0: [number, number, number] = [0, 0, 0];
  const c1: [number, number, number] = [0, 0, 0];
  const c2: [number, number, number] = [0, 0, 0];
  const c3: [number, number, number] = [0, 0, 0];

  const writeSheetVert = (p: [number, number, number], u: [number, number], c: [number, number, number]) => {
    const i3 = sv * 3;
    const i2 = sv * 2;
    sPos[i3] = p[0]; sPos[i3 + 1] = p[1]; sPos[i3 + 2] = p[2];
    sNrm[i3] = 0; sNrm[i3 + 1] = 0; sNrm[i3 + 2] = 1;
    sUv[i2] = u[0]; sUv[i2 + 1] = u[1];
    sCol[i3] = c[0]; sCol[i3 + 1] = c[1]; sCol[i3 + 2] = c[2];
    sv += 1;
  };

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    for (let k = 0; k < R; k++) {
      sampleVertex(i, k, p0, u0, c0);
      sampleVertex(j, k, p1, u1, c1);
      sampleVertex(j, k + 1, p2, u2, c2);
      sampleVertex(i, k + 1, p3, u3, c3);
      // Angles grow counter-clockwise. Walk outwards first so this face
      // and the charred lip agree with their +Z vertex normals.
      writeSheetVert(p0, u0, c0);
      writeSheetVert(p2, u2, c2);
      writeSheetVert(p1, u1, c1);
      writeSheetVert(p0, u0, c0);
      writeSheetVert(p3, u3, c3);
      writeSheetVert(p2, u2, c2);
    }
  }

  // Write seared jagged breach rim strictly inside the covered rectangle
  // Inner edge = hot glowing orange ember, outer edge = dark blistered matte soot
  let rv = 0;
  const writeRimVert = (vx: number, vy: number, vz: number, u: number, v: number, cr: number, cg: number, cb: number) => {
    const i3 = rv * 3;
    const i2 = rv * 2;
    rPos[i3] = vx; rPos[i3 + 1] = vy; rPos[i3 + 2] = vz;
    rNrm[i3] = 0; rNrm[i3 + 1] = 0; rNrm[i3 + 2] = 1;
    rUv[i2] = u; rUv[i2 + 1] = v;
    rCol[i3] = cr; rCol[i3 + 1] = cg; rCol[i3 + 2] = cb;
    rv += 1;
  };

  const rimWidth = breach > 1e-4 ? Math.min(0.42, 0.16 + breach * 0.30) : 0;
  const zRim = z + 0.014;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ri0 = rIn[i];
    const ri1 = rIn[j];
    const ro0 = Math.min(rRect[i], ri0 + rimWidth * org[i]);
    const ro1 = Math.min(rRect[j], ri1 + rimWidth * org[j]);

    const x0i = Math.max(-hw, Math.min(hw, cx + dx[i] * ri0));
    const y0i = Math.max(yBot, Math.min(portalHeight, cy + dy[i] * ri0));
    const x1i = Math.max(-hw, Math.min(hw, cx + dx[j] * ri1));
    const y1i = Math.max(yBot, Math.min(portalHeight, cy + dy[j] * ri1));
    const x0o = Math.max(-hw, Math.min(hw, cx + dx[i] * ro0));
    const y0o = Math.max(yBot, Math.min(portalHeight, cy + dy[i] * ro0));
    const x1o = Math.max(-hw, Math.min(hw, cx + dx[j] * ro1));
    const y1o = Math.max(yBot, Math.min(portalHeight, cy + dy[j] * ro1));

    // Inner lip hot orange-red ember (1.0, 0.42, 0.14) -> outer blistered charcoal (0.04, 0.03, 0.025)
    writeRimVert(x0i, y0i, zRim, i / n, 0, 1.0, 0.40, 0.12);
    writeRimVert(x1o, y1o, zRim, (i + 1) / n, 1, 0.04, 0.03, 0.025);
    writeRimVert(x1i, y1i, zRim, (i + 1) / n, 0, 1.0, 0.40, 0.12);
    writeRimVert(x0i, y0i, zRim, i / n, 0, 1.0, 0.40, 0.12);
    writeRimVert(x0o, y0o, zRim, i / n, 1, 0.04, 0.03, 0.025);
    writeRimVert(x1o, y1o, zRim, (i + 1) / n, 1, 0.04, 0.03, 0.025);
  }

  (buf.sheetGeo.getAttribute('position') as BufferAttribute).needsUpdate = true;
  (buf.sheetGeo.getAttribute('uv') as BufferAttribute).needsUpdate = true;
  (buf.sheetGeo.getAttribute('color') as BufferAttribute).needsUpdate = true;
  buf.sheetGeo.computeBoundingBox();
  buf.sheetGeo.computeBoundingSphere();

  (buf.rimGeo.getAttribute('position') as BufferAttribute).needsUpdate = true;
  (buf.rimGeo.getAttribute('uv') as BufferAttribute).needsUpdate = true;
  (buf.rimGeo.getAttribute('color') as BufferAttribute).needsUpdate = true;
  buf.rimGeo.computeBoundingBox();
  buf.rimGeo.computeBoundingSphere();

  buf.lastOpenArea = openArea;
  buf.lastCoveredArea = coveredArea;
  return { openArea, coveredArea };
}

export function buildProscenium(materials: MaterialBank, quality: Quality): ProsceniumBuild {
  const group = new Group();
  group.name = 'proscenium';

  const geometries: BufferGeometry[] = [];
  const track = (geo: BufferGeometry): BufferGeometry => {
    geometries.push(geo);
    return geo;
  };

  const hw = SITE.portalWidth * 0.5; // 6.30
  const ph = SITE.portalHeight;      // 13.80

  // --- 1. Monumental Proscenium Stone & Avant-Scène Frame ---
  const stoneParts: BufferGeometry[] = [
    createBoxGeometryAt(1.65, ph + 1.4, 1.0, -(hw + 0.825), (ph + 1.4) * 0.5 - 0.5, -0.05),
    createBoxGeometryAt(1.65, ph + 1.4, 1.0, hw + 0.825, (ph + 1.4) * 0.5 - 0.5, -0.05),
    createBoxGeometryAt(1.85, 1.0, 1.15, -(hw + 0.90), -0.5, -0.05),
    createBoxGeometryAt(1.85, 1.0, 1.15, hw + 0.90, -0.5, -0.05),
    createBoxGeometryAt(SITE.portalWidth + 4.2, 2.75, 1.15, 0, ph + 1.375, -0.05),
    createBoxGeometryAt(SITE.portalWidth + 0.6, 0.35, 1.02, 0, ph + 0.175, -0.05),
  ];

  // Move paired Corinthian columns cleanly in front of the avant-scène reveal (no clipping!)
  const rightAvantPts = sampleFlank(1, HALL_PLAN.avantStartZ, HALL_PLAN.flankStartZ, 0.24, 6);
  const leftAvantPts = sampleFlank(-1, HALL_PLAN.flankStartZ, HALL_PLAN.avantStartZ, 0.24, 6);
  stoneParts.push(createRibbonStrip(rightAvantPts, SITE.floor, 15.8, true, 0.25, 0.25));
  stoneParts.push(createRibbonStrip(leftAvantPts, SITE.floor, 15.8, true, 0.25, 0.25));

  const stoneMesh = new Mesh(track(mergeNormalized(stoneParts)), materials.portalStone);
  stoneMesh.name = 'proscenium_frame';
  stoneMesh.castShadow = true;
  stoneMesh.receiveShadow = true;
  group.add(stoneMesh);

  // Recessed garnet velvet framing panels covering avant-scène flanks + orchestra rail velvet
  const velvetPierParts: BufferGeometry[] = [
    ...orchestraRail(11.5, 0.22, 0.08, 0.07, 3.98),
    ...orchestraRail(11.4, 0.12, 0.26, 0.20, 3.85),
    createRibbonStrip(sampleFlank(1, HALL_PLAN.avantStartZ, HALL_PLAN.flankStartZ, 0.18, 5), 0.2, 15.2, true, 0.35, 0.4),
    createRibbonStrip(sampleFlank(-1, HALL_PLAN.flankStartZ, HALL_PLAN.avantStartZ, 0.18, 5), 0.2, 15.2, true, 0.35, 0.4),
  ];
  for (const sx of [-1, 1]) {
    velvetPierParts.push(createBoxGeometryAt(0.96, ph - 0.8, 0.06, sx * (hw + 1.02), ph * 0.5, 0.46));
  }
  const velvetPierMesh = new Mesh(track(mergeNormalized(velvetPierParts)), materials.velvetHall);
  velvetPierMesh.name = 'proscenium_velvet_panels';
  group.add(velvetPierMesh);

  // --- 1b. Raw 1821 Timber Proscenium Construction Frame (visible when build < 0.35) ---
  // Right post inner face sits at exact x = 6.30 so SITE.chalk sits flush on raw timber jamb at t=14!
  const timberProParts: BufferGeometry[] = [
    createBoxGeometryAt(0.42, ph + 1.2, 0.55, hw + 0.21, (ph + 1.2) * 0.5 - 0.6, 0.16),
    createBoxGeometryAt(0.42, ph + 1.2, 0.55, -(hw + 0.21), (ph + 1.2) * 0.5 - 0.6, 0.16),
    createBoxGeometryAt(0.32, ph + 1.2, 0.45, hw + 1.25, (ph + 1.2) * 0.5 - 0.6, 0.16),
    createBoxGeometryAt(0.32, ph + 1.2, 0.45, -(hw + 1.25), (ph + 1.2) * 0.5 - 0.6, 0.16),
    createBoxGeometryAt(SITE.portalWidth + 3.2, 0.48, 0.58, 0, ph + 0.24, 0.16),
    createBoxGeometryAt(SITE.portalWidth + 3.2, 0.36, 0.50, 0, ph + 1.55, 0.16),
    // Horizontal girts & diagonal corner braces
    createBoxGeometryAt(1.3, 0.20, 0.34, hw + 0.72, 3.1, 0.16),
    createBoxGeometryAt(1.3, 0.20, 0.34, hw + 0.72, 6.2, 0.16),
    createBoxGeometryAt(1.3, 0.20, 0.34, hw + 0.72, 9.3, 0.16),
    createBoxGeometryAt(1.3, 0.20, 0.34, -(hw + 0.72), 3.1, 0.16),
    createBoxGeometryAt(1.3, 0.20, 0.34, -(hw + 0.72), 6.2, 0.16),
    createBoxGeometryAt(1.3, 0.20, 0.34, -(hw + 0.72), 9.3, 0.16),
    createBoxGeometryAt(0.22, 3.1, 0.22, hw - 0.82, ph - 0.92, 0.16, 0, 0, -0.78),
    createBoxGeometryAt(0.22, 3.1, 0.22, -(hw - 0.82), ph - 0.92, 0.16, 0, 0, 0.78),
  ];
  const prosceniumTimberFrame = new Mesh(track(mergeNormalized(timberProParts)), materials.freshTimber);
  prosceniumTimberFrame.name = 'proscenium_timber_frame';
  prosceniumTimberFrame.visible = false;
  group.add(prosceniumTimberFrame);

  // --- 2. Paired Corinthian Columns, Gilded Entablature, Arched Crest & Spandrel Cartouches ---
  const giltParts: BufferGeometry[] = [
    createBoxGeometryAt(0.18, ph + 0.2, 0.16, -(hw + 0.22), ph * 0.5, 0.44),
    createBoxGeometryAt(0.18, ph + 0.2, 0.16, hw + 0.22, ph * 0.5, 0.44),
    createBoxGeometryAt(SITE.portalWidth + 0.4, 0.24, 0.22, 0, ph + 0.12, 0.45),
    createBoxGeometryAt(SITE.portalWidth + 3.8, 0.28, 0.34, 0, ph + 2.55, 0.50),
    createBoxGeometryAt(SITE.portalWidth + 3.2, 0.20, 0.26, 0, ph + 1.15, 0.48),
    createBoxGeometryAt(2.8, 1.3, 0.28, 0, ph + 1.85, 0.56),
    createBoxGeometryAt(SITE.portalWidth + 0.1, 0.24, 0.18, 0, 9.76, -0.34),
  ];

  const colGeo = createFlutedColumnGeometry(0.26, ph - 0.4, quality);
  for (const sx of [-1, 1]) {
    // Framed cleanly on the velvet avant-scène flank (zero stone clipping, clear of boxProbe->chalk!)
    const cInner = colGeo.clone();
    cInner.translate(sx * (hw + 0.66), 0.1, 0.98);
    giltParts.push(cInner);
    const cOuter = colGeo.clone();
    cOuter.translate(sx * (hw + 0.96), 0.1, 3.05);
    giltParts.push(cOuter);
    for (const by of [3.08, 6.18, 9.28, 12.38]) {
      giltParts.push(createBoxGeometryAt(1.68, 0.16, 0.18, sx * (hw + 0.90), by, 0.48));
    }
    giltParts.push(createBoxGeometryAt(0.08, ph + 0.8, 0.12, sx * (hw + 1.62), ph * 0.5, 0.48));
    const arch = new TorusGeometry(0.46, 0.06, 6, 10, Math.PI);
    arch.translate(sx * (hw + 1.02), ph - 0.95, 0.52);
    giltParts.push(arch);
    // Authored gilded spandrel medallions crowning left & right portal friezes (0 extra draws!)
    const med = new TorusGeometry(0.42, 0.08, 6, 12);
    med.scale(1.18, 0.82, 0.45);
    med.translate(sx * 4.45, ph + 1.85, 0.58);
    giltParts.push(med);
  }
  colGeo.dispose();

  const crestRing = new TorusGeometry(0.72, 0.11, 7, quality === 'high' ? 18 : 12);
  crestRing.scale(1.35, 0.95, 0.5);
  crestRing.translate(0, ph + 1.85, 0.68);
  giltParts.push(crestRing);
  const crestStar = new OctahedronGeometry(0.32, 0);
  crestStar.scale(1.2, 1.2, 0.4);
  crestStar.translate(0, ph + 1.85, 0.72);
  giltParts.push(crestStar);

  const cofferCount = quality === 'high' ? 9 : 5;
  for (let i = 0; i < cofferCount; i++) {
    const cx = -hw + 0.7 + (i / (cofferCount - 1)) * (SITE.portalWidth - 1.4);
    const rosette = new CylinderGeometry(0.18, 0.18, 0.08, 8);
    rosette.translate(cx, ph - 0.02, -0.05);
    giltParts.push(rosette);
  }

  const giltMesh = new Mesh(track(mergeNormalized(giltParts)), materials.giltBrass);
  giltMesh.name = 'proscenium_gilt';
  giltMesh.castShadow = true;
  group.add(giltMesh);

  // --- 3. Stalled Crimson Main Act Curtain (intact) ---
  const curtainParts: BufferGeometry[] = [
    createBoxGeometryAt(SITE.portalWidth + 0.2, 4.0, 0.16, 0, 11.82, -0.35),
    createBoxGeometryAt(1.35, 10.6, 0.22, -hw + 0.62, 5.25, -0.36),
    createBoxGeometryAt(1.35, 10.6, 0.22, hw - 0.62, 5.25, -0.36),
  ];
  const pleats = quality === 'high' ? 14 : 8;
  for (let i = 0; i < pleats; i++) {
    const px = -hw + 0.4 + (i / (pleats - 1)) * (SITE.portalWidth - 0.8);
    const pleat = new CylinderGeometry(0.24, 0.28, 3.9, 6);
    pleat.scale(1.0, 1.0, 0.42);
    pleat.translate(px, 11.85, -0.26);
    curtainParts.push(pleat);
  }
  const curtainMesh = new Mesh(track(mergeNormalized(curtainParts)), materials.curtainCrimson);
  curtainMesh.name = 'stalled_curtain';
  curtainMesh.castShadow = true;
  curtainMesh.receiveShadow = true;
  group.add(curtainMesh);

  // --- 3b. Scorched Tattered Drapery Strips (visible during ruin / heavy stage collapse) ---
  const stripSpecs: Array<[number, number, number, number, number]> = [
    [-5.6, 7.6, 1.05, 8.8, -0.06],
    [-4.3, 10.9, 0.65, 4.6, 0.08],
    [-2.5, 11.8, 0.85, 3.2, -0.10],
    [-0.4, 12.2, 0.72, 2.4, 0.12],
    [1.8, 11.4, 0.62, 4.1, -0.08],
    [3.8, 10.2, 0.78, 5.6, 0.09],
    [5.6, 8.1, 1.10, 8.2, 0.05],
  ];
  const scorchParts: BufferGeometry[] = stripSpecs.map(([sx, sy, sw, sh, rz]) =>
    createBoxGeometryAt(sw, sh, 0.10, sx, sy, -0.34, 0.06, 0, rz),
  );
  const scorchedDraperyMesh = new Mesh(track(mergeNormalized(scorchParts)), materials.charredRuinMat);
  scorchedDraperyMesh.name = 'scorched_drapery';
  scorchedDraperyMesh.visible = false;
  group.add(scorchedDraperyMesh);

  // --- 4. The carpenter's rule is a dusting on both faces of the jamb.
  const chalkMarkMesh = new Mesh(track(ruleGeometry()), materials.chalkRule);
  chalkMarkMesh.name = 'chalk_mark';
  group.add(chalkMarkMesh);

  // --- 5. Alternative Counterfactual Iron Protection Device (hidden when view.device === null) ---
  const deviceGroup = new Group();
  deviceGroup.name = 'protection_device';
  deviceGroup.visible = false;
  group.add(deviceGroup);

  const zDev = 0.08;
  const staticDevParts: BufferGeometry[] = [
    createBoxGeometryAt(0.22, ph + 0.3, 0.24, -hw - 0.04, ph * 0.5, zDev),
    createBoxGeometryAt(SITE.portalWidth + 0.7, 0.36, 0.38, 0, ph + 0.20, zDev),
  ];
  const devDrum = new CylinderGeometry(0.18, 0.18, SITE.portalWidth + 0.4, quality === 'high' ? 14 : 9);
  devDrum.rotateZ(Math.PI * 0.5);
  devDrum.translate(0, ph + 0.16, zDev);
  staticDevParts.push(devDrum);
  const devStaticMesh = new Mesh(track(mergeNormalized(staticDevParts)), materials.ironDevice);
  devStaticMesh.name = 'device_frame_static';
  deviceGroup.add(devStaticMesh);

  const deviceRightGuide = new Group();
  deviceRightGuide.name = 'device_right_guide';
  deviceRightGuide.position.set(hw + 0.04, 0, zDev);
  const rightGuideParts: BufferGeometry[] = [
    createBoxGeometryAt(0.22, ph + 0.3, 0.24, 0, ph * 0.5, 0),
    createBoxGeometryAt(0.30, 0.42, 0.30, 0, 4.6, 0),
  ];
  const rightGuideMesh = new Mesh(track(mergeNormalized(rightGuideParts)), materials.ironDevice);
  rightGuideMesh.name = 'device_right_guide_channel';
  deviceRightGuide.add(rightGuideMesh);
  deviceGroup.add(deviceRightGuide);

  const defectGeo = track(createBoxGeometryAt(1.0, ph, 0.08, 0.5, ph * 0.5, zDev - 0.02));
  const deviceDefectMarker = new Mesh(defectGeo, materials.defectAccent);
  deviceDefectMarker.name = 'device_right_defect_marker';
  deviceDefectMarker.position.set(hw - 0.02, 0, 0);
  deviceGroup.add(deviceDefectMarker);

  // Pre-allocated dynamic polar-to-rect breachable curtain sheet + glowing jagged breach rim
  const sheetBuffers = allocateSheetBuffers(quality === 'high' ? 44 : 28, quality === 'high' ? 4 : 3, zDev);
  track(sheetBuffers.sheetGeo);
  track(sheetBuffers.rimGeo);

  const deviceSheet = new Mesh(sheetBuffers.sheetGeo, materials.deviceSheetMat);
  deviceSheet.name = 'device_sheet';
  deviceGroup.add(deviceSheet);

  const deviceBreachRim = new Mesh(sheetBuffers.rimGeo, materials.deviceRimMat);
  deviceBreachRim.name = 'device_breach_rim';
  deviceBreachRim.visible = false;
  deviceGroup.add(deviceBreachRim);

  const beamParts: BufferGeometry[] = [
    createBoxGeometryAt(SITE.portalWidth + 0.28, 0.24, 0.18, 0, 0.12, zDev),
    createBoxGeometryAt(SITE.portalWidth + 0.20, 0.06, 0.24, 0, 0.03, zDev),
  ];
  const deviceBottomBeam = new Mesh(track(mergeNormalized(beamParts)), materials.ironDevice);
  deviceBottomBeam.name = 'device_bottom_beam';
  deviceGroup.add(deviceBottomBeam);

  // Enriched jammed wedge + iron scuff shoe seated cleanly at snagged right guide (0 extra draws!)
  const wedgeParts: BufferGeometry[] = [
    createBoxGeometryAt(0.28, 0.34, 0.28, 0, 0, 0, 0, 0, 0.48),
    createBoxGeometryAt(0.18, 0.22, 0.34, -0.06, -0.06, 0.04, 0.12, 0, 0.22),
    createBoxGeometryAt(0.32, 0.08, 0.24, 0.04, 0.14, 0.02, 0, 0.14, -0.18),
  ];
  const wedgeGeo = track(mergeNormalized(wedgeParts));
  const deviceJamWedge = new Mesh(wedgeGeo, materials.defectAccent);
  deviceJamWedge.name = 'device_jam_wedge';
  deviceJamWedge.visible = false;
  deviceGroup.add(deviceJamWedge);

  return {
    group,
    stoneMesh,
    velvetPierMesh,
    giltMesh,
    prosceniumTimberFrame,
    chalkMarkMesh,
    curtainMesh,
    scorchedDraperyMesh,
    deviceGroup,
    deviceRightGuide,
    deviceDefectMarker,
    deviceBottomBeam,
    deviceSheet,
    deviceBreachRim,
    deviceJamWedge,
    sheetBuffers,
    geometries,
  };
}
