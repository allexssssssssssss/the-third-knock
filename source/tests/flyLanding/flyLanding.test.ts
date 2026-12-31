import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createTheatre } from '../../src/theatre';
import { RoomSet } from '../../src/finish/room';
import { SectionHouse } from '../../src/finish/sectionHouse';
import { WorkingStage } from '../../src/director/workingStage';
import { serviceCameras } from '../../src/director/camera';
import { canStand } from '../../src/director/walkFloor';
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
    run,
    dispose() {
      room.dispose();
      house.dispose();
      wings.dispose();
      theatre.dispose();
    },
  };
}

function triHitsBox(mesh: T.Mesh, region: T.Box3): { vertHits: number; triHits: number } {
  const pos = mesh.geometry.getAttribute('position');
  const idx = mesh.geometry.index;
  const count = idx ? idx.count : pos.count;
  const a = new T.Vector3();
  const b = new T.Vector3();
  const c = new T.Vector3();
  const triBox = new T.Box3();
  const tri = new T.Triangle();
  let vertHits = 0;
  let triHits = 0;
  for (let i = 0; i < pos.count; i++) {
    a.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    if (region.containsPoint(a)) vertHits++;
  }
  for (let i = 0; i < count; i += 3) {
    a.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(mesh.matrixWorld);
    b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(mesh.matrixWorld);
    c.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(mesh.matrixWorld);
    triBox.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c);
    if (triBox.intersectsBox(region)) {
      tri.set(a, b, c);
      if (region.intersectsTriangle(tri)) triHits++;
    }
  }
  return { vertHits, triHits };
}

for (const quality of ['low', 'high'] as const) {
  test(`A38 ${quality}: preserves mesh names, draw count, textures, and hidden-pose speed`, () => {
    const d = createDrape(quality, 'cached');
    const view = { ...EMPTY_VIEW, era: 'opera' as const, build: 1, time: 0.5 };
    d.apply(view, 'grand', 0.5);

    const expected = [
      'grand_fly_gear',
      'grand_oak_trestles_and_head_blocks',
      'grand_six_spoke_windlass',
      'grand_winding_hemp',
      'grand_seven_travelling_lines',
    ];
    for (const name of expected) {
      assert.ok(d.root.getObjectByName(name), `missing ${name}`);
    }

    let draws = 0;
    const textures = new Set<T.Texture>();
    d.root.traverseVisible((o) => {
      if (o instanceof T.Mesh) {
        draws++;
        const mat = o.material as T.MeshStandardMaterial;
        if (mat.map) textures.add(mat.map);
      }
    });
    assert.equal(draws, 9, 'must add zero draw calls');
    assert.ok(textures.size <= 1, `unexpected extra texture maps: ${textures.size}`);

    // Hidden poses must remain instant with zero NaN.
    d.apply({ ...view, era: 'timber' }, 'grand', 0.5);
    assert.equal(d.root.visible, false);
    const t0 = performance.now();
    for (let i = 0; i < 500; i++) {
      d.apply({ ...view, era: 'timber', time: i * 0.02 }, 'grand', (i % 10) / 10);
    }
    assert.ok(performance.now() - t0 < 50, 'hidden apply regressed');
    d.dispose();
  });

  test(`A38 ${quality}: complete separation from fire post (pump & watch), walkFloor, wall, and stage grid`, () => {
    for (const mode of ['pump', 'watch'] as const) {
      const s = buildScene(quality, mode);
      try {
        const fixed = s.scene.getObjectByName('grand_oak_trestles_and_head_blocks') as T.Mesh;
        const drum = s.scene.getObjectByName('grand_six_spoke_windlass') as T.Mesh;
        const wrap = s.scene.getObjectByName('grand_winding_hemp') as T.Mesh;

        // Zero penetration into the fire-post zone below y = 3.00 m
        // (excluding the pre-existing curtain guide post shoe at x=6.93, z=-0.866..-1.016).
        const fireZone = new T.Box3(new T.Vector3(6.40, -0.5, -2.90), new T.Vector3(9.25, 3.00, -1.03));
        for (const m of [fixed, drum, wrap]) {
          const hit = triHitsBox(m, fireZone);
          assert.equal(hit.vertHits, 0, `${m.name} has verts inside ${mode} zone below 3m`);
          assert.equal(hit.triHits, 0, `${m.name} has tris inside ${mode} zone below 3m`);
        }

        // Actual pump / watch bounding box clear of every moving/fixed gear mesh
        // (excluding pre-existing untouched curtain guide post shoe at x<=7.07, z>=-1.02).
        const postObj = s.scene.getObjectByName(mode === 'pump' ? 'water_pump_group' : 'water_watch_group')!;
        const postBox = new T.Box3().setFromObject(postObj);
        postBox.max.z = Math.min(postBox.max.z, -1.03);
        for (const m of [fixed, drum, wrap]) {
          const hit = triHitsBox(m, postBox);
          assert.equal(hit.vertHits, 0, `${m.name} intrudes ${mode} box`);
          assert.equal(hit.triHits, 0, `${m.name} tris intrude ${mode} box`);
        }

        // Grounding flush to raked floor, wall anchor reaching masonry x=11.0, clear of walkFloor.
        const pos = fixed.geometry.getAttribute('position');
        const v = new T.Vector3();
        let minDeck = Infinity;
        let maxX = -Infinity;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(fixed.matrixWorld);
          minDeck = Math.min(minDeck, v.y + v.z / 24);
          maxX = Math.max(maxX, v.x);
          if (v.y < 2.2) {
            assert.equal(canStand('backstage', v.x, v.z), false, `low support enters walkable floor at (${v.x}, ${v.z})`);
          }
        }
        assert.ok(minDeck >= -1e-6 && minDeck < 1e-5, `raked floor contact off: ${minDeck}`);
        assert.ok(maxX >= 10.95 && maxX <= 11.00, `wall anchor x=${maxX} should seat flush at masonry wall x=11.0`);

        // Confirm raised windlass drum & wheel vertices are cleanly above deckY = 4.25.
        const dPos = drum.geometry.getAttribute('position');
        let minDrumY = Infinity;
        for (let i = 0; i < dPos.count; i++) {
          v.fromBufferAttribute(dPos, i).applyMatrix4(drum.matrixWorld);
          minDrumY = Math.min(minDrumY, v.y);
        }
        assert.ok(minDrumY > DECK_Y + 0.25, `drum/wheel too close to deck: ${minDrumY}`);
      } finally {
        s.dispose();
      }
    }
  });

  test(`A38 ${quality}: true open bearing bores and positive rotating clearance`, () => {
    const d = createDrape(quality);
    d.apply({ ...EMPTY_VIEW, era: 'opera', build: 1, time: 0.4 }, 'grand', 0.5);
    const fixed = d.root.getObjectByName('grand_oak_trestles_and_head_blocks') as T.Mesh;
    const pos = fixed.geometry.getAttribute('position');
    const v = new T.Vector3();

    for (const s of [-1, 1]) {
      const bx = CX + s * 0.802;
      let minR = Infinity;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(fixed.matrixWorld);
        if (v.x >= bx - 0.16 && v.x <= bx + 0.16) {
          minR = Math.min(minR, Math.hypot(v.y - CY, v.z - CZ));
        }
      }
      assert.ok(minR > AXLE_R + 0.002, `bearing ${s} encroaches axle bore: minR=${minR} vs r=${AXLE_R}`);
    }
    d.dispose();
  });

  test(`A38 ${quality}: 101 winding sections, live tangent continuity, zero NaN, and rewind parity`, () => {
    const d = createDrape(quality);
    const drum = d.root.getObjectByName('grand_six_spoke_windlass') as T.Mesh;
    const wrap = d.root.getObjectByName('grand_winding_hemp') as T.Mesh;
    const lines = d.root.getObjectByName('grand_seven_travelling_lines') as T.Mesh;
    const attr = lines.geometry.getAttribute('position');
    const view = { ...EMPTY_VIEW, era: 'opera' as const, build: 1, time: 0.5 };

    const ringAvg = (r: number): [number, number, number] => {
      let sx = 0, sy = 0, sz = 0;
      for (let k = 0; k < 6; k++) {
        sx += attr.getX(r * 6 + k);
        sy += attr.getY(r * 6 + k);
        sz += attr.getZ(r * 6 + k);
      }
      return [sx / 6, sy / 6, sz / 6];
    };

    let prevCount = -1;
    let savedHalf: number[] = [];
    for (let i = 0; i <= 100; i++) {
      const open = i / 100;
      d.apply(view, 'grand', open);
      const t = TURNS * open;
      assert.ok(Math.abs(drum.rotation.x + t * TAU) < 1e-6);
      assert.equal(wrap.rotation.x, drum.rotation.x);
      assert.ok(wrap.geometry.drawRange.count >= prevCount);
      prevCount = wrap.geometry.drawRange.count;

      const p1 = ringAvg(1);
      const p2 = ringAvg(2);
      const expX = CX + START + (DEAD + t) * LEAD;
      assert.ok(Math.hypot(p1[0] - expX, p1[1] - CY, p1[2] - (CZ - RADIUS)) < 1e-4, `tangent drift at open=${open}`);
      assert.ok(Math.hypot(p2[0] - 8.402, p2[1] - 14.73, p2[2] - ROPE_Z) < 1e-4, `sheave drift at open=${open}`);
      assert.ok(attr.array.every(Number.isFinite));
      if (i === 50) savedHalf = Array.from(attr.array);
    }

    // Clamp & rewind checks
    d.apply(view, 'grand', NaN);
    assert.ok(drum.rotation.x === 0);
    d.apply(view, 'grand', 1.5);
    assert.ok(Math.abs(drum.rotation.x + TURNS * TAU) < 1e-6);
    d.apply(view, 'grand', 0.5);
    assert.deepEqual(Array.from(attr.array), savedHalf);
    d.dispose();
  });

  test(`A38 ${quality}: zero grand_fly_gear rays cut from serviceCameras.water and [5.56, 1.735, -2.76]`, () => {
    const s = buildScene(quality, 'pump');
    try {
      const waterMesh = s.scene.getObjectByName('water_tank_water') as T.Mesh;
      const rocker = s.scene.getObjectByName('water_pump_rocker')!;
      const pivot = new T.Vector3();
      rocker.getWorldPosition(pivot);

      const samples: T.Vector3[] = [];
      for (let i = 0; i < 100; i++) {
        const r = 0.47 * Math.sqrt((i + 0.5) / 100);
        const a = i * 2.399963229728653;
        samples.push(new T.Vector3(r * Math.cos(a), 0.0176, r * Math.sin(a)).applyMatrix4(waterMesh.matrixWorld));
      }

      const meshes: T.Mesh[] = [];
      s.scene.traverseVisible((o) => {
        if (o instanceof T.Mesh && (o.material as T.Material).visible !== false) meshes.push(o);
      });
      const isGear = (n: string) => /^grand_(oak_trestles|six_spoke|winding_hemp|seven_travelling)/.test(n);
      const rc = new T.Raycaster();

      for (const [label, origin] of [
        ['serviceCameras.water', new T.Vector3(...serviceCameras.water.pos)],
        ['[5.56,1.735,-2.76]', new T.Vector3(5.56, 1.735, -2.76)],
      ] as const) {
        let cutWater = 0;
        let visibleWater = 0;
        for (const target of samples) {
          const dir = target.clone().sub(origin);
          const dist = dir.length();
          rc.set(origin, dir.normalize());
          rc.far = dist + 0.02;
          const hits = rc.intersectObjects(meshes, false);
          if (hits.some((h) => h.distance > 0.01 && h.distance < dist - 0.02 && isGear(h.object.name))) {
            cutWater++;
          }
          const first = hits.find((h) => h.distance > 0.01);
          if (!first || first.object === waterMesh || first.distance >= dist - 0.02) visibleWater++;
        }
        assert.equal(cutWater, 0, `${label} water rays cut by windlass/landing: ${cutWater}`);
        if (label === 'serviceCameras.water') {
          assert.ok(visibleWater >= 55, `serviceCameras.water sees too little water: ${visibleWater}/100`);
        }

        const pDir = pivot.clone().sub(origin);
        const pDist = pDir.length();
        rc.set(origin, pDir.normalize());
        rc.far = pDist;
        const pGearHits = rc.intersectObjects(meshes, false).filter((h) => h.distance > 0.01 && h.distance < pDist - 0.05 && isGear(h.object.name));
        assert.equal(pGearHits.length, 0, `${label} pivot ray cut by ${pGearHits.map((h) => h.object.name).join(',')}`);
      }
    } finally {
      s.dispose();
    }
  });
}
