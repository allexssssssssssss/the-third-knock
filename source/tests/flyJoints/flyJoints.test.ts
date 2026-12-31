import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as T from 'three';
import { createTheatre } from '../../src/theatre';
import { RoomSet } from '../../src/finish/room';
import { SectionHouse } from '../../src/finish/sectionHouse';
import { WorkingStage } from '../../src/director/workingStage';
import { serviceCameras } from '../../src/director/camera';
import { createDrape } from '../../src/drape';
import { travel } from '../../src/drape/cloth';
import { viewFor } from '../../src/app/experiment';
import { simulate } from '../../src/sim';
import { EMPTY_VIEW, NIGHT, type Quality } from '../../src/contracts';

const DECK_Y = 4.25;
const CX = 8.45;
const CY = DECK_Y + 1.092;
const CZ = -1.80;
const RADIUS = 0.369;
const LEAD = 0.059;
const START = -0.436;
const DEAD = 6;
const TAU = Math.PI * 2;
const TURNS = travel / Math.hypot(TAU * RADIUS, LEAD);
const ROPE_Z = -2.72;
const AXLE_R = 0.086;

const DOWELS: ReadonlyArray<readonly [number, number, number, string]> = [
  [4.07, -2.52, 0.032, 'ledger_upstage'],
  [4.07, -1.80, 0.032, 'ledger_center'],
  [4.07, -1.08, 0.032, 'ledger_downstage'],
  [2.86, -2.52, 0.032, 'corbel_lo_upstage'],
  [2.86, -1.08, 0.032, 'corbel_lo_downstage'],
  [1.95, -2.52, 0.032, 'tie_upstage'],
  [1.95, -1.08, 0.032, 'tie_downstage'],
  [5.11, -2.64, 0.028, 'guardrail_upstage'],
];

function buildScene(quality: Quality, water: 'pump' | 'watch' = 'pump') {
  const scene = new T.Scene();
  const theatre = createTheatre(quality);
  const room = new RoomSet(scene, theatre.root, quality);
  const house = new SectionHouse(quality);
  scene.add(theatre.root, house.root);
  const wings = new WorkingStage(scene, quality, theatre.root);
  const run = simulate(water === 'pump' ? { ...NIGHT, water: 'pump' } : NIGHT);
  const view = { ...EMPTY_VIEW, age: 1, time: 0.217, device: viewFor(run, 0).device };
  theatre.apply(view);
  house.apply(view);
  room.apply(view, run.input, run, run.at(200), 1);
  wings.pose(view, { index: 0, lift: 1, mask: 0, travel: 0, steady: true });
  scene.updateMatrixWorld(true);
  return {
    scene,
    room,
    view,
    dispose() {
      room.dispose();
      house.dispose();
      wings.dispose();
      theatre.dispose();
    },
  };
}

function getTris(mesh: T.Mesh) {
  mesh.updateMatrixWorld(true);
  const pos = mesh.geometry.getAttribute('position');
  const idx = mesh.geometry.index;
  const count = idx ? idx.count : pos.count;
  const tris: Array<{ a: T.Vector3; b: T.Vector3; c: T.Vector3; n: T.Vector3 }> = [];
  const ab = new T.Vector3();
  const ac = new T.Vector3();
  for (let i = 0; i < count; i += 3) {
    const a = new T.Vector3().fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(mesh.matrixWorld);
    const b = new T.Vector3().fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(mesh.matrixWorld);
    const c = new T.Vector3().fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(mesh.matrixWorld);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    const n = new T.Vector3().crossVectors(ab, ac).normalize();
    tris.push({ a, b, c, n });
  }
  return tris;
}

function drapeStateHash(d: ReturnType<typeof createDrape>) {
  const h = createHash('sha256');
  d.root.traverse((o) => {
    h.update(JSON.stringify([o.name, o.visible, o.matrixWorld.elements]));
    if (o instanceof T.Mesh) {
      const g = o.geometry as T.BufferGeometry;
      h.update(JSON.stringify([g.drawRange, g.boundingBox, g.boundingSphere]));
      for (const attr of [g.index!, ...Object.values(g.attributes)]) {
        h.update(Buffer.from(attr.array.buffer, attr.array.byteOffset, attr.array.byteLength));
      }
    }
  });
  return h.digest('hex');
}

for (const quality of ['low', 'high'] as const) {
  test(`A38R ${quality}: all 8 wall dowels, ledger, and 4 corbels meet stage_masonry_shell flush with zero gap`, () => {
    const s = buildScene(quality, 'pump');
    try {
      const fixed = s.scene.getObjectByName('grand_oak_trestles_and_head_blocks') as T.Mesh;
      const wall = s.scene.getObjectByName('stage_masonry_shell') as T.Mesh;
      const tris = getTris(fixed);
      const rc = new T.Raycaster();

      // Measure real masonry inner face X via raycast at landing height.
      rc.set(new T.Vector3(10.5, 4.07, -1.80), new T.Vector3(1, 0, 0));
      const wallHit = rc.intersectObject(wall, false)[0];
      assert.ok(wallHit, 'stage_masonry_shell right wall must be hit');
      const wallX = wallHit.point.x;
      assert.ok(Math.abs(wallX - 11.0) < 1e-4, `unexpected wall inner face x=${wallX}`);

      // Verify EACH of the 8 dowels individually on real vertices & triangles.
      for (const [dy, dz, r, label] of DOWELS) {
        let minX = Infinity;
        let maxX = -Infinity;
        let hits = 0;
        for (const t of tris) {
          for (const v of [t.a, t.b, t.c]) {
            if (v.x < 10.75 || v.x > 11.05) continue;
            const d = Math.hypot(v.y - dy, v.z - dz);
            if (Math.abs(d - r) < 0.002) {
              minX = Math.min(minX, v.x);
              maxX = Math.max(maxX, v.x);
              hits++;
            }
          }
        }
        assert.ok(hits >= 12, `dowel ${label} (${dy}, ${dz}) not found (${hits} verts)`);
        assert.ok(Math.abs(maxX - wallX) < 1e-5, `dowel ${label} maxX=${maxX} gap/protrusion vs wall=${wallX}`);
        assert.ok(minX <= 10.8001, `dowel ${label} minX=${minX} fails to engage inward washer/support`);
      }

      // Verify wall ledger touches x = 11.000 and receives girders/spine joist (x <= 10.83).
      let ledgerMinX = Infinity;
      let ledgerMaxX = -Infinity;
      for (const t of tris) {
        const xs = [t.a.x, t.b.x, t.c.x];
        const ys = [t.a.y, t.b.y, t.c.y];
        const zs = [t.a.z, t.b.z, t.c.z];
        if (Math.min(...xs) >= 10.829 && Math.max(...xs) <= 11.001 &&
            Math.min(...ys) >= 3.949 && Math.max(...ys) <= 4.191 &&
            Math.min(...zs) >= -2.701 && Math.max(...zs) <= -0.899) {
          if (Math.max(...zs) - Math.min(...zs) > 1.7 || Math.abs(Math.abs(t.n.x) - 1) < 0.01 && Math.max(...zs) - Math.min(...zs) > 1.7) {
            ledgerMinX = Math.min(ledgerMinX, ...xs);
            ledgerMaxX = Math.max(ledgerMaxX, ...xs);
          }
        }
      }
      assert.ok(Math.abs(ledgerMaxX - wallX) < 1e-5, `wall ledger maxX=${ledgerMaxX} vs wall=${wallX}`);
      assert.ok(ledgerMinX <= 10.831, `wall ledger minX=${ledgerMinX} fails to meet girders`);

      // Verify all 4 wall corbels individually touch x = 11.000, and upper corbels reach girder bottom y = 3.950.
      for (const pz of [-2.52, -1.08]) {
        for (const [cy, yTop, label] of [[3.81, 3.95, 'upper'], [2.86, 2.99, 'lower']] as const) {
          let cMaxX = -Infinity;
          let cMinX = Infinity;
          let cMaxY = -Infinity;
          for (const t of tris) {
            const xs = [t.a.x, t.b.x, t.c.x];
            const ys = [t.a.y, t.b.y, t.c.y];
            const zs = [t.a.z, t.b.z, t.c.z];
            if (Math.abs((Math.min(...zs) + Math.max(...zs)) * 0.5 - pz) > 0.11) continue;
            if (Math.min(...ys) >= cy - 0.141 && Math.max(...ys) <= cy + 0.141 && Math.min(...xs) >= 10.819 && Math.max(...xs) <= 11.001) {
              // Corbel block width along X is 0.18 (10.82..11.00)
              if (Math.abs(Math.max(...zs) - Math.min(...zs)) >= 0.17 || Math.max(...xs) >= 10.999) {
                if (Math.abs(Math.max(...ys) - yTop) < 0.002 && Math.min(...ys) >= cy - 0.141) {
                  cMaxX = Math.max(cMaxX, ...xs);
                  cMinX = Math.min(cMinX, ...xs);
                  cMaxY = Math.max(cMaxY, ...ys);
                }
              }
            }
          }
          assert.ok(Math.abs(cMaxX - wallX) < 1e-5, `${label} corbel z=${pz} maxX=${cMaxX} vs wall=${wallX}`);
          assert.ok(cMinX <= 10.821, `${label} corbel z=${pz} minX=${cMinX}`);
          if (label === 'upper') {
            assert.ok(Math.abs(cMaxY - 3.95) < 1e-5, `upper corbel z=${pz} top=${cMaxY} fails to bear girder y=3.95`);
          }
        }
      }
    } finally {
      s.dispose();
    }
  });

  test(`A38R ${quality}: both transverse Z-braces embed solidly into post_9.52 and header_9.52 (0 mm gap)`, () => {
    const s = buildScene(quality, 'pump');
    try {
      const fixed = s.scene.getObjectByName('grand_oak_trestles_and_head_blocks') as T.Mesh;
      const tris = getTris(fixed);
      const rc = new T.Raycaster();

      // Extract the real diagonal triangles for both Z-braces (s = -1, +1) at x ≈ 9.52.
      for (const side of [-1, 1] as const) {
        const zVerts: T.Vector3[] = [];
        for (const t of tris) {
          const allX = [t.a.x, t.b.x, t.c.x];
          const allY = [t.a.y, t.b.y, t.c.y];
          const allZ = [t.a.z, t.b.z, t.c.z];
          if (Math.min(...allX) < 9.45 || Math.max(...allX) > 9.59) continue;
          if (Math.min(...allY) < 3.18 || Math.max(...allY) > 4.10) continue;
          const midZ = (Math.min(...allZ) + Math.max(...allZ)) * 0.5;
          if (side < 0 ? midZ >= -1.80 : midZ <= -1.80) continue;
          // Diagonal side faces of the swept 4-sided brace have |ny|>0.2 and |nz|>0.2.
          if (Math.abs(t.n.y) > 0.2 && Math.abs(t.n.z) > 0.2 && Math.max(...allY) - Math.min(...allY) > 0.4) {
            zVerts.push(t.a, t.b, t.c);
          }
        }
        assert.ok(zVerts.length >= 12, `Z-brace side=${side} diagonal triangles missing (${zVerts.length})`);

        // Group into upper and lower end vertices.
        const maxY = Math.max(...zVerts.map((v) => v.y));
        const minY = Math.min(...zVerts.map((v) => v.y));
        const upper = zVerts.filter((v) => v.y > maxY - 0.12);
        const lower = zVerts.filter((v) => v.y < minY + 0.12);

        // Upper end MUST embed cleanly inside header_9.52 (y∈[3.99, 4.19], z∈[-2.46, -1.14], x∈[9.45, 9.59]).
        assert.ok(maxY >= 4.080 && maxY <= 4.190, `Z-brace side=${side} upper maxY=${maxY}`);
        for (const v of upper) {
          assert.ok(v.y > 3.990, `Z-brace side=${side} upper cap vertex below header bottom 3.99: y=${v.y}`);
          assert.ok(v.z > -2.46 && v.z < -1.14, `Z-brace side=${side} upper cap z=${v.z} outside header`);
        }

        // Lower end MUST embed cleanly inside post_9.52 (z∈[-2.61, -2.43] or [-1.17, -0.99]).
        const postZMin = side < 0 ? -2.61 : -1.17;
        const postZMax = side < 0 ? -2.43 : -0.99;
        const lowerInPost = lower.filter((v) => v.z >= postZMin && v.z <= postZMax);
        assert.ok(lowerInPost.length === lower.length, `Z-brace side=${side} lower cap vertices outside post_9.52`);

        // Confirm real +Y ray from just below y=3.99 hits header_9.52 at y=3.99 while brace continues inside it.
        const probeZ = side < 0 ? -1.94 : -1.66;
        rc.set(new T.Vector3(9.52, 3.85, probeZ), new T.Vector3(0, 1, 0));
        const upHits = rc.intersectObject(fixed, false).filter((h) => h.point.y >= 3.98 && h.point.y <= 4.01);
        assert.ok(upHits.length >= 1, `missing header_9.52 underside at probeZ=${probeZ}`);
        assert.ok(Math.abs(upHits[0].point.y - 3.99) < 1e-4, `header bottom y=${upHits[0].point.y}`);
      }
    } finally {
      s.dispose();
    }
  });

  test(`A38R ${quality}: other load-bearing joints, bearing bores, rewind, 101-step winding, sightlines, and budgets`, () => {
    const s = buildScene(quality, 'pump');
    try {
      const fixed = s.scene.getObjectByName('grand_oak_trestles_and_head_blocks') as T.Mesh;
      const drum = s.scene.getObjectByName('grand_six_spoke_windlass') as T.Mesh;
      const wrap = s.scene.getObjectByName('grand_winding_hemp') as T.Mesh;
      const lines = s.scene.getObjectByName('grand_seven_travelling_lines') as T.Mesh;
      const tris = getTris(fixed);

      // Floor grounding, wall X upper bound (no protrusion past x=11.000), and deck bounds intact.
      let minDeck = Infinity;
      let maxX = -Infinity;
      let deckMinX = Infinity;
      let deckMaxX = -Infinity;
      let deckMinZ = Infinity;
      let deckMaxZ = -Infinity;
      for (const t of tris) {
        for (const v of [t.a, t.b, t.c]) {
          minDeck = Math.min(minDeck, v.y + v.z / 24);
          maxX = Math.max(maxX, v.x);
          if (Math.abs(v.y - DECK_Y) < 0.002 && v.x >= 6.95 && v.x <= 10.95 && v.z >= -2.685 && v.z <= -0.915) {
            deckMinX = Math.min(deckMinX, v.x);
            deckMaxX = Math.max(deckMaxX, v.x);
            deckMinZ = Math.min(deckMinZ, v.z);
            deckMaxZ = Math.max(deckMaxZ, v.z);
          }
        }
      }
      assert.ok(minDeck >= -1e-6 && minDeck < 1e-5, `raked floor contact=${minDeck}`);
      assert.ok(maxX >= 10.9999 && maxX <= 11.00001, `maxX=${maxX} must sit flush at 11.000`);
      assert.ok(Math.abs(deckMinX - 6.96) < 0.01 && Math.abs(deckMaxX - 10.94) < 0.01, `deck X changed: [${deckMinX}, ${deckMaxX}]`);
      assert.ok(Math.abs(deckMinZ - -2.68) < 0.01 && Math.abs(deckMaxZ - -0.92) < 0.01, `deck Z changed: [${deckMinZ}, ${deckMaxZ}]`);

      // Draw call, texture, and triangle budgets unchanged from A38.
      let draws = 0;
      let triTotal = 0;
      const maps = new Set<T.Texture>();
      s.scene.getObjectByName('grand_curtain')!.traverseVisible((o) => {
        if (o instanceof T.Mesh) {
          draws++;
          triTotal += (o.geometry.index ? o.geometry.index.count : o.geometry.getAttribute('position').count) / 3;
          const mat = o.material as T.MeshStandardMaterial;
          if (mat.map) maps.add(mat.map);
        }
      });
      assert.equal(draws, 9);
      assert.equal(maps.size, 1);
      assert.equal(triTotal, quality === 'high' ? 96888 : 40496);

      // Hollow bearing bores clear rotating axle.
      const pos = fixed.geometry.getAttribute('position');
      const v = new T.Vector3();
      for (const side of [-1, 1]) {
        const bx = CX + side * 0.802;
        let minR = Infinity;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(fixed.matrixWorld);
          if (v.x >= bx - 0.16 && v.x <= bx + 0.16) minR = Math.min(minR, Math.hypot(v.y - CY, v.z - CZ));
        }
        assert.ok(minR > AXLE_R + 0.002);
      }

      // Sightline rays from both cameras: zero cuts by grand_fly_gear.
      const waterMesh = s.scene.getObjectByName('water_tank_water') as T.Mesh;
      const rocker = s.scene.getObjectByName('water_pump_rocker')!;
      const pivot = new T.Vector3();
      rocker.getWorldPosition(pivot);
      const allMeshes: T.Mesh[] = [];
      s.scene.traverseVisible((o) => {
        if (o instanceof T.Mesh && (o.material as T.Material).visible !== false) allMeshes.push(o);
      });
      const isGear = (n: string) => /^grand_(oak_trestles|six_spoke|winding_hemp|seven_travelling)/.test(n);
      const rc = new T.Raycaster();
      for (const origin of [new T.Vector3(...serviceCameras.water.pos), new T.Vector3(5.56, 1.735, -2.76)]) {
        for (let i = 0; i < 100; i++) {
          const r = 0.47 * Math.sqrt((i + 0.5) / 100);
          const a = i * 2.399963229728653;
          const target = new T.Vector3(r * Math.cos(a), 0.0176, r * Math.sin(a)).applyMatrix4(waterMesh.matrixWorld);
          const dir = target.clone().sub(origin);
          const dist = dir.length();
          rc.set(origin, dir.normalize());
          rc.far = dist + 0.02;
          assert.equal(rc.intersectObjects(allMeshes, false).some((h) => h.distance > 0.01 && h.distance < dist - 0.02 && isGear(h.object.name)), false);
        }
        const pd = pivot.clone().sub(origin);
        const plen = pd.length();
        rc.set(origin, pd.normalize());
        rc.far = plen;
        assert.equal(rc.intersectObjects(allMeshes, false).some((h) => h.distance > 0.01 && h.distance < plen - 0.05 && isGear(h.object.name)), false);
      }

      // Direct reference keeps mesh checks live.
      assert.ok(drum && wrap && lines);
    } finally {
      s.dispose();
    }

    // Rewind & 101-section winding parity on direct and cached paths.
    for (const path of ['direct', 'cached'] as const) {
      const d = createDrape(quality, path);
      try {
        const view = { ...EMPTY_VIEW, era: 'opera' as const, build: 1, time: 0.5 };
        d.apply(view, 'grand', 0);
        const h0 = drapeStateHash(d);
        d.apply(view, 'grand', 0.4);
        const h04 = drapeStateHash(d);
        d.apply(view, 'grand', 1);
        const h1 = drapeStateHash(d);
        assert.notEqual(h0, h04);
        assert.notEqual(h04, h1);
        d.apply(view, 'grand', 0.4);
        assert.equal(drapeStateHash(d), h04);
        d.apply(view, 'grand', 0);
        assert.equal(drapeStateHash(d), h0);
        d.apply(view, 'grand', NaN);
        assert.equal(drapeStateHash(d), h0);

        const drum = d.root.getObjectByName('grand_six_spoke_windlass') as T.Mesh;
        const lines = d.root.getObjectByName('grand_seven_travelling_lines') as T.Mesh;
        const attr = lines.geometry.getAttribute('position');
        for (let i = 0; i <= 100; i++) {
          const open = i / 100;
          d.apply(view, 'grand', open);
          const t = TURNS * open;
          assert.ok(Math.abs(drum.rotation.x + t * TAU) < 1e-6);
          let sx = 0, sy = 0, sz = 0, ex = 0, ey = 0, ez = 0;
          for (let k = 0; k < 6; k++) {
            sx += attr.getX(6 + k); sy += attr.getY(6 + k); sz += attr.getZ(6 + k);
            ex += attr.getX(12 + k); ey += attr.getY(12 + k); ez += attr.getZ(12 + k);
          }
          const expX = CX + START + (DEAD + t) * LEAD;
          assert.ok(Math.hypot(sx / 6 - expX, sy / 6 - CY, sz / 6 - (CZ - RADIUS)) < 1e-4);
          assert.ok(Math.hypot(ex / 6 - 8.402, ey / 6 - 14.73, ez / 6 - ROPE_Z) < 1e-4);
        }
      } finally {
        d.dispose();
      }
    }
  });
}
