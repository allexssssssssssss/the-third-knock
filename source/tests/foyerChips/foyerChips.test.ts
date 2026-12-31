import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { FPS, LAST_TICK, NIGHT } from '../../src/contracts';
import { simulate } from '../../src/sim';
import { galleryAt } from '../../src/sim/galleries';
import { createAnnex } from '../../src/annex';
import { createFoyerRubble } from '../../src/foyerRubble';
import { createSlabSurface } from '../../src/slabSurface';
import { foyerAllows, nearestFoyerFree } from '../../src/foyerFloor';
import { positionTrace, traces } from '../../src/annexTrace';
import { traceMoment } from '../../src/traceMoment';
import { TraceReplay } from '../../src/app/traceReplay';
import { walkable } from '../../src/app/walk';
import {
  buildFoyerChips,
  BUST_PEDESTAL_BOUNDS,
  CHIP_PALETTE,
  createFoyerChips,
  isBlockedByFoyerMask,
  TRACE_KEEPOUT_RADIUS,
  TRACE_SLAB_0,
} from '../../src/foyerChips';

const fire = simulate(NIGHT);
const safe = simulate({ ...NIGHT, work: 'hire', fabric: 'treated' });
const slabTrace = traces.find((t) => t.id === 'foyer-slab')!;
const moment = traceMoment('foyer-slab', fire, 'en')!;
const cue = new TraceReplay('foyer-slab', fire, fire, false, 'en', true, moment);
const shot1608 = cue.shot({ pos: [-9.7994114198, 1.61, -0.1961004653], look: [0, 0, 0], fov: 69, roll: 0, mask: 0 });

function quantize(v: number): string {
  return String(Math.round(v * 10000));
}

function posKey(pos: T.BufferAttribute | T.InterleavedBufferAttribute, i: number): string {
  return `${quantize(pos.getX(i))},${quantize(pos.getY(i))},${quantize(pos.getZ(i))}`;
}

interface ComponentStats {
  verts: number[];
  tris: number[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  baseArea: number;
  topArea: number;
  upperTopArea: number;
}

function analyzeTopology(geo: T.BufferGeometry) {
  const pos = geo.getAttribute('position');
  const idx = geo.index!;
  const triCount = idx.count / 3;

  const keyToWeld = new Map<string, number>();
  const vertToWeld = new Int32Array(pos.count);
  const weldPos: Array<[number, number, number]> = [];
  for (let i = 0; i < pos.count; i++) {
    const k = posKey(pos, i);
    let id = keyToWeld.get(k);
    if (id === undefined) {
      id = weldPos.length;
      keyToWeld.set(k, id);
      weldPos.push([pos.getX(i), pos.getY(i), pos.getZ(i)]);
    }
    vertToWeld[i] = id;
  }

  const parent = new Int32Array(weldPos.length);
  for (let i = 0; i < parent.length; i++) parent[i] = i;
  const find = (a: number): number => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]!]!;
      a = parent[a]!;
    }
    return a;
  };
  const unite = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  const edgeCounts = new Map<string, number>();
  const addEdge = (a: number, b: number) => {
    const lo = a < b ? a : b;
    const hi = a < b ? b : a;
    const ek = `${lo}:${hi}`;
    edgeCounts.set(ek, (edgeCounts.get(ek) ?? 0) + 1);
  };

  let degenerateTris = 0;
  let minArea = Infinity;
  const e1 = new T.Vector3();
  const e2 = new T.Vector3();
  const cross = new T.Vector3();
  const pa = new T.Vector3();
  const pb = new T.Vector3();
  const pc = new T.Vector3();

  for (let t = 0; t < triCount; t++) {
    const ia = idx.getX(t * 3);
    const ib = idx.getX(t * 3 + 1);
    const ic = idx.getX(t * 3 + 2);
    pa.fromBufferAttribute(pos, ia);
    pb.fromBufferAttribute(pos, ib);
    pc.fromBufferAttribute(pos, ic);
    e1.subVectors(pb, pa);
    e2.subVectors(pc, pa);
    cross.crossVectors(e1, e2);
    const area = cross.length() * 0.5;
    if (area < minArea) minArea = area;
    if (area < 1e-6) degenerateTris++;

    const wa = vertToWeld[ia]!;
    const wb = vertToWeld[ib]!;
    const wc = vertToWeld[ic]!;
    addEdge(wa, wb);
    addEdge(wb, wc);
    addEdge(wc, wa);
    unite(wa, wb);
    unite(wb, wc);
  }

  let openEdges = 0;
  let nonManifoldEdges = 0;
  for (const cnt of edgeCounts.values()) {
    if (cnt === 1) openEdges++;
    else if (cnt !== 2) nonManifoldEdges++;
  }

  const compMap = new Map<number, ComponentStats>();
  for (let t = 0; t < triCount; t++) {
    const ia = idx.getX(t * 3);
    const root = find(vertToWeld[ia]!);
    let comp = compMap.get(root);
    if (!comp) {
      comp = {
        verts: [],
        tris: [],
        minX: Infinity, maxX: -Infinity,
        minY: Infinity, maxY: -Infinity,
        minZ: Infinity, maxZ: -Infinity,
        baseArea: 0,
        topArea: 0,
        upperTopArea: 0,
      };
      compMap.set(root, comp);
    }
    comp.tris.push(t);
    for (let k = 0; k < 3; k++) {
      const vi = idx.getX(t * 3 + k);
      comp.verts.push(vi);
      const x = pos.getX(vi);
      const y = pos.getY(vi);
      const z = pos.getZ(vi);
      if (x < comp.minX) comp.minX = x;
      if (x > comp.maxX) comp.maxX = x;
      if (y < comp.minY) comp.minY = y;
      if (y > comp.maxY) comp.maxY = y;
      if (z < comp.minZ) comp.minZ = z;
      if (z > comp.maxZ) comp.maxZ = z;
    }
  }

  const nrm = geo.getAttribute('normal');
  for (const comp of compMap.values()) {
    const h = comp.maxY - comp.minY;
    for (const t of comp.tris) {
      const ia = idx.getX(t * 3);
      const ib = idx.getX(t * 3 + 1);
      const ic = idx.getX(t * 3 + 2);
      pa.fromBufferAttribute(pos, ia);
      pb.fromBufferAttribute(pos, ib);
      pc.fromBufferAttribute(pos, ic);
      const ny = nrm.getY(ia);
      const areaXZ = Math.abs((pb.x - pa.x) * (pc.z - pa.z) - (pc.x - pa.x) * (pb.z - pa.z)) * 0.5;
      const triMinY = Math.min(pa.y, pb.y, pc.y);
      const triMaxY = Math.max(pa.y, pb.y, pc.y);
      if (ny < -0.5 && triMaxY <= comp.minY + 0.008) comp.baseArea += areaXZ;
      if (ny > 0.35 && triMinY >= comp.minY + h * 0.38) comp.topArea += areaXZ;
      if (ny > 0.35 && triMaxY >= comp.minY + h * 0.72) comp.upperTopArea += areaXZ;
    }
  }

  return {
    triCount,
    vertCount: pos.count,
    degenerateTris,
    minArea,
    openEdges,
    nonManifoldEdges,
    components: Array.from(compMap.values()),
  };
}

function rgbBounds(geo: T.BufferGeometry) {
  const col = geo.getAttribute('color');
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < col.count; i++) {
    for (let c = 0; c < 3; c++) {
      const v = col.array[i * 3 + c]!;
      if (v < min[c]!) min[c] = v;
      if (v > max[c]!) max[c] = v;
    }
  }
  return { min, max };
}

function copyGeoSnapshot(g: T.BufferGeometry) {
  return {
    pos: new Float32Array(g.getAttribute('position').array as Float32Array),
    col: new Float32Array(g.getAttribute('color').array as Float32Array),
    uv: new Float32Array(g.getAttribute('uv').array as Float32Array),
    nrm: new Float32Array(g.getAttribute('normal').array as Float32Array),
    idx: new Uint16Array(g.index!.array as Uint16Array),
  };
}

function listMeshes(root: T.Group): T.Mesh[] {
  const list: T.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof T.Mesh) list.push(o);
  });
  return list;
}

// One createAnnex('foyer', q) per quality avoids redundant 1024x1024 parquet builds (~10 s each on High).
for (const q of ['high', 'low'] as const) {
  const maxDelta = q === 'high' ? 4800 : 2200;

  test(`A36 ${q}: contract, watertightness, grounding, cone elimination, C52, timeline 0→1608→1800→0→1800, restore`, () => {
    const room = createAnnex('foyer', q);
    const a35 = createFoyerRubble(room.root, q);
    const c52 = createSlabSurface(room.root);
    const rubble = room.root.getObjectByName('rubble') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
    const slab0 = room.root.getObjectByName('slab_0') as T.Mesh;
    const slab0Snap = copyGeoSnapshot(slab0.geometry);
    const origGeo = rubble.geometry;
    const origSnap = copyGeoSnapshot(origGeo);
    const origBounds = rgbBounds(origGeo);
    const origMat = rubble.material;
    const origMatVersion = origMat.version;
    const origHook = origMat.onBeforeCompile;
    const origKey = origMat.customProgramCacheKey;
    const origAttrNames = Object.keys(origGeo.attributes).sort();
    const origMeshesBefore = listMeshes(room.root);
    const origMeta = {
      name: rubble.name,
      renderOrder: rubble.renderOrder,
      position: rubble.position.toArray(),
      rotation: rubble.rotation.toArray(),
      scale: rubble.scale.toArray(),
      userData: { ...rubble.userData },
      visible: rubble.visible,
    };

    const chips = createFoyerChips(room.root, q);
    try {
      // 1) Contract & single mesh preservation
      assert.equal(listMeshes(room.root).length, origMeshesBefore.length);
      assert.notEqual(rubble.geometry, origGeo, 'enabled by default');
      assert.equal(rubble.material, origMat);
      assert.equal(origMat.version, origMatVersion);
      assert.equal(origMat.onBeforeCompile, origHook);
      assert.equal(origMat.customProgramCacheKey, origKey);
      assert.equal(rubble.name, origMeta.name);
      assert.equal(rubble.renderOrder, origMeta.renderOrder);
      assert.deepEqual(rubble.position.toArray(), origMeta.position);
      assert.deepEqual(rubble.rotation.toArray(), origMeta.rotation);
      assert.deepEqual(rubble.scale.toArray(), origMeta.scale);
      assert.deepEqual(rubble.userData, origMeta.userData);
      assert.equal(rubble.visible, origMeta.visible);

      const newGeo = rubble.geometry;
      assert.deepEqual(Object.keys(newGeo.attributes).sort(), origAttrNames);
      assert.ok(newGeo.index instanceof T.Uint16BufferAttribute);

      const origTris = origGeo.index!.count / 3;
      const newTris = newGeo.index.count / 3;
      const deltaTris = newTris - origTris;
      assert.ok(deltaTris > 0 && deltaTris <= maxDelta, `${q} deltaTris=${deltaTris} (limit ${maxDelta})`);

      // Color bounds strictly inside original rubble linear RGB min/max AND C52 bands
      const newBounds = rgbBounds(newGeo);
      for (let c = 0; c < 3; c++) {
        assert.ok(newBounds.min[c]! >= origBounds.min[c]! - 1e-5, `${q} channel ${c} min`);
        assert.ok(newBounds.max[c]! <= origBounds.max[c]! + 1e-5, `${q} channel ${c} max`);
      }
      const allowedHex = new Set<number>(Object.values(CHIP_PALETTE));
      const colAttr = newGeo.getAttribute('color');
      const tmpC = new T.Color();
      let giltCount = 0;
      let limeCount = 0;
      let boleCount = 0;
      for (let i = 0; i < colAttr.count; i++) {
        tmpC.fromBufferAttribute(colAttr, i);
        const hex = tmpC.getHex();
        assert.ok(allowedHex.has(hex), `unexpected color 0x${hex.toString(16)}`);
        const r = colAttr.getX(i);
        assert.equal(r >= 0.69, hex === CHIP_PALETTE.GOLD);
        assert.equal(r >= 0.30 && r < 0.69, hex === CHIP_PALETTE.LIME_BRIGHT || hex === CHIP_PALETTE.LIME_DUST);
        if (hex === CHIP_PALETTE.GOLD) giltCount++;
        if (hex === CHIP_PALETTE.LIME_BRIGHT || hex === CHIP_PALETTE.LIME_DUST) limeCount++;
        if (hex === CHIP_PALETTE.BOLE) boleCount++;
      }
      assert.ok(giltCount > 100, 'gold leaf vertices present');
      assert.ok(limeCount > 500, 'lime fracture vertices present');
      assert.ok(boleCount > 100, 'red bole ground vertices present');

      // 2) Watertightness, zero degenerate tris, real support grounding, zero sharp cones
      room.apply({ time: 0, smoke: 0, heat: 0, soot: 1, collapse: 1, glow: 0, door: 0.56, day: 1, lampPower: 0 });
      const pos = newGeo.getAttribute('position');
      const nrm = newGeo.getAttribute('normal');
      const idx = newGeo.index;
      for (let i = 0; i < pos.count; i++) {
        assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
        const nLen = Math.hypot(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
        assert.ok(Math.abs(nLen - 1) < 1e-3, `normal length ${nLen} at ${i}`);
      }
      for (let i = 0; i < idx.count; i++) {
        const vi = idx.getX(i);
        assert.ok(vi >= 0 && vi < pos.count);
      }

      const topo = analyzeTopology(newGeo);
      assert.equal(topo.degenerateTris, 0, `${q} degenerate tris`);
      assert.equal(topo.openEdges, 0, `${q} open edges`);
      assert.equal(topo.nonManifoldEdges, 0, `${q} non-manifold edges`);
      assert.ok(topo.components.length >= 100, `${q} components=${topo.components.length}`);

      // Strict oriented-edge manifold, positive volume, static convex-hull support, and zero crossings
      const wMap = new Map<string, number>();
      const wPts: T.Vector3[] = [];
      const wId = (vi: number) => {
        const p = new T.Vector3(pos.getX(vi), pos.getY(vi), pos.getZ(vi));
        const k = `${Math.round(p.x * 1e6)},${Math.round(p.y * 1e6)},${Math.round(p.z * 1e6)}`;
        let id = wMap.get(k);
        if (id === undefined) {
          id = wPts.length;
          wMap.set(k, id);
          wPts.push(p);
        }
        return id;
      };
      const oEdges = new Map<string, { n: number; turn: number; triA: number; triB: number }>();
      const wFaces: Array<{ ids: [number, number, number]; v: [T.Vector3, T.Vector3, T.Vector3]; n: T.Vector3; box: T.Box3; area: number; tri: number }> = [];
      const rep: number[] = [];
      const fRoot = (i: number): number => (rep[i] === i ? i : (rep[i] = fRoot(rep[i]!)));
      for (let t = 0; t < topo.triCount; t++) {
        rep.push(t);
        const ids: [number, number, number] = [wId(idx.getX(t * 3)), wId(idx.getX(t * 3 + 1)), wId(idx.getX(t * 3 + 2))];
        const v: [T.Vector3, T.Vector3, T.Vector3] = [wPts[ids[0]]!, wPts[ids[1]]!, wPts[ids[2]]!];
        for (let k = 0; k < 3; k++) {
          const a = ids[k]!;
          const b = ids[(k + 1) % 3]!;
          const ek = a < b ? `${a}/${b}` : `${b}/${a}`;
          const e = oEdges.get(ek) ?? { n: 0, turn: 0, triA: t, triB: -1 };
          if (e.n === 1) e.triB = t;
          e.n++;
          e.turn += a < b ? 1 : -1;
          oEdges.set(ek, e);
        }
        const cr = new T.Vector3().subVectors(v[1], v[0]).cross(new T.Vector3().subVectors(v[2], v[0]));
        wFaces.push({ ids, v, n: cr.clone().normalize(), box: new T.Box3().setFromPoints(v), area: cr.length() * 0.5, tri: t });
      }
      let sameDirectionEdges = 0;
      for (const e of oEdges.values()) {
        if (e.n === 2 && e.turn !== 0) sameDirectionEdges++;
        if (e.n === 2 && e.triB >= 0) rep[fRoot(e.triA)] = fRoot(e.triB);
      }
      assert.equal(sameDirectionEdges, 0, `${q} same-direction shared edges`);

      const bodyMap = new Map<number, { id: number; faces: typeof wFaces; box: T.Box3; volume: number }>();
      for (const f of wFaces) {
        const r = fRoot(f.tri);
        let b = bodyMap.get(r);
        if (!b) {
          b = { id: bodyMap.size, faces: [], box: new T.Box3(), volume: 0 };
          bodyMap.set(r, b);
        }
        b.faces.push(f);
        b.box.union(f.box);
        b.volume += new T.Vector3().crossVectors(f.v[1], f.v[2]).dot(f.v[0]) / 6;
      }
      const bodies = Array.from(bodyMap.values());
      for (const b of bodies) {
        assert.ok(b.volume > 0, `${q} reversed/zero volume on body ${b.id}`);
      }

      // Exact edge-triangle crossing check (same threshold as the C53 geometry review)
      const cRay = new T.Ray();
      const cHit = new T.Vector3();
      const cTmp = new T.Vector3();
      const cBary = new T.Vector3();
      const testPierce = (e: (typeof wFaces)[number], t: (typeof wFaces)[number], maxY: { y: number }): boolean => {
        for (let k = 0; k < 3; k++) {
          const a = e.v[k]!;
          const b = e.v[(k + 1) % 3]!;
          const da = t.n.dot(cTmp.subVectors(a, t.v[0]));
          const db = t.n.dot(cTmp.subVectors(b, t.v[0]));
          if (da * db >= 0 || Math.min(Math.abs(da), Math.abs(db)) < 1e-6) continue;
          cRay.set(a, cTmp.subVectors(b, a).normalize());
          if (!cRay.intersectTriangle(t.v[0], t.v[1], t.v[2], false, cHit) || cHit.y <= maxY.y) continue;
          if (!T.Triangle.getBarycoord(cHit, t.v[0], t.v[1], t.v[2], cBary) || Math.min(cBary.x, cBary.y, cBary.z) <= 1e-7) continue;
          return true;
        }
        return false;
      };
      let crossings = 0;
      for (const a of bodies) {
        for (const b of bodies) {
          if (a.id >= b.id || !a.box.intersectsBox(b.box)) continue;
          const maxY = { y: Math.max(a.box.min.y, b.box.min.y) + 0.002 };
          let hitPair = false;
          for (const fa of a.faces) {
            if (hitPair) break;
            for (const fb of b.faces) {
              if (!fa.box.intersectsBox(fb.box)) continue;
              if (testPierce(fa, fb, maxY) || testPierce(fb, fa, maxY)) {
                hitPair = true;
                break;
              }
            }
          }
          if (hitPair) crossings++;
        }
      }
      assert.equal(crossings, 0, `${q} edge-triangle crossings`);

      // Verify Rail #7 rests on both slab_1 and slab_2 via real raycast at y=0.127
      const slab1 = room.root.getObjectByName('slab_1') as T.Mesh;
      const slab2 = room.root.getObjectByName('slab_2') as T.Mesh;
      const rail7Body = bodies.find((b) => b.box.min.x < -2.75 && b.box.max.x > -2.65 && b.box.min.z < -1.1 && b.box.max.z > -0.2);
      assert.ok(rail7Body, 'rail #7 body located');
      let hitS1 = 0;
      let hitS2 = 0;
      const sRay = new T.Raycaster();
      for (const f of rail7Body.faces) {
        if (f.v.some((pt) => pt.y > 0.1275)) continue;
        for (const pt of f.v) {
          sRay.set(new T.Vector3(pt.x, 2, pt.z), new T.Vector3(0, -1, 0));
          if (sRay.intersectObject(slab1, false).length) hitS1++;
          if (sRay.intersectObject(slab2, false).length) hitS2++;
        }
      }
      assert.ok(hitS1 > 0 && hitS2 > 0, `rail #7 must contact both slab_1 (${hitS1}) and slab_2 (${hitS2})`);

      // Verify fast deterministic build (< 100 ms)
      const t0 = performance.now();
      const timed = buildFoyerChips(q);
      const buildMs = performance.now() - t0;
      timed.geometry.dispose();
      assert.ok(buildMs < 100, `${q} build too slow: ${buildMs.toFixed(1)} ms`);

      const slabs = ['slab_0', 'slab_1', 'slab_2', 'slab_3'].map((n) => room.root.getObjectByName(n) as T.Mesh);
      const ray = new T.Raycaster();
      const supportY = (x: number, z: number) => {
        ray.set(new T.Vector3(x, 2, z), new T.Vector3(0, -1, 0));
        const hits = ray.intersectObjects(slabs, false);
        return hits.length ? hits[0]!.point.y : 0;
      };

      let maxSupportErr = 0;
      for (const comp of topo.components) {
        const h = comp.maxY - comp.minY;
        assert.ok(comp.minY >= -0.001 && comp.maxY <= 0.34, `bounds Y [${comp.minY}, ${comp.maxY}]`);
        assert.ok(comp.minX >= -7.65 && comp.maxX <= 2.35, `bounds X [${comp.minX}, ${comp.maxX}]`);
        assert.ok(comp.minZ >= -2.25 && comp.maxZ <= 2.15, `bounds Z [${comp.minZ}, ${comp.maxZ}]`);

        let minErr = Infinity;
        let groundedPts = 0;
        const checked = new Set<string>();
        for (const vi of comp.verts) {
          const y = pos.getY(vi);
          if (y > comp.minY + 0.002) continue;
          const x = pos.getX(vi);
          const z = pos.getZ(vi);
          const ck = `${quantize(x)},${quantize(z)}`;
          if (checked.has(ck)) continue;
          checked.add(ck);
          const err = Math.abs(y - supportY(x, z));
          if (err < minErr) minErr = err;
          if (err <= 0.002) groundedPts++;
        }
        if (minErr > maxSupportErr) maxSupportErr = minErr;
        assert.ok(minErr <= 0.002, `floating component minY=${comp.minY.toFixed(4)} minErr=${minErr.toFixed(4)}`);
        assert.ok(groundedPts >= 3, `insufficient base contact (${groundedPts}) for component`);

        const span = Math.max(comp.maxX - comp.minX, comp.maxZ - comp.minZ);
        if (span < 0.7) {
          const ratio = comp.baseArea > 1e-6 ? comp.topArea / comp.baseArea : 0;
          const upperRatio = comp.baseArea > 1e-6 ? comp.upperTopArea / comp.baseArea : 0;
          assert.ok(ratio >= 0.20, `cone-like total ratio=${ratio.toFixed(3)}`);
          assert.ok(upperRatio >= 0.20, `cone-like upper ratio=${upperRatio.toFixed(3)} h=${h.toFixed(3)} span=${span.toFixed(3)}`);
          assert.ok(h <= 0.135, `fragment too tall: ${h.toFixed(3)}`);
        } else {
          assert.ok(Math.abs(comp.minY - 0.127) < 0.002, `rail/ring minY=${comp.minY}`);
        }
      }
      assert.ok(maxSupportErr <= 0.002);

      // 3) Preserves slabs, clue, walkability, branches 10/62, timeline 0->1608->1800->0->1800, cold plate
      const step = (tick: number, run: typeof fire, cold: boolean) => {
        const s = galleryAt(run, 'foyer', tick);
        room.apply({
          ...s,
          time: tick / FPS,
          door: 0.69,
          day: cold ? 1 : 0,
          ...(cold ? { heat: 0, smoke: 0, glow: 0, lampPower: 0 } : {}),
        });
        a35.update(cold, s.collapse, s.soot);
        return {
          rubbleVis: rubble.visible,
          a35Vis: a35.root.visible,
          slab0Mat: slab0.matrixWorld.toArray(),
          rubbleMat: rubble.matrixWorld.toArray(),
        };
      };

      const h0a = step(0, fire, false);
      const h1608 = step(1608, fire, false);
      const h1800a = step(1800, fire, false);
      const h0b = step(0, fire, false);
      const h1800b = step(1800, fire, false);

      assert.equal(h0a.rubbleVis, false);
      assert.equal(h1608.rubbleVis, false);
      assert.equal(h1800a.rubbleVis, true);
      assert.deepEqual(h0b, h0a);
      assert.deepEqual(h1800b, h1800a);
      assert.equal(h1800a.a35Vis, false, 'A35 stays hidden when hot');

      const c1800 = step(LAST_TICK, fire, true);
      assert.equal(c1800.rubbleVis, true);
      assert.equal(c1800.a35Vis, true);

      for (const tick of [0, 1608, 1800, 0, 1800]) {
        const sHot = step(tick, safe, false);
        assert.equal(sHot.rubbleVis, false);
        assert.equal(sHot.a35Vis, false);
        const sCold = step(tick, safe, true);
        assert.equal(sCold.rubbleVis, false);
        assert.equal(sCold.a35Vis, false);
      }

      assert.deepEqual(copyGeoSnapshot(slab0.geometry), slab0Snap);
      const tp = positionTrace(slabTrace, fire);
      assert.ok(Math.hypot(tp.x - TRACE_SLAB_0[0], tp.z - TRACE_SLAB_0[2]) < 0.01);

      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const dTrace = Math.hypot(x - TRACE_SLAB_0[0], z - TRACE_SLAB_0[2]);
        assert.ok(dTrace >= TRACE_KEEPOUT_RADIUS - 1e-4, `vertex too close to trace: d=${dTrace}`);
        const inBust =
          x >= BUST_PEDESTAL_BOUNDS.minX - 0.04 && x <= BUST_PEDESTAL_BOUNDS.maxX + 0.04 &&
          z >= BUST_PEDESTAL_BOUNDS.minZ - 0.04 && z <= BUST_PEDESTAL_BOUNDS.maxZ + 0.04;
        assert.equal(inBust, false, `vertex inside bust pedestal: (${x}, ${z})`);
        if (walkable('foyer', x, z) && foyerAllows(fire, x, z)) {
          assert.ok(y <= 0.045, `tall rubble on walkable floor: (${x.toFixed(2)}, ${y.toFixed(3)}, ${z.toFixed(2)})`);
        }
      }

      // Exact TraceReplay camera check on tick 1608 matches C52 slab_0 hit points
      step(moment.tick, fire, false);
      const cam = new T.PerspectiveCamera(shot1608.fov, 16 / 9, 0.02, 100);
      cam.position.set(...shot1608.pos);
      cam.lookAt(...shot1608.look);
      cam.updateMatrixWorld();
      const visMeshes = listMeshes(room.root).filter((o) => o.visible);
      for (const [px, py, hex] of [[640, 360, 0x665141], [600, 435, 0x746758]] as const) {
        ray.setFromCamera(new T.Vector2((px + 0.5) / 640 - 1, 1 - (py + 0.5) / 360), cam);
        const hit = ray.intersectObjects(visMeshes, false)[0]!;
        assert.equal(hit.object, slab0);
        assert.equal(new T.Color().fromBufferAttribute(slab0.geometry.getAttribute('color'), hit.face!.a).getHex(), hex);
      }

      const pFree = nearestFoyerFree(fire, -6.5, 0);
      assert.ok(pFree && walkable('foyer', pFree.x, pFree.z) && foyerAllows(fire, pFree.x, pFree.z));

      // 4) Re-entry, A/B toggle, full restoration, and reproducible fresh install
      assert.equal(createFoyerChips(room.root, q, true), chips);
      chips.apply(false);
      assert.equal(rubble.geometry, origGeo);
      const afterOff = copyGeoSnapshot(rubble.geometry);
      assert.deepEqual(afterOff.pos, origSnap.pos);
      assert.deepEqual(afterOff.col, origSnap.col);
      assert.deepEqual(afterOff.uv, origSnap.uv);
      assert.deepEqual(afterOff.nrm, origSnap.nrm);
      assert.deepEqual(afterOff.idx, origSnap.idx);

      chips.apply(true);
      assert.equal(rubble.geometry, newGeo);

      const snapA = copyGeoSnapshot(newGeo);
      chips.dispose();
      chips.dispose();
      assert.equal(rubble.geometry, origGeo);

      const chips2 = createFoyerChips(room.root, q);
      assert.notEqual(chips2, chips);
      const snapB = copyGeoSnapshot(rubble.geometry);
      assert.deepEqual(snapB.pos, snapA.pos);
      assert.deepEqual(snapB.col, snapA.col);
      assert.deepEqual(snapB.uv, snapA.uv);
      assert.deepEqual(snapB.nrm, snapA.nrm);
      assert.deepEqual(snapB.idx, snapA.idx);
      chips2.dispose();
    } finally {
      chips.dispose();
      c52.dispose();
      a35.dispose();
      room.dispose();
    }
  });
}

test('A36 shared deterministic layout between High and Low', () => {
  const high = buildFoyerChips('high');
  const low = buildFoyerChips('low');
  try {
    assert.equal(high.stats.corniceRails, 5);
    assert.equal(low.stats.corniceRails, 5);
    assert.equal(high.stats.timberRails, 10);
    assert.equal(low.stats.timberRails, 10);
    assert.equal(high.stats.railSplinters, 60);
    assert.equal(low.stats.railSplinters, 60);
    const highByIdx = new Map(high.stats.placements.map((p) => [p.index, p]));
    assert.equal(low.stats.fragmentsTotal, 106);
    assert.equal(high.stats.fragmentsTotal, 216);
    for (const lp of low.stats.placements) {
      const hp = highByIdx.get(lp.index);
      assert.ok(hp, `missing high fragment for index ${lp.index}`);
      assert.equal(lp.x, hp.x);
      assert.equal(lp.z, hp.z);
      assert.equal(lp.surfaceY, hp.surfaceY);
      assert.equal(lp.family, hp.family);
      assert.equal(lp.radius, hp.radius);
      assert.equal(lp.height, hp.height);
    }
    for (let x = -7.5; x <= 2.2; x += 0.25) {
      for (let z = -2.1; z <= 2.0; z += 0.25) {
        assert.equal(isBlockedByFoyerMask(x, z), !foyerAllows(fire, x, z), `mask mismatch at (${x}, ${z})`);
      }
    }
  } finally {
    high.geometry.dispose();
    low.geometry.dispose();
  }
});

test('A36 shared disposal on room.dispose() and non-foyer safety', () => {
  const room = createAnnex('foyer', 'low');
  const rubble = room.root.getObjectByName('rubble') as T.Mesh;
  createFoyerChips(room.root, 'low');
  const improvedGeo = rubble.geometry;
  let disposedCount = 0;
  improvedGeo.addEventListener('dispose', () => disposedCount++);
  room.dispose();
  assert.equal(disposedCount, 1, 'improved geometry disposed with owner room');

  for (const place of ['dance', 'vestibule'] as const) {
    const other = createAnnex(place, 'low');
    const h = createFoyerChips(other.root, 'low');
    h.apply(true);
    h.dispose();
    other.dispose();
  }
  const empty = new T.Group();
  empty.name = 'annex_foyer';
  const eh = createFoyerChips(empty, 'low');
  eh.apply(false);
  eh.dispose();
});
