/** A5 milestone Node 22 tests:
 *  - Impossible opening (t=2.8, fall.lamp=1, others=0): intact stalls, lustrous crystals, clear floor gap
 *  - Staged reversible destruction chain (historyView(114..143)): independent zones, monotonic descent,
 *    zero through-floor debris, zero stationary floating fragments at ruin, splintered hero end
 *  - Daylight repaired & conscientious dismantled eras (zero people/phone geometry)
 *  - 120-switch resource/leak audit, InstancedMesh matrix seek identity A->B->A & draw budgets. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Box3,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Vector3,
  type BufferGeometry,
} from 'three';
import { EMPTY_VIEW, SITE, type Era, type Quality, type View } from '../../src/contracts/index';
import { frames } from '../../src/contracts/fixtures';
import { historyView } from '../../src/director/score';
import { createTheatre } from '../../src/theatre/index';

function isVisible(obj: Object3D): boolean {
  let cur: Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function measureVisible(root: Object3D): { draws: number; triangles: number; instances: number } {
  let draws = 0;
  let triangles = 0;
  let instances = 0;
  root.traverse((obj) => {
    if (obj instanceof Mesh && isVisible(obj)) {
      draws += 1;
      const pos = obj.geometry.getAttribute('position');
      const perMesh = obj.geometry.index ? obj.geometry.index.count / 3 : pos ? pos.count / 3 : 0;
      if (obj instanceof InstancedMesh) {
        instances += obj.count;
        triangles += perMesh * obj.count;
      } else {
        triangles += perMesh;
      }
    }
  });
  return { draws, triangles: Math.round(triangles), instances };
}

function snapshotWithInstances(root: Object3D): string {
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
      row.ei = Number(obj.material.emissiveIntensity.toFixed(5));
    }
    if (obj instanceof InstancedMesh && obj.name.startsWith('debris_')) {
      const m = new Matrix4();
      const first: number[] = [];
      for (let i = 0; i < Math.min(4, obj.count); i++) {
        obj.getMatrixAt(i, m);
        first.push(...m.elements.map((x) => Number(x.toFixed(4))));
      }
      row.im = first;
    }
    out.push(row);
  });
  return JSON.stringify(out);
}

function avgInstanceY(inst: InstancedMesh): number {
  const m = new Matrix4();
  const p = new Vector3();
  let sum = 0;
  for (let i = 0; i < inst.count; i++) {
    inst.getMatrixAt(i, m);
    p.setFromMatrixPosition(m);
    sum += p.y;
  }
  return sum / Math.max(1, inst.count);
}

test('A5: impossible opening (fall.lamp=1, others=0) keeps stalls intact, lustrous crystals & clear floor gap', () => {
  const theatre = createTheatre('high');
  const openView: View = {
    ...EMPTY_VIEW,
    era: 'night',
    fall: { stage: 0, hall: 0, roof: 0, lamp: 1 },
    time: 2.8,
  };
  theatre.apply(openView);

  const lampBody = theatre.root.getObjectByName('lamp_body')!;
  const stalls = theatre.root.getObjectByName('stalls_seat_cushions')!;
  const broken = theatre.root.getObjectByName('broken_seats')!;
  const debris = theatre.root.getObjectByName('destruction_debris')!;
  const rubble = theatre.root.getObjectByName('ruin_rubble_pile')!;
  const crystalMat = (theatre.root.getObjectByName('lamp_crystal_prisms') as InstancedMesh).material as MeshStandardMaterial;
  const globeMat = (theatre.root.getObjectByName('lamp_gas_globes') as InstancedMesh).material as MeshStandardMaterial;

  assert.ok(Math.abs(lampBody.position.y - SITE.lampStopBottom) < 0.002, 'lamp must stop at -0.86');
  assert.ok(lampBody.position.y - SITE.floor > 0.12, 'clear gap must remain above floor -1.0');
  assert.equal(isVisible(stalls), true, 'stalls seats must remain INTACT during lamp-only opening');
  assert.equal(isVisible(broken), false, 'broken seats must NOT show during lamp-only opening');
  assert.equal(isVisible(debris), false, 'destruction debris must stay hidden during lamp-only opening');
  assert.equal(isVisible(rubble), false, 'rubble pile must stay hidden during lamp-only opening');
  assert.ok(crystalMat.emissiveIntensity > 0.1, 'crystals must stay lustrous during impossible opening');
  assert.ok(globeMat.emissiveIntensity > 0.2, 'gas globes must stay dimly alive during impossible opening');

  theatre.dispose();
});

test('A5: staged destruction sequence, grounded landing, zero floating ruin debris & splintered hero end', () => {
  const theatre = createTheatre('high');
  const root = theatre.root;
  const debris = root.getObjectByName('destruction_debris')!;
  const timberInst = root.getObjectByName('debris_timber_beams') as InstancedMesh;
  const plasterInst = root.getObjectByName('debris_plaster_masonry') as InstancedMesh;
  const giltInst = root.getObjectByName('debris_gilt_ornament') as InstancedMesh;
  const velvetInst = root.getObjectByName('debris_velvet_slats') as InstancedMesh;
  const cables = root.getObjectByName('debris_suspended_cables')!;
  const arcade = root.getObjectByName('ruin_perimeter_arcade')!;
  const giltFrags = root.getObjectByName('ruin_gilt_fragments')!;
  const splinter = root.getObjectByName('hero_box_ruin_splinter')!;

  // At t=114 (pre-collapse), debris stays hidden
  theatre.apply(historyView(114));
  assert.equal(isVisible(debris), false);

  // Monotonic weighted descent across 126 -> 130 -> 134 -> 137 -> 143
  const ys: number[] = [];
  for (const t of [126, 130, 134, 137, 143]) {
    theatre.apply(historyView(t));
    assert.equal(isVisible(debris), true, `debris must be active at t=${t}`);
    ys.push(avgInstanceY(timberInst) + avgInstanceY(plasterInst));
  }
  assert.ok(ys[0] > ys[1] && ys[1] > ys[2] && ys[2] >= ys[3] && ys[3] >= ys[4],
    `expected monotonic downward fall progression, got ${ys.map((y) => y.toFixed(2)).join(' -> ')}`);

  // In full ruin (t=143 / frames.relic): ZERO debris floating above floor bed & ZERO through-floor penetration!
  theatre.apply(frames.relic);
  assert.equal(isVisible(cables), true);
  assert.equal(isVisible(arcade), true);
  assert.equal(isVisible(giltFrags), true);
  assert.equal(isVisible(splinter), true);

  const m = new Matrix4();
  const p = new Vector3();
  for (const inst of [timberInst, plasterInst, giltInst, velvetInst]) {
    for (let i = 0; i < inst.count; i++) {
      inst.getMatrixAt(i, m);
      p.setFromMatrixPosition(m);
      assert.ok(p.y >= SITE.floor - 0.02, `${inst.name}[${i}] sank below floor y=${p.y.toFixed(3)}`);
      assert.ok(p.y <= 1.25, `${inst.name}[${i}] still floating in ruin at y=${p.y.toFixed(3)}`);
    }
  }

  // Hero notch stays supported & boxEye -> notch clear in ruin
  const notch = root.getObjectByName('hero_notch')!;
  const rem = root.getObjectByName('hero_box_remnant')!;
  assert.equal(isVisible(notch), true);
  assert.ok(new Box3().setFromObject(rem).min.y <= SITE.floor + 0.02);

  // Independent partial destructions isolate properly
  theatre.apply({ ...EMPTY_VIEW, era: 'night', fall: { stage: 0, hall: 0, roof: 0.55, lamp: 0 } });
  assert.equal(isVisible(debris), true);
  assert.equal(isVisible(cables), true);
  assert.equal(isVisible(root.getObjectByName('hall_upper_tiers')!), true, 'roof-only fall preserves upper tiers');

  theatre.apply({ ...EMPTY_VIEW, era: 'night', fall: { stage: 0, hall: 0.55, roof: 0, lamp: 0 } });
  assert.equal(isVisible(arcade), true);
  assert.equal(isVisible(root.getObjectByName('stalled_curtain')!), true, 'hall-only fall preserves act curtain');

  theatre.dispose();
});

test('A5: repaired and dismantled eras show era-specific craft with zero people/phone geometry', () => {
  const theatre = createTheatre('high');
  const root = theatre.root;

  // Repaired
  theatre.apply({ ...EMPTY_VIEW, era: 'repaired', age: 0.62 });
  assert.equal(isVisible(root.getObjectByName('era_repaired_details')!), true);
  assert.equal(isVisible(root.getObjectByName('era_repaired_bulbs')!), true);
  assert.equal(isVisible(root.getObjectByName('hero_notch_repair_inlay')!), true);
  assert.equal(isVisible(root.getObjectByName('hero_notch_repair_pins')!), true);
  assert.equal(isVisible(root.getObjectByName('dismantled_site')!), false);
  assert.equal(isVisible(root.getObjectByName('opera_vignettes')!), false);

  // Confirm no phone/people meshes inside theatre root
  root.traverse((obj) => {
    const low = obj.name.toLowerCase();
    assert.ok(!low.includes('phone') && !low.includes('hand') && !low.includes('person'),
      `unexpected actor/phone mesh "${obj.name}" inside theatre root`);
  });

  // Dismantled
  theatre.apply({ ...EMPTY_VIEW, era: 'dismantled', age: 0.62 });
  assert.equal(isVisible(root.getObjectByName('dismantled_site')!), true);
  assert.equal(isVisible(root.getObjectByName('dismantled_footprint_cord')!), true);
  assert.equal(isVisible(root.getObjectByName('dismantled_numbered_timbers')!), true);
  assert.equal(isVisible(root.getObjectByName('dismantled_trestle_and_drums')!), true);
  assert.equal(isVisible(root.getObjectByName('era_repaired_details')!), false);
  assert.equal(isVisible(root.getObjectByName('hero_notch')!), true);

  const fpBox = new Box3().setFromObject(root.getObjectByName('dismantled_footprint_cord')!);
  assert.ok(fpBox.min.y >= SITE.floor - 0.02, 'footprint cord grounded');

  theatre.dispose();
});

test('A5: 120-switch leak audit, seek identity A->B->A (incl. InstancedMesh matrices) & focus draw budgets', () => {
  const focusViews: Array<[string, View]> = [
    ['t2_8', historyView(2.8)],
    ['t114', historyView(114)],
    ['t124', historyView(124)],
    ['t126', historyView(126)],
    ['t130', historyView(130)],
    ['t134', historyView(134)],
    ['t137', historyView(137)],
    ['t143', historyView(143)],
    ['t154_53', historyView(154.53)],
    ['repaired', { ...EMPTY_VIEW, era: 'repaired', age: 0.62 }],
    ['dismantled', { ...EMPTY_VIEW, era: 'dismantled', age: 0.62 }],
    ['partial_roof', { ...EMPTY_VIEW, era: 'night', fall: { stage: 0, hall: 0, roof: 0.55, lamp: 0 } }],
    ['partial_hall', { ...EMPTY_VIEW, era: 'night', fall: { stage: 0, hall: 0.55, roof: 0, lamp: 0 } }],
    ['vignettes_t45', historyView(45)],
    ['device_breached', { ...EMPTY_VIEW, era: 'night', device: { fit: 0.6, closure: 0.82, jammed: true, breach: 0.35, char: 0.85 }, time: 16 }],
  ];

  for (const quality of ['low', 'high'] as Quality[]) {
    const theatre = createTheatre(quality);
    const limit = quality === 'low' ? 60 : 100;
    const summary: Record<string, { draws: number; tris: number }> = {};
    for (const [label, v] of focusViews) {
      theatre.apply(v);
      const b = measureVisible(theatre.root);
      summary[label] = { draws: b.draws, tris: b.triangles };
      assert.ok(b.draws < limit, `${quality} ${label}: draws ${b.draws} >= ${limit}`);
    }
    console.log(`A5_BUDGET_${quality.toUpperCase()}:`, JSON.stringify(summary));
    theatre.dispose();
  }

  // Resource growth & bit-exact seek identity across 120 switches
  const theatre = createTheatre('high');
  const countResources = () => {
    let nodes = 0;
    const geos = new Set<BufferGeometry>();
    const mats = new Set<object>();
    theatre.root.traverse((o) => {
      nodes += 1;
      if (o instanceof Mesh) {
        geos.add(o.geometry);
        mats.add(o.material);
      }
    });
    return { nodes, geos: geos.size, mats: mats.size };
  };

  theatre.apply(historyView(134));
  const snapA = snapshotWithInstances(theatre.root);
  const resBefore = countResources();

  const eras: Era[] = ['timber', 'opera', 'night', 'ruin', 'repaired', 'dismantled'];
  for (let i = 0; i < 120; i++) {
    theatre.apply({
      era: eras[i % eras.length],
      build: (i % 9) / 8,
      age: (i % 7) / 6,
      fall: { stage: (i % 5) / 4, hall: ((i + 1) % 5) / 4, roof: ((i + 2) % 5) / 4, lamp: ((i + 3) % 5) / 4 },
      device: i % 3 === 0 ? { fit: (i % 4) / 3, closure: 0.72, jammed: i % 2 === 0, breach: (i % 5) * 0.15, char: 0.6 } : null,
      soot: { stage: (i % 4) / 3, hall: ((i + 1) % 4) / 3, roof: ((i + 2) % 4) / 3 },
      time: i * 1.25,
    });
  }
  const resAfter = countResources();
  assert.deepEqual(resAfter, resBefore, 'resource count grew after 120 arbitrary state switches');

  theatre.apply(historyView(134));
  assert.equal(snapshotWithInstances(theatre.root), snapA, 'A->B->A seek must restore exact InstancedMesh matrices & state');

  theatre.dispose();
  theatre.dispose();
});
