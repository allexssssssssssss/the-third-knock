import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Light, Mesh, ShaderMaterial, Vector3 } from 'three';
import type { Quality } from '../../src/contracts';
import {
  createThresholdLight,
  isThresholdActive,
  thresholdStrength,
  USHER_XZ,
} from '../../src/thresholdLight';

function triangleCount(root: Group): number {
  let tris = 0;
  root.traverse((o) => {
    if (o instanceof Mesh) {
      const idx = o.geometry.index;
      tris += idx ? idx.count / 3 : o.geometry.getAttribute('position').count / 3;
    }
  });
  return tris;
}

test('A33 gating: strict opening && [38.46, 41.17) boundaries and lazy init', () => {
  const parent = new Group();
  const h = createThresholdLight(parent, 'high');
  assert.equal(h.root.visible, false);
  assert.equal(h.root.children.length, 0, 'must not allocate meshes before first active call');

  // Inactive cases
  for (const [open, t] of [
    [false, 39.72],
    [true, 0],
    [true, 38.459],
    [true, 41.17],
    [true, 41.171],
    [true, 107.2],
    [true, 120.4],
    [true, NaN],
    [true, Infinity],
    [true, -Infinity],
  ] as const) {
    assert.equal(isThresholdActive(open, t), false, `expected inactive for (${open}, ${t})`);
    h.update(open, t);
    assert.equal(h.root.visible, false);
    assert.equal(h.root.children.length, 0, 'must remain unallocated while inactive');
  }

  // Active cases
  for (const t of [38.46, 38.93, 39.72, 40.86, 41.169]) {
    assert.equal(isThresholdActive(true, t), true, `expected active at ${t}`);
    h.update(true, t);
    assert.equal(h.root.visible, true);
    assert.ok(thresholdStrength(t) >= 0 && thresholdStrength(t) <= 1.05);
  }

  h.dispose();
  assert.equal(parent.children.length, 0);
});

for (const q of ['low', 'high'] as Quality[]) {
  const maxTris = q === 'high' ? 6000 : 3200;

  test(`A33 [${q}]: budget, hypothesis tags, world bounds, usher clearance, front-facing normals`, () => {
    const parent = new Group();
    const h = createThresholdLight(parent, q);
    h.update(true, 39.72);
    h.root.updateMatrixWorld(true);

    const meshes: Mesh[] = [];
    let lights = 0;
    h.root.traverse((o) => {
      if (o instanceof Mesh) meshes.push(o);
      if (o instanceof Light) lights++;
    });

    assert.equal(lights, 0, 'must add zero THREE.Light instances');
    assert.ok(meshes.length > 0 && meshes.length <= 3, `mesh count ${meshes.length} must be <= 3`);
    const tris = triangleCount(h.root);
    assert.ok(tris > 0 && tris <= maxTris, `triangles ${tris} must be <= ${maxTris}`);

    assert.equal(h.root.userData.evidence, 'invented');
    assert.ok(typeof h.root.userData.basis === 'string' && h.root.userData.basis.length > 10);

    for (const m of meshes) {
      assert.equal(m.castShadow, false, `${m.name} must not cast shadows`);
      assert.equal(m.receiveShadow, false, `${m.name} must not receive shadows`);
      assert.equal(m.userData.evidence, 'invented');
      assert.ok(typeof m.userData.basis === 'string' && m.userData.basis.length > 10);
    }

    // Strict vestibule/top-step envelope
    const box = new Box3().setFromObject(h.root);
    assert.ok(box.min.x >= -1.62 && box.max.x <= 12.6, `x bounds out of range: [${box.min.x}, ${box.max.x}]`);
    assert.ok(box.min.y >= 0.45 && box.max.y <= 6.15, `y bounds out of range: [${box.min.y}, ${box.max.y}]`);
    assert.ok(box.min.z >= -6.22 && box.max.z <= 0.5, `z bounds out of range: [${box.min.z}, ${box.max.z}]`);

    // Opaque fixture geometry must stay strictly clear of usher cylinder (0.76, 0.494..2.28, -0.84) r=0.35
    const fix = meshes.find((m) => m.name === 'threshold_arch_details')!;
    const pos = fix.geometry.getAttribute('position');
    const v = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      if (v.y >= 0.52 && v.y <= 2.35) {
        const d = Math.hypot(v.x - USHER_XZ[0], v.z - USHER_XZ[1]);
        assert.ok(d > 0.35, `fixture vertex ${v.toArray()} too close to usher (d=${d.toFixed(3)})`);
      }
    }

    // Verify all bounce patch triangles are front-facing relative to their stored normal
    const bounce = meshes.find((m) => m.name === 'threshold_surface_bounce')!;
    const bp = bounce.geometry.getAttribute('position');
    const bn = bounce.geometry.getAttribute('normal');
    const bi = bounce.geometry.index!;
    const a = new Vector3(), b = new Vector3(), c = new Vector3();
    const e1 = new Vector3(), e2 = new Vector3(), cross = new Vector3(), n = new Vector3();
    for (let k = 0; k < bi.count; k += 3) {
      const i0 = bi.getX(k), i1 = bi.getX(k + 1), i2 = bi.getX(k + 2);
      a.fromBufferAttribute(bp, i0);
      b.fromBufferAttribute(bp, i1);
      c.fromBufferAttribute(bp, i2);
      e1.subVectors(b, a);
      e2.subVectors(c, a);
      cross.crossVectors(e1, e2);
      n.fromBufferAttribute(bn, i0);
      assert.ok(cross.dot(n) >= -1e-6, `back-facing triangle ${k / 3} in bounce mesh`);
    }

    h.dispose();
  });

  test(`A33 [${q}]: rewind determinism, quality re-attach, and idempotent dispose`, () => {
    const parent = new Group();
    const h = createThresholdLight(parent, q);

    h.update(true, 39.72);
    const bounce = h.root.getObjectByName('threshold_surface_bounce') as Mesh;
    const mat = bounce.material as ShaderMaterial;
    const s1 = mat.uniforms.uStrength.value;

    h.update(true, 120.4);
    assert.equal(h.root.visible, false);

    h.update(true, 39.72);
    assert.equal(h.root.visible, true);
    assert.equal(mat.uniforms.uStrength.value, s1, 'rewind must yield identical strength');

    h.dispose();
    h.dispose(); // idempotent
    assert.equal(parent.children.length, 0);
    h.update(true, 39.72);
    assert.equal(h.root.visible, false, 'update after dispose must remain inactive');
  });
}
