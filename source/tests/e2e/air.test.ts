import test from 'node:test';
import assert from 'node:assert/strict';
import {BASELINE,LAST_TICK,SITE} from '../../src/contracts';
import {simulate,openStageFire} from '../../src/sim';
import {aperture,spatialSmoke,SmokeField,grid,VOXELS,decodedDensity,encodedDensity} from '../../src/sim/field';
import {historyView} from '../../src/director/score';
import {openFlow,flowAt} from '../../src/director/transport';
import {incandescent,reading} from '../../src/director/thermal';
import {viewFor} from '../../src/app/experiment';

const good=simulate({...BASELINE,work:'delay',care:'repair',fabric:'treated'});
const gap=simulate(BASELINE);
const hole=simulate({...BASELINE,work:'delay',care:'repair'});
const past=openStageFire();
test('spatial smoke accounts for all three tracer inventories at every tick before 8-bit compression',()=>{
 for(const r of [gap,good,hole,past]){
  const s=new SmokeField(r);
  assert.equal(s.bytes,VOXELS*(LAST_TICK+1));
  assert.ok(s.bytes<4.1e6);
  for(let i=0;i<=LAST_TICK;i++){
   s.frame(i);
   const a=s.audit();
   assert.equal(a.tick,i);assert.ok(a.min>=0);
   assert.ok(a.residual<2e-12,'invalid gas mass at '+i+' '+a.residual);
  }
 }
});
test('arbitrary seek and observation order preserve the entire packed field',()=>{
 const fast=spatialSmoke(gap),slow=new SmokeField(gap);
 assert.equal(fast,spatialSmoke(gap));assert.notEqual(fast,spatialSmoke(good));
 const ticks=[0,27,375,710,903,1240,1501,LAST_TICK];
 const ref=ticks.map(t=>slow.frame(t).slice());
 for(const k of [7,2,6,1,3,4,5,0,2,6])assert.deepEqual(fast.frame(ticks[k]),ref[k]);
 assert.equal(fast.ticks,LAST_TICK);
 assert.deepEqual(fast.frame(-1),ref[0]);assert.deepEqual(fast.frame(1e5),ref.at(-1));
});
test('plume starts on stage, rises and follows the obstruction',()=>{
 const s=new SmokeField(past),split=grid.x*grid.y*grid.stage;
 assert.ok(s.frame(0).every(x=>x===0));
 const first=s.frame(1);
 assert.ok(first.slice(0,split).some(x=>x>0));
 // The parent tracer already exchanges a small mass in the first step.
 assert.ok(Math.max(...first.slice(split))<Math.max(...first.slice(0,split))*.02);
 assert.equal(s.audit().mass[2],0);
 const centre=s.audit().centreY[0];
 s.frame(180);assert.ok(s.audit().centreY[0]>centre+1.2);
 const visible=(r:typeof past)=>new SmokeField(r).frame(1260).subarray(split).reduce((a,b)=>a+decodedDensity(b),0);
 assert.ok(visible(hole)>visible(good));assert.ok(visible(gap)>visible(hole));
});
test('closed edge carries no jet, breached cloth leaks at the hole, perimeter remains explicit',()=>{
 const sealed=aperture(0,SITE.portalWidth,0),torn=aperture(0,SITE.portalWidth,.26);
 assert.equal(sealed.seam,1);assert.equal(sealed.edge,0);assert.equal(sealed.breach,0);
 assert.equal(torn.edge,0);assert.ok(torn.breach>.98);assert.ok(torn.seam>0);
 assert.equal(torn.holeY,SITE.portalHeight*.42);
 for(const w of [11.8,12.6,13])for(const h of [0,.01,1,5.5,13.8])for(const b of [0,.02,.2]){
  const x=aperture(h,w,b);assert.ok(Math.abs(x.edge+x.breach+x.seam-1)<1e-12)
 }
 let last=0;
 for(let i=0;i<500;i++){
  const n=encodedDensity(i*.01);assert.ok(n>=last&&n<=255);last=n;
  assert.ok(Math.abs(decodedDensity(n)-i*.01)<.1)
 }
});
test('historical visual driver has no screen and cannot contaminate the estimate or plate',()=>{
 for(let t=0;t<=LAST_TICK;t++){
  assert.equal(past.at(t).closure,0);assert.equal(past.at(t).gapM,SITE.portalHeight);
 }
 assert.equal(openFlow(historyView(52)),undefined);assert.equal(openFlow(historyView(147)),undefined);
 const a=openFlow(historyView(1.4))!,b=openFlow(historyView(3.8))!;
 assert.equal(a.frame.tick,b.frame.tick);assert.equal(a.run,b.run);
 assert.equal(openFlow(historyView(123.25))!.frame.tick,1396);
 const v=viewFor(good,1234);
 assert.equal(flowAt(v),undefined);
 assert.equal(flowAt(v,good,good.at(1234),true),undefined);
 assert.equal(flowAt(v,good,good.at(1234))!.run,good);
});
test('a shut edge cuts direct illumination while hot stage material cools, opening a breach relights it',()=>{
 const at=(run:typeof past,t:number)=>reading(flowAt(viewFor(run,t),run,run.at(t))!);
 const a=at(good,424),b=at(good,1100),h=at(hole,890),w=at(gap,890);
 assert.equal(a.direct,0);assert.equal(a.escape,0);
 assert.ok(a.stage>0&&b.stage<a.stage);assert.equal(a.edge,0);
 assert.ok(h.direct>0&&h.edge>0);assert.ok(w.burn>h.burn);assert.ok(w.runout>h.runout);
 assert.equal(at(past,0).runout,0);assert.equal(at(past,0).burn,0);
 const c=incandescent(0),white=incandescent(1);
 assert.equal(c[0],1);assert.ok(c[1]>c[2]&&c[1]<white[1]&&c[2]<white[2]);
});
