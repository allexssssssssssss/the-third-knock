import { test } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import {
  InstancedMesh,
  Light,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Points,
  Ray,
  ShaderMaterial,
  Triangle,
  Vector3,
  type BufferAttribute,
} from 'three';
import { SITE, type Quality } from '../../src/contracts/index';
import { createTheatre } from '../../src/theatre/index';
import { Cast } from '../../src/director/actors';
import { Lens, storyCamera } from '../../src/director/camera';
import { BLOWS, historyView, scoreTime, screenTime } from '../../src/director/score';
import {
  STRIKE_DURATION,
  createStrike,
  getStrikeMetrics,
  type StrikeHit,
} from '../../src/strike/index';
import { buildAllTracks } from '../../src/strike/physics';
import { NOTCH_X, NOTCH_Y, NOTCH_Z } from '../../src/strike/rail';

const TWO_MIB = 2 * 1024 * 1024;

function extractWorldTriangles(mesh: Mesh, world = true): Triangle[] {
  const out: Triangle[] = [];
  const geo = mesh.geometry;
  const pos = geo.getAttribute('position') as BufferAttribute;
  const idx = geo.index;
  const get = (i: number) => {
    const v = new Vector3().fromBufferAttribute(pos, idx ? idx.getX(i) : i);
    return world ? v.applyMatrix4(mesh.matrixWorld) : v;
  };
  const count = idx ? idx.count : pos.count;
  for (let i = 0; i < count; i += 3) out.push(new Triangle(get(i), get(i + 1), get(i + 2)));
  return out;
}

function buildRealRailCollider(theatre: ReturnType<typeof createTheatre>) {
  const meshes = ['hero_box_timber', 'hero_box_remnant', 'hero_notch']
    .map((n) => theatre.root.getObjectByName(n) as Mesh | undefined)
    .filter((m): m is Mesh => !!m && m.visible);
  const tris: Triangle[] = [];
  for (const m of meshes) {
    for (const t of extractWorldTriangles(m, true)) {
      if (Math.max(t.a.y, t.b.y, t.c.y) < NOTCH_Y - 0.06 || Math.min(t.a.y, t.b.y, t.c.y) > NOTCH_Y + 0.004) continue;
      if (Math.max(t.a.x, t.b.x, t.c.x) < NOTCH_X - 0.095 || Math.min(t.a.x, t.b.x, t.c.x) > NOTCH_X + 0.095) continue;
      if (Math.max(t.a.z, t.b.z, t.c.z) < NOTCH_Z - 0.5 || Math.min(t.a.z, t.b.z, t.c.z) > NOTCH_Z + 0.5) continue;
      tris.push(t);
    }
  }
  const ray = new Ray(new Vector3(), new Vector3(0, -1, 0));
  const hit = new Vector3();
  return {
    topY(x: number, z: number, above = NOTCH_Y - 0.06): number | null {
      ray.origin.set(x, NOTCH_Y + 0.2, z);
      let hi = -Infinity;
      let lo = Infinity;
      for (const t of tris) {
        if (ray.intersectTriangle(t.a, t.b, t.c, false, hit) && hit.y > above) {
          if (hit.y > hi) hi = hit.y;
          if (hit.y < lo) lo = hit.y;
        }
      }
      if (!Number.isFinite(hi) || hi - lo > 0.000002) return null;
      return hi;
    },
  };
}

function buildRealBatonCollider(cast: Cast) {
  const group = cast.hands[0].root;
  const brass = group.getObjectByName('baton_brass') as Mesh;
  const walnut = group.getObjectByName('baton_walnut') as Mesh;
  const ts = [...extractWorldTriangles(brass, false), ...extractWorldTriangles(walnut, false)].filter(
    (t) => Math.min(t.a.y, t.b.y, t.c.y) < 0.2,
  );
  const slices: Triangle[][] = Array.from({ length: 210 }, () => []);
  for (const t of ts) {
    const k0 = Math.max(0, Math.floor(Math.min(t.a.y, t.b.y, t.c.y) * 1e3));
    const k1 = Math.min(slices.length - 1, Math.floor(Math.max(t.a.y, t.b.y, t.c.y) * 1e3));
    for (let k = k0; k <= k1; k++) slices[k]!.push(t);
  }
  const inv = new Matrix4();
  const foot = new Vector3();
  const p = new Vector3();
  const tmp = new Vector3();
  const ray = new Ray();
  return {
    update() {
      inv.copy(brass.matrixWorld).invert();
      foot.setFromMatrixPosition(brass.matrixWorld);
    },
    penetration(v: Vector3): number {
      if (v.y <= foot.y || v.y >= foot.y + 0.2 || Math.abs(v.x - foot.x) > 0.019 || Math.abs(v.z - foot.z) > 0.019) {
        return 0;
      }
      p.copy(v).applyMatrix4(inv);
      ray.origin.set(0, p.y, 0);
      ray.direction.set(p.x, 0, p.z).normalize();
      const rr = p.x * p.x + p.z * p.z;
      let r2 = 0;
      for (const t of slices[Math.floor(p.y * 1e3)] ?? []) {
        if (ray.intersectTriangle(t.a, t.b, t.c, false, tmp)) {
          const d2 = tmp.x * tmp.x + tmp.z * tmp.z;
          if (d2 > r2) r2 = d2;
        }
      }
      return rr < r2 ? Math.min(p.y, Math.sqrt(r2) - Math.sqrt(rr)) : 0;
    },
  };
}

function snapshotHitState(system: ReturnType<typeof createStrike>, hit: StrikeHit) {
  const grp = system.root.getObjectByName(`strike_hit_${hit}`)!;
  const matrices: number[] = [];
  const points: number[] = [];
  const alphas: number[] = [];
  grp.traverse((obj) => {
    if (obj instanceof InstancedMesh) {
      const arr = obj.instanceMatrix.array as Float32Array;
      for (let i = 0; i < arr.length; i++) matrices.push(arr[i]!);
    } else if (obj instanceof Points) {
      const pos = obj.geometry.getAttribute('position').array as Float32Array;
      const alp = obj.geometry.getAttribute('aAlpha').array as Float32Array;
      for (let i = 0; i < pos.length; i++) points.push(pos[i]!);
      for (let i = 0; i < alp.length; i++) alphas.push(alp[i]!);
    }
  });
  return { visible: system.root.visible, hitVisible: grp.visible, matrices, points, alphas };
}

function extractPositions(system: ReturnType<typeof createStrike>, hit: StrikeHit) {
  const grp = system.root.getObjectByName(`strike_hit_${hit}`)!;
  const rigid: { name: string; count: number; xs: number[]; ys: number[]; zs: number[] }[] = [];
  const mote: { name: string; count: number; xs: number[]; ys: number[]; zs: number[]; as: number[] }[] = [];
  grp.traverse((obj) => {
    if (obj instanceof InstancedMesh) {
      const arr = obj.instanceMatrix.array as Float32Array;
      const xs: number[] = [], ys: number[] = [], zs: number[] = [];
      for (let i = 0; i < obj.count; i++) {
        xs.push(arr[i * 16 + 12]!);
        ys.push(arr[i * 16 + 13]!);
        zs.push(arr[i * 16 + 14]!);
      }
      rigid.push({ name: obj.name, count: obj.count, xs, ys, zs });
    } else if (obj instanceof Points) {
      const pos = obj.geometry.getAttribute('position').array as Float32Array;
      const alp = obj.geometry.getAttribute('aAlpha').array as Float32Array;
      const xs: number[] = [], ys: number[] = [], zs: number[] = [], as: number[] = [];
      for (let i = 0; i < pos.length / 3; i++) {
        xs.push(pos[i * 3]!);
        ys.push(pos[i * 3 + 1]!);
        zs.push(pos[i * 3 + 2]!);
        as.push(alp[i]!);
      }
      mote.push({ name: obj.name, count: as.length, xs, ys, zs, as });
    }
  });
  return { rigid, mote };
}

test('pure Node creation, initial hidden state, evidence tags, zero lights/textures', () => {
  for (const q of ['high', 'low'] as Quality[]) {
    const s = createStrike(q);
    assert.equal(s.root.visible, false);
    assert.equal(s.root.userData.evidence, 'invented');
    assert.ok(typeof s.root.userData.basis === 'string' && s.root.userData.basis.length > 10);

    let lightCount = 0;
    s.root.traverse((obj) => {
      if (obj instanceof Light) lightCount++;
      assert.equal(obj.userData.evidence, 'invented', `missing evidence tag on ${obj.name}`);
      assert.ok(typeof obj.userData.basis === 'string' && obj.userData.basis.length > 0, `missing basis on ${obj.name}`);
      if (obj instanceof InstancedMesh) {
        const mat = obj.material as MeshStandardMaterial;
        assert.equal(mat.map, null);
        assert.equal(mat.normalMap, null);
        assert.equal(mat.roughnessMap, null);
      }
      if (obj instanceof Points) {
        assert.ok(obj.material instanceof ShaderMaterial);
      }
    });
    assert.equal(lightCount, 0);
    s.dispose();
    s.dispose();
  }
});

test('budgets: draw calls, triangles, and track memory strictly within limits', () => {
  for (const q of ['high', 'low'] as Quality[]) {
    const s = createStrike(q);
    const m = getStrikeMetrics(s)!;
    assert.ok(m !== undefined);
    assert.ok(m.trackBytes <= TWO_MIB, `${q} trackBytes ${m.trackBytes} > ${TWO_MIB}`);
    assert.ok(m.maxDrawCalls <= (q === 'high' ? 4 : 3), `${q} maxDrawCalls ${m.maxDrawCalls}`);
    assert.ok(m.maxTriangles <= 2600, `${q} maxTriangles ${m.maxTriangles}`);
    for (const hm of m.hits) {
      assert.ok(hm.drawCalls <= (q === 'high' ? 4 : 3));
      assert.ok(hm.triangles <= 2600);
    }
    s.dispose();
  }
});

test('transferable buildAllTracks + createStrike(quality, tracks) equivalence with zero hidden rebake', () => {
  for (const q of ['high', 'low'] as Quality[]) {
    const ref = createStrike(q);
    const tracks = buildAllTracks(q);
    const buffers = new Set<ArrayBuffer>();
    const collect = (o: unknown) => {
      if (ArrayBuffer.isView(o)) {
        buffers.add(o.buffer as ArrayBuffer);
        return;
      }
      if (o && typeof o === 'object') for (const v of Object.values(o)) collect(v);
    };
    collect(tracks);
    assert.ok(buffers.size > 0);
    const totalBytes = [...buffers].reduce((acc, b) => acc + b.byteLength, 0);
    assert.equal(totalBytes, getStrikeMetrics(ref)!.trackBytes);

    const cloned = structuredClone(tracks, { transfer: [...buffers] });
    assert.ok([...buffers].every((b) => b.byteLength === 0), 'original ArrayBuffers must be detached after transfer');

    const t0 = performance.now();
    const fromTracks = createStrike(q, cloned);
    const initMs = performance.now() - t0;
    assert.ok(initMs < 25, `createStrike(q, tracks) took ${initMs.toFixed(2)} ms — looks like a hidden rebake`);

    for (const hit of [0, 1, 2] as StrikeHit[]) {
      for (const el of [0, 0.042513, 0.083333, 0.24, 0.6, 1.125, 1.8]) {
        ref.apply(hit, el);
        fromTracks.apply(hit, el);
        assert.deepEqual(snapshotHitState(fromTracks, hit), snapshotHitState(ref, hit));
      }
    }
    ref.dispose();
    fromTracks.dispose();
  }
});

test('visibility bounds and external root.visible=false recovery on same frame', () => {
  const s = createStrike('high');
  for (const bad of [-0.001, -1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, STRIKE_DURATION + 0.001, 5]) {
    s.apply(0, bad);
    assert.equal(s.root.visible, false, `expected hidden for elapsed=${bad}`);
  }
  s.apply(0, 0.24);
  assert.equal(s.root.visible, true);
  s.root.visible = false;
  s.apply(0, 0.24);
  assert.equal(s.root.visible, true);
  s.apply(99 as unknown as StrikeHit, 0.24);
  assert.equal(s.root.visible, false);
  s.dispose();
  s.apply(0, 0.24);
  assert.equal(s.root.visible, false);
});

test('arbitrary seek permutation invariance and two-instance independence', () => {
  const times = [0, 0.04, 1 / 12, 0.09, 0.24, 0.6, 1.125, 1.55, 1.8];
  const shuffled = [1.8, 0.24, 0.0, 1.125, 1 / 12, 0.09, 1.55, 0.6, 0.04];

  for (const q of ['high', 'low'] as Quality[]) {
    const a = createStrike(q);
    const b = createStrike(q);
    for (const hit of [0, 1, 2] as StrikeHit[]) {
      const forward = new Map<number, ReturnType<typeof snapshotHitState>>();
      for (const t of times) {
        a.apply(hit, t);
        forward.set(t, snapshotHitState(a, hit));
      }
      for (const t of shuffled) {
        b.apply(((hit + 1) % 3) as StrikeHit, 0.5);
        b.apply(hit, t);
        assert.deepEqual(snapshotHitState(b, hit), forward.get(t));
      }
    }
    a.dispose();
    b.apply(2, 0.35);
    assert.equal(b.root.visible, true);
    b.dispose();
  }
});

test('real theatre mesh vertex contacts, baton clearance, and dust continuity (high & low)', () => {
  const m = new Matrix4();
  const v = new Vector3();
  const p = new Vector3();
  const sampleTimes = [0, 1 / 360, 1 / 120, 1 / 90, 0.04, 1 / 12, 0.09, 0.24, 0.3555556, 0.3666667, 0.6, 1.125, 1.25];

  for (const q of ['high', 'low'] as Quality[]) {
    const theatre = createTheatre(q);
    const cast = new Cast(q);
    const lens = new Lens();
    const s = createStrike(q);
    const baton = buildRealBatonCollider(cast);

    try {
      for (const hit of [0, 1, 2] as StrikeHit[]) {
        const at = BLOWS[hit];
        const screen = screenTime(at);
        theatre.apply(historyView(at));
        const rail = buildRealRailCollider(theatre);

        let worstDepth = 0;
        let worstBaton = 0;
        let maxDustStep = 0;

        for (const t of sampleTimes) {
          const score = scoreTime(screen + t);
          lens.set(storyCamera(score), 1280, 720);
          cast.apply(lens.camera, score, 'past');
          cast.group.updateMatrixWorld(true);
          baton.update();
          s.apply(hit, t);

          const grp = s.root.children[hit]!;
          for (const obj of grp.children) {
            if (obj instanceof InstancedMesh) {
              const verts = obj.geometry.getAttribute('position') as BufferAttribute;
              for (let i = 0; i < obj.count; i++) {
                obj.getMatrixAt(i, m);
                const sz = Math.hypot(m.elements[0]!, m.elements[1]!, m.elements[2]!);
                if (sz < 0.00005) continue;
                p.setFromMatrixPosition(m);
                if (p.y < NOTCH_Y - 0.085) continue;
                for (let j = 0; j < verts.count; j++) {
                  v.fromBufferAttribute(verts, j).applyMatrix4(m);
                  const bPen = baton.penetration(v);
                  if (bPen > worstBaton) worstBaton = bPen;
                  if (v.y >= NOTCH_Y - 0.048 && Math.abs(v.x - NOTCH_X) <= 0.091) {
                    const ry = rail.topY(v.x, v.z, v.y - 0.02);
                    if (ry !== null) {
                      const depth = ry - v.y;
                      if (depth > worstDepth) worstDepth = depth;
                    }
                  }
                }
              }
            }
          }
        }

        // Dense 1/90 s mote continuity sweep across entire [0, 1.8] window
        const prev = new Map<string, Vector3>();
        for (let k = 0; k <= 162; k++) {
          const t = k / 90;
          s.apply(hit, t);
          const grp = s.root.children[hit]!;
          for (const obj of grp.children) {
            if (!(obj instanceof Points)) continue;
            const pos = obj.geometry.getAttribute('position') as BufferAttribute;
            const alp = obj.geometry.getAttribute('aAlpha') as BufferAttribute;
            for (let i = 0; i < pos.count; i++) {
              if (alp.getX(i) < 0.004) continue;
              const cur = new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
              const key = `${obj.name}/${i}`;
              const old = prev.get(key);
              if (old) {
                const d = old.distanceTo(cur);
                if (d > maxDustStep) maxDustStep = d;
              }
              prev.set(key, cur);
            }
          }
        }

        assert.ok(worstDepth <= 0.001, `q=${q} hit=${hit} worst vertex rail depth ${(worstDepth * 1000).toFixed(3)} mm > 1 mm`);
        assert.ok(worstBaton <= 0.00001, `q=${q} hit=${hit} worst baton penetration ${(worstBaton * 1000).toFixed(3)} mm`);
        assert.ok(maxDustStep <= 0.015, `q=${q} hit=${hit} max mote 1/90 s step ${(maxDustStep * 1000).toFixed(2)} mm > 15 mm`);
      }
    } finally {
      s.dispose();
      cast.dispose();
      theatre.dispose();
    }
  }
});

test('physical profiles: bounce reversal, restrained 1873 dust, matte char, crumbs faster than ash, no mid-air shelf', () => {
  const s = createStrike('high');

  s.apply(0, -0.02);
  assert.equal(s.root.visible, false);
  s.apply(0, 0);
  assert.ok(Math.max(...extractPositions(s, 0).rigid[0]!.ys) < NOTCH_Y + 0.025);

  let peakH0 = -Infinity;
  let sawBounceReversal = false;
  const prevY: number[] = [];
  const prevVy: number[] = [];
  for (let step = 0; step <= 180; step++) {
    const t = step * 0.01;
    s.apply(0, t);
    const chips = extractPositions(s, 0).rigid[1]!;
    for (let i = 0; i < chips.count; i++) {
      const y = chips.ys[i]!;
      if (y > peakH0) peakH0 = y;
      if (step > 0) {
        const vy = (y - prevY[i]!) / 0.01;
        if (step > 1 && prevVy[i]! < -0.15 && vy > 0.05 && y < NOTCH_Y + 0.025) sawBounceReversal = true;
        prevVy[i] = vy;
      } else prevVy[i] = 0;
      prevY[i] = y;
    }
  }
  assert.ok(peakH0 > NOTCH_Y + 0.05);
  assert.ok(sawBounceReversal);

  let peakH1 = -Infinity;
  for (let step = 0; step <= 180; step++) {
    s.apply(1, step * 0.01);
    for (const y of extractPositions(s, 1).mote[0]!.ys) if (y > peakH1) peakH1 = y;
  }
  assert.ok(peakH1 < peakH0);
  s.apply(1, 1.75);
  assert.ok(Math.max(...extractPositions(s, 1).mote[0]!.as) < 0.02);

  // Hit 2 matte char + resting vs sliding plates + faster crumbs than ash
  const h2Group = s.root.getObjectByName('strike_hit_2')!;
  h2Group.traverse((o) => {
    if (o instanceof InstancedMesh) {
      const mat = o.material as MeshStandardMaterial;
      assert.ok(mat.roughness >= 0.85);
      assert.equal(mat.metalness, 0);
    }
  });
  s.apply(2, 0.7);
  const h2 = extractPositions(s, 2);
  const avgCrumbY = h2.rigid[1]!.ys.reduce((a, b) => a + b, 0) / h2.rigid[1]!.count;
  const avgAshY = h2.mote[0]!.ys.reduce((a, b) => a + b, 0) / h2.mote[0]!.count;
  assert.ok(avgCrumbY < avgAshY - 0.08);
  const plateYs = h2.rigid[0]!.ys;
  assert.ok(plateYs.filter((y) => y >= NOTCH_Y - 0.01 && y <= NOTCH_Y + 0.025).length >= 3);
  assert.ok(plateYs.filter((y) => y < NOTCH_Y - 0.08).length >= 3);

  // All particles anchored near SITE.notch at contact
  s.apply(2, 0);
  const h2Start = extractPositions(s, 2);
  for (let i = 0; i < h2Start.rigid[0]!.count; i++) {
    assert.ok(Math.hypot(h2Start.rigid[0]!.xs[i]! - NOTCH_X, h2Start.rigid[0]!.zs[i]! - NOTCH_Z) < 0.14);
  }
  s.dispose();
});

test('warm-up apply() latency stays well under frame budget', () => {
  const s = createStrike('high');
  for (let i = 0; i < 120; i++) s.apply((i % 3) as StrikeHit, (i % 60) * 0.02);
  const times: number[] = [];
  for (let i = 0; i < 1200; i++) {
    const t0 = performance.now();
    s.apply((i % 3) as StrikeHit, ((i * 37) % 181) / 100);
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  assert.ok(times[600]! < 0.5, `median apply() too slow: ${times[600]!.toFixed(4)} ms`);
  assert.ok(times[1140]! < 1.5, `p95 apply() too slow: ${times[1140]!.toFixed(4)} ms`);
  s.dispose();
});

test('P20 regression: zero revivals, zero upward jumps, strictly monotonic fade across ALL raw tracks & rewind', () => {
  const named = [
    { q: 'low' as Quality, h: 0 as StrikeHit, gi: 1, i: 17 },
    { q: 'low' as Quality, h: 0 as StrikeHit, gi: 1, i: 11 },
    { q: 'low' as Quality, h: 2 as StrikeHit, gi: 0, i: 5 },
    { q: 'high' as Quality, h: 0 as StrikeHit, gi: 1, i: 10 },
    { q: 'high' as Quality, h: 0 as StrikeHit, gi: 1, i: 43 },
    { q: 'high' as Quality, h: 2 as StrikeHit, gi: 0, i: 7 },
  ];

  for (const q of ['high', 'low'] as Quality[]) {
    const tracks = buildAllTracks(q);
    for (let h = 0; h < 3; h++) {
      for (let gi = 0; gi < tracks[h]!.groups.length; gi++) {
        const g = tracks[h]!.groups[gi]!;
        const d = g.data;
        for (let i = 0; i < g.count; i++) {
          for (let f = 1; f < g.frames; f++) {
            const j = 8 * (i * g.frames + f);
            const s0 = d[j - 1]!;
            const s1 = d[j + 7]!;
            const dy = d[j + 1]! - d[j - 7]!;
            assert.ok(!(s0 <= 1e-6 && s1 > 0.01), `revival at q=${q} h=${h} g=${gi} i=${i} f=${f}: ${s0}->${s1}`);
            assert.ok(dy <= 0.045, `upward jump at q=${q} h=${h} g=${gi} i=${i} f=${f}: dy=${dy}`);
            assert.ok(s1 <= s0 + 1e-6, `scale regrow at q=${q} h=${h} g=${gi} i=${i} f=${f}: ${s0}->${s1}`);
          }
        }
      }
      const m = tracks[h]!.motes;
      if (m) {
        const md = m.data;
        for (let i = 0; i < m.count; i++) {
          for (let f = 1; f < m.frames; f++) {
            const j = 4 * (i * m.frames + f);
            if (f / m.fps >= 0.025 + 1 / m.fps) {
              assert.ok(md[j + 3]! <= md[j - 1]! + 1e-6, `mote alpha regrow q=${q} h=${h} i=${i} f=${f}`);
            }
          }
        }
      }
    }

    // Real rewind sequence + monotonic interpolated scale at 360 Hz through apply()
    const s = createStrike(q);
    const seq = [1.8, 1.6, 1.25, 0.6, 0.24, 0.0, 0.24, 1.25];
    const refMap = new Map<string, ReturnType<typeof snapshotHitState>>();
    for (const h of [0, 1, 2] as StrikeHit[]) {
      for (const t of [0.0, 0.24, 0.6, 1.25, 1.6, 1.8]) {
        s.apply(h, t);
        refMap.set(`${h}:${t}`, snapshotHitState(s, h));
      }
      for (const t of seq) {
        s.apply(h, t);
        const key = `${h}:${t}`;
        if (refMap.has(key)) assert.deepEqual(snapshotHitState(s, h), refMap.get(key));
      }
    }

    // 360 Hz scale monotonicity check via real instanced matrices
    const m4 = new Matrix4();
    for (const h of [0, 1, 2] as StrikeHit[]) {
      const prevSize = new Map<string, number>();
      for (let f = 0; f <= 648; f++) {
        s.apply(h, f / 360);
        const grp = s.root.children[h]!;
        for (const obj of grp.children) {
          if (!(obj instanceof InstancedMesh)) continue;
          for (let i = 0; i < obj.count; i++) {
            obj.getMatrixAt(i, m4);
            const sz = Math.hypot(m4.elements[0]!, m4.elements[1]!, m4.elements[2]!);
            const key = `${obj.name}/${i}`;
            const old = prevSize.get(key);
            if (old !== undefined) {
              assert.ok(sz <= old + 1e-5, `interpolated size regrew on ${q} h=${h} ${key} f=${f}: ${old}->${sz}`);
            }
            prevSize.set(key, sz);
          }
        }
      }
    }

    // Explicit named particles remain extinguished once scale hits zero
    for (const n of named.filter((x) => x.q === q)) {
      const g = tracks[n.h].groups[n.gi]!;
      let seenZero = false;
      for (let f = 0; f < g.frames; f++) {
        const sc = g.data[8 * (n.i * g.frames + f) + 7]!;
        if (seenZero) assert.equal(sc, 0);
        if (sc <= 1e-6) seenZero = true;
      }
    }
    s.dispose();
  }
});

test('P21: hero_box_remnant parapet clearance (Hit 1/2 only), edge-midpoint clearance, and anchor-relative fade', () => {
  const m = new Matrix4();
  const v = new Vector3();

  for (const q of ['high', 'low'] as Quality[]) {
    const s = createStrike(q);
    try {
      // 1. Parapet wall exclusion (x ∈ [7.18, 7.32], y ∈ [3.10, 3.98]) strictly for Hit 1 & Hit 2
      for (const hit of [1, 2] as StrikeHit[]) {
        let worstRigidParapet = 0;
        let worstMoteParapet = 0;
        for (let f = 0; f <= 216; f++) {
          const t = f / 120;
          s.apply(hit, t);
          const grp = s.root.children[hit]!;
          for (const obj of grp.children) {
            if (obj instanceof InstancedMesh) {
              const verts = obj.geometry.getAttribute('position') as BufferAttribute;
              for (let i = 0; i < obj.count; i++) {
                obj.getMatrixAt(i, m);
                if (Math.hypot(m.elements[0]!, m.elements[1]!, m.elements[2]!) < 0.00005) continue;
                for (let j = 0; j < verts.count; j++) {
                  v.fromBufferAttribute(verts, j).applyMatrix4(m);
                  if (v.z >= 3.6 && v.z <= 6.9 && v.y > 3.10 && v.y < 3.98 && v.x > 7.18 && v.x < 7.32) {
                    const depth = Math.min(v.x - 7.18, 7.32 - v.x, 3.98 - v.y);
                    if (depth > worstRigidParapet) worstRigidParapet = depth;
                  }
                }
              }
            } else if (obj instanceof Points) {
              const pos = obj.geometry.getAttribute('position') as BufferAttribute;
              const alp = obj.geometry.getAttribute('aAlpha') as BufferAttribute;
              for (let i = 0; i < pos.count; i++) {
                if (alp.getX(i) < 0.004) continue;
                const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
                if (z >= 3.6 && z <= 6.9 && y > 3.10 && y < 3.98 && x > 7.18 && x < 7.32) {
                  const depth = Math.min(x - 7.18, 7.32 - x, 3.98 - y);
                  if (depth > worstMoteParapet) worstMoteParapet = depth;
                }
              }
            }
          }
        }
        assert.ok(worstRigidParapet <= 0.001, `q=${q} hit=${hit} rigid parapet intrusion ${(worstRigidParapet * 1000).toFixed(3)} mm`);
        assert.ok(worstMoteParapet <= 0.001, `q=${q} hit=${hit} mote parapet intrusion ${(worstMoteParapet * 1000).toFixed(3)} mm`);
      }

      // 2. Confirm Hit 0 (timber) does NOT receive a false parapet floor at y=3.98 inside the wall band
      let hit0PassedBelow398 = false;
      for (let f = 0; f <= 216; f++) {
        s.apply(0, f / 120);
        const grp = s.root.children[0]!;
        for (const obj of grp.children) {
          if (!(obj instanceof InstancedMesh)) continue;
          for (let i = 0; i < obj.count; i++) {
            obj.getMatrixAt(i, m);
            if (Math.hypot(m.elements[0]!, m.elements[1]!, m.elements[2]!) < 0.00005) continue;
            const x = m.elements[12]!, y = m.elements[13]!;
            if (x > 7.18 && x < 7.32 && y < 3.95 && y > 3.20) hit0PassedBelow398 = true;
          }
        }
      }
      assert.equal(hit0PassedBelow398, true, `q=${q} Hit 0 should pass freely through open timber framing below 3.98`);

      // 3. Anchor-relative fade keeps resting fragments on the rail within 1 mm during fade
      const theatre = createTheatre(q);
      try {
        for (const hit of [0, 1, 2] as StrikeHit[]) {
          theatre.apply(historyView(BLOWS[hit]));
          const rail = buildRealRailCollider(theatre);
          s.apply(hit, 1.125);
          const fullCenters = new Map<string, Vector3>();
          const fullScales = new Map<string, number>();
          const grp = s.root.children[hit]!;
          for (const obj of grp.children) {
            if (!(obj instanceof InstancedMesh)) continue;
            for (let i = 0; i < obj.count; i++) {
              obj.getMatrixAt(i, m);
              const sz = Math.hypot(m.elements[0]!, m.elements[1]!, m.elements[2]!);
              const y = m.elements[13]!;
              if (sz > 0.00005 && y > NOTCH_Y - 0.06 && y < NOTCH_Y + 0.04) {
                fullCenters.set(`${obj.name}/${i}`, new Vector3(m.elements[12]!, y, m.elements[14]!));
                fullScales.set(`${obj.name}/${i}`, sz);
              }
            }
          }

          s.apply(hit, 1.72);
          for (const obj of grp.children) {
            if (!(obj instanceof InstancedMesh)) continue;
            const verts = obj.geometry.getAttribute('position') as BufferAttribute;
            for (let i = 0; i < obj.count; i++) {
              const key = `${obj.name}/${i}`;
              const refScale = fullScales.get(key);
              if (!refScale) continue;
              obj.getMatrixAt(i, m);
              const sz = Math.hypot(m.elements[0]!, m.elements[1]!, m.elements[2]!);
              const rel = sz / refScale;
              if (rel < 0.25 || rel > 0.90) continue;
              let minGap = Infinity;
              for (let j = 0; j < verts.count; j++) {
                v.fromBufferAttribute(verts, j).applyMatrix4(m);
                const ry = rail.topY(v.x, v.z, v.y - 0.02);
                if (ry !== null) minGap = Math.min(minGap, v.y - ry);
              }
              if (Number.isFinite(minGap) && minGap < 0.02) {
                assert.ok(minGap <= 0.0012, `q=${q} hit=${hit} ${key} late-fade gap ${(minGap * 1000).toFixed(3)} mm at relScale=${rel.toFixed(3)}`);
              }
            }
          }
        }
      } finally {
        theatre.dispose();
      }
    } finally {
      s.dispose();
    }
  }
});
