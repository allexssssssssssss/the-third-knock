import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { Mesh, ShaderMaterial } from 'three';
import type { Quality } from '../../src/contracts';
import { Fire } from '../../src/director/fire';
import {
  attachTierFlameStudy,
  BOX_FRONT_ORIGINAL_ANCHOR,
  BOX_FRONT_REFINED_GLSL,
  countTextureSamples,
  isBoxFrontPatched,
  patchBoxFrontShader,
} from '../../src/tierFlameStudy';

test('A30 patch: exact anchor in src/director/fire.ts, zero extra texture samples', () => {
  const fireSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/director/fire.ts'), 'utf8');
  const idx = fireSrc.indexOf(BOX_FRONT_REFINED_GLSL);
  assert.ok(idx !== -1, 'Installed fire must match the verified A30 shader');
  assert.equal(fireSrc.indexOf(BOX_FRONT_REFINED_GLSL, idx + 1), -1, 'anchor must be unique');

  const origSamples = countTextureSamples(BOX_FRONT_ORIGINAL_ANCHOR);
  const newSamples = countTextureSamples(BOX_FRONT_REFINED_GLSL);
  assert.deepEqual(origSamples, { tex3d: 0, texelFetch: 0 });
  assert.deepEqual(newSamples, { tex3d: 0, texelFetch: 0 });

  assert.throws(() => patchBoxFrontShader('void main(){}'), /not found/);
  assert.throws(
    () => patchBoxFrontShader(`${BOX_FRONT_ORIGINAL_ANCHOR}\n${BOX_FRONT_ORIGINAL_ANCHOR}`),
    /ambiguous/,
  );
});

for (const q of ['low', 'high'] as Quality[]) {
  test(`A30 [${q}]: patches only hall-radiance BOX_FRONT, preserves stage/ROOF_DRAFT/steps, reversible dispose`, () => {
    const fire = new Fire(q);
    const stageMesh = fire.group.children.find((o) => o.name === 'stage-radiance') as Mesh;
    const halls = fire.group.children.filter((o) => o.name === 'hall-radiance') as Mesh[];
    assert.ok(stageMesh instanceof Mesh);
    assert.equal(halls.length, 2);

    const stageMat = stageMesh.material as ShaderMaterial;
    const origStageFrag = stageMat.fragmentShader;
    const origStageSteps = stageMat.defines.FIRE_STEPS;
    // The production shader is now B. Reconstruct the frozen A fixture for
    // this reversible helper test and verify reinstallation byte by byte.
    const installed = halls.map(m => (m.material as ShaderMaterial).fragmentShader);
    for(const mesh of halls){
      const mat=mesh.material as ShaderMaterial;
      assert.ok(mat.fragmentShader.includes(BOX_FRONT_REFINED_GLSL));
      mat.fragmentShader=mat.fragmentShader.replace(BOX_FRONT_REFINED_GLSL,BOX_FRONT_ORIGINAL_ANCHOR);
    }
    const origHallFrags = halls.map((m) => (m.material as ShaderMaterial).fragmentShader);
    const origHallSteps = halls.map((m) => (m.material as ShaderMaterial).defines.FIRE_STEPS);
    const origUniformKeys = halls.map((m) => Object.keys((m.material as ShaderMaterial).uniforms).sort());

    const study = attachTierFlameStudy(fire.group);
    assert.equal(study.patchedCount(), 2);
    assert.equal(study.isEnabled(), false);

    // Enable -> only hall-radiance BOX_FRONT patched; zero change to stage, uniforms, FIRE_STEPS
    study.enable();
    assert.equal(study.isEnabled(), true);
    assert.equal(stageMat.fragmentShader, origStageFrag);
    assert.equal(stageMat.defines.FIRE_STEPS, origStageSteps);
    for (let i = 0; i < halls.length; i++) {
      const m = halls[i].material as ShaderMaterial;
      assert.ok(isBoxFrontPatched(m.fragmentShader));
      assert.equal(m.fragmentShader,installed[i]);
      assert.equal(m.defines.FIRE_STEPS, origHallSteps[i]);
      assert.deepEqual(Object.keys(m.uniforms).sort(), origUniformKeys[i]);
      // Still keeps zero-local-source guard untouched
      assert.ok(m.fragmentShader.includes('if(sourcePower<.0009)continue;'));
    }

    // Idempotent enable/disable cycles
    study.enable();
    study.disable();
    assert.equal(study.isEnabled(), false);
    for (let i = 0; i < halls.length; i++) {
      assert.equal((halls[i].material as ShaderMaterial).fragmentShader, origHallFrags[i]);
    }

    study.enable();
    study.dispose();
    study.dispose(); // idempotent
    assert.equal(study.isEnabled(), false);
    assert.equal(study.patchedCount(), 0);
    for (let i = 0; i < halls.length; i++) {
      assert.equal((halls[i].material as ShaderMaterial).fragmentShader, origHallFrags[i]);
    }
    assert.equal(stageMat.fragmentShader, origStageFrag);

    fire.dispose();

    // Verify ROOF_DRAFT volume is ignored cleanly (never throws/patches if only ROOF_DRAFT)
    const roofFire = new Fire(q, [[0, 12, 5, 4, 4, 4, true]]);
    assert.throws(() => attachTierFlameStudy(roofFire.group), /no hall-radiance/);
    roofFire.dispose();
  });
}
