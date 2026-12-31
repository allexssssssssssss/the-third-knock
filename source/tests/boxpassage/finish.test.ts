import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  Mesh, MeshStandardMaterial, Raycaster, ShaderLib, Triangle, Vector3, type BufferGeometry, type WebGLRenderer,
} from 'three';
import { createBoxPassage } from '../../src/boxpassage';
import { DOOR_LEAF_X0, DOOR_LEAF_X1 } from '../../src/boxpassage/collision';
import { createPassageFilm } from '../../src/passageFilm';
import { createSconceChasing } from '../../src/sconceChasing';
import { THRESHOLD, visitPose } from '../../src/vision/path';

type Batch = Mesh<BufferGeometry, MeshStandardMaterial>;
const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, a + ' vs ' + b);
const ray = (mesh: Batch, y: number, z: number, from = 9.6, sign = -1) => {
  const hits = new Raycaster(new Vector3(from, y, z), new Vector3(sign, 0, 0)).intersectObject(mesh, false);
  assert.ok(hits.length, mesh.name + ' missing at ' + [from, y, z]);
  return hits[0].point.x;
};

function inspect({ material }: Batch) {
  const result = { ...ShaderLib.standard, uniforms: {} } as Parameters<typeof material.onBeforeCompile>[0];
  material.onBeforeCompile(result, {} as WebGLRenderer);
  return result;
}

function validTriangles(mesh: Batch) {
  const { position: p, normal: n, uv } = mesh.geometry.attributes;
  const t = new Triangle(), f = new Vector3(), a = new Vector3();
  let minDot = 1;
  for (let i = 0; i < p.count; i += 3) {
    t.a.fromBufferAttribute(p, i);
    t.b.fromBufferAttribute(p, i + 1);
    t.c.fromBufferAttribute(p, i + 2);
    assert.ok(t.getArea() > 1e-10);
    t.getNormal(f);
    for (let j = i; j < i + 3; j++) {
      a.fromBufferAttribute(n, j);
      near(a.length(), 1);
      minDot = Math.min(minDot, f.dot(a));
    }
    const du = (j: number) => uv.getX(i+j)-uv.getX(i);
    const dv = (j: number) => uv.getY(i+j)-uv.getY(i);
    assert.ok(Math.abs(du(1)*dv(2)-dv(1)*du(2)) > 1e-11, mesh.name + ' UV ' + i);
  }
  assert.ok(minDot > 0.80, mesh.name + ' normal ' + minDot);
}

for (const q of ['low', 'high'] as const) {
  test(q + ' | turned grip at the real cue, both clearances and three studs', () => {
    const room = createBoxPassage(q);
    const { root } = room;
    const pivot = root.getObjectByName('hero_door_pivot')!;
    const brass = root.getObjectByName('hero_door_leaf_brass') as Batch;
    const wood = root.getObjectByName('hero_door_leaf_wood') as Batch;
    function pose(door: number) {
      room.apply({ age: 0, lamps: 1, soot: 0, smoke: 0, door });
      root.updateMatrixWorld(true);
    }
    try {
      pose(0);
      validTriangles(brass);
      validTriangles(wood);
      validTriangles(root.getObjectByName('passage_wood_joinery') as Batch);
      const pos = brass.geometry.attributes.position;
      let lock = 0;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        if (y < 3.99 || y > 4.30 || x < -0.02) continue;
        lock++;
        // The entire new fitting stays in the original moving OBB; the
        // minimum X is also the outermost point of the finished timber.
        assert.ok(x >= DOOR_LEAF_X1 - 1e-8 && x < 0.056);
        assert.ok(z > -0.810 && z < -0.680);
      }
      assert.ok(lock > 0);
      const timber = wood.geometry.attributes.position;
      for (let i = 0; i < timber.count; i++) {
        assert.ok(timber.getX(i) >= DOOR_LEAF_X0 - 1e-8 && timber.getX(i) <= DOOR_LEAF_X1 + 1e-8);
        assert.ok(timber.getY(i) >= 3.110 - 1e-6 && timber.getY(i) <= 5.152 + 1e-6);
      }
      // Test actual opposing triangles at both screw centres and spindle.
      for (const y of [4.023, 4.10, 4.173]) {
        near(ray(brass, y, 4.915, 9.44, 1), ray(wood, y, 4.915));
      }
      for (const [y,z] of [[4.261,4.915], [4.226,4.897], [4.226,4.933]]) {
        near(ray(brass, y, z), 9.465);
        near(ray(brass, y, z, 9.460), 9.459);
      }
      near(ray(brass, 4.1, 4.957), 9.5025);
      assert.ok(ray(brass, 4.1, 4.957) - ray(wood, 4.1, 4.957) > 0.049);
      // Gaps behind the grip, under the button and freely around the elbow.
      for (const dz of [0.03, 0.042, 0.059, 0.075, 0.085]) {
        const underside = ray(brass, 4.1, 4.915 + dz, 9.466, 1);
        assert.ok(underside - ray(wood, 4.1, 4.915 + dz) > 0.030);
      }

      const cue = new Vector3(9.5025, 4.10, 4.957);
      const local = pivot.worldToLocal(cue.clone());
      let worst = 0;
      for (let i = 0; i <= 100; i++) {
        pose(i / 100);
        const actual = pivot.localToWorld(local.clone());
        const away = new Vector3(1,0,0).transformDirection(pivot.matrixWorld);
        const start = actual.clone().addScaledVector(away, 0.25);
        const hit = new Raycaster(start, away.negate()).intersectObjects([wood,brass])[0];
        assert.equal(hit.object, brass);
        worst = Math.max(worst, hit.point.distanceTo(actual));
      }
      assert.ok(worst < 1e-6);
      for (const t of [THRESHOLD, 8.17, THRESHOLD]) {
        const { shot, door } = visitPose(t);
        pose(door);
        const eye = new Vector3(...shot.pos);
        const target = pivot.localToWorld(local.clone());
        const line = new Raycaster(eye, target.clone().sub(eye).normalize());
        const hit = line.intersectObjects([wood,brass])[0];
        assert.equal(hit.object, brass);
        assert.ok(hit.point.distanceTo(target) < 0.0001);
      }
      console.log(q, '101 grip errors ≤', worst * 1000, 'mm');
    } finally {
      room.dispose();
    }
  });

  test(q + ' | cut veneer, paired profiles, aged finish and independent film', () => {
    const room = createBoxPassage(q);
    const { root } = room;
    const film = createPassageFilm(root, q);
    const chasing = createSconceChasing(root, q);
    const wood = root.getObjectByName('hero_door_leaf_wood') as Batch;
    const fixed = root.getObjectByName('passage_wood_joinery') as Batch;
    const brass = root.getObjectByName('hero_door_leaf_brass') as Batch;
    const wall = root.getObjectByName('passage_plaster_shell') as Batch;
    try {
      const tex = wood.material.map!;
      const pore = wood.material.roughnessMap!;
      const age = Float32Array.from({ length: 12 }, (_, i) => i / 12);
      const set = (door: number) => {
        room.apply({ door, age: door, lamps: 1 - door, smoke: 0, soot: door, sootStrip: age });
        root.updateMatrixWorld(true);
      };
      set(0);
      for (const y of [3.60, 4.49]) {
        // Opposite rays through the stile, bead, quirk and field.
        for (const [step, half] of [[-4,20], [8,19.9], [25,8], [75,15.5]]) {
          const z = 4.926 + step / 1000;
          near(ray(wood, y, z), 9.433 + half / 1000);
          near(ray(wood, y, z, 9.36, 1), 9.433 - half / 1000);
        }
      }
      const uvAt = (y: number, z: number) =>
        new Raycaster(new Vector3(9.6,y,z),new Vector3(-1,0,0)).intersectObject(wood)[0].uv!;
      // V follows the two actual rails lengthwise, then turns up the stile.
      near(uvAt(4.07,5.24).x, uvAt(4.07,5.32).x);
      near(uvAt(4.06,4.90).x, uvAt(4.47,4.90).x);
      assert.ok(Math.abs(uvAt(4.07,5.24).y - uvAt(4.07,5.32).y) > 0.04);
      assert.ok(Math.abs(uvAt(4.30,5.12).x - uvAt(4.30,5.38).x) < 0.015);
      assert.equal(fixed.material, wood.material);
      assert.equal(brass.material, (root.getObjectByName('passage_brass_and_mark') as Mesh).material);
      assert.equal(root.userData.textureBytes, q === 'high' ? 983040 : 245760);
      assert.equal(tex.image.width, q === 'high' ? 256 : 128);
      assert.equal(pore.image.width, tex.image.width / 2);
      assert.equal(tex.generateMipmaps, true);
      const woodPatch = inspect(wood), bronze = inspect(brass), plaster = inspect(wall);
      for (const shader of [woodPatch, bronze]) {
        assert.match(shader.vertexShader, /vPassCut = position;/);
        assert.match(shader.fragmentShader, /a14SootAt\(vPassPos.z\)/);
        assert.deepEqual(shader.uniforms.uSootStrip.value, age);
      }
      assert.match(woodPatch.fragmentShader, /texelRoughness\.b/);
      assert.match(bronze.fragmentShader, /c68Lock/);
      assert.doesNotMatch(plaster.fragmentShader, /vPassCut/);
      assert.match(plaster.fragmentShader, /uPassageFilm/);
      const world = wood.matrixWorld.clone();
      const states = [wood,brass].map(m => [m.geometry,m.material,m.material.version]);
      set(1); set(0.43); set(0);
      assert.deepEqual(wood.matrixWorld.elements, world.elements);
      assert.equal(wood.material.map, tex);
      assert.equal(wood.material.roughnessMap, pore);
      assert.deepEqual([wood,brass].map(m => [m.geometry,m.material,m.material.version]),states);
      let meshes = 0;
      root.traverse(n => { if (n instanceof Mesh) meshes++; });
      assert.equal(meshes,13);
    } finally {
      chasing.dispose();
      film.dispose();
      room.dispose();
    }
  });
}

// Distance from the hinge axis to the XZ projection of a Y-overlapping
// triangle. Taking the complete projection also bounds angled transitions.
function seatRadius(mesh: Batch, x: number, z: number, bottom: number, top: number) {
  const p = mesh.geometry.attributes.position;
  let min = Infinity;
  for (let i = 0; i < p.count; i += 3) {
    if (Math.min(p.getY(i),p.getY(i+1),p.getY(i+2)) > top ||
        Math.max(p.getY(i),p.getY(i+1),p.getY(i+2)) < bottom) continue;
    let pos = 0, neg = 0;
    for (let j = 0; j < 3; j++) {
      const k = i + (j+1) % 3;
      const u = p.getX(i+j)-x, v = p.getZ(i+j)-z;
      const a = p.getX(k)-x-u, b = p.getZ(k)-z-v;
      const cross = u*b-v*a;
      if (cross > 0) pos++;
      if (cross < 0) neg++;
      const t = Math.max(0, Math.min(1, -(u*a+v*b)/(a*a+b*b || 1)));
      min = Math.min(min, Math.hypot(u+a*t,v+b*t));
    }
    if (pos === 3 || neg === 3) return 0;
  }
  return min;
}

for (const q of ['low', 'high'] as const) {
  test(q + ' | four physical knuckles clear both pieces of timber throughout the turn', () => {
    const room = createBoxPassage(q);
    try {
      const pivot = room.root.getObjectByName('hero_door_pivot')!;
      const {x,z} = pivot.position;
      const get = (name: string) => room.root.getObjectByName(name) as Batch;
      const leaf = get('hero_door_leaf_wood'), casing = get('passage_wood_joinery');
      const clear: number[] = [];
      for (const level of ['top','bot']) {
        const y = get('hinge_' + level + '_fixed').position.y;
        for (const fixed of [false,true]) {
          const m = get(fixed ? 'passage_brass_and_mark' : 'hero_door_leaf_brass');
          const p = m.geometry.attributes.position;
          const rings = [0,0];
          const ends = [0.002,0.070].map(d => y+(fixed ? d : -d));
          for (let i = 0; i < p.count; i++) {
            const r = Math.hypot(p.getX(i)-(fixed ? x : 0), p.getZ(i)-(fixed ? z : 0));
            if (r > 0.030) continue;
            // Barrel rim heights exclude the intentional tenons at the rear.
            for (let k = 0; k < 2; k++) {
              if (Math.abs(p.getY(i)-ends[k]) < 1e-6) rings[k] = Math.max(rings[k],r);
            }
          }
          for (const r of rings) near(r, fixed ? 0.0105 : 0.011);
          const bottom = Math.min(...ends)-1e-6, top = Math.max(...ends)+1e-6;
          const radius = Math.max(...rings);
          // The rotation about the common Y axis is an isometry. One radial
          // lower bound per member works at every angle, even between frames.
          clear.push(seatRadius(leaf,0,0,bottom,top)-radius);
          clear.push(seatRadius(casing,x,z,bottom,top)-radius);
        }
      }
      assert.equal(clear.length,8);
      for (const d of clear) assert.ok(d >= 0.001 && d <= 0.003, String(d));
      near(seatRadius(leaf,0,0,4.10,4.10), Math.hypot(.005,.002));
      near(seatRadius(casing,x,z,4.10,4.10), .003);
      console.log(q,'knuckle clearances (mm)', clear.map(x => +(1000*x).toFixed(4)));
    } finally {
      room.dispose();
    }
  });
}
