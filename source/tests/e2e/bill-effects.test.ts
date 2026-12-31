import test from 'node:test';
import assert from 'node:assert/strict';
import {LAST_TICK,NIGHT,selected,type Inputs,type Run,ZONES} from '../../src/contracts';
import {simulate,computeEstimate} from '../../src/sim';
import {assess,effectKeys,knownEffects,measureEffect} from '../../src/app/billEffects';
import {OneChange,revertDecision} from '../../src/app/oneChange';
import {DropTest} from '../../src/app/dropTest';
import {stopReport,dropLead} from '../../src/ui/drop';

const win:Inputs={...NIGHT,work:'hire',fabric:'treated'};
const keys=['work','care','fabric','store','water','attic'] as const;
const sign=(i:Inputs)=>keys.map(k=>i[k]??'').join('/');
const endpoint=(r:Run)=>({saved:r.saved,damage:Object.fromEntries(ZONES.map(z=>[z,r.at(LAST_TICK).zones[z].damage]))});

test('All 105 receipts and every affordable one-term reference match live outcomes',()=>{
 const plans=new Map<string,Inputs>();
 for(const work of ['accept','delay','hire'] as const)for(const care of ['neglect','inspect','repair'] as const)
 for(const fabric of ['ordinary','treated'] as const)for(let k=0;k<8;k++){
  const i:Inputs={...NIGHT,work,care,fabric,...(k&1?{store:selected.store}:{}),...(k&2?{water:selected.water}:{}),...(k&4?{attic:selected.attic}:{})};
  if(computeEstimate(i).cost<=65)plans.set(sign(i),i)
 }
 assert.equal(plans.size,105);
 const measured=new Map([...plans].map(([key,i])=>[key,endpoint(simulate(i))]));
 let tested=0,skipped=0;
 for(const i of plans.values()){
  const run=simulate(i),rows=knownEffects(run);
  for(const key of keys){
   const basic={...i,[key]:NIGHT[key]};
   const show=i[key]!==NIGHT[key]&&computeEstimate(basic).cost<=65;
   assert.equal(rows.has(key),show,sign(i)+' / '+key);
   if(!show){if(i[key]!==NIGHT[key])skipped++;continue}
   assert.equal(sign(revertDecision(i,key)),sign(basic));
   const row=rows.get(key)!;
   assert.deepEqual(row.removed,measured.get(sign(basic)));
   assert.equal(row.coins,computeEstimate(basic).cost-run.estimate.cost);
   for(const z of ZONES){
    const was=run.at(LAST_TICK).zones[z].damage;
    assert.equal(row.lost.includes(z),was!=='lost'&&row.removed.damage[z]==='lost');
    assert.equal(row.restored.includes(z),was==='lost'&&row.removed.damage[z]!=='lost')
   }
   tested++
  }
 }
 assert.ok(tested>200&&skipped>0);
 console.log('Receipts',plans.size,'compared',tested,'unaffordable references omitted',skipped)
});

test('A 40-coin repair saves two spaces. Removing either improvement from 62 costs the stage',()=>{
 const r=simulate(win);
 assert.deepEqual(knownEffects(simulate({...NIGHT,work:'hire'})).get('work')!.lost,['hall','roof']);
 for(const key of ['work','fabric'] as const){
  const row=knownEffects(r).get(key)!;
  assert.deepEqual(row.lost,['stage']);
  const p=new OneChange(r,key);assert.equal(p.selected.key,key);
  assert.deepEqual(endpoint(p.selected.control),row.removed);
  assert.equal(p.selected.control.estimate.cost,key==='work'?32:40)
 }
 assert.equal(assess(r,'care',()=>{throw Error('unchanged reference')}),null);
 assert.deepEqual(effectKeys(simulate({...win,care:'neglect',water:'pump'})).sort(),['fabric','water','work']);
 assert.equal(knownEffects(simulate(NIGHT)).size,0)
});

test('Custom joints have their own live reference and do not inherit an apparent win',()=>{
 const run=simulate({...win,initialFit:.24,seed:2004});
 assert.equal(knownEffects(run).size,0);
 const m=measureEffect(run,'work');
 assert.equal(m,measureEffect(run,'work'));
 assert.deepEqual(m!.removed,endpoint(simulate({...run.input,work:'accept'})));
 assert.equal(knownEffects(simulate(run.input)).size,0)
});

test('A paid measured gap is attributed only after two observed stops with work as the only edit',()=>{
 const d=new DropTest();d.configure({...NIGHT});
 assert.match(dropLead(d),/вниз/);d.go();assert.doesNotMatch(dropLead(d),/вниз/);
 d.advance(10);assert.match(dropLead(d),/поднимите/);assert.equal(d.carpenterCost,null);
 d.configure({...NIGHT,work:'hire'});assert.equal(d.carpenterCost,null);d.pull(1);
 assert.equal(d.carpenterCost,30);assert.match(stopReport(d)[1],/30.*1,52/);
 d.configure({...NIGHT,work:'delay'});assert.equal(d.carpenterCost,null);
 d.configure({...win});assert.equal(d.carpenterCost,null);
 d.configure({...NIGHT},true);d.pull(1);d.configure({...win});d.pull(1);assert.equal(d.carpenterCost,null);
 d.configure({...win},true);d.pull(1);assert.equal(d.carpenterCost,null)
});
