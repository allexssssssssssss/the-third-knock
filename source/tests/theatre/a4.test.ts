/** A4 milestone Node 22 tests:
 *  - 1821 timber skeleton defect fix (no chairs/velvet/lights/scenery at historyView(7.4/14/22.53))
 *  - Progressive build stages 0 -> 1 & opera caught silk thread at hero_notch
 *  - Living 3D opera vignettes strictly inside era==='opera' && time ∈ [35, 55]
 *  - Real progressive counterfactual curtain damage (device.breach & device.char)
 *    with exact geometric open-area ratio test, zero hole when omitted/0, zero hole in free air
 *  - Strict draw budgets (< 60 low, < 100 high) across every state, determinism & disposal. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Box3,
  BufferAttribute,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Raycaster,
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
      row.ei = Number(obj.material.emissiveIntensity.toFixed(5));
    }
    out.push(row);
  });
  return JSON.stringify(out);
}

test('A4: 1821 timber views hide all finished seats/velvet/lights/scenery and show progressive build stages', () => {
  const theatre = createTheatre('high');
  const root = theatre.root;

  const forbiddenInRawTimber = [
    'stalls_seat_frames',
    'stalls_seat_cushions',
    'hero_box_finishes',
    'hero_notch_thread',
    'hall_bay_left',
    'hall_bay_rear',
    'hall_bay_upper_right',
    'hall_upper_tiers',
    'hall_bay_ornaments',
    'hall_columns',
    'hall_box_swags',
    'hall_sconce_brackets',
    'hall_sconce_globes',
    'auditorium_outer_shell',
    'proscenium_velvet_panels',
    'proscenium_gilt',
    'stalled_curtain',
    'stage_wings_left',
    'stage_wings_right',
    'stage_borders_rig',
    'stage_backdrop_moonlit',
    'lamp_assembly',
    'dome_intact_ring',
    'opera_vignettes',
  ];

  // Exact reproduction views reported in A4 brief: t = 7.4, 14, 22.53
  for (const t of [7.4, 14, 22.53]) {
    const hv = historyView(t);
    assert.equal(hv.era, 'timber');
    assert.equal(hv.build, 0);
    theatre.apply(hv);

    for (const name of forbiddenInRawTimber) {
      const obj = root.getObjectByName(name);
      assert.ok(obj, `missing expected object ${name}`);
      assert.equal(isVisible(obj), false, `at t=${t} (build=0), "${name}" must NOT be visible!`);
    }

    // Raw timber carpentry skeleton, tools, jamb, chalk mark & grounded notch MUST be visible
    for (const name of [
      'hero_notch',
      'hero_box_timber',
      'hero_timber_tools',
      'hall_timber_frame',
      'proscenium_timber_frame',
      'chalk_mark',
      'era_timber_scaffolding',
      'roof_timber_trusses',
    ]) {
      const obj = root.getObjectByName(name);
      assert.ok(obj && isVisible(obj), `at t=${t} (build=0), "${name}" must be visible`);
    }
    const tb = new Box3().setFromObject(root.getObjectByName('hero_box_timber')!);
    assert.ok(tb.min.y <= SITE.floor + 0.02, 'raw timber frame must reach floor');
  }

  // Progressive build staging (0 -> 0.40 -> 0.65 -> 0.80 -> 1.0) in opera
  theatre.apply({ ...EMPTY_VIEW, era: 'opera', build: 0.10 });
  assert.equal(isVisible(root.getObjectByName('proscenium_timber_frame')!), true);
  assert.equal(isVisible(root.getObjectByName('hall_bay_left')!), false);
  assert.equal(isVisible(root.getObjectByName('stalls_seat_cushions')!), false);

  theatre.apply({ ...EMPTY_VIEW, era: 'opera', build: 0.40 });
  assert.equal(isVisible(root.getObjectByName('hall_bay_left')!), true);
  assert.equal(isVisible(root.getObjectByName('hall_upper_tiers')!), false);
  assert.equal(isVisible(root.getObjectByName('stalls_seat_cushions')!), false);

  theatre.apply({ ...EMPTY_VIEW, era: 'opera', build: 0.65 });
  assert.equal(isVisible(root.getObjectByName('hall_upper_tiers')!), true);
  assert.equal(isVisible(root.getObjectByName('dome_intact_ring')!), true);
  assert.equal(isVisible(root.getObjectByName('stalls_seat_cushions')!), false);

  theatre.apply({ ...EMPTY_VIEW, era: 'opera', build: 0.80 });
  assert.equal(isVisible(root.getObjectByName('stalls_seat_cushions')!), true);
  assert.equal(isVisible(root.getObjectByName('stage_backdrop_moonlit')!), true);
  assert.equal(isVisible(root.getObjectByName('lamp_assembly')!), false);
  assert.equal(isVisible(root.getObjectByName('stalled_curtain')!), false);

  theatre.apply({ ...EMPTY_VIEW, era: 'opera', build: 1.0 });
  assert.equal(isVisible(root.getObjectByName('lamp_assembly')!), true);
  assert.equal(isVisible(root.getObjectByName('stalled_curtain')!), true);
  assert.equal(isVisible(root.getObjectByName('hero_box_finishes')!), true);
  assert.equal(isVisible(root.getObjectByName('hero_notch_thread')!), true);
  assert.equal(isVisible(root.getObjectByName('hero_timber_tools')!), false);

  // Caught ivory silk thread appears ONLY in finished opera
  for (const era of ['timber', 'night', 'ruin', 'repaired', 'dismantled'] as Era[]) {
    theatre.apply({ ...EMPTY_VIEW, era, build: 1 });
    assert.equal(isVisible(root.getObjectByName('hero_notch_thread')!), false, `thread must be hidden in ${era}`);
  }

  theatre.dispose();
});

test('A4: living 3D opera vignettes appear strictly in era=opera & time ∈ [35, 55] and animate smoothly', () => {
  const theatre = createTheatre('high');
  const root = theatre.root;
  const vig = root.getObjectByName('opera_vignettes')!;
  const stageFig = root.getObjectByName('vignette_stage_figure')!;
  const patronA = root.getObjectByName('vignette_patron_a')!;
  const fan = root.getObjectByName('vignette_foreground_fan')!;

  // Strictly hidden in all non-opera states & outside [35, 55]
  const hiddenViews: Array<[string, View]> = [
    ['EMPTY_VIEW (t=0)', EMPTY_VIEW],
    ['opera t=34.9', { ...EMPTY_VIEW, era: 'opera', time: 34.9 }],
    ['opera t=55.1', { ...EMPTY_VIEW, era: 'opera', time: 55.1 }],
    ['opera t=70', { ...EMPTY_VIEW, era: 'opera', time: 70 }],
    ['night t=45', { ...EMPTY_VIEW, era: 'night', time: 45 }],
    ['ruin t=45', { ...EMPTY_VIEW, era: 'ruin', time: 45 }],
    ['timber t=45', { ...EMPTY_VIEW, era: 'timber', time: 45 }],
    ['repaired t=45', { ...EMPTY_VIEW, era: 'repaired', time: 45 }],
    ['dismantled t=45', { ...EMPTY_VIEW, era: 'dismantled', time: 45 }],
    ['frames.relic t=45', { ...frames.relic, time: 45 }],
    ['damaged opera t=45', { ...EMPTY_VIEW, era: 'opera', time: 45, fall: { stage: 0.4, hall: 0, roof: 0, lamp: 0 } }],
    ['low build t=45', { ...EMPTY_VIEW, era: 'opera', time: 45, build: 0.5 }],
  ];
  for (const [label, v] of hiddenViews) {
    theatre.apply(v);
    assert.equal(isVisible(vig), false, `vignettes must be HIDDEN for ${label}`);
  }

  // Active and smoothly animating across t = 38, 42, 45, 48, 52
  const snaps = new Set<string>();
  const stageXs: number[] = [];
  for (const t of [38, 42, 45, 48, 52]) {
    const hv = historyView(t);
    assert.equal(hv.era, 'opera');
    theatre.apply(hv);
    assert.equal(isVisible(vig), true, `vignettes must be VISIBLE at historyView(${t})`);
    snaps.add(`${stageFig.position.toArray().map((n) => n.toFixed(3))}|${patronA.rotation.z.toFixed(3)}|${fan.rotation.z.toFixed(3)}`);
    stageXs.push(stageFig.position.x);
  }
  assert.equal(snaps.size, 5, 'vignettes must animate smoothly across t=38..52');

  // Verify silhouette moves from wing edge onto stage then recedes upstage
  theatre.apply(historyView(35.0)); // build is low here; test pure opera view at t=35,45,55
  theatre.apply({ ...EMPTY_VIEW, era: 'opera', time: 35 });
  const z35 = stageFig.position.z;
  theatre.apply({ ...EMPTY_VIEW, era: 'opera', time: 45 });
  const x45 = stageFig.position.x;
  theatre.apply({ ...EMPTY_VIEW, era: 'opera', time: 55 });
  const z55 = stageFig.position.z;
  assert.ok(x45 < 3.6, 'stage silhouette should step inward from wing edge by t=45');
  assert.ok(z55 < z35 - 2.0, `stage silhouette should recede upstage by t=55 (z35=${z35}, z55=${z55})`);

  // Verify foreground fan stays clear of boxEye -> SITE.notch sightline
  theatre.apply(historyView(52));
  root.updateMatrixWorld(true);
  const eye = new Vector3(...SITE.boxEye);
  const target = new Vector3(...SITE.notch);
  const dir = target.clone().sub(eye);
  const dist = dir.length();
  const ray = new Raycaster(eye, dir.normalize(), 0.05, dist + 0.2);
  const hits = ray.intersectObjects([root.getObjectByName('vignette_fan_mesh')!], false);
  assert.equal(hits.length, 0, 'foreground fan must not obstruct boxEye -> notch sightline');

  theatre.dispose();
});

test('A4: real progressive curtain damage (device.breach & device.char) with exact geometric open area', () => {
  const theatre = createTheatre('high');
  const root = theatre.root;
  const sheet = root.getObjectByName('device_sheet') as Mesh;
  const rim = root.getObjectByName('device_breach_rim') as Mesh;
  const backdrop = root.getObjectByName('stage_backdrop_moonlit') as Mesh;
  const sheetW = SITE.portalWidth + 0.08;
  const H = SITE.portalHeight;

  // Backwards compatibility: omitted breach/char === { breach: 0, char: 0 }
  theatre.apply({ ...EMPTY_VIEW, era: 'night', device: { fit: 0.9, closure: 0.85, jammed: false } });
  const snapOmitted = snapshot(root);
  theatre.apply({ ...EMPTY_VIEW, era: 'night', device: { fit: 0.9, closure: 0.85, jammed: false, breach: 0, char: 0 } });
  assert.equal(snapshot(root), snapOmitted, 'omitted breach/char must match explicit 0/0 identically');
  assert.equal(isVisible(rim), false, 'breach rim must stay hidden when breach === 0');

  const solidArea = computeMeshSurfaceAreaXY(sheet.geometry);
  const expectedSolid = sheetW * 0.85 * H;
  assert.ok(Math.abs(solidArea - expectedSolid) / expectedSolid < 0.01,
    `solid sheet area ${solidArea.toFixed(2)} != expected ${expectedSolid.toFixed(2)}`);

  // Center impingement ray hits solid sheet when breach = 0
  root.updateMatrixWorld(true);
  const rayCenter = new Raycaster(new Vector3(-1.35, (1 - 0.85) * H + 0.85 * H * 0.42, 6.0), new Vector3(0, 0, -1));
  assert.equal(rayCenter.intersectObject(sheet, false).length, 1, 'intact curtain must block center ray');

  // Progressive breach matrix: verify geometric open area ratio & strict containment in covered leaf
  const cases: Array<[number, number, number]> = [
    [0.85, 0.12, 0.55],
    [0.85, 0.35, 0.80],
    [0.62, 0.25, 0.70],
    [0.40, 0.55, 0.90],
    [0.95, 0.75, 0.95],
  ];
  for (const [closure, breach, char] of cases) {
    theatre.apply({ ...EMPTY_VIEW, era: 'night', device: { fit: 0.72, closure, jammed: false, breach, char } });
    assert.equal(isVisible(sheet), true);
    assert.equal(isVisible(rim), true);

    const yBot = (1 - closure) * H;
    const coveredArea = sheetW * (H - yBot);
    const meshArea = computeMeshSurfaceAreaXY(sheet.geometry);
    const actualOpenRatio = (coveredArea - meshArea) / coveredArea;
    assert.ok(
      Math.abs(actualOpenRatio - breach) < 0.03,
      `closure=${closure} breach=${breach}: actual open ratio ${actualOpenRatio.toFixed(4)} drifted beyond ±0.03`,
    );

    // Every single vertex of sheet AND rim stays strictly inside covered portion (ZERO hole behind free air!)
    for (const mesh of [sheet, rim]) {
      const pos = mesh.geometry.getAttribute('position') as BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        assert.ok(vx >= -sheetW * 0.5 - 1e-4 && vx <= sheetW * 0.5 + 1e-4, `${mesh.name} X=${vx} outside portal`);
        assert.ok(vy >= yBot - 1e-4 && vy <= H + 1e-4, `${mesh.name} Y=${vy} outside covered [${yBot.toFixed(2)}, ${H}]`);
      }
    }

    // Ray through burn-through opening misses device_sheet and reveals stage scenery behind!
    root.updateMatrixWorld(true);
    const cy = yBot + (H - yBot) * 0.42;
    const holeRay = new Raycaster(new Vector3(-1.35, cy, 8.0), new Vector3(0, 0, -1));
    assert.equal(holeRay.intersectObject(sheet, false).length, 0, 'breach opening must let ray pass through sheet');
    assert.ok(holeRay.intersectObject(backdrop, false).length >= 1, 'stage backdrop must be visible behind breach');
  }

  // Char darkening without burn-through (breach = 0, char = 0.85)
  theatre.apply({ ...EMPTY_VIEW, era: 'night', device: { fit: 0.8, closure: 0.85, jammed: false, breach: 0, char: 0 } });
  const c0 = (sheet.geometry.getAttribute('color') as BufferAttribute).getX(0);
  theatre.apply({ ...EMPTY_VIEW, era: 'night', device: { fit: 0.8, closure: 0.85, jammed: false, breach: 0, char: 0.85 } });
  const c1 = (sheet.geometry.getAttribute('color') as BufferAttribute).getX(0);
  assert.ok(c1 < c0 - 0.12, `char=0.85 must visibly darken sheet vertices (${c0.toFixed(3)} -> ${c1.toFixed(3)})`);
  assert.equal(isVisible(rim), false, 'breach rim must stay hidden on char-only sheet');

  // Scrubbing A -> breached -> null -> A is strictly bit-identical
  theatre.apply(EMPTY_VIEW);
  const baseSnap = snapshot(root);
  theatre.apply({ ...EMPTY_VIEW, era: 'night', device: { fit: 0.5, closure: 0.78, jammed: true, breach: 0.35, char: 0.8 } });
  theatre.apply({ ...EMPTY_VIEW, device: null });
  theatre.apply(EMPTY_VIEW);
  assert.equal(snapshot(root), baseSnap);

  theatre.dispose();
});

test('A4: draw budgets (<60 low, <100 high) across timber, vignettes, breached device, ruin, and dismantled', () => {
  const scenarios: Array<[string, View]> = [
    ['opera', EMPTY_VIEW],
    ['timber_t22', historyView(22.53)],
    ['vignettes_t45', historyView(45)],
    ['device_breached', { ...EMPTY_VIEW, era: 'night', device: { fit: 0.55, closure: 0.82, jammed: true, breach: 0.35, char: 0.85 }, time: 18 }],
    ['ruin', frames.relic],
    ['dismantled', { ...EMPTY_VIEW, era: 'dismantled' }],
  ];

  for (const quality of ['low', 'high'] as Quality[]) {
    const theatre = createTheatre(quality);
    const limit = quality === 'low' ? 60 : 100;
    const summary: Record<string, unknown> = {};
    for (const [label, view] of scenarios) {
      theatre.apply(view);
      const b = measureVisible(theatre.root);
      summary[label] = b;
      assert.ok(b.draws < limit, `${quality} ${label}: draws ${b.draws} >= ${limit}`);
    }
    console.log(`A4_BUDGET_${quality.toUpperCase()}:`, JSON.stringify(summary));
    theatre.dispose();
    theatre.dispose();
  }
});
