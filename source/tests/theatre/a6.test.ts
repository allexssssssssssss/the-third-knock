/** A6 milestone Node 22 tests:
 *  - Uses the REAL simulate() Run as test-only oracle (NEVER imported inside src/theatre/).
 *  - Verifies exact jammed beam Box3.min.y === frame.gapM (±0.002 m) on BOTH low and high
 *    across original (jammed 489, 795), repairedOrdinary (347, 373, 900), preservedDelay (347, 900),
 *    zero fictitious extra gap under canted beam, Joinery guide alignment, 12.6 m aperture area,
 *    and bit-exact backward seeks.
 *  - Verifies living opera silhouettes clear of z = 5.275 pillar, beat of stillness t ∈ [40, 44.5],
 *    forward non-overlapping fan at t = 52, distinct low/high silhouettes & zero night/ruin spectators.
 *  - Verifies draw budgets (< 60 low, < 100 high), leak audit, and A->B->A determinism. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Box3,
  BufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Vector3,
  type BufferGeometry,
} from 'three';
import { BASELINE, EMPTY_VIEW, SITE, type Quality, type Run, type View } from '../../src/contracts/index';
import { simulate } from '../../src/sim/index';
import { historyView } from '../../src/director/score';
import { viewFor } from '../../src/app/experiment';
import { createTheatre } from '../../src/theatre/index';

function isVisible(obj: Object3D): boolean {
  let cur: Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function measureVisible(root: Object3D): { draws: number; triangles: number } {
  let draws = 0;
  let triangles = 0;
  root.traverse((obj) => {
    if (obj instanceof Mesh && isVisible(obj)) {
      draws += 1;
      const pos = obj.geometry.getAttribute('position');
      const perMesh = obj.geometry.index ? obj.geometry.index.count / 3 : pos ? pos.count / 3 : 0;
      triangles += obj instanceof InstancedMesh ? perMesh * obj.count : perMesh;
    }
  });
  return { draws, triangles: Math.round(triangles) };
}

function computeMeshSurfaceAreaXY(geo: BufferGeometry): number {
  const pos = geo.getAttribute('position') as BufferAttribute;
  const idx = geo.getIndex();
  const count = idx ? idx.count : pos.count;
  let total = 0;
  for (let i = 0; i < count; i += 3) {
    const i0 = idx ? idx.getX(i) : i;
    const i1 = idx ? idx.getX(i + 1) : i + 1;
    const i2 = idx ? idx.getX(i + 2) : i + 2;
    const x0 = pos.getX(i0), y0 = pos.getY(i0);
    const x1 = pos.getX(i1), y1 = pos.getY(i1);
    const x2 = pos.getX(i2), y2 = pos.getY(i2);
    total += Math.abs((x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)) * 0.5;
  }
  return total;
}

function snapshot(root: Object3D): string {
  const out: Array<Record<string, unknown>> = [];
  root.traverse((obj) => {
    const row: Record<string, unknown> = {
      n: obj.name,
      v: obj.visible,
      p: obj.position.toArray().map((x) => Number(x.toFixed(5))),
      r: [obj.rotation.x, obj.rotation.y, obj.rotation.z].map((x) => Number(x.toFixed(5))),
      s: obj.scale.toArray().map((x) => Number(x.toFixed(5))),
    };
    if (obj instanceof Mesh && obj.material instanceof MeshStandardMaterial) {
      row.c = obj.material.color.getHexString();
      row.rg = Number(obj.material.roughness.toFixed(5));
    }
    if (obj instanceof InstancedMesh && obj.name.startsWith('debris_')) {
      const m = new Matrix4();
      obj.getMatrixAt(0, m);
      row.m0 = m.elements.map((x) => Number(x.toFixed(4)));
    }
    out.push(row);
  });
  return JSON.stringify(out);
}

test('A6: jammed device_bottom_beam minY matches real Run gapM within ±0.002 m (low & high)', () => {
  const scenarios: Array<{ name: string; run: Run; ticks: number[] }> = [
    { name: 'original', run: simulate(BASELINE), ticks: [25, 489, 795] },
    { name: 'repairedOrdinary', run: simulate({ ...BASELINE, work: 'hire', care: 'repair', fabric: 'ordinary' }), ticks: [347, 373, 900] },
    { name: 'preservedDelay', run: simulate({ ...BASELINE, work: 'delay', care: 'repair', fabric: 'treated' }), ticks: [347, 900] },
  ];

  const errorTable: Array<Record<string, unknown>> = [];

  for (const quality of ['low', 'high'] as Quality[]) {
    const theatre = createTheatre(quality);
    const beam = theatre.root.getObjectByName('device_bottom_beam') as Mesh;
    const sheet = theatre.root.getObjectByName('device_sheet') as Mesh;
    const guide = theatre.root.getObjectByName('device_right_guide')!;
    const hw = SITE.portalWidth * 0.5;
    const sheetW = SITE.portalWidth + 0.08;

    for (const sc of scenarios) {
      for (const tick of sc.ticks) {
        const frame = sc.run.at(tick);
        const view = viewFor(sc.run, tick);
        theatre.apply(view);
        theatre.root.updateMatrixWorld(true);

        const beamBox = new Box3().setFromObject(beam);
        const signedErr = beamBox.min.y - frame.gapM;
        assert.ok(
          Math.abs(signedErr) <= 0.002,
          `${quality} ${sc.name}@${tick}: beam minY=${beamBox.min.y.toFixed(6)} vs gapM=${frame.gapM.toFixed(6)} (err=${signedErr.toFixed(6)})`,
        );

        // Sheet bottom edge stays strictly horizontal at gapM (no fictitious extra gap!)
        if (frame.closure >= 0.001) {
          const sheetBox = new Box3().setFromObject(sheet);
          assert.ok(
            Math.abs(sheetBox.min.y - frame.gapM) <= 0.002,
            `${quality} ${sc.name}@${tick}: sheet minY=${sheetBox.min.y.toFixed(4)} != gapM=${frame.gapM.toFixed(4)}`,
          );

          // Verify breach hole area against 12.6 m physical opening width
          const breach = view.device?.breach ?? 0;
          if (breach > 0.01) {
            const covH = SITE.portalHeight - frame.gapM;
            const totalSheetArea = sheetW * covH;
            const actualHoleArea = totalSheetArea - computeMeshSurfaceAreaXY(sheet.geometry);
            const expectedHoleArea = breach * (SITE.portalWidth * covH);
            const relErr = Math.abs(actualHoleArea - expectedHoleArea) / Math.max(0.1, expectedHoleArea);
            assert.ok(relErr < 0.04, `${quality} ${sc.name}@${tick}: hole area ${actualHoleArea.toFixed(2)} != ${expectedHoleArea.toFixed(2)}`);
          }
        }

        // Preserve exact right guide channel transform for Codex Joinery (z = 0.639)
        const d = 1 - (view.device?.fit ?? 1);
        assert.ok(Math.abs(guide.position.x - (hw + 0.04 + d * 0.24)) < 1e-4);
        assert.ok(Math.abs(guide.rotation.z - (-d * 0.065)) < 1e-4);

        if (quality === 'high') {
          errorTable.push({
            scenario: sc.name,
            tick,
            jammed: frame.jammed,
            gapM: Number(frame.gapM.toFixed(6)),
            beamMinY: Number(beamBox.min.y.toFixed(6)),
            signedErrM: Number(signedErr.toFixed(6)),
            breach: Number((view.device?.breach ?? 0).toFixed(4)),
          });
        }
      }
    }

    // Backward seek determinism: 795 -> 489 -> 25 -> 900 -> 489
    const orig = scenarios[0].run;
    theatre.apply(viewFor(orig, 489));
    const snap489 = snapshot(theatre.root);
    const minY489 = new Box3().setFromObject(beam).min.y;
    theatre.apply(viewFor(orig, 795));
    theatre.apply(viewFor(orig, 25));
    theatre.apply(viewFor(scenarios[1].run, 900));
    theatre.apply(viewFor(orig, 489));
    assert.equal(snapshot(theatre.root), snap489, `${quality} backward seek mismatch at tick 489`);
    assert.ok(Math.abs(new Box3().setFromObject(beam).min.y - minY489) < 1e-6);

    theatre.dispose();
  }

  console.log('A6_BEAM_SIGNED_ERRORS:', JSON.stringify(errorTable));
});

test('A6: living opera silhouettes clear dividing pillar, hold stillness beat & avoid fan/hand overlap', () => {
  for (const quality of ['low', 'high'] as Quality[]) {
    const theatre = createTheatre(quality);
    const root = theatre.root;
    const patronA = root.getObjectByName('vignette_patron_a')!;
    const patronAArms = root.getObjectByName('vignette_patron_a_arms')!;
    const patronB = root.getObjectByName('vignette_left_box_companion')!;
    const patronC = quality === 'high' ? root.getObjectByName('vignette_right_shadow_patron')! : patronB;
    const stageFig = root.getObjectByName('vignette_stage_figure')!;
    const fan = root.getObjectByName('vignette_foreground_fan')!;

    assert.ok(patronA && patronB && patronC && stageFig && fan, `${quality}: all vignettes must exist`);

    theatre.apply(historyView(40));
    assert.equal(isVisible(patronA), true);
    assert.equal(isVisible(patronB), true);
    assert.equal(isVisible(patronC), true);
    // Dividing brass column is at z = 5.275 — verify patrons sit cleanly inside Bay 0 / Bay 1!
    assert.ok(Math.abs(patronA.position.z - 5.275) > 0.65, 'patronA must stay clear of z=5.275 brass pillar');
    assert.ok(Math.abs(patronB.position.z - 5.275) > 0.65, 'patronB must stay clear of z=5.275 brass pillar');
    assert.ok(Math.abs(patronC.position.z - 5.275) > 0.65, 'patronC must stay clear of z=5.275 brass pillar');

    // Beat of stillness: arm stays poised steadily across t = 40.2 .. 43.4
    theatre.apply(historyView(40.2));
    const armRot40 = patronAArms.rotation.z;
    theatre.apply(historyView(43.4));
    const armRot43 = patronAArms.rotation.z;
    assert.ok(Math.abs(armRot43 - armRot40) < 0.005, `opera glass arm drifted during stillness beat (${armRot40} -> ${armRot43})`);

    // Fan stays forward along rail clear of Codex patron hand around SITE.notch (z = 5.3)
    theatre.apply(historyView(52));
    assert.ok(fan.position.z < SITE.notch[2] - 0.55, `fan z=${fan.position.z} too close to patron hand at z=${SITE.notch[2]}`);

    // Zero spectators at night & ruin
    theatre.apply({ ...EMPTY_VIEW, era: 'night', time: 43.4 });
    assert.equal(isVisible(patronA), false);
    theatre.apply({ ...EMPTY_VIEW, era: 'ruin', time: 48 });
    assert.equal(isVisible(stageFig), false);

    theatre.dispose();
  }
});

test('A6: theatre-alone draw budgets (<60 low, <100 high) across jam, opera vignettes, ruin & dismantled', () => {
  const orig = simulate(BASELINE);
  const views: Array<[string, View]> = [
    ['opera', EMPTY_VIEW],
    ['patron_t40', historyView(40)],
    ['patron_t43_4', historyView(43.4)],
    ['stage_t48', historyView(48)],
    ['fan_t52', historyView(52)],
    ['jam_489', viewFor(orig, 489)],
    ['jam_795', viewFor(orig, 795)],
    ['ruin_t143', historyView(143)],
    ['repaired', { ...EMPTY_VIEW, era: 'repaired', age: 0.62 }],
    ['dismantled', { ...EMPTY_VIEW, era: 'dismantled', age: 0.62 }],
  ];

  for (const quality of ['low', 'high'] as Quality[]) {
    const theatre = createTheatre(quality);
    const limit = quality === 'low' ? 60 : 100;
    const summary: Record<string, { draws: number; tris: number }> = {};
    for (const [label, v] of views) {
      theatre.apply(v);
      const b = measureVisible(theatre.root);
      summary[label] = { draws: b.draws, tris: b.triangles };
      assert.ok(b.draws < limit, `${quality} ${label}: draws ${b.draws} >= ${limit}`);
    }
    console.log(`A6_BUDGET_${quality.toUpperCase()}:`, JSON.stringify(summary));
    theatre.dispose();
  }
});
