import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createDoorCraft } from '../../src/doorcraft';
import { portalPoint, portalDir } from '../../src/doorcraft/builder';
import { coordinates, portals, type Portal } from '../../src/finish/survey';
import { Passages } from '../../src/finish/passages';

const eps = 0.000004; // 4 µm including world-space float conversion

// Derive the corners independently from the actual landing matrices.
function steps(m: T.InstancedMesh, door: Portal) {
  const { stairOrigin, stairData, position } = m.geometry.attributes;
  const transform = new T.Matrix4(), p = new T.Vector3();
  const boxes: { kind: number; box: T.Box3 }[] = [];
  for (let i = 0; i < m.count; i++) {
    if (Math.abs(stairOrigin.getX(i) - door.x) > eps || Math.abs(stairOrigin.getZ(i) - door.z) > eps) continue;
    const kind = stairData.getW(i);
    if (![4, 5, 7, 8].includes(kind)) continue;
    m.getMatrixAt(i, transform);
    const box = new T.Box3();
    for (let j = 0; j < position.count; j++) {
      p.fromBufferAttribute(position, j).applyMatrix4(transform);
      const { u, v } = coordinates(door, p.x, p.z);
      box.expandByPoint(new T.Vector3(u, p.y - door.floor, v));
    }
    boxes.push({kind, box});
  }
  return (k: number) => boxes.filter(b => b.kind === k).map(b => b.box).sort((a,b) => a.min.z - b.min.z);
}

test('High · carpet rods touch real risers, sockets bear on the tread and capture both ends', () => {
  const craft = createDoorCraft('high'), walk = new Passages(new T.Group(), 'high');
  let joints = 0, maxGap = 0, probes = 0;
  function exact(value: number, target: number) {
    const gap = Math.abs(value - target);
    assert.ok(gap < eps, value + ' versus ' + target);
    maxGap = Math.max(maxGap, gap);
  }
  try {
    const metal = craft.root.getObjectByName('doorcraft_gilt') as T.Mesh;
    const stone = walk.root.getObjectByName('staircase_landings') as T.InstancedMesh;
    const pos = metal.geometry.attributes.position;
    const ray = new T.Raycaster();
    for (const door of portals) {
      const get = steps(stone, door), wood = get(4), pile = get(5), nosing = get(8), landing = get(7);
      assert.deepEqual([pile.length, wood.length, nosing.length], [7,7,7]);
      const down = door.rise < 0, dir = down ? 1 : -1;
      const hit = (u: number, y: number, v: number, vertical: boolean) => {
        ray.set(new T.Vector3(...portalPoint(door, u, y, v)),
          new T.Vector3(...portalDir(door, 0, vertical ? -1 : 0, vertical ? 0 : -dir)));
        ray.far = .1;
        const h = ray.intersectObject(stone, false)[0];
        assert.ok(h, door.id + ' missing support ' + [u,y,v]);
        probes++;
        return vertical ? h.point.y - door.floor : coordinates(door, h.point.x, h.point.z).v;
      };
      const trim: {u:number; v:number; y:number}[] = [];
      for (let i = 0; i < pos.count; i++) {
        const { u, v } = coordinates(door, pos.getX(i), pos.getZ(i));
        if (Math.abs(u) <= .43 && v >= .96 && v < 3.32) trim.push({u,v,y:pos.getY(i)-door.floor});
      }
      const count = down ? 7 : 6;
      assert.equal(trim.length, count * 52, door.id);
      for (let j = 0; j < count; j++) {
        const wall = down ? (j === 0 ? landing[0] : wood[j-1]).max.z : wood[j+1].min.z;
        const flat = (down ? nosing : wood)[j], carpet = pile[j], contact = carpet.max.y;
        const points: typeof trim = trim.filter(p => Math.abs(p.v - wall) < .04);
        assert.equal(points.length, 52);
        const shaft = points.filter(p => Math.abs(Math.abs(p.u)-.388) < eps);
        assert.equal(shaft.length, 16);
        exact(Math.min(...shaft.map(p => p.y)), contact);
        exact(Math.min(...shaft.map(p => dir*(p.v-wall))), 0);
        for (const u of [-.355, 0, .355]) {
          exact(hit(u, contact+.026, wall+dir*.009, true), contact);
          exact(hit(u, contact+.009, wall+dir*.040, false), wall);
        }
        for (const sign of [-1,1]) {
          const clip = points.filter(p => sign*p.u > 0 && Math.abs(sign*p.u-.388) > eps);
          const inside = Math.min(...clip.map(p => sign*p.u));
          const feet = clip.filter(p => Math.abs(p.y-flat.max.y) < eps);
          assert.ok(inside > carpet.max.x && feet.length >= 4);
          exact(Math.max(...shaft.map(p => sign*p.u)) - inside, .002);
          exact(Math.min(...clip.map(p => p.y)), flat.max.y);
          exact(Math.min(...clip.map(p => dir*(p.v-wall))), 0);
          assert.ok(Math.max(...clip.map(p => p.y)) < contact + .024);
          for (const p of feet) assert.ok(flat.distanceToPoint(new T.Vector3(p.u,p.y,p.v)) < eps);
          for (const d of [.001,.030]) exact(hit(sign*.404, contact+.026, wall+dir*d, true), flat.max.y);
          exact(hit(sign*.404, contact+.009, wall+dir*.040, false), wall);
        }
        joints++;
      }
    }
    assert.equal(joints, 31);
    console.log({ joints, sockets: 2*joints, probes, maxGapMicrometres: maxGap*1e6 });
  } finally {
    craft.dispose(); walk.dispose();
  }
});
