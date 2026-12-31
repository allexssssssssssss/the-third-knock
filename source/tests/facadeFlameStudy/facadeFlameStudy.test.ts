import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { Mesh, Scene, ShaderMaterial } from 'three';
import type { Quality } from '../../src/contracts';
import { Fire } from '../../src/director/fire';
import { GalleryStage } from '../../src/director/galleryStage';
import { StreetStage } from '../../src/director/streetStage';
import { Transport } from '../../src/director/transport';
import {
  attachFacadeFlameStudy,
  auditFacadeGlslSafety,
  buildFacadeFlameGlsl,
  countTextureSamples,
  FACADE_FOYER_INDICES,
  FACADE_ORIGINAL_ANCHOR,
  FACADE_VOLUME_SPECS,
  isFacadeFlamePatched,
  patchFacadeFlameShader,
} from '../../src/facadeFlameStudy';

test('A34 patch: exact anchor in src/director/fire.ts and GLSL safety invariants', () => {
  const fireSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/director/fire.ts'),
    'utf8',
  );
  const idx = fireSrc.indexOf(FACADE_ORIGINAL_ANCHOR);
  assert.ok(idx !== -1, 'FACADE_ORIGINAL_ANCHOR must match src/director/fire.ts verbatim');
  assert.equal(
    fireSrc.indexOf(FACADE_ORIGINAL_ANCHOR, idx + 1),
    -1,
    'anchor must be unique in src/director/fire.ts',
  );

  assert.deepEqual(countTextureSamples(FACADE_ORIGINAL_ANCHOR), {
    tex3d: 0,
    texelFetch: 0,
  });

  for (const spec of FACADE_VOLUME_SPECS) {
    const glsl = buildFacadeFlameGlsl(spec.role, spec.bias);
    const audit = auditFacadeGlslSafety(glsl);
    assert.equal(audit.tex3d, 0, `${spec.label}: must not add texture/n3/boil calls`);
    assert.equal(audit.texelFetch, 0, `${spec.label}: must not add texelFetch calls`);
    assert.equal(audit.powCalls, 0, `${spec.label}: must not call pow()`);
    assert.equal(
      audit.screenRandomCalls,
      0,
      `${spec.label}: must not use screen-space randomness`,
    );
    assert.equal(
      audit.invertedSmoothsteps,
      0,
      `${spec.label}: must not invert literal smoothstep bounds`,
    );
    assert.ok(audit.smoothstepCalls > 0, `${spec.label}: expected smoothstep shaping`);
  }

  assert.throws(() => patchFacadeFlameShader('void main(){}', 'cornice', -1), /not found/);
  assert.throws(
    () =>
      patchFacadeFlameShader(
        `${FACADE_ORIGINAL_ANCHOR}\n${FACADE_ORIGINAL_ANCHOR}`,
        'arch',
        0,
      ),
    /ambiguous/,
  );
});

for (const q of ['low', 'high'] as Quality[]) {
  const expectedSteps = q === 'high' ? 19 : 9;

  test(`A34 [${q}]: patches ONLY StreetStage foyer indices [0,1,6,7,8], keeps ROOF_DRAFT/steps/uniforms/bounds, reversible`, () => {
    const gas = new Transport();
    const dummyFilter = new ShaderMaterial({
      vertexShader: 'void main(){}',
      fragmentShader: 'void main(){}',
      uniforms: {},
    });
    const street = new StreetStage(q, gas, dummyFilter, (fog) => fog, false);

    const meshes: Mesh[] = [];
    street.scene.traverse((o) => {
      if (o instanceof Mesh && o.name === 'stage-radiance') meshes.push(o);
    });
    assert.equal(meshes.length, 10, 'StreetStage must contain 10 volumetric fire bands');

    const originals = meshes.map((m) => {
      const mat = m.material as ShaderMaterial;
      return {
        frag: mat.fragmentShader,
        steps: mat.defines.FIRE_STEPS,
        roofDraft: !!mat.defines.ROOF_DRAFT,
        uniformKeys: Object.keys(mat.uniforms).sort(),
        lo: mat.uniforms.lo.value.toArray(),
        span: mat.uniforms.span.value.toArray(),
      };
    });

    const handle = attachFacadeFlameStudy(
      street as unknown as Parameters<typeof attachFacadeFlameStudy>[0],
    );
    assert.equal(handle.patchedCount(), 5);
    assert.deepEqual(handle.patchedIndices(), [...FACADE_FOYER_INDICES]);
    assert.equal(handle.isEnabled(), false);

    handle.enable();
    handle.enable(); // idempotent
    assert.equal(handle.isEnabled(), true);

    const targetSet = new Set<number>(FACADE_FOYER_INDICES);
    for (let i = 0; i < meshes.length; i++) {
      const mat = meshes[i].material as ShaderMaterial;
      assert.equal(mat.defines.FIRE_STEPS, expectedSteps);
      assert.equal(mat.defines.FIRE_STEPS, originals[i].steps);
      assert.deepEqual(Object.keys(mat.uniforms).sort(), originals[i].uniformKeys);
      assert.deepEqual(mat.uniforms.lo.value.toArray(), originals[i].lo);
      assert.deepEqual(mat.uniforms.span.value.toArray(), originals[i].span);

      if (targetSet.has(i)) {
        assert.equal(originals[i].roofDraft, false, `index ${i} must not be ROOF_DRAFT`);
        assert.ok(isFacadeFlamePatched(mat.fragmentShader), `index ${i} must be patched`);
        assert.notEqual(mat.fragmentShader, originals[i].frag);
      } else {
        assert.equal(originals[i].roofDraft, true, `excluded index ${i} must be ROOF_DRAFT`);
        assert.equal(
          mat.fragmentShader,
          originals[i].frag,
          `ROOF_DRAFT index ${i} must remain verbatim unchanged`,
        );
      }
    }

    // Test the production constructor as well as the reversible experiment.
    const shipped = new StreetStage(q, gas, dummyFilter, (fog) => fog);
    const fragments: string[] = [];
    shipped.scene.traverse(o => {
      if (o instanceof Mesh && o.name === 'stage-radiance') fragments.push((o.material as ShaderMaterial).fragmentShader);
    });
    assert.deepEqual(fragments, meshes.map(m => (m.material as ShaderMaterial).fragmentShader));
    shipped.dispose();
    handle.disable();
    assert.equal(handle.isEnabled(), false);
    for (let i = 0; i < meshes.length; i++) {
      assert.equal(
        (meshes[i].material as ShaderMaterial).fragmentShader,
        originals[i].frag,
      );
    }

    handle.enable();
    handle.dispose();
    handle.dispose(); // idempotent
    assert.equal(handle.isEnabled(), false);
    assert.equal(handle.patchedCount(), 0);
    assert.deepEqual(handle.patchedIndices(), []);
    for (let i = 0; i < meshes.length; i++) {
      assert.equal(
        (meshes[i].material as ShaderMaterial).fragmentShader,
        originals[i].frag,
      );
    }

    street.dispose();
    dummyFilter.dispose();
    gas.dispose();
  });

  test(`A34 [${q}]: strictly refuses auditorium, GalleryStage, wrong scenes, and ROOF_DRAFT-only groups`, () => {
    // 1. Main auditorium Fire (no rue_le_peletier scene + hall-radiance/BOX_FRONT)
    const mainFire = new Fire(q);
    const mainOrig = mainFire.group.children.map(
      (o) => ((o as Mesh).material as ShaderMaterial).fragmentShader,
    );
    assert.throws(
      () => attachFacadeFlameStudy(mainFire.group),
      /refusing scene|hall-radiance/,
    );
    mainFire.group.children.forEach((o, i) => {
      assert.equal(((o as Mesh).material as ShaderMaterial).fragmentShader, mainOrig[i]);
    });
    mainFire.dispose();

    // 2. GalleryStage interior scenes (foyer, vestibule, dance)
    for (const place of ['foyer', 'vestibule', 'dance'] as const) {
      const gal = new GalleryStage(place, q);
      const galMeshes: Mesh[] = [];
      gal.scene.traverse((o) => {
        if (o instanceof Mesh && o.name === 'stage-radiance') galMeshes.push(o);
      });
      const galOrig = galMeshes.map((m) => (m.material as ShaderMaterial).fragmentShader);
      assert.throws(
        () =>
          attachFacadeFlameStudy(
            gal as unknown as Parameters<typeof attachFacadeFlameStudy>[0],
          ),
        /refusing scene/,
      );
      galMeshes.forEach((m, i) => {
        assert.equal((m.material as ShaderMaterial).fragmentShader, galOrig[i]);
      });
      gal.dispose();
    }

    // 3. Wrong scene name wrapping street-like volume
    const wrongScene = new Scene();
    wrongScene.name = 'auditorium';
    const decoy = new Fire(q, [[-5.16, 12.26, -2.3, 7.25, 8.58, 5.46]]);
    wrongScene.add(decoy.group);
    assert.throws(() => attachFacadeFlameStudy(decoy.group), /refusing scene/);
    decoy.dispose();

    // 4. ROOF_DRAFT-only group even inside rue_le_peletier
    const streetScene = new Scene();
    streetScene.name = 'rue_le_peletier';
    const roofOnly = new Fire(q, Array.from({ length: 10 }, () => [0, 18, -44, 9, 16, 15, true] as const));
    streetScene.add(roofOnly.group);
    assert.throws(() => attachFacadeFlameStudy(roofOnly.group), /ROOF_DRAFT/);
    roofOnly.dispose();
  });
}
