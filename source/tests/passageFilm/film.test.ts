import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as T from 'three';
import {readTrace, traces} from '../../src/afterTrace';
import {viewFor} from '../../src/app/experiment';
import {passageAt} from '../../src/app/passageReading';
import {createBoxPassage} from '../../src/boxpassage';
import {LAST_TICK, NIGHT} from '../../src/contracts';
import {FirstTier} from '../../src/director/firstTier';
import {PASSAGE_COUNT} from '../../src/passageair';
import {createPassageFilm} from '../../src/passageFilm';
import {simulate} from '../../src/sim';

const site = traces.find(t => t.id === 'soot')!;
const zs = [site.z, site.z + 4];
const qualities = ['low', 'high'] as const;
function plaster(root:T.Group) {
  const mesh = root.getObjectByName('passage_plaster_shell');
  assert.ok(mesh instanceof T.Mesh && mesh.material instanceof T.MeshStandardMaterial);
  return mesh.material as T.MeshStandardMaterial;
}
function compile(mat:T.MeshStandardMaterial) {
  const shader = {...T.ShaderLib.standard, uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0];
  mat.onBeforeCompile(shader, {} as T.WebGLRenderer);
  return shader;
}

for (const q of qualities) {
  test(q + ' | both readings, cornice and panel land on the same real plaster', () => {
    const room = createBoxPassage(q);
    try {
      const wall = plaster(room.root);
      room.root.updateMatrixWorld(true);
      const hit = (x:number,y:number,z:number,up=false) => {
        const d = up ? new T.Vector3(0,1,0) : new T.Vector3(1,0,0);
        const ray = new T.Raycaster(new T.Vector3(x,y,z), d);
        const h = ray.intersectObject(room.root,true).find(h => h.object.visible)!;
        assert.ok(h.object instanceof T.Mesh && h.object.material === wall);
        assert.ok(h.face!.normal.dot(d) < -.999);
        return h.point;
      };
      for (const z of zs) {
        assert.ok(Math.abs(hit(10.46,site.y,z).x - site.x) < 1e-5);
        // Includes the clipping rectangle, from the actual side of the door.
        const eye = z===site.z ? new T.Vector3(10.61027,4.69,5.27833) : new T.Vector3(10.64,4.69,z);
        for (const dz of [-.138,-.07,0,.07,.138]) for (const dy of [-.075,0,.075]) {
          const p=new T.Vector3(site.x,site.y+dy,z+dz);
          const ray=new T.Raycaster(eye,p.clone().sub(eye).normalize());
          const h=ray.intersectObject(room.root,true).find(h=>h.object.visible)!;
          assert.ok(h.object instanceof T.Mesh && h.object.material===wall);
          assert.ok(h.point.distanceTo(p)<1e-5 && h.face!.normal.x<-.999);
        }
        assert.ok(Math.abs(hit(12.07,5.30,z,true).y - 5.386) < 1e-5);
        assert.ok(Math.abs(hit(12.05,5.70,z,true).y - 5.8775) < 1e-5);
      }
    } finally { room.dispose() }
  });

  test(q + ' | independent absolute cloth passes, A/B, release and repeated installation', () => {
    const room = createBoxPassage(q);
    const root = room.root, wall = plaster(root);
    try {
      const first = createPassageFilm(root,q);
      first.wipe(.31,.82); // also works before the material is first compiled
      const shader = compile(wall), progress = shader.uniforms.uPassageWipe.value as T.Vector2;
      const version = wall.version;
      assert.deepEqual(progress.toArray(),[.31,.82]);
      for (const [a,b] of [[0,0],[.5,0],[1,.0625],[1,1],[.5,0],[.31,.82]]) {
        first.wipe(a,b);
        assert.deepEqual(progress.toArray(),[a,b]);
        first.apply(false); first.apply(true);
        assert.deepEqual(progress.toArray(),[a,b]);
        assert.equal(compile(wall).uniforms.uPassageWipe.value,progress);
      }
      first.wipe(-2,3);
      assert.deepEqual(progress.toArray(),[0,1]);
      first.wipe(NaN,Infinity);
      assert.deepEqual(progress.toArray(),[0,0]);
      assert.equal(wall.version,version);
      first.wipe(1,1); first.dispose(); first.wipe(1,1);
      assert.deepEqual(progress.toArray(),[0,0]);
      const next = createPassageFilm(root,q);
      const reset = compile(wall).uniforms.uPassageWipe.value as T.Vector2;
      assert.notEqual(reset,progress);
      assert.deepEqual(reset.toArray(),[0,0]);
      next.wipe(1,.4); first.dispose(); first.wipe(.1,.8);
      assert.deepEqual(reset.toArray(),[1,.4]);
      room.dispose(); next.wipe(1,1);
      assert.deepEqual(reset.toArray(),[0,0]);
    } finally { room.dispose() }
  });

  test(q + ' | reversible hook, no replacement resources, original strip and gas stains kept', () => {
    const room = createBoxPassage(q);
    const root = room.root, wall = plaster(root);
    const hook = wall.onBeforeCompile, key = wall.customProgramCacheKey;
    let suffix = 'a';
    wall.onBeforeCompile = function(s,r) { hook.call(wall,s,r); s.fragmentShader += '\n// retained' };
    wall.customProgramCacheKey = () => key.call(wall) + suffix;
    const original = wall.onBeforeCompile, cache = wall.customProgramCacheKey;
    const before = compile(wall), map = wall.map, rough = wall.roughnessMap;
    const saved = new Map<T.Mesh, [T.BufferGeometry, T.Material, number]>();
    root.traverse(m => { if (m instanceof T.Mesh) saved.set(m, [m.geometry, m.material, m.material.version]) });
    try {
      const film = createPassageFilm(root,q);
      assert.equal(createPassageFilm(root,q), film);
      const first = wall.customProgramCacheKey();
      suffix = 'b';
      assert.notEqual(wall.customProgramCacheKey(), first);
      assert.ok(wall.customProgramCacheKey().startsWith(cache.call(wall) + '/'));
      const shader = compile(wall);
      const fs = shader.fragmentShader, old = before.fragmentShader;
      const start = fs.indexOf('if (uPassageFilm >');
      assert.ok(start > fs.indexOf('if (uSoot.y > 0.5 && sootAmt > 0.0 && uIsFloor < 0.5) {'));
      assert.ok(start > fs.indexOf('float sootAmt = a14SootAt(vPassPos.z);'));
      assert.ok(start < fs.indexOf('#include <roughnessmap_fragment>'));
      const added = fs.slice(start,fs.indexOf('\n    }',start)+6);
      assert.match(added, /\* sootAmt \*/);
      assert.match(added, /a14Film \+= \(1\.0 - a14Film\) \* cover/);
      assert.doesNotMatch(added, /texture|uCue|uSoot\.x|\bage\b|gl_FragCoord|uSconces|emissive/i);
      assert.ok(added.indexOf('a14Noise(')>added.indexOf('if (progress > 0.0'));
      assert.match(added,/cover \*= 1\.0 - passed \* press \* hem/);
      assert.equal(fs.replace('uniform float uPassageFilm;\nuniform vec2 uPassageWipe;\n','').replace('\n    '+added,''), old);
      assert.equal(shader.vertexShader, before.vertexShader);
      for (const [k,v] of Object.entries(before.uniforms)) assert.equal(shader.uniforms[k].value,v.value);
      assert.equal(Object.keys(shader.uniforms).length, Object.keys(before.uniforms).length + 2);
      const on = shader.uniforms.uPassageFilm, version = wall.version;
      assert.equal(on.value, 1);
      for (const enabled of [false,true,true,false,true]) {
        film.apply(enabled);
        assert.equal(on.value, Number(enabled));
        assert.equal(wall.version, version);
      }
      assert.equal(wall.map, map);
      assert.equal(wall.roughnessMap, rough);
      let count = 0;
      root.traverse(m => {
        if (!(m instanceof T.Mesh)) return;
        count++;
        const [g,a,v] = saved.get(m)!;
        assert.equal(m.geometry,g);
        assert.equal(m.material,a);
        if (a !== wall) assert.equal(a.version,v);
      });
      assert.equal(count,saved.size);
      film.dispose(); film.dispose(); film.apply(true);
      assert.equal(on.value,0);
      assert.equal(wall.onBeforeCompile,original);
      assert.equal(wall.customProgramCacheKey,cache);
      assert.equal(compile(wall).fragmentShader,old);
      createPassageFilm(root,q);
    } finally { room.dispose() }
    assert.equal(wall.onBeforeCompile,original);
    assert.equal(wall.customProgramCacheKey,cache);
  });
}

test('FirstTier | cold field, opening, other budget and rewind use the same local channel as the note', () => {
  const inputs = [NIGHT, {...NIGHT,work:'hire' as const,fabric:'treated' as const}];
  const runs = inputs.map(i => simulate(i));
  for (const q of qualities) {
    const filter = new T.ShaderMaterial();
    const tier = new FirstTier(new T.Group(), q, filter, s => s);
    try {
      const film = createPassageFilm(tier.model.root,q);
      const wall = plaster(tier.model.root), shader = compile(wall);
      const u = shader.uniforms, version = wall.version;
      const strip = u.uSootStrip.value as Float32Array;
      const tap = (n:number,tick:number) => {
        const run = runs[n];
        tier.show(viewFor(run,tick),1,run,tick,tick === LAST_TICK);
        assert.equal(u.uSoot.value.y,1);
        assert.equal(strip.length,PASSAGE_COUNT);
        for (let i=0;i<strip.length;i++)
          assert.equal(strip[i],Math.fround(Math.min(tier.field[4*i+3]*1.55,1)));
        return zs.map(z => passageAt(tier.field,z,3));
      };
      const a = tap(0,LAST_TICK), initial = strip.slice();
      tier.hide();
      assert.deepEqual(tap(1,0),[0,0]);
      assert.ok(strip.every(d => d === 0));
      film.apply(false);
      const b = tap(1,LAST_TICK);
      assert.ok(a[0]>b[0] && b[0]>a[1] && a[1]>b[1] && b[1]>0);
      for (const [i, pair] of [a,b].entries())
        assert.ok(readTrace('soot',runs[i],'ru').includes(Math.round(100*(1-pair[1]/pair[0]))+'%'));
      film.apply(true);
      tier.hide();
      assert.deepEqual(tap(0,LAST_TICK),a);
      assert.deepEqual(strip,initial);
      tier.show(viewFor(runs[0],0),0);
      assert.ok(strip.every(d => d === 0));
      assert.equal(wall.version,version);
    } finally { tier.dispose(); filter.dispose() }
  }
});
