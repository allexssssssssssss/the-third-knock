import test from 'node:test';
import assert from 'node:assert/strict';
import {NIGHT,BASELINE,viewpoints,locationOf,validView,type Inputs} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {registerRunTelemetry,getRunTelemetry,type RunTelemetry} from '../../src/sim/telemetry';
import {readPlan} from '../../src/ui/planReading';
import {places} from '../../src/ui/places';
import {Experiment} from '../../src/app/experiment';
import type {Game} from '../../src/app/session';

test('An absent model, an old receipt and the chronicle never acquire a second sensor',()=>{
 const a=simulate(NIGHT),b=simulate({...NIGHT,store:'depot'}),old=simulate(BASELINE);
 for(const t of [0,900,1179,1561,1800]){
  assert.equal(readPlan(a,b,t,true),null);
  assert.equal(readPlan({...a},a,t,false),null);
  assert.equal(readPlan(b,{...a},t,false),null);
  assert.equal(readPlan(old,a,t,false),null);
  assert.equal(readPlan(old,old,t,false),null);
  assert.deepEqual(readPlan(a,a,t,false),{tick:t,lead:null,notes:{}})
 }
});

test('The layout can differ before ignition. A spec is not called a fire reading',()=>{
 const a=simulate(NIGHT);
 const cases:[Partial<Inputs>,string,string,string,string][]=[
  [{attic:'partition'},'attic','partition','Shared loft','Masonry wall'],
  [{work:'hire'},'guide','fit','67%','100%'],
  [{fabric:'treated'},'guide','treatment','Untreated','Treated'],
  [{care:'neglect'},'guide','service','Inspection','None'],
  [{water:'pump'},'water','water_reserve','No pump','100%'],
  [{store:'depot'},'store','fuel_remaining','100%','59%']
 ];
 for(const [delta,key,kind,x,y] of cases){
  const b=simulate({...NIGHT,...delta}),n=readPlan(a,b,0,false)!.lead!;
  assert.deepEqual([n.key,n.reason,n.a,n.b],[key,kind,x,y]);
  assert.deepEqual(readPlan(b,a,0,false)!.lead,{...n,a:y,b:x})
 }
});

test('The leading view follows current evidence and respects the two distinct roofs',()=>{
 const a=simulate(NIGHT),b=simulate({...NIGHT,store:'depot'}),water=simulate({...NIGHT,water:'pump'});
 for(const [t,where,why] of [[1600,'foyer','room_damage'],[0,'store','fuel_remaining'],
   [1561,'court6','hall_roof_damage'],[1179,'foyer','room_flame'],[900,'backstage','stage_fire'],
   [1482,'house','hall_damage'],[0,'store','fuel_remaining']] as const){
  const n=readPlan(a,b,t,false)!.lead!;
  assert.equal(n.where,where);assert.equal(n.reason,why);
  assert.notEqual(n.a,n.b);
 }
 assert.equal(readPlan(a,water,900,false)!.lead!.where,'court5');
 const before=readPlan(a,b,1149,false)!;
 assert.notEqual(before.notes.foyer?.reason,'room_flame');
 assert.equal(readPlan(a,b,1179,false)!.notes.foyer!.a,'Flames');
 assert.equal(readPlan(a,b,1545,false)!.notes.foyer!.a,'Died out');
 assert.deepEqual(readPlan(a,b,1149,false),before)
});

test('Every lens has both entries and a valid target. Reading the survey preserves the paused trial',()=>{
 const p=new Experiment();p.input={...NIGHT,work:'hire'};assert.ok(p.run('mark-first'));
 p.angle='court5';p.split=.32;p.rate=.5;
 for(const t of [1600,0,590,714,900,1179,1482,1561,0]){
  p.seek(t);const state:readonly unknown[]=[p.angle,p.split,p.rate,p.tick,p.guess,p.history,p.playing];
  const html=places({pair:p} as Game);
  assert.equal(html.match(/class="atlas-row"/g)?.length,15);
  assert.equal(html.match(/class="atlas-pin/g)?.length,15);
  assert.equal(html.match(/class="atlas-jump"/g)?.length,1);
  assert.doesNotMatch(html,/undefined|NaN|Infinity/);
  const x=readPlan(p.base,p.choice,t,false)!,y=readPlan(p.choice,p.base,t,false)!;
  for(const key of viewpoints){
   const f=x.notes[key];if(!f)continue;
   assert.equal(locationOf(f.where),key);assert.ok(validView(f.where,true));
   assert.notEqual(f.a,f.b);
   assert.deepEqual(y.notes[key],{...f,a:f.b,b:f.a})
  }
  assert.deepEqual([p.angle,p.split,p.rate,p.tick,p.guess,p.history,p.playing],state)
 }
 p.history=true;
 assert.doesNotMatch(places({pair:p} as Game),/atlas-jump|atlas-note|is-lead/)
})

test('The survey rejects an incomplete sidecar before any history scan',()=>{
 const a=simulate(NIGHT),tel=getRunTelemetry(a)!;
 const broken=(source:RunTelemetry)=>{
  const b={...a};
  registerRunTelemetry(b,source);
  assert.equal(readPlan(a,b,900,false),null);
  assert.equal(readPlan(b,a,1800,false),null)
 };
 for(const name of ['box','breach','fire','stageFabric','massStage','massHall','massRoof']){
  broken({...tel,[name]:new Float64Array(1800)});
  broken({...tel,[name]:undefined})
 }
 for(const name of ['delivery','fuel','reserve','response']){
  broken({...tel,service:{...tel.service!,[name]:undefined}});
  broken({...tel,service:{...tel.service!,[name]:new Float64Array(900)}})
 }
 assert.equal(readPlan(a,a,900,false)!.lead,null)
})
