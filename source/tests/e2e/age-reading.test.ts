import assert from 'node:assert/strict';
import test from 'node:test';
import {NIGHT,type Inputs} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {Experiment} from '../../src/app/experiment';
import {DropTest} from '../../src/app/dropTest';
import {dropLead} from '../../src/ui/drop';

test('a worn joint can catch even when the new one would reach the floor',()=>{
 const d=new DropTest();
 const plan:Inputs={...NIGHT,care:'inspect',work:'accept',fabric:'ordinary'};
 d.configure(plan,true);
 assert.equal(d.comparison,undefined);
 d.seek(240);assert.equal(d.comparison,undefined);
 d.pull(1);
 const result=d.comparison!;
 assert.equal(result.opening.gapM.toFixed(2),'4.60');
 assert.equal(result.afterService.gapM,d.value.gapM);
 assert.match(dropLead(d),/4,60 м.*52.*0,97 м/);
 d.go();assert.equal(d.comparison,undefined);
 d.configure({...plan,work:'hire'});d.pull(1);
 assert.equal(d.comparison!.opening.gapM,0);
 assert.equal(d.comparison!.afterService.gapM.toFixed(2),'1.52');
 assert.match(dropLead(d),/до пола.*износ/);
 const earlier=dropLead(d);
 d.configure({...plan,work:'hire',fabric:'treated'});
 assert.equal(dropLead(d),earlier);
 d.configure({...plan,work:'hire',care:'repair'});
 assert.equal(d.comparison,undefined);
 d.pull(1);assert.equal(d.comparison!.afterService.gapM,0);
 assert.match(dropLead(d),/через 52 года край доходит до пола/);
 d.configure({...plan,care:'repair'});d.pull(1);
 assert.equal(d.comparison!.opening.gapM,d.value.gapM);
 assert.match(dropLead(d),/на новом стыке/);
});

test('same worn fit from a different new track must not retain an earlier origin',()=>{
 const d=new DropTest();
 d.configure({...NIGHT,work:'accept',care:'repair',initialFit:.6},true);d.pull(1);
 const before=d.comparison!;
 d.configure({...NIGHT,work:'accept',care:'inspect',initialFit:.68});
 d.pull(1);
 assert.ok(Math.abs(before.afterService.fit-d.comparison!.afterService.fit)<1e-8);
 assert.notEqual(before.opening.fit,d.comparison!.opening.fit);
 assert.ok(before.opening.gapM>d.comparison!.opening.gapM);
});

test('nonfinite seeks share the trial start and may not disclose a dry result',()=>{
 const p=new Experiment(),d=new DropTest(),run=simulate({...NIGHT});
 d.configure({...NIGHT});
 for(const t of [NaN,Infinity,-Infinity,-5,121.6,3400]){
  d.reset();p.seek(51);d.seek(t);p.seek(t);
  const target=run.at(t).tick;
  assert.equal(p.tick,target);
  assert.equal(d.value.tick,Math.min(d.last,target));
  if(!Number.isFinite(t))assert.equal(d.comparison,undefined)
 }
});
