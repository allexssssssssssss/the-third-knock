import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NIGHT,BASELINE,LAST_TICK,parseEquipment,type Inputs} from '../../src/contracts';
import {COINS,Experiment} from '../../src/app/experiment';
import {sameOpeningPlan,restoreOpeningPlan,openingCondition,openingResult} from '../../src/app/premiere';
import {computeEstimate,simulate} from '../../src/sim';
import {decodeReceipt,encodeReceipt} from '../../src/engineering/receipt';

test('Opening and return are independent. No points come from the prediction.',()=>{
 const e=new Experiment();
 e.input={...NIGHT,work:'hire',fabric:'treated'};
 assert.ok(e.run('smoke-first'));
 const win={status:'on-time',won:true,reopen:true};
 assert.deepEqual(openingResult(e.choice),win);
 assert.ok(e.run('mark-first'));assert.deepEqual(openingResult(e.choice),win);
 const signed=e.choice;
 e.input={...NIGHT,work:'delay',fabric:'treated'};
 assert.deepEqual(openingResult(signed),win);
 assert.ok(e.run('smoke-first'));
 assert.deepEqual(openingResult(e.choice),{status:'late',reopen:true,won:false});
 assert.deepEqual(openingResult(e.base),{status:'on-time',reopen:false,won:false});
 e.input={...NIGHT,store:'depot'};assert.ok(e.run('mark-first'));
 assert.deepEqual(openingResult(e.choice),{status:'on-time',reopen:false,won:false});
 assert.equal(e.choice.at(LAST_TICK).zones.stage.damage,'lost');
 assert.equal(e.choice.at(LAST_TICK).zones.hall.damage,'repairable');
 assert.equal(e.choice.at(LAST_TICK).zones.roof.damage,'repairable')
});

test('Nonstandard imports cannot win. Restoring the plan keeps the purchased work.',()=>{
 const chosen:Inputs={...NIGHT,work:'hire',fabric:'treated',care:'neglect',water:'pump'};
 for(const variant of [{...chosen,seed:1874},{...chosen,portalWidth:12},{...chosen,initialFit:1},{...BASELINE}]){
  const before=structuredClone(variant);
  assert.equal(sameOpeningPlan(variant),false);
  assert.deepEqual(openingResult({input:variant,estimate:computeEstimate(variant),saved:true}),{status:'custom',reopen:true,won:false});
  const restored=restoreOpeningPlan(variant);
  assert.deepEqual(variant,before);
  assert.deepEqual(restored,variant.period?chosen:NIGHT);
  assert.ok(sameOpeningPlan(restored))
 }
 const costly:Inputs={...chosen,care:'inspect',attic:'partition'};
 assert.equal(openingCondition(costly,computeEstimate(costly)),'over');
 assert.equal(openingResult({input:costly,estimate:computeEstimate(costly),saved:true}).won,false)
});

test('Two of the 62 eligible estimates pass after a receipt round trip',()=>{
 let all=0,paid=0,onTime=0,wins=0,lateRecoveries=0;
 const codes=new Set<string>(),costs:number[]=[];
 for(const work of ['accept','hire','delay'] as const)for(const care of ['neglect','inspect','repair'] as const)
 for(const fabric of ['ordinary','treated'] as const)for(let j=0;j<8;j++){
  const input:Inputs={...NIGHT,work,care,fabric,...parseEquipment(j.toString(2).padStart(3,'0'))!};all++;
  const bill=computeEstimate(input);
  if(bill.cost>COINS){assert.equal(openingCondition(input,bill),'over');continue}
  paid++;
  const code=encodeReceipt({input,angle:'house',guess:'mark-first',tick:LAST_TICK,split:.5});
  const recovered=decodeReceipt(code);assert.ok(recovered);
  codes.add(code);
  const r=simulate(recovered.input);
  const verdict=openingResult(r);
  if(!bill.delayDays)onTime++;
  if(verdict.won){wins++;costs.push(bill.cost)}
  if(verdict.reopen&&verdict.status==='late')lateRecoveries++;
  assert.equal(verdict.won,!bill.delayDays&&r.saved);
 }
 assert.deepEqual([all,paid,codes.size,onTime,wins,lateRecoveries],[144,105,105,62,2,15]);
 assert.deepEqual(costs.sort(),[62,64])
})
