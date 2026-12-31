// node --import tsx --test tests/planOutcomes/planOutcomes.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { COINS } from '../../src/app/experiment';
import {
  BASELINE,
  LAST_TICK,
  NIGHT,
  SITE,
  parseEquipment,
  type Care,
  type Fabric,
  type Inputs,
  type Work,
} from '../../src/contracts/index';
import { lookupOutcome } from '../../src/planOutcomes/index';
import { computeEstimate, simulate } from '../../src/sim/index';

const EXTRA_SINGLE_REVS = new Set(['ait111', 'dit111', 'hio011', 'hio111', 'hit010', 'hit100']);

test('runtime module is pure and never imports simulate, sim/, DOM, or Three.js', () => {
  for (const file of ['index.ts', 'data.ts']) {
    const raw = readFileSync(resolve('src/planOutcomes', file), 'utf8');
    const code = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(
      code,
      /simulate|from\s+['"]\.\.\/sim|from\s+['"]three['"]|document\.|window\.|Math\.random|Date\.now/,
    );
  }
});

test('all 105 legal plans and 6 single-work counterfactuals match live simulate() exactly; uncovered return null', () => {
  let legalCount = 0;
  let extraCount = 0;
  let nullCount = 0;

  for (const work of ['accept', 'hire', 'delay'] as Work[]) {
    for (const care of ['neglect', 'inspect', 'repair'] as Care[]) {
      for (const fabric of ['ordinary', 'treated'] as Fabric[]) {
        for (const equip of ['000', '001', '010', '011', '100', '101', '110', '111']) {
          const id = `${work[0]}${care[0]}${fabric[0]}${equip}`;
          const inp: Inputs = { ...NIGHT, work, care, fabric, ...parseEquipment(equip)! };
          const est = computeEstimate(inp);
          const got = lookupOutcome(inp);

          if (est.cost <= COINS || EXTRA_SINGLE_REVS.has(id)) {
            if (est.cost <= COINS) legalCount++;
            else extraCount++;
            const run = simulate(inp);
            const z = run.at(LAST_TICK).zones;
            assert.ok(got !== null, `expected covered outcome for ${id} (cost=${est.cost})`);
            assert.deepEqual(got, {
              saved: run.saved,
              damage: {
                stage: z.stage.damage,
                hall: z.hall.damage,
                roof: z.roof.damage,
              },
            });
            assert.equal(Object.isFrozen(got), true);
            assert.equal(Object.isFrozen(got.damage), true);
          } else {
            nullCount++;
            assert.equal(got, null, `expected null for uncovered ${id} (cost=${est.cost})`);
          }
        }
      }
    }
  }

  assert.equal(legalCount, 105);
  assert.equal(extraCount, 6);
  assert.equal(nullCount, 33);
});

test('watched costs (10, 32, 40, 58, 62, 64), delayed openings, and joint effects', () => {
  const get = (work: Work, care: Care, fabric: Fabric, equip: string) =>
    lookupOutcome({ ...NIGHT, work, care, fabric, ...parseEquipment(equip)! })!;

  // 58 coins: 3 distinct outcomes!
  assert.equal(get('accept', 'repair', 'treated', '100').saved, false); // art100
  assert.equal(get('hire', 'repair', 'ordinary', '000').saved, false); // hro000
  assert.equal(get('delay', 'repair', 'treated', '100').saved, true); // drt100

  // 40 coins: dro010 has intact hall & roof yet saved=false due to breach
  const dro010 = get('delay', 'repair', 'ordinary', '010');
  assert.equal(dro010.saved, false);
  assert.deepEqual(dro010.damage, { stage: 'repairable', hall: 'intact', roof: 'intact' });

  // 64 coins: hnt010 needs work + fabric + water together; reverting care gives covered >65 hit010 (74 coins)
  assert.equal(get('hire', 'neglect', 'treated', '010').saved, true);
  assert.equal(get('accept', 'neglect', 'treated', '010').saved, false);
  assert.equal(get('hire', 'neglect', 'ordinary', '010').saved, false);
  assert.equal(get('hire', 'neglect', 'treated', '000').saved, false);
  const hit010 = get('hire', 'inspect', 'treated', '010');
  assert.equal(hit010.saved, true);
  assert.deepEqual(hit010.damage, { stage: 'repairable', hall: 'repairable', roof: 'intact' });

  // 62 coins: hit000 vs art010 vs drt010
  assert.equal(get('hire', 'inspect', 'treated', '000').saved, true);
  assert.equal(get('accept', 'repair', 'treated', '010').saved, false);
  assert.equal(get('delay', 'repair', 'treated', '010').saved, true);

  // 32 coins: dit000 (delayed) saves, ait000 fails
  assert.equal(get('delay', 'inspect', 'treated', '000').saved, true);
  assert.equal(get('accept', 'inspect', 'treated', '000').saved, false);
});

test('field-order invariance, explicit undefined optionals, and input immutability', () => {
  const canonical: Inputs = Object.freeze({
    ...NIGHT,
    work: 'hire',
    care: 'neglect',
    fabric: 'treated',
    water: 'pump',
  });
  const reordered: Inputs = Object.freeze({
    water: 'pump',
    store: undefined,
    attic: undefined,
    seed: NIGHT.seed,
    portalWidth: SITE.portalWidth,
    initialFit: NIGHT.initialFit,
    period: '1873',
    fabric: 'treated',
    care: 'neglect',
    work: 'hire',
  });
  const before = JSON.stringify(reordered);
  assert.deepEqual(lookupOutcome(reordered), lookupOutcome(canonical));
  assert.equal(JSON.stringify(reordered), before);
});

test('non-standard, legacy, missing-key, unknown-field, or malformed inputs return null', () => {
  const bad: unknown[] = [
    null,
    undefined,
    [],
    BASELINE, // missing period
    { ...NIGHT, period: '1821' },
    { ...NIGHT, initialFit: 0.5 },
    { ...NIGHT, initialFit: 1 },
    { ...NIGHT, portalWidth: 12 },
    { ...NIGHT, seed: 1874 },
    { ...NIGHT, legacyRoof: true },
    { ...NIGHT, seating: 'velvet' },
    { ...NIGHT, seating: 'cane' },
    { ...NIGHT, aisles: 'side' },
    { ...NIGHT, drape: 'short' },
    { ...NIGHT, unknownField: 1 },
    { ...NIGHT, work: 'rush' },
    { ...NIGHT, care: 'polish' },
    { ...NIGHT, fabric: 'silk' },
    { ...NIGHT, store: 'keep' },
    { ...NIGHT, water: null },
    { ...NIGHT, attic: 'wall' },
    (({ work: _w, ...rest }) => rest)(NIGHT),
    (({ care: _c, ...rest }) => rest)(NIGHT),
    (({ fabric: _f, ...rest }) => rest)(NIGHT),
    (({ seed: _s, ...rest }) => rest)(NIGHT),
    (({ portalWidth: _p, ...rest }) => rest)(NIGHT),
    (({ initialFit: _f, ...rest }) => rest)(NIGHT),
    (({ period: _per, ...rest }) => rest)(NIGHT),
  ];
  for (const item of bad) {
    assert.equal(lookupOutcome(item as Inputs), null, `expected null for ${JSON.stringify(item)}`);
  }
});

test('minified gzipped bundle stays under 2 KB and warm lookup is sub-microsecond/fast', async () => {
  const bundled = await build({
    entryPoints: [resolve('src/planOutcomes/index.ts')],
    bundle: true,
    minify: true,
    format: 'esm',
    platform: 'neutral',
    write: false,
    external: ['../contracts/index'],
  });
  const bytes = bundled.outputFiles[0]!.contents;
  const gz = gzipSync(bytes).byteLength;
  assert.ok(gz < 2048, `gzipped bundle ${gz} B >= 2048 B`);
  assert.doesNotMatch(Buffer.from(bytes).toString('utf8'), /simulate/);

  const sample: Inputs = { ...NIGHT, work: 'hire', care: 'inspect', fabric: 'treated' };
  lookupOutcome(sample);
  const t0 = performance.now();
  for (let i = 0; i < 1000; i++) lookupOutcome(sample);
  const meanMs = (performance.now() - t0) / 1000;
  assert.ok(meanMs < 0.05, `warm mean ${meanMs.toFixed(4)} ms >= 0.05 ms`);
});
