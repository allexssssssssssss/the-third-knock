import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scrub} from './scrub';
import {ribbonContact} from './ribbonContact';

for(const q of ['high','low'] as const){
 test(q+' / all 481 poses survive A–B–A, both irises follow the task and partner',()=>{
  const data=scrub(q);
  assert.equal(data.samples,481);
  for(const o of data.eyeDegrees){
   assert.ok(o.checks>300);
   assert.ok(o.work<.25&&o.peer<.25,o.id+' gaze drift')
  }
 });
 test(q+' / the shaving clears its own coils, both hands, plane, iron and rail',()=>{
  const r=ribbonContact(q);
  assert.ok(r.active>150);
  assert.equal(r.penetrating,0);
  for(const m of r.obstacles)assert.equal(m.hits,0,m.name);
  assert.ok(r.obstacles.some(m=>m.name==='bench'&&m.touches>=3))
 })
}
