import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {LAST_TICK, NIGHT, type Run} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {galleryAt} from '../../src/sim/galleries';
import {createAnnex} from '../../src/annex';
import {entrances, walkBounds, walkable} from '../../src/app/walk';
import {positionTrace, traces} from '../../src/annexTrace';
import {foyerAllows, foyerAllowsAtCollapse, nearestFoyerFree} from '../../src/foyerFloor';

const run10 = simulate({...NIGHT});
const run0 = simulate({...NIGHT, care: 'neglect'});
const run28 = simulate({...NIGHT, care: 'repair'});
const run30 = simulate({...NIGHT, work: 'hire', care: 'neglect'});
const run32 = simulate({...NIGHT, fabric: 'treated'});
const run40 = simulate({...NIGHT, work: 'hire'});
const run62 = simulate({...NIGHT, work: 'hire', fabric: 'treated'});
const slabTrace = traces.find(t => t.id === 'foyer-slab')!;
const foyerEntries = entrances('foyer');

function pointNearTriXZ(
  ax: number, az: number,
  bx: number, bz: number,
  cx: number, cz: number,
  x: number, z: number,
  r2: number,
): boolean {
  const v0x = cx - ax, v0z = cz - az;
  const v1x = bx - ax, v1z = bz - az;
  const v2x = x - ax, v2z = z - az;
  const dot00 = v0x * v0x + v0z * v0z;
  const dot01 = v0x * v1x + v0z * v1z;
  const dot02 = v0x * v2x + v0z * v2z;
  const dot11 = v1x * v1x + v1z * v1z;
  const dot12 = v1x * v2x + v1z * v2z;
  const denom = dot00 * dot11 - dot01 * dot01;
  if (Math.abs(denom) > 1e-12) {
    const u = (dot11 * dot02 - dot01 * dot12) / denom;
    const v = (dot00 * dot12 - dot01 * dot02) / denom;
    if (u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9) return true;
  }
  const edges = [
    [ax, az, bx, bz],
    [bx, bz, cx, cz],
    [cx, cz, ax, az],
  ] as const;
  for (const [p1x, p1z, p2x, p2z] of edges) {
    const dx = p2x - p1x, dz = p2z - p1z;
    const ux = x - p1x, uz = z - p1z;
    const s = Math.max(0, Math.min(1, (ux * dx + uz * dz) / (dx * dx + dz * dz || 1)));
    const ex = ux - s * dx, ez = uz - s * dz;
    if (ex * ex + ez * ez <= r2) return true;
  }
  return false;
}

function bfsFoyer(run: Run, perMetre = 40) {
  const [x0, z0, x1, z1] = walkBounds('foyer');
  const ox = Math.floor(x0 * perMetre) - 1;
  const oz = Math.floor(z0 * perMetre) - 1;
  const w = Math.ceil(x1 * perMetre) + 2 - ox;
  const h = Math.ceil(z1 * perMetre) + 2 - oz;
  const labels = new Int32Array(w * h);
  const queue = new Int32Array(w * h);
  let base = 0;
  let avail = 0;
  for (let j = 1; j < h - 1; j++) {
    const z = (j + oz) / perMetre;
    for (let i = 1; i < w - 1; i++) {
      const x = (i + ox) / perMetre;
      if (!walkable('foyer', x, z)) continue;
      base++;
      if (foyerAllows(run, x, z)) {
        labels[i + j * w] = -1;
        avail++;
      }
    }
  }
  const offs = [-w, -1, 1, w];
  const sizes: number[] = [];
  for (let s = 0; s < labels.length; s++) {
    if (labels[s] !== -1) continue;
    const id = sizes.length + 1;
    let end = 1;
    labels[s] = id;
    queue[0] = s;
    for (let head = 0; head < end; head++) {
      const k = queue[head]!;
      for (const o of offs) {
        const t = k + o;
        if (labels[t] === -1) {
          labels[t] = id;
          queue[end++] = t;
        }
      }
    }
    sizes.push(end);
  }
  const loc = (x: number, z: number) => {
    if (!walkable('foyer', x, z) || !foyerAllows(run, x, z)) return 0;
    let best = 4;
    let id = 0;
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        const i = Math.round(x * perMetre) + di;
        const j = Math.round(z * perMetre) + dj;
        const c = labels[i - ox + (j - oz) * w] ?? 0;
        const d2 = (i - x * perMetre) ** 2 + (j - z * perMetre) ** 2;
        if (c > 0 && d2 < best) {
          best = d2;
          id = c;
        }
      }
    }
    return id;
  };
  return {base, avail, sizes, labels, ox, oz, w, h, loc};
}

test('Intact runs (including hall=lost without foyer collapse) always allow finite coordinates', () => {
  assert.equal(run10.estimate.cost, 10);
  assert.equal(run40.estimate.cost, 40);
  assert.equal(run62.estimate.cost, 62);
  assert.equal(run28.at(LAST_TICK).zones.hall.damage, 'lost');
  assert.equal(run30.at(LAST_TICK).zones.hall.damage, 'lost');
  assert.equal(galleryAt(run28, 'foyer', LAST_TICK).collapse, 0);
  assert.equal(galleryAt(run30, 'foyer', LAST_TICK).collapse, 0);
  assert.equal(galleryAt(run32, 'foyer', LAST_TICK).collapse, 0);

  const pts = [
    [-6, 0], [-4, 0], [-1.5, 0], [1, 0], [-13.74, 0.44], [-8.51, -0.812],
    [-13.68, -1.26], [13, 0.5], [0, 0], [100, -50],
  ] as const;
  for (const run of [run62, run40, run28, run30, run32]) {
    for (const [x, z] of pts) {
      assert.equal(foyerAllows(run, x, z), true);
    }
    assert.equal(foyerAllows(run, NaN, 0), false);
    assert.equal(foyerAllows(run, 0, Infinity), false);
    assert.equal(foyerAllows(run, -Infinity, 0), false);
  }
  assert.equal(foyerAllows(run10, NaN, 0), false);
  assert.equal(foyerAllows(run10, Infinity, 0), false);

  // Untelemetered stub Run returns true for finite coordinates without throwing.
  const stub = {...run10} as Run;
  assert.equal(foyerAllows(stub, -4, 0), true);
  assert.equal(foyerAllows(stub, NaN, 0), false);
});

test('Collapsed runs match real High and Low Three.js meshes with zero missed vertices and zero isolated walls', () => {
  assert.equal(galleryAt(run10, 'foyer', LAST_TICK).collapse, 1);
  assert.equal(galleryAt(run0, 'foyer', LAST_TICK).collapse, 1);

  for (const q of ['high', 'low'] as const) {
    const annex = createAnnex('foyer', q);
    try {
      annex.apply({time: 0, smoke: 0, heat: 0, soot: 0, collapse: 1, glow: 0, door: 0.56, day: 1, lampPower: 0});
      const v = new T.Vector3();
      const a = new T.Vector3();
      const b = new T.Vector3();
      const c = new T.Vector3();
      const structTris: {ax: number; az: number; bx: number; bz: number; cx: number; cz: number; minX: number; maxX: number; minZ: number; maxZ: number}[] = [];
      const beamTailTris = 15 * 12 + 24 * (q === 'high' ? 6 : 4) * 2;
      let checkedVerts = 0;

      for (const name of ['slab_0', 'slab_1', 'slab_2', 'slab_3', 'rubble'] as const) {
        const mesh = annex.root.getObjectByName(name) as T.Mesh;
        assert.ok(mesh && mesh.visible, `${q} ${name} visible`);
        const pos = mesh.geometry.getAttribute('position');
        const idx = mesh.geometry.index!;
        const mw = mesh.matrixWorld;
        const vertStart = name === 'rubble' ? pos.count - 15 * 24 - 25 * (q === 'high' ? 6 : 4) : 0;
        for (let i = vertStart; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(mw);
          if (v.y < -1e-4 || v.y > 1.81 || !walkable('foyer', v.x, v.z)) continue;
          checkedVerts++;
          assert.equal(foyerAllows(run10, v.x, v.z), false, `${q} ${name} missed (${v.x}, ${v.z})`);
          assert.equal(foyerAllows(run0, v.x, v.z), false, `${q} run0 ${name} missed (${v.x}, ${v.z})`);
        }
        const triCount = idx.count / 3;
        const triStart = name === 'rubble' ? triCount - beamTailTris : 0;
        for (let t = triStart; t < triCount; t++) {
          a.fromBufferAttribute(pos, idx.getX(t * 3)).applyMatrix4(mw);
          b.fromBufferAttribute(pos, idx.getX(t * 3 + 1)).applyMatrix4(mw);
          c.fromBufferAttribute(pos, idx.getX(t * 3 + 2)).applyMatrix4(mw);
          structTris.push({
            ax: a.x, az: a.z, bx: b.x, bz: b.z, cx: c.x, cz: c.z,
            minX: Math.min(a.x, b.x, c.x), maxX: Math.max(a.x, b.x, c.x),
            minZ: Math.min(a.z, b.z, c.z), maxZ: Math.max(a.z, b.z, c.z),
          });
        }
      }
      assert.ok(checkedVerts > 800, `expected >800 vertices checked, got ${checkedVerts}`);

      // Verify zero isolated blocked cells (every blocked point lies within 0.15 m of real structural geometry).
      const [x0, z0, x1, z1] = walkBounds('foyer');
      const r2 = 0.15 * 0.15;
      for (let z = z0; z <= z1 + 1e-9; z += 0.05) {
        for (let x = x0; x <= x1 + 1e-9; x += 0.05) {
          if (!walkable('foyer', x, z) || foyerAllows(run10, x, z)) continue;
          const near = structTris.some(
            t =>
              x >= t.minX - 0.15 && x <= t.maxX + 0.15 &&
              z >= t.minZ - 0.15 && z <= t.maxZ + 0.15 &&
              pointNearTriXZ(t.ax, t.az, t.bx, t.bz, t.cx, t.cz, x, z, r2),
          );
          assert.ok(near, `${q} isolated blocked point at (${x.toFixed(2)}, ${z.toFixed(2)})`);
        }
      }
    } finally {
      annex.dispose();
    }
  }
});

test('Intermediate collapse fractions match real High and Low meshes across chandelier and falling slabs', () => {
  // Below collapse=0.36 nothing enters walking height y <= 1.81.
  for (const col of [0, 0.25, 0.3, 0.35]) {
    assert.equal(foyerAllowsAtCollapse(col, 0, 0), true);
    assert.equal(foyerAllowsAtCollapse(col, -6, 0), true);
  }
  assert.equal(foyerAllowsAtCollapse(NaN, 0, 0), true);
  assert.equal(foyerAllowsAtCollapse(0.5, NaN, 0), false);

  for (const q of ['high', 'low'] as const) {
    const annex = createAnnex('foyer', q);
    try {
      const v = new T.Vector3();
      for (const col of [0.4, 0.48, 0.55, 0.65, 0.85, 0.91, 0.92]) {
        annex.apply({time: 0, smoke: 0, heat: 0, soot: 0, collapse: col, glow: 0, door: 0.56, day: 1, lampPower: 0});
        for (const name of ['falling_lustre', 'falling_lights', 'slab_0', 'slab_1', 'slab_2', 'slab_3', 'rubble'] as const) {
          const mesh = annex.root.getObjectByName(name) as T.Mesh;
          if (!mesh || !mesh.visible) continue;
          const pos = mesh.geometry.getAttribute('position');
          const mw = mesh.matrixWorld;
          const vertStart = name === 'rubble' ? pos.count - 15 * 24 - 25 * (q === 'high' ? 6 : 4) : 0;
          for (let i = vertStart; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i).applyMatrix4(mw);
            if (v.y < -1e-4 || v.y > 1.81 || !walkable('foyer', v.x, v.z)) continue;
            assert.equal(
              foyerAllowsAtCollapse(col, v.x, v.z),
              false,
              `${q} col=${col} ${name} missed (${v.x.toFixed(3)}, ${v.y.toFixed(3)}, ${v.z.toFixed(3)})`,
            );
          }
        }
      }
    } finally {
      annex.dispose();
    }
  }
});

test('BFS preserves all entrances and foyer-slab approach while blocking crossing the collapse', () => {
  for (const intact of [run62, run40, run28, run30]) {
    const g = bfsFoyer(intact, 40);
    assert.equal(g.avail, g.base);
    assert.equal(g.sizes.length, 1);
    const west = g.loc(-13.74, 0.44);
    const east = g.loc(13, 0.5);
    assert.ok(west > 0 && west === east);
    for (const e of foyerEntries) assert.equal(g.loc(e.x, e.z), west, e.id);
  }

  for (const collapsed of [run10, run0]) {
    const g = bfsFoyer(collapsed, 40);
    assert.ok(g.avail < g.base);
    const west = g.loc(-13.74, 0.44);
    const east = g.loc(13, 0.5);
    assert.ok(west > 0 && east > 0);
    assert.notEqual(west, east, 'no invented bypass through fallen slabs');
    assert.ok(g.sizes[west - 1]! / 1600 > 30);
    assert.ok(g.sizes[east - 1]! / 1600 > 60);

    for (const e of foyerEntries) {
      assert.equal(walkable('foyer', e.x, e.z) && foyerAllows(collapsed, e.x, e.z), true, e.id);
      assert.equal(g.loc(e.x, e.z), e.id === 'east' ? east : west, e.id);
    }
    assert.equal(g.loc(-7.8, 1.2), west, 'mid-west link reachable');

    // Approach to real foyer-slab trace point is well within radius=2.65 m.
    const tp = positionTrace(slabTrace, collapsed);
    let minD = Infinity;
    for (let j = 1; j < g.h - 1; j++) {
      const z = (j + g.oz) / 40;
      for (let i = 1; i < g.w - 1; i++) {
        if (g.labels[i + j * g.w] !== west) continue;
        const x = (i + g.ox) / 40;
        const d = Math.hypot(x - tp.x, z - tp.z);
        if (d < minD) minD = d;
      }
    }
    assert.ok(minD < 0.7 && minD <= slabTrace.radius, `minD=${minD}`);
    const bust = foyerEntries.find(e => e.id === 'bust')!;
    assert.ok(Math.hypot(bust.x - tp.x, bust.z - tp.z) <= slabTrace.radius);
  }

  // Simulate Walk-style 0.042 m substeps from foyer entrance toward trace and toward east.
  const canStep = (x: number, z: number) => walkable('foyer', x, z) && foyerAllows(run10, x, z);
  const tp = positionTrace(slabTrace, run10);
  let x = -13.74;
  let z = 0.44;
  for (let s = 0; s < 300; s++) {
    const dx = tp.x - x, dz = tp.z - z;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) break;
    const step = Math.min(0.042, len);
    const nx = x + (dx / len) * step;
    const nz = z + (dz / len) * step;
    if (canStep(nx, nz)) { x = nx; z = nz; }
    else if (canStep(nx, z)) x = nx;
    else if (canStep(x, nz)) z = nz;
    else break;
  }
  assert.ok(Math.hypot(x - tp.x, z - tp.z) <= slabTrace.radius, 'step march reaches trace radius');
  assert.ok(canStep(x, z));

  // Marching east from -13.74 across x=0 at z=0 must stop west of slab_0.
  let ex = -13.74;
  const ez = 0;
  for (let s = 0; s < 600; s++) {
    if (canStep(ex + 0.042, ez)) ex += 0.042;
    else break;
  }
  assert.ok(ex < -7.5, `cannot tunnel east through slabs, stopped at x=${ex}`);
});

test('nearestFoyerFree preserves valid entrances and evacuates blocked or pocketed points on side switch', () => {
  assert.equal(nearestFoyerFree(run10, NaN, 0), null);
  assert.equal(nearestFoyerFree(run10, 0, Infinity), null);
  assert.deepEqual(nearestFoyerFree(run62, -4, 0), {x: -4, z: 0});
  assert.deepEqual(nearestFoyerFree(run40, -1.5, 1.67), {x: -1.5, z: 1.67});

  for (const e of foyerEntries) {
    assert.deepEqual(nearestFoyerFree(run10, e.x, e.z), {x: e.x, z: e.z});
  }

  const g = bfsFoyer(run10, 40);
  const west = g.loc(-13.74, 0.44);
  const east = g.loc(13, 0.5);

  // Explicit probes inside slabs, rubble, bust corner, and the sealed +Z pocket north of slab_2.
  const probes = [
    [-6.5, 0], [-4.0, 0], [-1.5, 0], [1.0, 0], [-1.5, 1.67], [-1.0, 1.67],
    [-4.0, 1.7], [-7.1, -1.28], [0.67, 0], [-2.5, 0],
  ] as const;
  for (const [px, pz] of probes) {
    const p = nearestFoyerFree(run10, px, pz);
    assert.ok(p, `null for (${px}, ${pz})`);
    assert.ok(walkable('foyer', p.x, p.z) && foyerAllows(run10, p.x, p.z));
    const area = g.loc(p.x, p.z);
    assert.ok(area === west || area === east, `trapped in area ${area} for (${px}, ${pz}) -> (${p.x}, ${p.z})`);
  }

  // Dense grid sweep over the entire collapse zone.
  for (let z = -2.3; z <= 1.78 + 1e-9; z += 0.1) {
    for (let x = -8.6; x <= 3.1 + 1e-9; x += 0.1) {
      if (!walkable('foyer', x, z)) continue;
      const p = nearestFoyerFree(run10, x, z);
      assert.ok(p, `null at (${x.toFixed(2)}, ${z.toFixed(2)})`);
      assert.ok(walkable('foyer', p.x, p.z) && foyerAllows(run10, p.x, p.z));
      const area = g.loc(p.x, p.z);
      assert.ok(area === west || area === east, `pocket trap from (${x.toFixed(2)}, ${z.toFixed(2)})`);
    }
  }
});

test('foyerAllows is deterministic and does not mutate Run', () => {
  const before = JSON.stringify({input: run10.input, estimate: run10.estimate, events: run10.events});
  const a = foyerAllows(run10, -4, 0);
  const b = foyerAllows(run10, -4, 0);
  assert.equal(a, false);
  assert.equal(b, false);
  const after = JSON.stringify({input: run10.input, estimate: run10.estimate, events: run10.events});
  assert.equal(after, before);
});
