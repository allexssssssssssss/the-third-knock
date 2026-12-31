import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BASELINE,SITE} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {DropTest,dryRun} from '../../src/app/dropTest';
test('all 162 gate trials follow the numerical gate through the last moving tick',()=>{
 let n=0;
 for(const portalWidth of [12,12.6,13.2])for(const initialFit of [.5,2/3,1])
 for(const work of ['accept','hire','delay'] as const)for(const care of ['inspect','repair','neglect'] as const)
 for(const fabric of ['ordinary','treated'] as const){
  const input={...BASELINE,work,care,fabric,initialFit,portalWidth},r=simulate(input),track=dryRun(input);
  assert.ok(track.at(-1)!.jammed||track.at(-1)!.gapM===0);
  for(const moment of track){
   const frame=r.at(moment.tick);
   assert.equal(frame.closure,moment.closure);assert.equal(frame.jammed,moment.jammed);
   assert.equal(frame.gapM,moment.gapM)
  }
  n++
 }
 assert.equal(n,162)
});
test('manual motion stops at the same obstruction, can reverse and remembers only a completed trial',()=>{
 const t=new DropTest();t.configure(BASELINE);assert.equal(t.phase,'ready');
 t.pull(.27);assert.ok(Math.abs(t.value.closure-.27)<.003);
 t.pull(1);const n=t.value;assert.ok(t.jet);
 t.advance(1.2);assert.equal(t.mist,1.2);
 t.pull(-1);assert.equal(t.value.gapM,SITE.portalHeight);assert.equal(t.mist,0);
 t.pull(1);assert.deepEqual(t.value,n);
 t.configure({...BASELINE,work:'hire'});assert.equal(t.previous,n.gapM);assert.equal(t.phase,'ready');
 t.go();t.advance(.3);t.go();assert.equal(t.phase,'manual');const saved=t.value;t.advance(1);assert.equal(t.value,saved);
 t.go();t.advance(5);const worn=t.value;assert.ok(worn.jammed&&worn.gapM>0&&worn.gapM<n.gapM);
 t.configure({...BASELINE,work:'delay',care:'repair'});assert.equal(t.previous,worn.gapM);
 t.go();t.advance(8);assert.equal(t.jet,false);assert.equal(t.value.gapM,0);assert.equal(t.mist,0)
});
test('rehearsal time depends on elapsed seconds, not on frame count',()=>{
 const a=new DropTest(),b=new DropTest();
 for(const t of [a,b]){t.configure(BASELINE);t.go()}
 a.advance(4.5);for(let j=0;j<270;j++)b.advance(1/60);
 assert.equal(a.value.tick,b.value.tick);assert.ok(Math.abs(a.mist-b.mist)<1e-11)
});
