import assert from 'node:assert/strict';
import test from 'node:test';
import {FPS} from '../../src/contracts';
import {createThermalState,exposeFabric,stepThermal} from '../../src/sim/thermal';
import {exposure,samples} from '../../src/app/clothTest';

test('workshop: the two swatches differ by treatment alone at the same exposure',()=>{
 assert.equal(exposure.seconds*FPS,180);
 assert.equal(exposure.closure,1);
 for(const fabric of ['ordinary','treated'] as const){
  const state={char:0,breachFrac:0};
  for(let n=0;n<180;n++)exposeFabric(state,fabric,.94,1);
  assert.deepEqual(state,samples[fabric]);
  assert.ok(Object.isFrozen(samples[fabric]))
 }
 assert.ok(Math.abs(samples.ordinary.char-.672)<1e-8);
 assert.equal(samples.ordinary.breachFrac,.26);
 assert.ok(samples.treated.char>0&&samples.treated.char<.02);
 assert.equal(samples.treated.breachFrac,0)
});

test('applied heat reaches the same fabric in the full model and a separate coupon',()=>{
 for(const fabric of ['ordinary','treated'] as const)for(const closure of [0,.15,.4,.98,1]){
  const state=createThermalState(),sample={char:0,breachFrac:0};
  for(let tick=1;tick<=680;tick++){
   stepThermal(state,{closure,fabric,tick,openM2:12,jammed:closure<1,seed:1873});
   exposeFabric(sample,fabric,state.heat.stage,closure);
   assert.equal(state.char,sample.char);
   assert.equal(state.breachFrac,sample.breachFrac)
  }
  if(closure<=.15)assert.equal(state.char,0)
 }
});
