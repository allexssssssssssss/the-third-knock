import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,Scene} from 'three';
import {BLOWS} from '../../src/director/score';
import {StrikeStage} from '../../src/director/strikeStage';
import {strikeTransfers,validStrikeData,type StrikeData} from '../../src/director/strikeData';
import {STRIKE_DURATION} from '../../src/strike';
import {buildAllTracks} from '../../src/strike/physics';

test('Strikes are shot-specific, share the baton clock and cannot leak into a comparison',()=>{
 const scene=new Scene(),calls:number[][]=[];
 let bound=0,disposed=0;
 const stage=new StrikeStage(scene,()=>{
  const root=new Group();bound++;
  return {root,apply(i,t){calls.push([i,t]);root.visible=true},dispose(){disposed++}}
 });
 for(const s of [undefined,0,22,22.529,27,64,151,154,NaN])stage.apply('low',s);
 assert.equal(bound,0);
 for(const i of [1,2,0,2,1]){
  const t=BLOWS[i];
  for(const a of [0,.063,STRIKE_DURATION,.063]){
   stage.apply('low',t+a);
   assert.equal(scene.children.length,1);assert.equal(scene.children[0].visible,true);
   const [hit,age]=calls.at(-1)!;assert.equal(hit,i);assert.ok(Math.abs(a-age)<1e-10);
   stage.apply('low');assert.equal(scene.children[0].visible,false)
  }
  stage.apply('low',t);stage.apply('low',t+STRIKE_DURATION+.001);
  assert.equal(scene.children[0].visible,false)
 }
 assert.equal(bound,1);assert.equal(calls.length,25);
 stage.reset();stage.reset();
 assert.equal(disposed,1);assert.equal(scene.children.length,0);
 stage.apply('high',BLOWS[1]);assert.equal(bound,2);
 stage.reset();assert.equal(disposed,2);assert.equal(scene.children.length,0)
});

for(const q of ['low','high'] as const)test('Transferred strike tapes bind once on a seek before the idle draw · '+q,()=>{
 const scene=new Scene(),response:StrikeData={quality:q,tracks:buildAllTracks(q)};
 const buffers=strikeTransfers(response);
 assert.equal(buffers.length,q==='low'?28:32);
 const data=structuredClone(response,{transfer:buffers});
 assert.ok(buffers.every(b=>b.byteLength===0));
 assert.ok(!validStrikeData(q,response));
 assert.ok(validStrikeData(q,data));
 for(const invalid of [null,{},[],{...data,quality:'draft'},{...data,tracks:[...data.tracks].reverse()},
  {...data,tracks:[data.tracks[0],null,data.tracks[2]]},
  {...data,tracks:[{...data.tracks[0],groups:[{count:5},{}]},data.tracks[1],data.tracks[2]]}
 ])assert.equal(validStrikeData(q,invalid),false);
 const first=data.tracks[1].motes!;
 const cut={...data.tracks[1],motes:{...first,data:first.data.subarray(1)}};
 assert.equal(validStrikeData(q,{...data,tracks:[data.tracks[0],cut,data.tracks[2]]}),false);
 let stop=0,got=0;
 const fake={onmessage:null as Worker['onmessage'],terminate(){stop++},postMessage(m:unknown){assert.equal(m,q)}} as unknown as Worker;
 const stage=new StrikeStage(scene,(quality,tracks)=>{
  assert.equal(quality,q);assert.equal(tracks,data.tracks);got++;
  return {root:new Group(),apply(){},dispose(){}}
 });
 stage.worker=()=>fake;
 stage.plan(q,()=>assert.fail('stale idle compilation'));
 fake.onmessage!({data} as MessageEvent);
 assert.equal(stop,1);assert.equal(got,0);
 stage.apply(q,BLOWS[0]);stage.apply(q,BLOWS[1]);
 assert.equal(got,1);assert.equal(scene.children.length,1);
 stage.reset();assert.equal(scene.children.length,0)
})
