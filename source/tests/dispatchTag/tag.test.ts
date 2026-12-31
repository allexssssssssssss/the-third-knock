import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  Box3, BufferGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Ray, Raycaster, Triangle, Vector3
} from 'three';
import { createDispatchTag } from '../../src/dispatchTag';
import { Lens, serviceCameras } from '../../src/director/camera';
import { buildStore } from '../../src/protection/store';
import { createProtectionMaterials, disposeProtectionMaterials } from '../../src/protection/materials';

function triangles(g: BufferGeometry, visit: (t: Triangle) => void) {
  const pos = g.getAttribute('position'), ix = g.index;
  const {start, count} = g.drawRange, tr = new Triangle();
  for (let i = start; i < Math.min(start + count, ix?.count ?? pos.count); i += 3) {
    visit(tr.setFromAttributeAndIndices(pos, ix?.getX(i) ?? i, ix?.getX(i+1) ?? i+1, ix?.getX(i+2) ?? i+2));
  }
}

// Weld coincident points on the real fronts, backs and returns. Each edge must be
// used twice in opposite directions, even when the last paper bridge lets go.
function closed(g: BufferGeometry) {
  const edges = new Set<string>();
  let total = 0;
  function edge(a: Vector3, b: Vector3) {
    const x = a.toArray().join(','), y = b.toArray().join(',');
    assert.ok(!edges.has(x + '/' + y));
    edges.add(x + '/' + y);
    ++total;
  }
  triangles(g, t => {
    assert.ok(t.getArea() > 1e-10);
    edge(t.a,t.b); edge(t.b,t.c); edge(t.c,t.a);
  });
  assert.equal(edges.size, total);
  for (const e of edges) assert.ok(edges.has(e.split('/').reverse().join('/')));
}

function atUV(g: BufferGeometry, u: number, mm: number) {
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; ++i) {
    if (Math.abs(uv.getX(i)-u) < 1e-6 && Math.abs(uv.getY(i)-mm/300) < 1e-6) {
      return new Vector3().fromBufferAttribute(g.getAttribute('position'), i);
    }
  }
  throw Error('missing point on pattern');
}

function pierces(a: Triangle, b: Triangle) {
  const ray = new Ray(), p = new Vector3();
  function cuts(start: Vector3, end: Vector3) {
    ray.origin.copy(start);
    ray.direction.subVectors(end, start).normalize();
    return !!ray.intersectTriangle(b.a, b.b, b.c, false, p) && p.distanceToSquared(start) < end.distanceToSquared(start);
  }
  return cuts(a.a,a.b) || cuts(a.b,a.c) || cuts(a.c,a.a);
}

function bearing(paper: BufferGeometry, cord: BufferGeometry) {
  const post = new Box3(new Vector3(.329, 0, .761), new Vector3(.405, 2.765, .837));
  const padded = post.clone().expandByScalar(.009);
  const front = atUV(paper, .25, 19), back = atUV(paper, .75, 19);
  assert.ok(Math.abs(front.distanceTo(back) - .00064) < 1e-6);
  const edge = front.lerp(back, .5), tmp = new Vector3();
  const window = new Box3(), box = new Box3();
  let postGap = Infinity, eyeGap = Infinity;
  const lines: {triangle: Triangle; box: Box3}[] = [];
  triangles(cord, t => {
    assert.ok(t.getArea() > 1e-10 && !post.intersectsTriangle(t));
    postGap = Math.min(postGap, post.distanceToPoint(t.a), post.distanceToPoint(t.b), post.distanceToPoint(t.c));
    eyeGap = Math.min(eyeGap, t.closestPointToPoint(edge, tmp).distanceTo(edge));
    const bounds = new Box3().setFromPoints([t.a,t.b,t.c]);
    window.union(bounds);
    lines.push({triangle:t.clone(), box:bounds});
  });
  assert.ok(postGap < .00002 && eyeGap < .00002, 'real cord must bear on the post and the upper rim');
  triangles(paper, t => {
    assert.ok(!padded.intersectsTriangle(t));
    box.setFromPoints([t.a,t.b,t.c]);
    if (box.intersectsBox(window)) for (const line of lines) {
      if (!box.intersectsBox(line.box)) continue;
      assert.ok(!pierces(t,line.triangle) && !pierces(line.triangle,t), 'twine must pass through the eye only');
    }
  });
}

for (const quality of ['high','low'] as const) {
  test(quality + ' | actual raked rack, clear grip, arch, twine, torn stub and reset', () => {
    const mats = createProtectionMaterials(quality);
    const store = buildStore(mats, quality), tag = createDispatchTag(quality);
    store.rackGroup.add(tag.root);
    const paper = tag.root.getObjectByName('dispatch_paper') as Mesh<BufferGeometry, MeshStandardMaterial>;
    const tie = tag.root.getObjectByName('dispatch_twine') as Mesh<BufferGeometry, MeshStandardMaterial>;
    const shade = tag.root.getObjectByName('dispatch_shadow') as Mesh<BufferGeometry, MeshBasicMaterial>;
    const draw = [paper, tie, shade];
    const lens = new Lens();
    lens.set(serviceCameras.store, 1280, 720);
    const camera = lens.camera, tagPoint = new Vector3();
    const seen: Mesh[] = [];
    function first(point: Vector3) {
      const ray = new Raycaster(camera.position, point.clone().sub(camera.position).normalize());
      return ray.intersectObjects(seen, false)[0];
    }
    const original = () => draw.map(({geometry:g}) => [
      g.drawRange.start, g.drawRange.count, ...Object.values(g.attributes).map(a => a.array.slice()),
    ]);
    const start = original();
    const map = paper.material.map!;
    const accounting = new Set();
    for (const obj of [map, ...draw.map(o => o.geometry), ...draw.map(o => o.material)]) {
      obj.addEventListener('dispose', () => {assert.ok(!accounting.has(obj)); accounting.add(obj);});
    }
    try {
      assert.equal(tag.root.children.filter(o => o instanceof Mesh).length, draw.length);
      const ix = paper.geometry.index!;
      const body = paper.geometry.drawRange.count;
      const tris = draw.reduce((sum,o) => sum + Math.min(o.geometry.index!.count, o.geometry.drawRange.count) / 3, 0);
      assert.ok(tris <= 4000 && draw.length <= 4 && ix.count > body);
      // The occupied region of the new prop cannot meet any painted, stored or rolled stock.
      const bounds = new Box3().setFromObject(tag.root);
      store.stockGroup.traverse(o => {
        if (o instanceof Mesh) triangles(o.geometry, t => assert.ok(!bounds.intersectsTriangle(t)));
      });
      const last = new Vector3();
      for (let i = 0; i <= 16; ++i) {
        const sent = i === 16, t = sent ? 0 : i / 15;
        store.apply(!sent, 0, false);
        tag.apply(t, sent);
        store.group.updateMatrixWorld(true);
        seen.length = 0;
        store.group.traverseVisible(o => { if (o instanceof Mesh) seen.push(o); });
        tag.grip.getWorldPosition(tagPoint);
        const hit = first(tagPoint);
        assert.equal(hit?.object.name, 'dispatch_paper');
        assert.ok(hit.point.distanceTo(tagPoint) < 1e-6);
        if (!sent) {
          if (i > 0) assert.ok(tagPoint.y < last.y && tagPoint.distanceTo(camera.position) < last.distanceTo(camera.position));
          last.copy(tagPoint);
          for (const z of [-.42, 0, .42]) {
            const arch = store.group.localToWorld(new Vector3(.24, 1.08, z));
            assert.equal(first(arch)?.object.name, 'store_flats_canvas_front');
          }
        } else {
          assert.ok(!store.stockGroup.visible && tagPoint.y > last.y + .2);
          assert.notEqual(first(last)?.object.name, 'dispatch_paper');
        }
        const screen = tagPoint.clone().project(camera);
        assert.ok(Math.abs(screen.x) < .6 && Math.abs(screen.y) < .5);
        if (i % 5 === 0 || sent) {
          closed(paper.geometry);
          bearing(paper.geometry, tie.geometry);
        }
      }
      const stub = original();
      assert.ok(paper.geometry.drawRange.count < .6 * body);
      tag.apply(1, true);
      assert.deepEqual(original(), stub);
      tag.apply(0, false);
      assert.deepEqual(original(), start);
      tag.apply(.42, false);
      const halfway = original();
      tag.apply(1, false);
      tag.apply(.42, false);
      assert.deepEqual(original(), halfway);
      tag.apply(.2, true);
      assert.deepEqual(original(), stub);
      tag.apply(Number.NaN, false);
      assert.deepEqual(original(), start);
      assert.equal(map, paper.material.map);
    } finally {
      tag.dispose();
      tag.dispose();
      for (const g of store.geometries) g.dispose();
      disposeProtectionMaterials(mats);
    }
    assert.equal(tag.root.parent, null);
    assert.equal(accounting.size, 7);
  });
}
