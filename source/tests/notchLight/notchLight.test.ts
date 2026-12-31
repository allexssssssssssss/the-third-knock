import assert from 'node:assert/strict';
import test from 'node:test';
import {
  Camera,
  Color,
  Light,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import type { Quality } from '../../src/contracts';
import { createTheatre } from '../../src/theatre';
import { Patina } from '../../src/finish/patina';
import { Cast } from '../../src/director/actors';
import { createRailRepair } from '../../src/railRepair';
import { createNotchLight } from '../../src/notchLight';
import { evaluateNotchLight } from '../../src/notchLight/window';

function snapshotGraph(root: Mesh | ReturnType<typeof createTheatre>['root']) {
  let meshes = 0;
  let lights = 0;
  let cams = 0;
  let tris = 0;
  root.traverse((o) => {
    if (o instanceof Mesh) {
      meshes++;
      const g = o.geometry;
      tris += g.index ? g.index.count / 3 : g.getAttribute('position').count / 3;
    }
    if (o instanceof Light) lights++;
    if (o instanceof Camera) cams++;
  });
  return { meshes, lights, cams, tris };
}

test('A29 window: phase gating, ash/off-shot strict zero, rewind determinism', () => {
  assert.deepEqual(evaluateNotchLight('off', 53.83), { story: 0, present: 0 });
  assert.deepEqual(evaluateNotchLight('off', 3.8), { story: 0, present: 0 });
  assert.deepEqual(evaluateNotchLight('story', Number.NaN), { story: 0, present: 0 });
  assert.deepEqual(evaluateNotchLight('present', Number.POSITIVE_INFINITY), { story: 0, present: 0 });

  // Outside story window (timber, wings, fire, ash/ruin) -> strictly 0
  for (const t of [0, 5.6, 22.5, 42.0, 49.99, 55.0, 69.5, 118.0, 141.0, 145.0, 155.5]) {
    assert.deepEqual(evaluateNotchLight('story', t), { story: 0, present: 0 }, `story t=${t} must be 0`);
  }

  // Inside old box closeup -> active story only
  for (const t of [52.0, 53.83, 54.1, 54.9]) {
    const w = evaluateNotchLight('story', t);
    assert.ok(w.story > 0.99 && w.story <= 1, `story t=${t} weight=${w.story}`);
    assert.equal(w.present, 0);
  }

  // Present window -> active present only
  for (const t of [0, 1.5, 2.5, 4.46, 5.0]) {
    assert.deepEqual(evaluateNotchLight('present', t), { story: 0, present: 0 }, `present t=${t} must be 0`);
  }
  for (const t of [2.98, 3.54, 3.8, 4.25]) {
    const w = evaluateNotchLight('present', t);
    assert.equal(w.story, 0);
    assert.ok(w.present > 0.99 && w.present <= 1, `present t=${t} weight=${w.present}`);
  }

  // Rewind A -> B -> A bit-identical
  const a1 = evaluateNotchLight('story', 53.83);
  evaluateNotchLight('story', 155.5);
  evaluateNotchLight('present', 3.8);
  const a2 = evaluateNotchLight('story', 53.83);
  assert.deepEqual(a2, a1);
});

for (const q of ['low', 'high'] as Quality[]) {
  test(`A29 [${q}]: zero overhead, no global material mutation, Patina + A26/A27 chaining, strict dispose`, () => {
    const theatre = createTheatre(q);
    const cast = new Cast(q);
    const patina = new Patina(theatre.root, cast);
    const repair = createRailRepair(theatre.root, q);
    void patina;

    const groove = theatre.root.getObjectByName('hero_notch') as Mesh;
    const rail = theatre.root.getObjectByName('hero_box_remnant') as Mesh;
    const repairInlay = theatre.root.getObjectByName('hero_notch_repair_inlay') as Mesh;
    const unrelatedWood = theatre.root.getObjectByName('hero_box_wood') as Mesh;

    const origGrooveMat = groove.material as MeshStandardMaterial;
    const origRailMat = rail.material as MeshStandardMaterial;
    const origRepairMat = repairInlay.material as MeshStandardMaterial;
    const origUnrelatedMat = unrelatedWood.material as MeshStandardMaterial;
    const origUnrelatedHook = origUnrelatedMat.onBeforeCompile;

    // Simulate A27 touchShade hook chained on hero_box_remnant before notchLight installs
    let a27HookCalls = 0;
    const prevRailCompile = origRailMat.onBeforeCompile;
    const prevRailKey = origRailMat.customProgramCacheKey;
    origRailMat.customProgramCacheKey = () => `${prevRailKey()}/ttk/touch-shade-mock`;
    origRailMat.onBeforeCompile = (shader, renderer) => {
      a27HookCalls++;
      prevRailCompile.call(origRailMat, shader, renderer);
      shader.uniforms.uMockTouchShade = { value: 0.25 };
    };

    const hookAfterUpstream = origUnrelatedMat.onBeforeCompile;
    const beforeGraph = snapshotGraph(theatre.root);
    const nl = createNotchLight(theatre.root, q);
    const afterGraph = snapshotGraph(theatre.root);

    // Zero extra meshes, lights, cameras, or triangles
    assert.deepEqual(afterGraph, beforeGraph);

    // Unrelated mesh sharing darkWood must keep exact untouched material & hook
    assert.strictEqual(unrelatedWood.material, origUnrelatedMat);
    assert.strictEqual(unrelatedWood.material.onBeforeCompile, hookAfterUpstream);
    void origUnrelatedHook;

    // Target meshes now have distinct cloned wrapped materials
    const wGroove = groove.material as MeshStandardMaterial;
    const wRail = rail.material as MeshStandardMaterial;
    const wRepair = repairInlay.material as MeshStandardMaterial;
    assert.notStrictEqual(wGroove, origGrooveMat);
    assert.notStrictEqual(wRail, origRailMat);
    assert.notStrictEqual(wRepair, origRepairMat);

    // Dynamic color/emissive references remain shared so theatre.apply() keeps working
    assert.strictEqual(wRail.color, origRailMat.color);
    assert.strictEqual(wRail.emissive, origRailMat.emissive);
    const testColor = new Color('#553322');
    origRailMat.color.copy(testColor);
    assert.equal(wRail.color.getHex(), testColor.getHex());

    // onBeforeRender syncs roughness/metalness/emissiveIntensity cleanly
    origRailMat.roughness = 0.77;
    origRailMat.metalness = 0.12;
    origRailMat.emissiveIntensity = 0.04;
    wRail.onBeforeRender({} as never, {} as never, {} as never, {} as never, {} as never, {} as never);
    assert.equal(wRail.roughness, 0.77);
    assert.equal(wRail.metalness, 0.12);
    assert.equal(wRail.emissiveIntensity, 0.04);

    // Cache keys remain unique and preserve upstream keys
    assert.ok(wRail.customProgramCacheKey().includes('/ttk/touch-shade-mock'));
    assert.ok(wRail.customProgramCacheKey().includes('/ttk/notch-light/1/rail'));
    assert.ok(wGroove.customProgramCacheKey().includes('/ttk/notch-light/1/groove'));
    assert.ok(wRepair.customProgramCacheKey().includes('/ttk/notch-light/1/repair'));

    // Upstream Patina + A27 hooks execute cleanly and shader compiles with default-off uniforms
    const fakeShader: Parameters<typeof wRail.onBeforeCompile>[0] = {
      uniforms: {},
      vertexShader: '#include <begin_vertex>',
      fragmentShader: '#include <opaque_fragment>',
      defines: {},
      glslVersion: null,
      vertexColors: false,
    } as never;
    wRail.onBeforeCompile(fakeShader, {} as never);
    assert.equal(a27HookCalls, 1, 'upstream A27 hook must be invoked');
    assert.ok('uMockTouchShade' in fakeShader.uniforms, 'upstream A27 uniform preserved');
    assert.ok('contactTip' in fakeShader.uniforms, 'upstream Patina uniform preserved');
    assert.ok('uNotchStory' in fakeShader.uniforms && 'uNotchPresent' in fakeShader.uniforms);
    assert.equal(fakeShader.uniforms.uNotchStory.value, 0, 'default state must be OFF');
    assert.equal(fakeShader.uniforms.uNotchPresent.value, 0, 'default state must be OFF');
    assert.ok(fakeShader.vertexShader.includes('vNotchPos = position;'));
    assert.ok(fakeShader.fragmentShader.includes('nlOuterRim'));

    // Apply updates uniforms deterministically & rewinds cleanly
    nl.apply('story', 53.83);
    assert.equal(fakeShader.uniforms.uNotchStory.value, 1);
    assert.equal(fakeShader.uniforms.uNotchPresent.value, 0);
    nl.apply('story', 155.5);
    assert.strictEqual(rail.material, origRailMat);
    assert.strictEqual(groove.material, origGrooveMat);
    assert.strictEqual(repairInlay.material, origRepairMat);
    assert.equal(fakeShader.uniforms.uNotchStory.value, 0);
    nl.apply('present', 3.8);
    assert.strictEqual(rail.material, wRail);
    assert.strictEqual(groove.material, wGroove);
    assert.strictEqual(repairInlay.material, wRepair);
    assert.equal(fakeShader.uniforms.uNotchStory.value, 0);
    assert.equal(fakeShader.uniforms.uNotchPresent.value, 1);
    nl.apply('off', 3.8);
    assert.strictEqual(rail.material, origRailMat);
    assert.equal(fakeShader.uniforms.uNotchStory.value, 0);
    assert.equal(fakeShader.uniforms.uNotchPresent.value, 0);

    // Track single-fire dispose on wrapped materials
    const counts = new Map<MeshStandardMaterial, number>([
      [wGroove, 0],
      [wRail, 0],
      [wRepair, 0],
    ]);
    for (const m of counts.keys()) {
      m.addEventListener('dispose', () => counts.set(m, (counts.get(m) ?? 0) + 1));
    }

    // Idempotent double dispose restores exact original materials
    nl.dispose();
    nl.dispose();
    for (const [m, c] of counts) assert.equal(c, 1, `wrapped mat dispose count=${c}`);
    assert.strictEqual(groove.material, origGrooveMat);
    assert.strictEqual(rail.material, origRailMat);
    assert.strictEqual(repairInlay.material, origRepairMat);

    // Clean reinstall & reverse-order safe dispose (railRepair disposed before notchLight)
    const nl2 = createNotchLight(theatre.root, q);
    nl2.apply('present', 3.8);
    repair.dispose();
    nl2.dispose();
    assert.strictEqual(groove.material, origGrooveMat);
    assert.strictEqual(rail.material, origRailMat);

    cast.dispose();
    theatre.dispose();
  });
}
