import assert from 'node:assert/strict';
import test from 'node:test';
import {
  Camera,
  DataTexture,
  Light,
  Mesh,
  MeshStandardMaterial,
  RGBAFormat,
  UnsignedByteType,
} from 'three';
import type { Quality } from '../../src/contracts';
import { createTheatre } from '../../src/theatre';
import {
  attachClothStudy,
  CLOTH_MATERIAL_SPEC,
  createProtectiveClothTexture,
  DEFAULT_CLOTH_SEED,
  paintProtectiveClothRGBA,
} from '../../src/clothStudy';

function luma(rgba: Uint8ClampedArray, size: number, x: number, y: number): number {
  const k = (y * size + x) * 4;
  return 0.2126 * rgba[k] + 0.7152 * rgba[k + 1] + 0.0722 * rgba[k + 2];
}

test('A31 texture: fixed-seed determinism, fast generation, calibrated tone, bottom hem, anti-moiré', () => {
  const size = 512;
  const t0 = performance.now();
  const a = paintProtectiveClothRGBA(size, DEFAULT_CLOTH_SEED);
  const genMs = performance.now() - t0;
  const b = paintProtectiveClothRGBA(size, DEFAULT_CLOTH_SEED);
  const c = paintProtectiveClothRGBA(size, DEFAULT_CLOTH_SEED + 1);

  assert.equal(a.length, size * size * 4);
  assert.deepEqual(a, b, 'identical seed must produce bit-identical bytes');
  assert.notDeepEqual(a, c, 'different seed must change output');
  assert.ok(genMs < 200, `generation too slow: ${genMs.toFixed(1)} ms`);

  // Mean luminance sits in calibrated mid-canvas band (dark slate after 0.36 vertex-color multiply, not white tarp).
  let sum = 0;
  let nyquistSum = 0;
  let hemSum = 0;
  let hemN = 0;
  let fieldSum = 0;
  let fieldN = 0;

  for (let y = 0; y < size; y++) {
    const v = 1 - y / (size - 1);
    for (let x = 0; x < size; x++) {
      const l = luma(a, size, x, y);
      sum += l;
      if (x > 0) nyquistSum += Math.abs(l - luma(a, size, x - 1, y));
      if (v < 0.052 && v > 0.015) {
        hemSum += l;
        hemN++;
      } else if (v > 0.15 && v < 0.85) {
        fieldSum += l;
        fieldN++;
      }
    }
  }
  const meanL = sum / (size * size);
  const hemL = hemSum / hemN;
  const fieldL = fieldSum / fieldN;
  const meanHorizDiff = nyquistSum / (size * (size - 1));

  assert.ok(meanL >= 110 && meanL <= 165, `mean canvas luma=${meanL.toFixed(1)} out of calibrated band`);
  assert.ok(hemL < fieldL - 8, `bottom hem should be clearly darker than field (hem=${hemL.toFixed(1)}, field=${fieldL.toFixed(1)})`);
  assert.ok(meanHorizDiff < 12, `horizontal pixel-to-pixel jump too high (moiré risk): ${meanHorizDiff.toFixed(2)}`);

  // Vertical seam check at u = 0.2 (panel 1/2 join) vs nearby interior
  const seamX = Math.round(0.2 * (size - 1));
  let seamMean = 0;
  let nearMean = 0;
  for (let y = 60; y < size - 60; y++) {
    seamMean += luma(a, size, seamX, y);
    nearMean += luma(a, size, seamX + 16, y);
  }
  seamMean /= size - 120;
  nearMean /= size - 120;
  assert.ok(seamMean < nearMean - 10, `expected vertical stitched seam darker than field (${seamMean.toFixed(1)} vs ${nearMean.toFixed(1)})`);

  // Verify Node-safe drop-in returns null cleanly when DOM is absent
  assert.equal(createProtectiveClothTexture(256), null);

  console.log(
    `[A31 tex] 512x512 genMs=${genMs.toFixed(1)} meanL=${meanL.toFixed(1)} hemL=${hemL.toFixed(1)} fieldL=${fieldL.toFixed(1)} ` +
      `seam=${seamMean.toFixed(1)}/${nearMean.toFixed(1)} hDiff=${meanHorizDiff.toFixed(2)}`,
  );
});

for (const q of ['low', 'high'] as Quality[]) {
  test(`A31 [${q}]: isolates mat_device_sheet, preserves crimson curtain/guides/draws, strict dispose`, () => {
    const theatre = createTheatre(q);
    let sheetMesh: Mesh | null = null;
    let crimsonMesh: Mesh | null = null;
    let ironGuideMesh: Mesh | null = null;
    let rimMesh: Mesh | null = null;

    let meshesBefore = 0;
    let lightsBefore = 0;
    let camsBefore = 0;
    theatre.root.traverse((o) => {
      if (o instanceof Mesh) {
        meshesBefore++;
        const mat = o.material as MeshStandardMaterial;
        if (mat?.name === 'mat_device_sheet') sheetMesh = o;
        if (mat?.name === 'mat_curtain_crimson') crimsonMesh = o;
        if (mat?.name === 'mat_iron_device' && !ironGuideMesh) ironGuideMesh = o;
        if (mat?.name === 'mat_device_breach_rim') rimMesh = o;
      }
      if (o instanceof Light) lightsBefore++;
      if (o instanceof Camera) camsBefore++;
    });

    assert.ok(sheetMesh && crimsonMesh && ironGuideMesh && rimMesh);
    const sMat = (sheetMesh as Mesh).material as MeshStandardMaterial;
    const origCrimsonMat = (crimsonMesh as Mesh).material;
    const origGuideMat = (ironGuideMesh as Mesh).material;
    const origRimMat = (rimMesh as Mesh).material;

    // Seed a dummy DataTexture in DOM-less Node (real browser already has createIronSheetTexture).
    const dummyTex = new DataTexture(new Uint8Array(4 * 4 * 4), 4, 4, RGBAFormat, UnsignedByteType);
    dummyTex.needsUpdate = true;
    sMat.map = dummyTex;

    const study = attachClothStudy(theatre.root, 256, DEFAULT_CLOTH_SEED);
    assert.equal(study.isEnabled(), false);

    study.enable();
    assert.equal(study.isEnabled(), true);
    const cMat = (sheetMesh as Mesh).material as MeshStandardMaterial;
    assert.notStrictEqual(cMat, sMat);
    assert.equal(cMat.metalness, CLOTH_MATERIAL_SPEC.metalness);
    assert.equal(cMat.roughness, CLOTH_MATERIAL_SPEC.roughness);

    // Decorative crimson curtain, iron guides, and glowing breach rim strictly untouched
    assert.strictEqual((crimsonMesh as Mesh).material, origCrimsonMat);
    assert.strictEqual((ironGuideMesh as Mesh).material, origGuideMat);
    assert.strictEqual((rimMesh as Mesh).material, origRimMat);

    // Zero extra meshes, lights, or cameras
    let meshesAfter = 0;
    let lightsAfter = 0;
    let camsAfter = 0;
    theatre.root.traverse((o) => {
      if (o instanceof Mesh) meshesAfter++;
      if (o instanceof Light) lightsAfter++;
      if (o instanceof Camera) camsAfter++;
    });
    assert.equal(meshesAfter, meshesBefore);
    assert.equal(lightsAfter, lightsBefore);
    assert.equal(camsAfter, camsBefore);

    // Single-fire dispose tracking
    let matDisp = 0;
    let texDisp = 0;
    const cTex = cMat.map!;
    cMat.addEventListener('dispose', () => matDisp++);
    cTex.addEventListener('dispose', () => texDisp++);

    study.disable();
    assert.strictEqual((sheetMesh as Mesh).material, sMat);
    study.enable();
    study.dispose();
    study.dispose();
    assert.strictEqual((sheetMesh as Mesh).material, sMat);
    assert.equal(matDisp, 1);
    assert.equal(texDisp, 1);

    dummyTex.dispose();
    theatre.dispose();
  });
}
