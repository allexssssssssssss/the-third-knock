import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Light, Mesh, ShaderMaterial, Vector3 } from 'three';
import { createAnnex } from '../../src/annex';
import type { Quality } from '../../src/contracts';
import {
  auditDepositGlsl,
  BUST_PEDESTAL_BOUNDS,
  createFoyerRubble,
  DEPOSIT_FS,
  FOYER_INTEGRATION_GUIDE,
  FOYER_X,
  FOYER_Z,
  isFoyerRubbleActive,
  isInsideBustPedestal,
  isInsideLandedSlab,
  LANDED_SLABS,
  TRACE_KEEPOUT_RADIUS,
  TRACE_SLAB_0,
} from '../../src/foyerRubble';

function countTris(root: Group): number {
  let tris = 0;
  root.traverse((o) => {
    if (o instanceof Mesh) {
      const idx = o.geometry.index;
      tris += idx ? idx.count / 3 : o.geometry.getAttribute('position').count / 3;
    }
  });
  return tris;
}

test('A35 gating & lazy allocation', () => {
  const host = new Group();
  const h = createFoyerRubble(host, 'high');
  assert.equal(h.root.visible, false);
  assert.equal(h.root.children.length, 0, 'must not allocate geometry before first active update');

  const inactiveCases: Array<[boolean, number, number]> = [
    [false, 0, 0],
    [false, 0.59, 0.6],
    [false, 0.92, 1.0],
    [false, 1.0, 1.0],
    [true, 0, 0.37],
    [true, 0.28, 0.5],
    [true, 0.59, 0.8],
    [true, 0.919, 1.0],
    [true, NaN, 1.0],
    [true, Infinity, 1.0],
    [true, -Infinity, 1.0],
  ];
  for (const [cold, collapse, soot] of inactiveCases) {
    assert.equal(isFoyerRubbleActive(cold, collapse), false, `expected inactive (${cold}, ${collapse})`);
    h.update(cold, collapse, soot);
    assert.equal(h.root.visible, false);
    assert.equal(h.root.children.length, 0, 'must stay unallocated while inactive');
  }

  // Activate at cold=true, collapse=0.92
  assert.equal(isFoyerRubbleActive(true, 0.92), true);
  assert.equal(isFoyerRubbleActive(true, 1.0), true);
  h.update(true, 1.0, 1.0);
  assert.equal(h.root.visible, true);
  assert.equal(h.root.children.length, 2);

  h.dispose();
  assert.equal(host.children.length, 0);
});

test('A35 GLSL safety audit: zero fragCoord, zero textures, zero inverted smoothstep', () => {
  const audit = auditDepositGlsl(DEPOSIT_FS);
  assert.equal(audit.hasFragCoord, false, 'deposit shader must not use gl_FragCoord');
  assert.equal(audit.textureSamples, 0, 'deposit shader must use zero texture samples');
  assert.equal(audit.invertedSmoothsteps, 0, 'deposit shader must not invert smoothstep bounds');
  assert.match(FOYER_INTEGRATION_GUIDE, /galleryStage\.ts/);
  assert.match(FOYER_INTEGRATION_GUIDE, /createFoyerRubble/);
});

for (const q of ['low', 'high'] as Quality[]) {
  const maxTris = q === 'high' ? 6000 : 3000;

  test(`A35 [${q}]: draw/tri budget, foyer geometry clearances, non-mutation & normals`, () => {
    const foyer = createAnnex('foyer', q);
    foyer.apply({
      time: 120,
      smoke: 0,
      heat: 0,
      soot: 1,
      collapse: 1,
      glow: 0,
      door: 0.69,
      day: 1,
      lampPower: 0,
    });

    const slab0 = foyer.root.getObjectByName('slab_0') as Mesh;
    assert.ok(slab0, 'expected slab_0 in foyer');
    const origChildCount = foyer.root.children.length;
    const origSlab0Pos = slab0.position.toArray();
    const origSlab0Rot = slab0.rotation.toArray();
    const origSlab0Scale = slab0.scale.toArray();
    const origMeshes = new Map<string, { mat: unknown; visible: boolean }>();
    foyer.root.traverse((o) => {
      if (o instanceof Mesh) origMeshes.set(o.name, { mat: o.material, visible: o.visible });
    });

    const h = createFoyerRubble(foyer.root, q);
    h.update(true, 1.0, 1.0);
    foyer.root.updateMatrixWorld(true);

    // Ensure no mutation of existing foyer objects
    assert.equal(foyer.root.children.length, origChildCount + 1);
    assert.deepEqual(slab0.position.toArray(), origSlab0Pos);
    assert.deepEqual(slab0.rotation.toArray(), origSlab0Rot);
    assert.deepEqual(slab0.scale.toArray(), origSlab0Scale);
    for (const [name, snap] of origMeshes.entries()) {
      const m = foyer.root.getObjectByName(name) as Mesh;
      assert.equal(m.material, snap.mat, `${name} material must not be mutated`);
      assert.equal(m.visible, snap.visible, `${name} visibility must not be mutated`);
    }

    // Collect module meshes and verify budget
    const meshes: Mesh[] = [];
    let lights = 0;
    let textures = 0;
    h.root.traverse((o) => {
      if (o instanceof Light) lights++;
      if (o instanceof Mesh) {
        meshes.push(o);
        const mat = o.material as { map?: unknown };
        if (mat.map) textures++;
      }
    });
    assert.equal(lights, 0, 'must add zero lights');
    assert.equal(textures, 0, 'must use zero textures');
    assert.equal(meshes.length, 2, 'must use exactly 2 meshes (2 draw calls)');

    const tris = countTris(h.root);
    console.log(`[A35 unit ${q}] total tris = ${tris} (limit ${maxTris}), meshes = ${meshes.length}`);
    assert.ok(tris > 0 && tris <= maxTris, `[${q}] triangles ${tris} exceeds limit ${maxTris}`);
    assert.equal(h.root.userData.evidence, 'invented');
    assert.ok(typeof h.root.userData.basis === 'string' && h.root.userData.basis.length > 10);

    for (const m of meshes) {
      assert.equal(m.castShadow, false);
      assert.equal(m.receiveShadow, false);
      assert.equal(m.userData.evidence, 'invented');
    }

    const solid = meshes.find((m) => m.name === 'foyer_rubble_solid')!;
    const deposit = meshes.find((m) => m.name === 'foyer_rubble_deposit')!;
    assert.ok(solid && deposit);

    // Check solid vertices: floor chips strictly clear of slabs, trace marker, bust pedestal, walls
    const sp = solid.geometry.getAttribute('position');
    let floorVerts = 0;
    let ceilVerts = 0;
    const v = new Vector3();
    for (let i = 0; i < sp.count; i++) {
      v.fromBufferAttribute(sp, i);
      assert.ok(Math.abs(v.x) < FOYER_X, `x out of foyer: ${v.x}`);
      assert.ok(Math.abs(v.z) < FOYER_Z - 0.05, `z too close to wall/curtain: ${v.z}`);
      if (v.y < 1.0) {
        floorVerts++;
        assert.ok(v.y >= -1e-5 && v.y <= 0.035, `floor crumb y out of range: ${v.y}`);
        assert.ok(v.z >= -2.40 && v.z <= 2.30, `floor crumb z out of safe strip: ${v.z}`);
        assert.equal(isInsideLandedSlab(v.x, v.z, 0.01), false, `floor crumb inside slab at (${v.x}, ${v.z})`);
        assert.equal(isInsideBustPedestal(v.x, v.z, 0.05), false, `floor crumb inside bust at (${v.x}, ${v.z})`);
        const dTrace = Math.hypot(v.x - TRACE_SLAB_0[0], v.z - TRACE_SLAB_0[2]);
        assert.ok(dTrace > 0.80, `floor crumb too close to trace marker: d=${dTrace.toFixed(3)}`);
      } else {
        ceilVerts++;
        assert.ok(v.y >= 5.75 && v.y <= 7.75, `ceiling/attic vertex y out of range: ${v.y}`);
      }
    }
    assert.ok(floorVerts > 0, 'expected floor debris vertices');
    assert.ok(ceilVerts > 0, 'expected ceiling fracture/attic vertices');

    // Check landed slabs and bust constants sanity
    assert.equal(LANDED_SLABS.length, 4);
    assert.ok(TRACE_KEEPOUT_RADIUS >= 0.85);
    assert.ok(BUST_PEDESTAL_BOUNDS.minX < BUST_PEDESTAL_BOUNDS.maxX);

    // Check deposit bounds and upward-facing normals
    const dBox = new Box3().setFromObject(deposit);
    assert.ok(dBox.min.y >= 0.001 && dBox.max.y <= 0.005, `deposit y out of range: [${dBox.min.y}, ${dBox.max.y}]`);
    const dp = deposit.geometry.getAttribute('position');
    const dn = deposit.geometry.getAttribute('normal');
    const di = deposit.geometry.index!;
    const a = new Vector3(), b = new Vector3(), c = new Vector3();
    const e1 = new Vector3(), e2 = new Vector3(), cr = new Vector3(), n = new Vector3();
    for (let k = 0; k < di.count; k += 3) {
      const i0 = di.getX(k), i1 = di.getX(k + 1), i2 = di.getX(k + 2);
      a.fromBufferAttribute(dp, i0);
      b.fromBufferAttribute(dp, i1);
      c.fromBufferAttribute(dp, i2);
      e1.subVectors(b, a);
      e2.subVectors(c, a);
      cr.crossVectors(e1, e2);
      n.fromBufferAttribute(dn, i0);
      assert.ok(cr.dot(n) > 0, `deposit triangle ${k / 3} not upward-facing`);
    }

    h.dispose();
    foyer.dispose();
  });

  test(`A35 [${q}]: rewind determinism and idempotent dispose`, () => {
    const host = new Group();
    const h = createFoyerRubble(host, q);

    h.update(true, 1.0, 1.0);
    const deposit = h.root.getObjectByName('foyer_rubble_deposit') as Mesh;
    const mat = deposit.material as ShaderMaterial;
    const c1 = mat.uniforms.uCollapse.value;
    const s1 = mat.uniforms.uSoot.value;

    // Switch to Plan 10 Before / Control 62
    h.update(false, 0, 0);
    assert.equal(h.root.visible, false);
    h.update(true, 0, 0.375);
    assert.equal(h.root.visible, false);
    h.update(false, 1.0, 1.0);
    assert.equal(h.root.visible, false);

    // Rewind back to Plan 10 After
    h.update(true, 1.0, 1.0);
    assert.equal(h.root.visible, true);
    assert.equal(mat.uniforms.uCollapse.value, c1);
    assert.equal(mat.uniforms.uSoot.value, s1);

    h.dispose();
    h.dispose(); // idempotent
    assert.equal(host.children.length, 0);
    h.update(true, 1.0, 1.0);
    assert.equal(h.root.visible, false, 'update after dispose must remain inactive');
  });
}
