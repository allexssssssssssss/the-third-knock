import {test} from 'node:test';
import assert from 'node:assert/strict';
import {footfall} from '../../src/walkFoley/index.ts';
import {measure,surfaces} from '../../tools/guest/G38/measure.ts';

const variants=[0,1,2,3];
for(const s of surfaces)test(s+' / separate, repeatable attacks and quiet tails',()=>{
 const takes=variants.map(v=>footfall(s,v));
 for(const [v,a] of takes.entries()){
  assert(a instanceof Float32Array&&a.length>=9600&&a.length<=23040);
  assert(a.every(Number.isFinite));
  assert.equal(a[0],0);assert.equal(a[a.length-1],0);
  const m=measure(s,v);
  assert(m.peak>.15&&m.peak<=.67&&Math.abs(m.dc)<1e-8);
  assert(m.onsetMs<8&&m.attack>.05);
  assert(m.roll>m.attack*.1&&m.roll<m.attack*.76);
  assert(m.tail<.001);
  assert(Math.abs(a[1])<.001&&Math.abs(a[a.length-2])<.001);
  const copy=footfall(s,v+4);
  assert.notEqual(copy.buffer,a.buffer);assert.deepEqual(copy,a);
  copy.fill(0);assert.deepEqual(footfall(s,v-4),a);
  for(const other of takes.slice(0,v)){
   // Exclude gain-only variations by testing normalised correlation.
   let dot=0,aa=0,bb=0;
   for(let i=0;i<a.length;i++){
    dot+=a[i]*other[i];aa+=a[i]**2;bb+=other[i]**2
   }
   assert(Math.abs(dot)/Math.sqrt(aa*bb)<.8)
  }
 }
});
test('surface signatures at the same variation',()=>{
 for(const v of variants){
  const [wood,stone,cloth,dust]=surfaces.map(s=>measure(s,v));
  assert(cloth.rms<stone.rms*.65&&cloth.peak<stone.peak*.5);
  assert(cloth.brightness<wood.brightness&&wood.brightness<stone.brightness);
  assert(stone.reflection>.55&&[wood,cloth,dust].every(x=>x.reflection<.4));
  assert(dust.grit>wood.grit*3&&dust.brightness>stone.brightness);
 }
});