import test from 'node:test';
import assert from 'node:assert/strict';
import {ShaderMaterial} from 'three';
import {simulate,getRunTelemetry} from '../../src/sim';
import {BASELINE,NIGHT,LAST_TICK,FPS} from '../../src/contracts';
import {Experiment,viewFor} from '../../src/app/experiment';
import {stackAt,stackLevels} from '../../src/stackflow';
import {StairAir,stairLevel} from '../../src/director/stairAir';
import {streetCut,streetAt,cityWater,fadeAtDawn} from '../../src/director/streetTime';
import {atStreetPump,pumpStudy,nightCues} from '../../src/director/nightClock';
import {CUES,GATES,joineryAt,joineryCue,scoreTime,screenTime} from '../../src/director/score';

const close=(a:number,b:number,epsilon=1e-8)=>assert.ok(Math.abs(a-b)<epsilon,a+' against '+b);
test('workshop uses eight screen seconds, three strokes, and returns the rail before the knock',()=>{
 const {begin,end}=joineryCue;
 assert.equal(joineryAt(begin-.001),null);assert.equal(joineryAt(end),null);
 assert.equal(joineryAt(begin),0);close(screenTime(end)-screenTime(begin),8);
 const strokes=CUES.filter(([t,k])=>k==='plane'&&t>=begin&&t<end);
 assert.equal(strokes.length,3);
 const contact=[[.28,1.19],[2.07,2.89],[3.75,4.94]];
 strokes.forEach(([t],n)=>{
  const local=joineryAt(t)!;
  assert.ok(local>=contact[n][0]&&local<contact[n][1]);
 });
 for(const gate of GATES)assert.equal(joineryAt(gate.at),null);
 for(let i=239;i>=0;i--){
  const local=i/30,t=scoreTime(screenTime(begin)+local);
  close(joineryAt(t)!,local);
  assert.equal(streetCut(t,false),null)
 }
});
test('street insert is untimed, between two observations, and does not move the chronology',()=>{
 const {start,end}=pumpStudy;
 close(screenTime(end)-screenTime(start),4.8);
 for(const n of nightCues)assert.ok(!atStreetPump(n.shot));
 for(const t of [start,start+.03,(start+end)/2,end-.01]){
  close(scoreTime(screenTime(t)),t);assert.equal(streetCut(t,false)?.index,12);
  assert.equal(streetCut(t,true)?.track,0)
 }
 assert.ok(!atStreetPump(start-.00001)&&!atStreetPump(end));
 assert.notEqual(streetCut(end,false)?.index,12)
});
test('the exterior pump is paid by neither branch and seeks a recorded hose pressure, after the ladder',()=>{
 const p=new Experiment();p.input={...NIGHT,water:'pump'};assert.ok(p.run('smoke-first'));
 const original=p.tick,cost=p.estimate.cost,cue=p.cityCue()!;
 assert.ok(cue>0&&cue<LAST_TICK);
 let previous:Float64Array|undefined;
 for(const run of [p.base,p.choice]){
  const response=getRunTelemetry(run)!.service!.response;
  if(previous)assert.deepEqual(response,previous);
  previous=response;
  assert.ok(response[cue-1]<.5&&response[cue]>=.5);
  for(const t of [0,cue-140,cue-43,cue-1,cue,cue+45,LAST_TICK]){
   const night=streetAt({view:viewFor(run,t),run,frame:run.at(t)});
   assert.equal(night.attack,response[t]);
   close(night.time,t/FPS);close(night.water,cityWater(response[t],fadeAtDawn(t)));
   if(night.attack<=.32||t===LAST_TICK)assert.equal(night.water,0);
   if(t===cue)assert.ok(night.water>=.5)
  }
 }
 assert.equal(p.tick,original);assert.equal(p.estimate.cost,cost);
 p.choice=simulate(BASELINE);assert.equal(p.cityCue(),null)
});
test('stair shader uses actual standing height and a separate reading per run, including settled soot',()=>{
 const shared=new ShaderMaterial(),air=new StairAir(shared,x=>x);
 const a=simulate(NIGHT),b=simulate({...NIGHT,work:'delay',care:'repair',fabric:'treated'});
 const buffer=air.field;
 try{
  air.apply(a,1389);const before=air.field.slice();
  air.apply(b,1389);assert.ok(stairLevel(air.field,4.81,0)<stairLevel(before,4.81,0));
  for(const run of [a,b,a])for(const t of [1800,400,288,0,1450,1389]){
   air.apply(run,t);assert.equal(air.field,buffer);
   for(const y of [...stackLevels,0,1.52,4.81,8.01,10.04,11.92]){
    const {smoke,heat,soot,upward}=stackAt(run,t,y);
    const numbers=[smoke,heat,soot,upward];
    for(const k of [0,1,2,3] as const)close(stairLevel(buffer,y,k),numbers[k],1e-6)
   }
   if(t===LAST_TICK)assert.ok(stairLevel(buffer,8,2)>0)
  }
  assert.deepEqual(buffer,before);
  air.apply(undefined,1389);assert.ok(buffer.every(v=>v===0))
 }finally{air.dispose();shared.dispose()}
});
