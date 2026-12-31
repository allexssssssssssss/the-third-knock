import test from 'node:test';
import assert from 'node:assert/strict';
import {NIGHT,LAST_TICK,type Inputs} from '../../src/contracts';
import {simulate,openStageFire,getRunTelemetry} from '../../src/sim';
import {galleryAt,rooms} from '../../src/sim/galleries';
import {nightReading} from '../../src/director/nightClock';

const base=simulate(NIGHT);
const store:Inputs={...NIGHT,store:'depot',attic:'partition',water:'pump'};
const partial=simulate(store);
const rebuilt=simulate({...NIGHT,work:'delay',care:'repair',fabric:'treated'});

test('one-way sampling neither modifies the tracer/heat ledger nor invents an arrival on a future tick',()=>{
 for(const run of [base,partial,rebuilt]){
  const before=structuredClone([run.at(83),run.at(790),run.at(1800),run.events,run.saved,getRunTelemetry(run)]);
  for(const place of rooms){
   const end=galleryAt(run,place,LAST_TICK);
   for(const key of ['arrived','ignited','lost'] as const){
    const at=end[key];
    if(at!==null){
     assert.equal(galleryAt(run,place,at-1)[key],null);
     assert.equal(galleryAt(run,place,at)[key],at);
    }
   }
   const first=galleryAt(run,place,0);
   for(const key of ['smoke','heat','dose','soot','glow','collapse','inlet','removed'] as const)assert.equal(first[key],0);
   assert.equal(galleryAt(run,place,-2).tick,0);
   assert.equal(galleryAt(run,place,Infinity).tick,0);
   assert.deepEqual(galleryAt(run,place,1700.8),galleryAt(run,place,1701));
   assert.deepEqual(galleryAt(run,place,LAST_TICK+6),end)
  }
  assert.deepEqual([run.at(83),run.at(790),run.at(1800),run.events,run.saved,getRunTelemetry(run)],before)
 }
});
test('the auditorium, upper gallery and lower entrance have distinct transport times and distinct damage',()=>{
 const end=rooms.map(p=>galleryAt(base,p,LAST_TICK));
 const [foyer,steps,dance]=end;
 assert.ok(dance.arrived!<foyer.arrived!&&foyer.arrived!<steps.arrived!);
 assert.ok(dance.ignited!<foyer.ignited!&&foyer.ignited!<steps.ignited!);
 assert.ok(steps.soot>0&&steps.lost===null);assert.equal(foyer.collapse,1);
 const spared=galleryAt(partial,'foyer',LAST_TICK);
 assert.equal(partial.at(LAST_TICK).zones.stage.damage,'lost');
 assert.ok(spared.arrived!==null&&spared.soot>0);assert.equal(spared.lost,null);
 assert.equal(spared.ignited,null);assert.ok(spared.dose<foyer.dose);
 assert.equal(rebuilt.saved,true);
 for(const p of rooms)assert.equal(galleryAt(rebuilt,p,LAST_TICK).lost,null)
});
test('absolute time, nonnegative signals, sampled balance, persistent staining, cold end state',()=>{
 const twin=simulate(store);
 for(const run of [base,partial,rebuilt]){
  for(const place of rooms){
   let before=galleryAt(run,place,0);
   for(let t=1;t<=LAST_TICK;t++){
    const m=galleryAt(run,place,t);
    assert.ok(m.soot>=before.soot&&m.dose>=before.dose&&m.collapse>=before.collapse);
    for(const x of [m.soot,m.heat,m.smoke,m.glow,m.collapse])assert.ok(x>=0&&x<=1);
    assert.ok(Math.abs(m.inlet-m.removed-m.smoke)<1e-10);
    if(run===partial&&t%17===0)assert.deepEqual(m,galleryAt(twin,place,t));
    before=m
   }
   assert.equal(before.glow,0);
   assert.ok(before.heat<galleryAt(run,place,1100).heat)
  }
 }
});
test('open-stage illustration is tuned only to the order and broad window of the two foyer events',()=>{
 const r=openStageFire(),z=galleryAt(r,'foyer',LAST_TICK);
 assert.ok(Math.abs(z.ignited!-nightReading(119.65).tick)<90);
 assert.ok(Math.abs(z.lost!-nightReading(123.25).tick)<90);
 assert.ok(z.ignited!<z.lost!);
 assert.notEqual(galleryAt(base,'foyer',LAST_TICK).lost,z.lost);
 assert.equal(galleryAt(rebuilt,'foyer',LAST_TICK).lost,null)
})
