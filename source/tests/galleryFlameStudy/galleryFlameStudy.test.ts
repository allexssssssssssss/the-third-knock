import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { Mesh, Scene, ShaderMaterial } from 'three';
import type { Quality } from '../../src/contracts';
import { Fire } from '../../src/director/fire';
import { GalleryStage } from '../../src/director/galleryStage';
import {
  attachGalleryFlameStudy,
  countTextureSamples,
  GALLERY_ORIGINAL_ANCHOR,
  GALLERY_REFINED_GLSL,
  isGalleryFlamePatched,
  patchGalleryFlameShader,
} from '../../src/galleryFlameStudy';

test('A32 patch: exact anchor in src/director/fire.ts, zero extra texture samples', () => {
  const fireSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/director/fire.ts'), 'utf8');
  const idx = fireSrc.indexOf(GALLERY_ORIGINAL_ANCHOR);
  assert.ok(idx !== -1, 'GALLERY_ORIGINAL_ANCHOR must match src/director/fire.ts verbatim');
  assert.equal(fireSrc.indexOf(GALLERY_ORIGINAL_ANCHOR, idx + 1), -1, 'anchor must be unique');

  const origSamples = countTextureSamples(GALLERY_ORIGINAL_ANCHOR);
  const newSamples = countTextureSamples(GALLERY_REFINED_GLSL);
  assert.deepEqual(origSamples, { tex3d: 0, texelFetch: 0 });
  assert.deepEqual(newSamples, { tex3d: 0, texelFetch: 0 });

  assert.throws(() => patchGalleryFlameShader('void main(){}'), /not found/);
  assert.throws(
    () => patchGalleryFlameShader(`${GALLERY_ORIGINAL_ANCHOR}\n${GALLERY_ORIGINAL_ANCHOR}`),
    /ambiguous/,
  );
});

const EXPECTED_COUNTS = {
  foyer: 7,
  vestibule: 3,
  dance: 3,
} as const;

for (const q of ['low', 'high'] as Quality[]) {
  const expectedSteps = q === 'high' ? 19 : 9;

  test(`A32 [${q}]: patches GalleryStage foyer/vestibule/dance, keeps steps/uniforms/bounds, reversible dispose`, () => {
    for (const place of ['foyer', 'vestibule', 'dance'] as const) {
      const stage = new GalleryStage(place, q);
      const meshes: Mesh[] = [];
      stage.scene.traverse((o) => {
        if (o instanceof Mesh && o.name === 'stage-radiance') meshes.push(o);
      });
      assert.equal(meshes.length, EXPECTED_COUNTS[place], `${place} volume count`);

      // Verify the live installation first. Interior drapery volumes have
      // no door jambs. The dance mirror includes a virtual second door.
      const doors = {foyer:5, vestibule:3, dance:2}[place];
      const prior = new Fire(q, [[0,0,0,2,2,2]]);
      const originalSource = (prior.group.children[0] as Mesh).material as ShaderMaterial;
      const native = originalSource.fragmentShader;
      const studied = patchGalleryFlameShader(native);
      const installed = studied.replace(
        'float depthJamb=exp(-pow((intoRoom-.32+.18*(v-.5))/.48,2.));',
        'float offsetJamb=(intoRoom-.32+.18*(v-.5))/.48;\n     float depthJamb=exp(-offsetJamb*offsetJamb);'
      );
      assert.notEqual(studied, installed);
      prior.dispose();
      meshes.forEach((m, i) => {
        const mat = m.material as ShaderMaterial;
        assert.equal(mat.fragmentShader === (i < doors ? installed : native),true,place + ' band ' + i);
        // Recreate the pre-installation source for the reversible C46 probe.
        mat.fragmentShader = native;
      });
      const originals = meshes.map((m) => {
        const mat = m.material as ShaderMaterial;
        return {
          frag: mat.fragmentShader,
          steps: mat.defines.FIRE_STEPS,
          uniformKeys: Object.keys(mat.uniforms).sort(),
          lo: mat.uniforms.lo.value.toArray(),
          span: mat.uniforms.span.value.toArray(),
        };
      });

      const handle = attachGalleryFlameStudy(
        stage as unknown as Parameters<typeof attachGalleryFlameStudy>[0],
      );
      assert.equal(handle.patchedCount(), EXPECTED_COUNTS[place]);
      assert.equal(handle.isEnabled(), false);

      handle.enable();
      handle.enable(); // idempotent
      assert.equal(handle.isEnabled(), true);
      for (let i = 0; i < meshes.length; i++) {
        const mat = meshes[i].material as ShaderMaterial;
        assert.ok(isGalleryFlamePatched(mat.fragmentShader), `${place}[${i}] patched`);
        assert.equal(mat.defines.FIRE_STEPS, expectedSteps);
        assert.equal(mat.defines.FIRE_STEPS, originals[i].steps);
        assert.deepEqual(Object.keys(mat.uniforms).sort(), originals[i].uniformKeys);
        assert.deepEqual(mat.uniforms.lo.value.toArray(), originals[i].lo);
        assert.deepEqual(mat.uniforms.span.value.toArray(), originals[i].span);
      }

      handle.disable();
      assert.equal(handle.isEnabled(), false);
      for (let i = 0; i < meshes.length; i++) {
        assert.equal((meshes[i].material as ShaderMaterial).fragmentShader, originals[i].frag);
      }

      handle.enable();
      handle.dispose();
      handle.dispose(); // idempotent
      assert.equal(handle.isEnabled(), false);
      assert.equal(handle.patchedCount(), 0);
      for (let i = 0; i < meshes.length; i++) {
        assert.equal((meshes[i].material as ShaderMaterial).fragmentShader, originals[i].frag);
      }

      stage.dispose();
    }
  });

  test(`A32 [${q}]: strictly refuses auditorium stage/hall, oversized volume, ROOF_DRAFT, and street scene`, () => {
    // 1. Main auditorium Fire (1 stage-radiance + 2 hall-radiance)
    const mainFire = new Fire(q);
    const mainOrig = mainFire.group.children.map((o) => ((o as Mesh).material as ShaderMaterial).fragmentShader);
    assert.throws(() => attachGalleryFlameStudy(mainFire.group), /oversized|hall-radiance/);
    mainFire.group.children.forEach((o, i) => {
      assert.equal(((o as Mesh).material as ShaderMaterial).fragmentShader, mainOrig[i]);
    });
    // Also verify hall-radiance guard directly even without oversized volume
    const hallOnly = mainFire.group.children[1] as Mesh;
    assert.equal(hallOnly.name, 'hall-radiance');
    assert.throws(() => attachGalleryFlameStudy(hallOnly as unknown as Parameters<typeof attachGalleryFlameStudy>[0]), /hall-radiance/);
    mainFire.dispose();

    // 2. Detached main-stage-sized volume
    const bigFire = new Fire(q, [[-0.64, 0.08, -7, 11.65, 10.8, 4.9]]);
    const bigMat = (bigFire.group.children[0] as Mesh).material as ShaderMaterial;
    const bigOrig = bigMat.fragmentShader;
    assert.throws(() => attachGalleryFlameStudy(bigFire.group), /oversized/);
    assert.equal(bigMat.fragmentShader, bigOrig);
    bigFire.dispose();

    // 3. Exterior ROOF_DRAFT volume
    const roofFire = new Fire(q, [[0, 12, 5, 4, 4, 4, true]]);
    const roofMat = (roofFire.group.children[0] as Mesh).material as ShaderMaterial;
    const roofOrig = roofMat.fragmentShader;
    assert.throws(() => attachGalleryFlameStudy(roofFire.group), /ROOF_DRAFT/);
    assert.equal(roofMat.fragmentShader, roofOrig);
    roofFire.dispose();

    // 4. Street scene name guard
    const streetScene = new Scene();
    streetScene.name = 'rue_le_peletier';
    const smallFire = new Fire(q, [[0, 0.07, -3.15, 2.98, 4.15, 1.92]]);
    const smallMat = (smallFire.group.children[0] as Mesh).material as ShaderMaterial;
    const smallOrig = smallMat.fragmentShader;
    streetScene.add(smallFire.group);
    assert.throws(() => attachGalleryFlameStudy(smallFire.group), /non-gallery scene/);
    assert.equal(smallMat.fragmentShader, smallOrig);
    smallFire.dispose();
  });
}
