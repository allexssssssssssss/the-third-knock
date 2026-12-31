import test from 'node:test';
import assert from 'node:assert/strict';
import {OneChange,type Change} from '../../src/app/oneChange';
import {LAST_TICK,NIGHT,SITE,type Inputs} from '../../src/contracts';
import {simulate,getRunTelemetry} from '../../src/sim';
import {readOpening,distinguish,eligible,edgeAt} from '../../src/apertureStudy';

const cases:[number,number,Change,Partial<Inputs>][]=[
 [62,22,'fabric',{work:'hire',fabric:'treated'}],
 [62,30,'work',{work:'hire',fabric:'treated'}],
 [40,30,'work',{work:'hire'}],
 [58,18,'care',{work:'hire',care:'repair'}]
];
const near=(x:number,y:number)=>assert(Math.abs(x-y)<1e-8,`${x} vs ${y}`);
for(const [cost,delta,key,inputs] of cases)test(cost+' − '+delta+' '+key,()=>{
 const d=new OneChange(simulate({...NIGHT,...inputs}),key);
 const a=d.selected.control,b=d.trial;
 assert.equal(a.estimate.cost,cost-delta);assert.equal(b.estimate.cost,cost);
 assert(eligible(d));
 for(const run of [a,b]){
  const tel=getRunTelemetry(run)!;
  const forward=[];
  for(let t=0;t<=LAST_TICK;t++){
   const f=run.at(t),r=readOpening(run,t)!;
   forward.push(r);
   const area=SITE.portalHeight*tel.portalWidth;
   near(r.lower,f.gapM*tel.portalWidth);
   near(r.breach,tel.breach[t]);
   near(r.burned,(area-r.lower)*tel.breach[t]);
   near(r.total,Math.min(area,r.lower+r.burned));
   near(edgeAt(r.gap),100*f.closure);
   assert.equal(r.flow,tel.stageToHall[t]>0?((r.lower>0?1:0)+(r.burned>0?2:0)||4):0);
  }
  for(let t=LAST_TICK;t>=0;t--)assert.deepEqual(readOpening(run,t),forward[t]);
  assert.equal(readOpening({...run},0),null);
 }
 const left=readOpening(a,700)!,right=readOpening(b,700)!;
 if(key==='fabric'){
  assert.equal(left.gap,right.gap);assert(!distinguish(left.gap,right.gap));
  assert(left.burned>0&&right.burned===0);
 }else assert(distinguish(left.gap,right.gap));
 for(const view of ['house','wings','roofs'] as const){d.view=view;assert(!eligible(d))}
 d.view='detail';d.sheet=true;assert(!eligible(d));
});
test('other decisions and subthreshold differences',()=>{
 const d=new OneChange(simulate({...NIGHT,store:'depot',water:'pump',attic:'partition'}));
 for(const k of ['store','water','attic']){assert(d.choose(k));assert(!eligible(d))}
 assert(!distinguish(1,1.5));assert(distinguish(1,1.7));
});
