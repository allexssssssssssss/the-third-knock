import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Mesh, MeshStandardMaterial, ShaderLib, type Vector4, type WebGLRenderer } from 'three';
import { createBoxPassage, type BoxPassage } from '../../src/boxpassage';

const base = { age: 1, door: 0.4, lamps: 0.8, smoke: 0, soot: 0.87 };

function inspect(p: BoxPassage) {
  const materials = new Set<MeshStandardMaterial>();
  p.root.traverse(node => {
    if (node instanceof Mesh && node.material instanceof MeshStandardMaterial) materials.add(node.material);
  });
  assert.equal(materials.size, 8);
  return [...materials].map(mat => {
    const shader = { ...ShaderLib.standard, uniforms: {} } as Parameters<typeof mat.onBeforeCompile>[0];
    mat.onBeforeCompile(shader, {} as WebGLRenderer); // Generate the real Three patch, no context.
    const { uSoot, uSootStrip } = shader.uniforms;
    assert.ok(uSoot.value.isVector4);
    assert.ok(uSootStrip.value instanceof Float32Array);
    assert.equal(uSootStrip.value.byteLength, 48);
    return { mat, shader, key: mat.customProgramCacheKey(), version: mat.version,
      mode: uSoot.value as Vector4, data: uSootStrip.value as Float32Array };
  });
}

// Read the sampling constants from the actual generated GLSL and exercise its arithmetic on the CPU.
function sampler(fragment: string, data: Float32Array) {
  const args = /float cell = clamp\(\(z - ([\d.]+)\) \* ([\d.]+) \/ ([\d.]+) - 0\.5, 0\.0, ([\d.]+)\)/.exec(fragment);
  assert.ok(args);
  const [lo, count, extent, last] = args.slice(1).map(Number);
  assert.match(fragment, /int i = int\(cell\);/);
  assert.match(fragment, /mix\(uSootStrip\[i\], uSootStrip\[min\(i \+ 1, 11\)\], fract\(cell\)\)/);
  return (z: number) => {
    const cell = Math.min(last, Math.max(0, (z - lo) * count / extent - 0.5));
    const i = Math.floor(cell);
    return data[i] + (data[Math.min(i + 1, 11)] - data[i]) * (cell - i);
  };
}

for (const q of ['low', 'high'] as const) {
  test(q + ' | world Z, cell centres, rim and distant clean surfaces', () => {
    const p = createBoxPassage(q);
    try {
      const pulse = new Float32Array(12);
      pulse[2] = 1;
      pulse[3] = 0.5;
      p.apply({ ...base, sootStrip: pulse });
      pulse.fill(0); // The app can overwrite the strip before first compilation.
      const all = inspect(p);
      const { mode, data } = all[0];
      assert.equal(mode.y, 1);
      assert.notEqual(data.buffer, pulse.buffer);
      for (const { mat, shader, data: strip, mode: flag } of all) {
        assert.equal(strip, data);
        assert.equal(flag, mode);
        assert.match(shader.vertexShader, /a14Wp = modelMatrix \* a14Wp;\s*vPassPos = a14Wp.xyz;/);
        const f = shader.fragmentShader;
        assert.match(f, /uniform float uSootStrip\[12\];/);
        assert.match(f, /if \(uSoot.y < 0.5\) return uSoot.x;/);
        assert.equal(f.match(/uSoot\.x/g)?.length, 1);
        assert.match(f, /a14SootAt\(vPassPos.z\)/);
        if (mat.name === 'mat_passage_globe') {
          assert.match(f, /totalEmissiveRadiance \*= 1.0 - glassFilm;/);
          assert.doesNotMatch(f, /a14Film|sootDrive/);
        } else {
          assert.match(f, /scuffH .*sootAmt/);
          assert.match(f, /sootDrive .*sootAmt/);
          assert.match(f, /ceilSoot .*sootAmt/);
          assert.match(f, /a14Film = sootAmt \* veil/);
          assert.match(f, /metalnessFactor \*= 1.0 - a14Film/);
        }
        const read = sampler(f, strip);
        assert.equal(read(2.85), 0);
        assert.ok(read(5.25 - 0.135) > read(5.25 + 0.135));
        for (const z of [8.45, 11.55, 14.35, 16.18]) assert.equal(read(z), 0);
      }

      const ramp = Float32Array.from({ length: 12 }, (_, i) => (i + 1) / 13);
      p.apply({ ...base, sootStrip: ramp });
      const read = sampler(all[0].shader.fragmentShader, data);
      const dz = (16.18 - 1.62) / 12;
      for (let i = 0; i < 12; i++) {
        const center = 1.62 + dz * (i + 0.5);
        assert.ok(Math.abs(read(center) - ramp[i]) < 1e-6);
        const mid = (ramp[i] + ramp[Math.min(i + 1, 11)]) / 2;
        assert.ok(Math.abs(read(center + dz / 2) - mid) < 1e-6);
      }
      for (const z of [1.2, 1.62]) assert.equal(read(z), ramp[0]);
      for (const z of [16.18, 16.8]) assert.equal(read(z), ramp[11]);
    } finally { p.dispose(); }
  });
}

test('copy, clamp, reciprocal changes, scalar fallback and independent instances', () => {
  const p = createBoxPassage('low');
  const other = createBoxPassage('high');
  try {
    const all = inspect(p);
    const { data, mode } = all[0];
    const alt = inspect(other)[0];
    assert.notEqual(alt.data.buffer, data.buffer);
    const a = Float32Array.of(-1, 0.25, 0.5, 2, 0, NaN, Infinity, 0, 0, 0, 0, 1);
    const expected = Float32Array.of(0, 0.25, 0.5, 1, 0, 0, 0, 0, 0, 0, 0, 1);
    const b = new Float32Array(12).fill(0.75);
    other.apply({ ...base, sootStrip: b });
    for (const invalid of [undefined, new Float32Array(11), new Float32Array(13)]) {
      p.apply({ ...base, sootStrip: a });
      assert.deepEqual(data, expected);
      p.apply({ ...base, sootStrip: b });
      assert.deepEqual(data, b);
      p.apply({ ...base, sootStrip: invalid });
      assert.deepEqual(mode.toArray(), [base.soot, 0, 0, 0]);
      assert.deepEqual(data, new Float32Array(12));
      p.apply({ ...base, sootStrip: a });
      assert.equal(mode.y, 1);
      assert.deepEqual(data, expected);
      assert.deepEqual(alt.data, b);
    }
    for (const { mat, shader, key, version } of all) {
      assert.equal(shader.uniforms.uSootStrip.value, data);
      assert.equal(mat.customProgramCacheKey(), key);
      assert.equal(mat.version, version);
    }
    p.dispose();
    p.apply({ ...base, sootStrip: b });
    assert.deepEqual(data, expected);
  } finally { p.dispose(); other.dispose(); }
});
