/** A2 milestone Node 22 tests: narrow oblique notch, progressive zone collapse,
 *  extinguished ruin lighting, wide sky breach, dismantled numbered timber site,
 *  deliberate repair inlay/shoring, seek determinism, and ruin draw budgets. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Box3,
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
  const geos = new Set<BufferGeometry>();
  let draws = 0;
  let triangles = 0;
  let instances = 0;
  root.traverse((obj) => {
    if (obj instanceof Mesh && isVisible(obj)) {
      draws += 1;
      geos.add(obj.geometry);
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
      row.ei = Number(obj.material.emissiveIntensity.toFixed(5));
      row.rg = Number(obj.material.roughness.toFixed(5));
    }
    out.push(row);
  });
  return JSON.stringify(out);
}

test('A2: narrow oblique notch & continuous handrail remnant grounded to floor', () => {
  const theatre = createTheatre('high');
  const notch = theatre.root.getObjectByName('hero_notch') as Mesh;
  const remnant = theatre.root.getObjectByName('hero_box_remnant') as Mesh;
  const inlay = theatre.root.getObjectByName('hero_notch_repair_inlay') as Mesh;

  assert.ok(notch && remnant && inlay);

  // Notch must be narrow along rail tangent Z (< 0.095 m bounding span including oblique tilt)
  const nBox = new Box3().setFromObject(notch);
  const zSpan = nBox.max.z - nBox.min.z;
  assert.ok(zSpan < 0.095, `expected narrow oblique notch Z span < 0.095m, got ${zSpan.toFixed(4)}m`);
  const nCenter = nBox.getCenter(new Vector3());
  assert.ok(nCenter.distanceTo(new Vector3(...SITE.notch)) < 0.05, 'notch center drifted from SITE.notch');

  // Grounded remnant piers must reach down to SITE.floor (-1.0)
  const rBox = new Box3().setFromObject(remnant);
  assert.ok(rBox.min.y <= SITE.floor + 0.02, `remnant bottom ${rBox.min.y} floats above floor ${SITE.floor}`);

  // Repair inlay visible strictly in 'repaired'
  assert.equal(inlay.visible, false);
  theatre.apply({ ...EMPTY_VIEW, era: 'repaired' });
  assert.equal(inlay.visible, true);
  assert.equal(theatre.root.getObjectByName('era_repair_shoring')!.visible, true);

  theatre.apply({ ...EMPTY_VIEW, era: 'opera' });
  assert.equal(inlay.visible, false);
  assert.equal(theatre.root.getObjectByName('era_repair_shoring')!.visible, false);

  theatre.dispose();
});

test('A2: progressive partial collapse across roof, hall, and stage zones', () => {
  const theatre = createTheatre('high');
  const dLeft = theatre.root.getObjectByName('dome_left_breach')!;
  const dRear = theatre.root.getObjectByName('dome_rear_breach')!;
  const dRight = theatre.root.getObjectByName('dome_right_breach')!;
  const brokenRafters = theatre.root.getObjectByName('roof_broken_rafters')!;
  const upperTiers = theatre.root.getObjectByName('hall_upper_tiers')!;
  const ruinStubs = theatre.root.getObjectByName('hall_ruin_stubs')!;
  const brokenSeats = theatre.root.getObjectByName('broken_seats')!;
  const curtain = theatre.root.getObjectByName('stalled_curtain')!;
  const scorched = theatre.root.getObjectByName('scorched_drapery')!;
  const backdrop = theatre.root.getObjectByName('stage_backdrop_moonlit')!;
  const torn = theatre.root.getObjectByName('torn_backdrop')!;

  // Partial roof breach opens progressively without touching hall or stage
  theatre.apply({ ...EMPTY_VIEW, fall: { stage: 0, hall: 0, roof: 0.50, lamp: 0 } });
  assert.equal(dLeft.visible, false, 'left dome panels vanish at roof=0.50');
  assert.equal(dRear.visible, true, 'rear dome panels still tilting at roof=0.50');
  assert.equal(dRight.visible, true, 'right dome panels still hanging at roof=0.50');
  assert.equal(brokenRafters.visible, true, 'broken blackened rafters visible at roof=0.50');
  assert.equal(upperTiers.visible, true, 'hall must stay intact during roof-only fall');
  assert.equal(curtain.visible, true, 'stage curtain must stay intact during roof-only fall');

  // Heavy roof breach opens wide bare sky hole
  theatre.apply({ ...EMPTY_VIEW, fall: { stage: 0, hall: 0, roof: 0.72, lamp: 0 } });
  assert.equal(dLeft.visible, false);
  assert.equal(dRear.visible, false);
  assert.equal(dRight.visible, false);

  // Hall collapse drops upper balconies & exposes grounded ruin stubs
  theatre.apply({ ...EMPTY_VIEW, fall: { stage: 0, hall: 0.65, roof: 0, lamp: 0 } });
  assert.equal(upperTiers.visible, false);
  assert.equal(ruinStubs.visible, true);
  assert.equal(brokenSeats.visible, true);
  assert.equal(curtain.visible, true, 'stage stays intact during hall-only fall');

  // Stage collapse replaces intact curtain/backdrop with scorched strips & torn backdrop
  theatre.apply({ ...EMPTY_VIEW, fall: { stage: 0.75, hall: 0, roof: 0, lamp: 0 } });
  assert.equal(curtain.visible, false);
  assert.equal(scorched.visible, true);
  assert.equal(backdrop.visible, false);
  assert.equal(torn.visible, true);
  assert.equal(upperTiers.visible, true, 'hall stays intact during stage-only fall');

  theatre.dispose();
});

test('A2: extinguished ruin lamps, bare sky opening above orchestra, and grounded rubble', () => {
  const theatre = createTheatre('high');
  const ruinView: View = {
    era: 'ruin',
    build: 1,
    age: 0.92,
    fall: { stage: 0.75, hall: 0.60, roof: 0.75, lamp: 1 },
    device: null,
    soot: { stage: 1, hall: 0.85, roof: 1 },
    time: 2.5,
  };
  theatre.apply(ruinView);

  const globeMat = (theatre.root.getObjectByName('lamp_gas_globes') as InstancedMesh).material as MeshStandardMaterial;
  const crystalMat = (theatre.root.getObjectByName('lamp_crystal_prisms') as InstancedMesh).material as MeshStandardMaterial;
  assert.equal(globeMat.emissiveIntensity, 0, 'gas globes must be completely extinguished in ruin');
  assert.ok(globeMat.color.r < 0.25 && globeMat.color.g < 0.25, 'dead globes must darken to smoked glass');
  assert.equal(crystalMat.emissiveIntensity, 0, 'crystals must lose warm emissive glow in ruin');

  // All destruction hero assemblies visible
  assert.equal(theatre.root.getObjectByName('ruin_rubble_pile')!.visible, true);
  assert.equal(theatre.root.getObjectByName('ruin_charred_beams')!.visible, true);
  assert.equal(theatre.root.getObjectByName('hall_upper_tiers')!.visible, false);
  assert.equal(theatre.root.getObjectByName('hall_ruin_stubs')!.visible, true);
  assert.equal(theatre.root.getObjectByName('broken_seats')!.visible, true);
  assert.equal(theatre.root.getObjectByName('roof_broken_rafters')!.visible, true);
  assert.equal(theatre.root.getObjectByName('scorched_drapery')!.visible, true);
  assert.equal(theatre.root.getObjectByName('torn_backdrop')!.visible, true);
  assert.equal(theatre.root.getObjectByName('hero_notch')!.visible, true);

  // Upward raycast through breached cupola at (2.5, 1.0, 10.5) must miss ALL dome fresco panels (bare sky!)
  const domePanels: Mesh[] = [];
  for (const name of ['dome_fresco_intact', 'dome_fresco_left_breach', 'dome_fresco_rear_breach', 'dome_fresco_right_breach']) {
    const obj = theatre.root.getObjectByName(name) as Mesh;
    if (obj && isVisible(obj)) domePanels.push(obj);
  }
  const ray = new Raycaster(new Vector3(2.5, 1.0, 10.5), new Vector3(0, 1, 0));
  const hits = ray.intersectObjects(domePanels, false);
  assert.equal(hits.length, 0, `expected bare sky above (2.5, 1.0, 10.5), hit "${hits[0]?.object.name}"`);

  // Also test the exact same check in frames.relic
  theatre.apply(frames.relic);
  assert.equal(globeMat.emissiveIntensity, 0);
  assert.equal(theatre.root.getObjectByName('hero_notch')!.visible, true);

  theatre.dispose();
});

test('A2: orderly dismantled site hides superstructure and shows numbered timbers', () => {
  const theatre = createTheatre('low');
  theatre.apply({ ...EMPTY_VIEW, era: 'dismantled' });

  assert.equal(theatre.root.getObjectByName('dismantled_site')!.visible, true);
  assert.equal(theatre.root.getObjectByName('dismantled_numbered_timbers')!.visible, true);
  assert.equal(theatre.root.getObjectByName('dismantled_trestle_and_drums')!.visible, true);
  assert.equal(theatre.root.getObjectByName('auditorium')!.visible, false);
  assert.equal(theatre.root.getObjectByName('proscenium')!.visible, false);
  assert.equal(theatre.root.getObjectByName('stage')!.visible, false);
  assert.equal(theatre.root.getObjectByName('roof_assembly')!.visible, false);
  assert.equal(theatre.root.getObjectByName('lamp_assembly')!.visible, false);
  // Hero notch stays preserved on grounded trestle
  assert.equal(theatre.root.getObjectByName('hero_notch')!.visible, true);
  const trestleBox = new Box3().setFromObject(theatre.root.getObjectByName('dismantled_trestle_and_drums')!);
  assert.ok(trestleBox.min.y <= SITE.floor + 0.02, 'preservation trestle must rest on ground');

  theatre.dispose();
});

test('A2: seek determinism and draw budgets across opera, ruin, and dismantled', () => {
  const eras: Era[] = ['timber', 'opera', 'night', 'ruin', 'repaired', 'dismantled'];

  for (const quality of ['low', 'high'] as Quality[]) {
    const theatre = createTheatre(quality);
    theatre.apply(EMPTY_VIEW);
    const bOpera = measureVisible(theatre.root);

    theatre.apply(frames.relic);
    const bRuin = measureVisible(theatre.root);

    theatre.apply({ ...EMPTY_VIEW, era: 'dismantled' });
    const bDism = measureVisible(theatre.root);

    console.log(`A2_BUDGET_${quality.toUpperCase()}:`, JSON.stringify({ opera: bOpera, ruin: bRuin, dismantled: bDism }));

    const limit = quality === 'low' ? 60 : 100;
    assert.ok(bOpera.draws < limit, `${quality} opera draws ${bOpera.draws} >= ${limit}`);
    assert.ok(bRuin.draws < limit, `${quality} ruin draws ${bRuin.draws} >= ${limit}`);
    assert.ok(bDism.draws < limit, `${quality} dismantled draws ${bDism.draws} >= ${limit}`);
    theatre.dispose();
  }

  // Seek determinism: scrubbing multi-era sequence matches fresh instance snapshots
  const a = createTheatre('high');
  const b = createTheatre('high');
  const sequence: View[] = [
    { ...EMPTY_VIEW, era: 'opera', time: 1.2 },
    { ...EMPTY_VIEW, era: 'timber', build: 0.4, age: 0.05 },
    frames.relic,
    { ...EMPTY_VIEW, era: 'dismantled' },
    { ...EMPTY_VIEW, era: 'repaired', age: 0.6 },
    { ...EMPTY_VIEW, era: 'ruin', fall: { stage: 0.4, hall: 0.3, roof: 0.5, lamp: 0.6 } },
    { ...EMPTY_VIEW, era: 'opera', time: 1.2 },
  ];
  for (const v of sequence) {
    a.apply(v);
    b.apply(v);
    assert.equal(snapshot(a.root), snapshot(b.root));
  }
  // Reverse back to fresh opera
  const fresh = createTheatre('high');
  fresh.apply({ ...EMPTY_VIEW, era: 'opera', time: 1.2 });
  assert.equal(snapshot(a.root), snapshot(fresh.root));

  assert.equal(eras.length, 6);
  a.dispose();
  b.dispose();
  fresh.dispose();
});
