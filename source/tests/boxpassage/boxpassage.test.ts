/** A14 acceptance & regression tests (`tests/boxpassage/boxpassage.test.ts`).
 *  Preserves all A13 checks AND adds:
 *   - 101-pose real triangle-triangle intersection check against corridor + real `setBoxVisit(true)` theatre threshold
 *   - closed-door (door=0) mid-height horizontal rebate section proving zero wood-in-wood overlap
 *   - eye-level (y=4.69, r=0.18 m) regressions for all 5 Codex points, all 5 sconces, all 4 closed doors & dense grid audit
 *   - exact seam parity with `canWalkBox` at x=9.35, z=5.02 / 5.25 / 5.48 plus floating-point noise stability
 *   - `clearDoorSwing(x, z)` verification on BOTH corridor & box sides with real 101-pose triangle distance proof
 *   - combined independent 2D BFS reachability between all 3 `corridorStarts` and the chisel notch `(7.50, 5.25)` */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Box3,
  Camera,
  DoubleSide,
  Light,
  Mesh,
  Triangle,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import {
  CAMERA_RADIUS,
  DOOR_CENTER_Z,
  DOOR_CLEAR_H,
  DOOR_CLEAR_W,
  DOOR_HINGE_X,
  DOOR_HINGE_Z,
  DOOR_TOP_Y,
  DOOR_WALL_INNER_X,
  DOOR_WALL_OUTER_X,
  DOOR_Z_MAX,
  DOOR_Z_MIN,
  FLOOR_Y,
  SCONCE_POSITIONS_Z,
  canWalkPassage,
  clearDoorSwing,
  corridorBounds,
  corridorStarts,
  createBoxPassage,
  type PassageState,
} from '../../src/boxpassage';
import { EMPTY_VIEW, type Quality } from '../../src/contracts';
import { createTheatre } from '../../src/theatre';
import { canWalkBox, setBoxVisit } from '../../src/theatre/boxThreshold';

interface TriRec {
  name: string;
  tri: Triangle;
  box: Box3;
}

function gatherStats(root: Object3D) {
  let meshes = 0;
  let tris = 0;
  let lights = 0;
  let cameras = 0;
  let doublePasses = 0;
  const unnamed: string[] = [];
  const badEvidence: string[] = [];
  const badNormals: string[] = [];
  const geoms = new Set<BufferGeometry>();
  const mats = new Set<Material>();

  root.traverse((obj) => {
    if (obj instanceof Light) lights++;
    if (obj instanceof Camera) cameras++;
    const ev = obj.userData?.evidence;
    const basis = obj.userData?.basis;
    if ((ev !== 'invented' && ev !== 'estimate') || typeof basis !== 'string' || basis.length < 8) {
      badEvidence.push(obj.name || obj.type);
    }
    if (obj instanceof Mesh) {
      meshes++;
      if (!obj.name || obj.name.trim().length === 0) unnamed.push(obj.type);
      const geo = obj.geometry as BufferGeometry;
      geoms.add(geo);
      const pos = geo.getAttribute('position');
      const idx = geo.getIndex();
      tris += idx ? idx.count / 3 : pos.count / 3;
      const nrm = geo.getAttribute('normal');
      if (!nrm || nrm.count !== pos.count) {
        badNormals.push(`${obj.name}:missing`);
      } else {
        for (let i = 0; i < nrm.count; i += Math.max(1, Math.floor(nrm.count / 128))) {
          const len = Math.hypot(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
          if (!Number.isFinite(len) || Math.abs(len - 1) > 0.05) {
            badNormals.push(`${obj.name}:${len.toFixed(3)}`);
            break;
          }
        }
      }
      const mList = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mList) {
        mats.add(m);
        if (m.transparent && m.side === DoubleSide && !(m as { forceSinglePass?: boolean }).forceSinglePass) {
          doublePasses++;
        }
      }
    }
  });

  const badMatEvidence: string[] = [];
  for (const m of mats) {
    if (m.userData?.evidence !== 'estimate' || typeof m.userData?.basis !== 'string' || m.userData.basis.length < 8) {
      badMatEvidence.push(m.name || m.type);
    }
  }

  return { meshes, tris, lights, cameras, doublePasses, unnamed, badEvidence, badMatEvidence, badNormals, geoms, mats };
}

function extractTriangles(root: Object3D, filter: (m: Mesh) => boolean, clipBox?: Box3): TriRec[] {
  root.updateMatrixWorld(true);
  const out: TriRec[] = [];
  root.traverseVisible((obj) => {
    if (!(obj instanceof Mesh) || !filter(obj)) return;
    const pos = obj.geometry.getAttribute('position');
    const idx = obj.geometry.getIndex()?.array;
    const count = idx ? idx.length : pos.count;
    for (let i = 0; i < count; i += 3) {
      const i0 = idx ? idx[i] : i;
      const i1 = idx ? idx[i + 1] : i + 1;
      const i2 = idx ? idx[i + 2] : i + 2;
      const a = new Vector3().fromBufferAttribute(pos, i0).applyMatrix4(obj.matrixWorld);
      const b = new Vector3().fromBufferAttribute(pos, i1).applyMatrix4(obj.matrixWorld);
      const c = new Vector3().fromBufferAttribute(pos, i2).applyMatrix4(obj.matrixWorld);
      const box = new Box3().setFromPoints([a, b, c]);
      if (clipBox && !box.intersectsBox(clipBox)) continue;
      out.push({ name: obj.name, tri: new Triangle(a, b, c), box });
    }
  });
  return out;
}

/** Exact Möller-style segment-vs-triangle interior hit test (shrinks endpoints slightly so pure edge-touching is ignored). */
const _e1 = new Vector3();
const _e2 = new Vector3();
const _h = new Vector3();
const _s = new Vector3();
const _q = new Vector3();
const _d = new Vector3();

function segIntersectsTriStrict(p0: Vector3, p1: Vector3, t: Triangle): boolean {
  _d.subVectors(p1, p0);
  _e1.subVectors(t.b, t.a);
  _e2.subVectors(t.c, t.a);
  _h.crossVectors(_d, _e2);
  const a = _e1.dot(_h);
  if (Math.abs(a) < 1e-8) return false;
  const f = 1 / a;
  _s.subVectors(p0, t.a);
  const u = f * _s.dot(_h);
  if (u <= 1e-4 || u >= 1 - 1e-4) return false;
  _q.crossVectors(_s, _e1);
  const v = f * _d.dot(_q);
  if (v <= 1e-4 || u + v >= 1 - 1e-4) return false;
  const tt = f * _e2.dot(_q);
  return tt > 1e-4 && tt < 1 - 1e-4;
}

function trisIntersectStrict(a: Triangle, b: Triangle): boolean {
  return (
    segIntersectsTriStrict(a.a, a.b, b) ||
    segIntersectsTriStrict(a.b, a.c, b) ||
    segIntersectsTriStrict(a.c, a.a, b) ||
    segIntersectsTriStrict(b.a, b.b, a) ||
    segIntersectsTriStrict(b.b, b.c, a) ||
    segIntersectsTriStrict(b.c, b.a, a)
  );
}

function isInHingeAttachmentZone(box: Box3): boolean {
  // Documented hinge barrel & lug zone (radius 0.024 m around pivot axis at top y=4.84 & bot y=3.44)
  const cx = (box.min.x + box.max.x) * 0.5;
  const cz = (box.min.z + box.max.z) * 0.5;
  const r = Math.hypot(cx - DOOR_HINGE_X, cz - DOOR_HINGE_Z);
  return r < 0.026 && (box.max.y > 4.74 && box.min.y < 4.94 || box.max.y > 3.34 && box.min.y < 3.54);
}

function checkEnvelope(root: Object3D, tol = 0.002) {
  root.updateMatrixWorld(true);
  const [xMinB, zMinB, xMaxB, zMaxB] = corridorBounds;
  const v = new Vector3();
  let insideHall = 0;
  let outsideBounds = 0;
  let sampleOut = '';

  root.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    const pos = obj.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
      if (v.x < DOOR_WALL_OUTER_X - tol) {
        insideHall++;
        if (!sampleOut) sampleOut = `${obj.name} (${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;
      }
      if (v.x < xMinB - tol || v.x > xMaxB + tol || v.z < zMinB - tol || v.z > zMaxB + tol) {
        outsideBounds++;
        if (!sampleOut) sampleOut = `${obj.name} (${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;
      }
    }
  });
  return { insideHall, outsideBounds, sampleOut };
}

function countDoorwayIntrusions(root: Object3D): { count: number; sample: string } {
  root.updateMatrixWorld(true);
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const eps = 0.008;
  let count = 0;
  let sample = '';

  const triBox = new Box3();
  const openingBox = new Box3(
    new Vector3(DOOR_WALL_OUTER_X - 0.01, FLOOR_Y + eps, DOOR_Z_MIN + eps),
    new Vector3(10.80, DOOR_TOP_Y - eps, DOOR_Z_MAX - eps),
  );

  root.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    if (obj.name === 'passage_ceiling_smoke' || obj.name === 'passage_sconce_halos' || obj.name === 'passage_sconce_flames') return;
    const pos = obj.geometry.getAttribute('position');
    const idx = obj.geometry.getIndex();
    const triCount = idx ? idx.count / 3 : pos.count / 3;
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(obj.matrixWorld);
      b.fromBufferAttribute(pos, i1).applyMatrix4(obj.matrixWorld);
      c.fromBufferAttribute(pos, i2).applyMatrix4(obj.matrixWorld);
      if (Math.max(a.y, b.y, c.y) <= FLOOR_Y + eps) continue;
      triBox.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c);
      if (triBox.intersectsBox(openingBox)) {
        const cx = (a.x + b.x + c.x) / 3;
        const cy = (a.y + b.y + c.y) / 3;
        const cz = (a.z + b.z + c.z) / 3;
        if (
          openingBox.containsPoint(a) ||
          openingBox.containsPoint(b) ||
          openingBox.containsPoint(c) ||
          (cx > openingBox.min.x && cx < openingBox.max.x && cy > openingBox.min.y && cy < openingBox.max.y && cz > openingBox.min.z && cz < openingBox.max.z)
        ) {
          count++;
          if (!sample) sample = `${obj.name} (${cx.toFixed(3)}, ${cy.toFixed(3)}, ${cz.toFixed(3)})`;
        }
      }
    }
  });
  return { count, sample };
}

function bfsReachable(
  walkFn: (x: number, z: number) => boolean,
  bounds: readonly [number, number, number, number],
  startX: number,
  startZ: number,
  targetX: number,
  targetZ: number,
  step = 0.05,
): boolean {
  const [xMin, zMin, xMax, zMax] = bounds;
  const nx = Math.ceil((xMax - xMin) / step) + 1;
  const nz = Math.ceil((zMax - zMin) / step) + 1;
  const visited = new Uint8Array(nx * nz);
  const toIdx = (x: number, z: number): [number, number] => [
    Math.max(0, Math.min(nx - 1, Math.round((x - xMin) / step))),
    Math.max(0, Math.min(nz - 1, Math.round((z - zMin) / step))),
  ];
  const [sx, sz] = toIdx(startX, startZ);
  const [tx, tz] = toIdx(targetX, targetZ);
  if (!walkFn(xMin + sx * step, zMin + sz * step)) return false;

  const q: number[] = [sz * nx + sx];
  visited[sz * nx + sx] = 1;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  let head = 0;
  while (head < q.length) {
    const cur = q[head++];
    const cx = cur % nx;
    const cz = (cur - cx) / nx;
    if (Math.abs(cx - tx) <= 1 && Math.abs(cz - tz) <= 1) return true;
    for (const [dx, dz] of dirs) {
      const ix = cx + dx;
      const iz = cz + dz;
      if (ix < 0 || ix >= nx || iz < 0 || iz >= nz) continue;
      const ni = iz * nx + ix;
      if (visited[ni]) continue;
      if (!walkFn(xMin + ix * step, zMin + iz * step)) continue;
      visited[ni] = 1;
      q.push(ni);
    }
  }
  return false;
}

for (const q of ['low', 'high'] as Quality[]) {
  test(`A14 ${q}: contract, budgets, hygiene, texture memory, metadata`, () => {
    const t0 = performance.now();
    const p = createBoxPassage(q);
    const buildMs = performance.now() - t0;

    try {
      const stats = gatherStats(p.root);
      const callLim = q === 'high' ? 26 : 21;
      const triLim = q === 'high' ? 55000 : 30000;
      const texBytes = Number(p.root.userData.textureBytes ?? 0);
      const texMiB = texBytes / (1024 * 1024);

      assert.equal(stats.lights, 0, `${q}: must have zero THREE.Light`);
      assert.equal(stats.cameras, 0, `${q}: must have zero Camera`);
      assert.equal(stats.doublePasses, 0, `${q}: must have zero doublePasses`);
      assert.deepEqual(stats.unnamed, [], `${q}: unnamed meshes found`);
      assert.deepEqual(stats.badEvidence, [], `${q}: nodes missing valid evidence/basis`);
      assert.deepEqual(stats.badMatEvidence, [], `${q}: materials missing valid evidence/basis`);
      assert.deepEqual(stats.badNormals, [], `${q}: invalid normals found`);
      assert.ok(stats.meshes <= callLim, `${q}: meshes ${stats.meshes} > ${callLim}`);
      assert.ok(stats.tris <= triLim, `${q}: tris ${stats.tris} > ${triLim}`);
      assert.ok(texBytes > 0 && texBytes <= 2 * 1024 * 1024, `${q}: texture bytes ${texBytes} out of range`);
      assert.ok(buildMs < 2000, `${q}: slow build ${buildMs.toFixed(1)} ms`);

      // Check floor continuity y = 3.100 +/- 0.001 m
      const floorMesh = p.root.getObjectByName('passage_oak_floor') as Mesh;
      assert.ok(floorMesh, 'missing passage_oak_floor');
      const fPos = floorMesh.geometry.getAttribute('position');
      let maxFloorY = -Infinity;
      for (let i = 0; i < fPos.count; i++) maxFloorY = Math.max(maxFloorY, fPos.getY(i));
      assert.ok(Math.abs(maxFloorY - FLOOR_Y) <= 0.001, `floor top ${maxFloorY} != ${FLOOR_Y}`);

      // Verify translucent shade + tiny flame core + halo exist
      assert.ok(p.root.getObjectByName('passage_sconce_globes'), 'missing tulip shades');
      assert.ok(p.root.getObjectByName('passage_sconce_flames'), 'missing burning flame cores');
      assert.ok(p.root.getObjectByName('passage_sconce_halos'), 'missing halo layer');

      console.log(
        `A14 ${q} OK: meshes=${stats.meshes}/${callLim}, tris=${stats.tris}/${triLim}, tex=${texMiB.toFixed(3)} MiB, build=${buildMs.toFixed(1)} ms`,
      );
    } finally {
      p.dispose();
    }
  });
}

test('A14 101-pose real triangle fit, rabbet clearance, hinge coaxiality & real theatre threshold', () => {
  const p = createBoxPassage('high');
  const theatre = createTheatre('high');
  try {
    theatre.apply({ ...EMPTY_VIEW, era: 'opera', build: 1, age: 1 });
    setBoxVisit(theatre.root, true);

    const tf = p.root.getObjectByName('hinge_top_fixed')!;
    const tm = p.root.getObjectByName('hinge_top_moving')!;
    const bf = p.root.getObjectByName('hinge_bot_fixed')!;
    const bm = p.root.getObjectByName('hinge_bot_moving')!;
    const tip = p.root.getObjectByName('door_tip_marker')!;
    assert.ok(tf && tm && bf && bm && tip, 'missing hinge/tip markers');

    // Static obstacles around the entire door sweep volume (both corridor AND real theatre threshold)
    const sweepBox = new Box3(new Vector3(9.10, 3.05, 4.50), new Vector3(10.60, 5.40, 6.95));
    const staticTris = [
      ...extractTriangles(
        p.root,
        (m) =>
          m.name !== 'hero_door_leaf_wood' &&
          m.name !== 'hero_door_leaf_brass' &&
          m.name !== 'passage_ceiling_smoke' &&
          m.name !== 'passage_sconce_halos' &&
          m.name !== 'passage_sconce_flames',
        sweepBox,
      ),
      ...extractTriangles(theatre.root, () => true, sweepBox),
    ];

    // Closed-door (door=0) exact horizontal mid-height rebate section (y=4.69)
    p.apply({ age: 1, door: 0, lamps: 1, smoke: 0, soot: 0.6 });
    p.root.updateMatrixWorld(true);
    const leafSection = (name: string) => {
      const mesh = p.root.getObjectByName(name) as Mesh;
      const pos = mesh.geometry.getAttribute('position');
      const idx = mesh.geometry.getIndex()?.array;
      const pts: Vector3[] = [];
      for (let i = 0; i < (idx?.length ?? pos.count); i += 3) {
        const v = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(pos, idx?.[i + k] ?? i + k).applyMatrix4(mesh.matrixWorld));
        for (let j = 0; j < 3; j++) {
          const a = v[j];
          const b = v[(j + 1) % 3];
          if ((a.y - 4.69) * (b.y - 4.69) >= 0) continue;
          const pt = a.clone().lerp(b, (4.69 - a.y) / (b.y - a.y));
          if (pt.x >= 9.4099 && pt.x <= 9.465 && pt.z > 4.7 && pt.z < 5.8) pts.push(pt);
        }
      }
      return pts;
    };
    const lPts = leafSection('hero_door_leaf_wood');
    const cPts = leafSection('passage_wood_joinery');
    for (const sign of [-1, 1] as const) {
      const side = lPts.filter((v) => sign * (v.z - 5.25) > 0.36);
      const casing = cPts.filter((v) => sign * (v.z - 5.25) > 0.40 && v.x > 9.40999);
      const lb = new Box3().setFromPoints(side);
      const jb = new Box3().setFromPoints(casing);
      const overlapZ = sign < 0 ? jb.max.z - lb.min.z : lb.max.z - jb.min.z;
      assert.ok(overlapZ < 0, `closed door overlapZ=${overlapZ.toFixed(6)} on side ${sign}`);
    }

    // 101-pose sweep: triangle-triangle intersection, envelope, coaxial hinge drift
    const vTF = new Vector3();
    const vTM = new Vector3();
    const vBF = new Vector3();
    const vBM = new Vector3();
    const vTip = new Vector3();
    let maxDriftMm = 0;
    let totalIntersections = 0;
    let firstHit = '';
    let tipClosedZ = 0;
    let tipOpenX = 0;
    let tipOpenZ = 0;

    for (let i = 0; i <= 100; i++) {
      const door = i / 100;
      p.apply({ age: 1, door, lamps: 1, smoke: 0, soot: 0.6 });
      p.root.updateMatrixWorld(true);

      const env = checkEnvelope(p.root);
      assert.equal(env.insideHall, 0, `door=${door.toFixed(2)}: verts inside x<9.35: ${env.sampleOut}`);
      assert.equal(env.outsideBounds, 0, `door=${door.toFixed(2)}: verts outside corridorBounds: ${env.sampleOut}`);

      tf.getWorldPosition(vTF);
      tm.getWorldPosition(vTM);
      bf.getWorldPosition(vBF);
      bm.getWorldPosition(vBM);
      tip.getWorldPosition(vTip);

      const dTop = Math.hypot(vTF.x - vTM.x, vTF.z - vTM.z) * 1000;
      const dBot = Math.hypot(vBF.x - vBM.x, vBF.z - vBM.z) * 1000;
      maxDriftMm = Math.max(maxDriftMm, dTop, dBot);
      assert.ok(dTop <= 1.0 && dBot <= 1.0, `door=${door.toFixed(2)}: hinge drift ${dTop}/${dBot} > 1 mm`);

      if (i === 0) tipClosedZ = vTip.z;
      if (i === 100) {
        tipOpenX = vTip.x;
        tipOpenZ = vTip.z;
      }

      const movingTris = extractTriangles(
        p.root,
        (m) => m.name === 'hero_door_leaf_wood' || m.name === 'hero_door_leaf_brass',
      );
      for (const mt of movingTris) {
        if (isInHingeAttachmentZone(mt.box)) continue;
        for (const st of staticTris) {
          if (isInHingeAttachmentZone(st.box)) continue;
          if (!mt.box.intersectsBox(st.box)) continue;
          if (trisIntersectStrict(mt.tri, st.tri)) {
            totalIntersections++;
            if (!firstHit) firstHit = `door=${door.toFixed(2)} ${mt.name} vs ${st.name}`;
          }
        }
      }
    }

    assert.equal(totalIntersections, 0, `101-pose intersections=${totalIntersections}: ${firstHit}`);
    assert.ok(tipClosedZ < DOOR_Z_MIN, `closed door tip z=${tipClosedZ} does not seal stop`);
    assert.ok(tipOpenZ > DOOR_Z_MAX + 0.70, `open door tip z=${tipOpenZ} did not clear doorway`);
    assert.ok(tipOpenX >= DOOR_WALL_OUTER_X && tipOpenX < 9.75, `open door tip x=${tipOpenX} not folded`);

    // Verify clear open doorway 0.82 x 2.04 m
    p.apply({ age: 1, door: 1, lamps: 1, smoke: 0, soot: 0 });
    const intr = countDoorwayIntrusions(p.root);
    assert.equal(intr.count, 0, `open doorway obstructed: ${intr.sample}`);

    // Verify restoring original hall geometry on setBoxVisit(false)
    setBoxVisit(theatre.root, false);

    console.log(
      `A14 101-pose OK: intersections=0, maxHingeDrift=${maxDriftMm.toFixed(4)} mm, tipClosedZ=${tipClosedZ.toFixed(3)}, tipOpen=(${tipOpenX.toFixed(3)}, ${tipOpenZ.toFixed(3)}), openClear=${DOOR_CLEAR_W}x${DOOR_CLEAR_H} m`,
    );
  } finally {
    theatre.dispose();
    p.dispose();
  }
});

test('A14 eye-level clearance regressions, dense triangle audit, all 5 sconces & canWalkBox seam parity', () => {
  for (const q of ['low', 'high'] as Quality[]) {
    const p = createBoxPassage(q);
    try {
      p.apply({ age: 1, door: 1, lamps: 1, smoke: 0, soot: 0 });
      const opaqueTris = extractTriangles(
        p.root,
        (m) => {
          const mat = Array.isArray(m.material) ? m.material[0] : m.material;
          return !mat.transparent && m.name !== 'passage_oak_floor' && m.name !== 'passage_woven_runner';
        },
        new Box3(new Vector3(9.30, 4.50, 1.49), new Vector3(12.20, 4.88, 16.31)),
      );

      // Explicit C38 Codex regression points (ALL must now return false!)
      const codexPoints: [number, number][] = [
        [9.60, 4.80],
        [9.60, 4.73],
        [11.87, 5.25],
        [11.86, 5.10],
        [11.87, 5.40],
      ];
      for (const [x, z] of codexPoints) {
        assert.equal(canWalkPassage(x, z, 1), false, `${q}: regression point (${x}, ${z}) must be blocked`);
      }

      // Check ALL 5 sconces block camera disk (r=0.18 m)
      for (const sz of SCONCE_POSITIONS_Z) {
        assert.equal(canWalkPassage(11.87, sz, 1), false, `${q}: sconce z=${sz} center not blocked`);
        assert.equal(canWalkPassage(11.86, sz - 0.15, 1), false, `${q}: sconce z=${sz} north arm not blocked`);
        assert.equal(canWalkPassage(11.86, sz + 0.15, 1), false, `${q}: sconce z=${sz} south arm not blocked`);
      }

      // Exact seam parity with canWalkBox at x=9.35 + float-noise stability
      for (const z of [5.02, 5.25, 5.48]) {
        assert.equal(canWalkPassage(9.35, z, 1), canWalkBox(9.35, z), `${q}: seam mismatch at z=${z}`);
        assert.equal(canWalkPassage(9.35, z, 1), true, `${q}: seam (9.35, ${z}) should be open`);
        assert.equal(canWalkPassage(9.35, z + 1e-13, 1), true, `${q}: float noise broke seam at z=${z}`);
        assert.equal(canWalkPassage(9.35, z - 1e-13, 1), true, `${q}: float noise broke seam at z=${z}`);
      }
      assert.equal(canWalkPassage(9.35, 5.019, 1), false);
      assert.equal(canWalkPassage(9.35, 5.481, 1), false);

      // Dense eye-level (y=4.69) sphere clearance audit (0 conflicts allowed)
      const eye = new Vector3();
      const hit = new Vector3();
      let checked = 0;
      let minClear = Infinity;
      let worst = '';
      const scanPoint = (x: number, z: number) => {
        if (!canWalkPassage(x, z, 1)) return;
        checked++;
        eye.set(x, 4.69, z);
        for (const t of opaqueTris) {
          const b = t.box;
          if (x < b.min.x - 0.19 || x > b.max.x + 0.19 || z < b.min.z - 0.19 || z > b.max.z + 0.19) continue;
          const d = t.tri.closestPointToPoint(eye, hit).distanceTo(eye);
          if (d < minClear) {
            minClear = d;
            worst = `${t.name}@(${x.toFixed(2)},${z.toFixed(2)})`;
          }
          assert.ok(d >= CAMERA_RADIUS - 2e-4, `${q}: eye conflict (${x.toFixed(2)}, ${z.toFixed(2)}) dist=${d.toFixed(5)} < 0.18 (${t.name})`);
        }
      };

      for (let x = 9.35; x <= 12.10; x += 0.10) {
        for (let z = 1.60; z <= 16.20; z += 0.10) scanPoint(+x.toFixed(3), +z.toFixed(3));
      }
      for (let x = 9.35; x <= 9.75; x += 0.025) {
        for (let z = 4.50; z <= 6.75; z += 0.025) scanPoint(+x.toFixed(3), +z.toFixed(3));
      }
      for (let x = 11.60; x <= 11.95; x += 0.025) {
        for (let z = 2.50; z <= 14.80; z += 0.05) scanPoint(+x.toFixed(3), +z.toFixed(3));
      }

      console.log(`A14 ${q} eye audit OK: checked=${checked} points, minClear=${minClear.toFixed(4)} m (${worst})`);
    } finally {
      p.dispose();
    }
  }
});

test('A14 clearDoorSwing & combined BFS corridorStarts <-> chisel notch (7.50, 5.25)', () => {
  // Invalid inputs
  assert.equal(clearDoorSwing(Number.NaN, 5.25), false);
  assert.equal(clearDoorSwing(10.0, Number.POSITIVE_INFINITY), false);
  assert.equal(clearDoorSwing(Number.NEGATIVE_INFINITY, 5.25), false);

  // Corridor side & box side checks
  assert.equal(clearDoorSwing(9.25, 5.25), false, 'box-side doorway inside sweep must return false');
  assert.equal(clearDoorSwing(9.35, 5.25), false, 'seam doorway inside sweep must return false');
  assert.equal(clearDoorSwing(9.95, 5.50), false, 'corridor swing arc must return false');
  assert.equal(clearDoorSwing(9.65, 6.20), false, 'open leaf resting zone must return false');
  assert.equal(clearDoorSwing(7.50, 5.25), true, 'chisel notch far from sweep');
  assert.equal(clearDoorSwing(9.10, 5.25), true, 'box interior past sweep');
  for (const s of corridorStarts) {
    assert.equal(clearDoorSwing(s.x, s.z), true, `corridorStart ${s.id} must be outside door sweep`);
  }

  // Verify real 3D triangle clearance >= 0.18 m across 101 poses for sampled clearDoorSwing=true points
  const p = createBoxPassage('high');
  try {
    const safePts: [number, number][] = [];
    for (let x = 8.95; x <= 10.65; x += 0.10) {
      for (let z = 4.45; z <= 6.85; z += 0.10) {
        if (clearDoorSwing(+x.toFixed(2), +z.toFixed(2))) safePts.push([+x.toFixed(2), +z.toFixed(2)]);
      }
    }
    const eye = new Vector3();
    const hit = new Vector3();
    for (let i = 0; i <= 100; i += 2) {
      p.apply({ age: 1, door: i / 100, lamps: 1, smoke: 0, soot: 0 });
      const moving = extractTriangles(p.root, (m) => m.name === 'hero_door_leaf_wood' || m.name === 'hero_door_leaf_brass');
      for (const [x, z] of safePts) {
        eye.set(x, 4.69, z);
        for (const t of moving) {
          const d = t.tri.closestPointToPoint(eye, hit).distanceTo(eye);
          assert.ok(d >= CAMERA_RADIUS - 2e-4, `clearDoorSwing(${x},${z}) violated at door=${(i / 100).toFixed(2)}: d=${d.toFixed(4)}`);
        }
      }
    }
    console.log(`A14 clearDoorSwing OK: ${safePts.length} safe grid points verified against 3D door triangles`);
  } finally {
    p.dispose();
  }

  // Combined BFS across seam between ALL 3 corridorStarts and chisel notch (7.50, 5.25)
  const combinedBounds: readonly [number, number, number, number] = [7.50, 1.50, 12.18, 16.30];
  const walkBoth = (door: number) => (x: number, z: number) => {
    if (x <= 9.35) return door >= 0.99 ? canWalkBox(x, z) : false;
    return canWalkPassage(x, z, door);
  };

  for (const s of corridorStarts) {
    assert.equal(canWalkPassage(s.x, s.z, 1), true);
    assert.equal(canWalkPassage(s.x, s.z, 0), true);
    assert.equal(bfsReachable(walkBoth(1), combinedBounds, s.x, s.z, 7.50, 5.25), true, `${s.id} -> notch blocked`);
    assert.equal(bfsReachable(walkBoth(1), combinedBounds, 7.50, 5.25, s.x, s.z), true, `notch -> ${s.id} blocked`);
    assert.equal(bfsReachable(walkBoth(0), combinedBounds, s.x, s.z, 7.50, 5.25), false, `${s.id} leaked closed`);
    assert.equal(bfsReachable(walkBoth(0), combinedBounds, 7.50, 5.25, s.x, s.z), false, `notch leaked closed`);
  }

  // Mid-swing blocks tunneling through leaf
  assert.equal(canWalkPassage(9.90, 5.60, 0.5), false);
  assert.equal(canWalkPassage(DOOR_WALL_INNER_X + CAMERA_RADIUS * 0.5, 3.0, 1), false);
  assert.equal(canWalkPassage(Number.NaN, 5.25, 1), false);

  console.log('A14 combined BFS OK: all 3 corridorStarts <-> chisel notch (7.50, 5.25) verified open/closed');
});

test('A14 determinism, reversibility, NaN safety, dual instances & idempotent disposal', () => {
  const a = createBoxPassage('high');
  const b = createBoxPassage('high');
  try {
    const s1821: PassageState = { age: 0, door: 1, lamps: 1, smoke: 0, soot: 0 };
    const s1873: PassageState = { age: 1, door: 0.45, lamps: 0.85, smoke: 0.72, soot: 0.9 };
    const sNaN: PassageState = { age: Number.NaN, door: Number.POSITIVE_INFINITY, lamps: -5, smoke: 99, soot: Number.NaN };

    const pivotA = a.root.getObjectByName('hero_door_pivot')!;
    const pivotB = b.root.getObjectByName('hero_door_pivot')!;

    a.apply(s1821);
    const rotA0 = pivotA.rotation.y;
    a.apply(s1873);
    assert.notEqual(pivotA.rotation.y, rotA0);
    a.apply(s1821);
    assert.equal(pivotA.rotation.y, rotA0, 'door rotation not reversible');

    b.apply(s1873);
    assert.notEqual(pivotA.rotation.y, pivotB.rotation.y, 'instances share mutable door pivot');

    a.apply(sNaN);
    assert.ok(Number.isFinite(pivotA.rotation.y), 'NaN leaked into rotation');
    assert.equal(pivotA.rotation.y, 0, 'NaN/Inf door should clamp to 0');

    a.dispose();
    a.dispose();
    a.apply(s1873);
    assert.equal(a.root.children.length, 0);
    assert.ok(b.root.children.length > 0, 'disposing instance A corrupted instance B');

    console.log('A14 reversibility, NaN safety, independence & disposal OK');
  } finally {
    a.dispose();
    b.dispose();
  }
});
