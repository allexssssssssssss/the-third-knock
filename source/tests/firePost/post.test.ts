import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Vector3,Raycaster} from 'three';
import {LAST_TICK,NIGHT,type Inputs} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {viewFor} from '../../src/app/experiment';
import {Game} from '../../src/app/session';
import {Walk} from '../../src/app/walk';
import {Inspection,finds} from '../../src/app/inspection';
import {markTrace,revisitTrace,questionFor} from '../../src/app/markedTrace';
import {positionTrace,traces} from '../../src/afterTrace';
import {traceMoment} from '../../src/traceMoment';
import {TraceReplay} from '../../src/app/traceReplay';
import {createProtection} from '../../src/protection';
import {postPoint,postStand,postNote,postLive,reserveMark} from '../../src/firePost';
import {localWaterAt} from '../../src/waterRecord';

const watch=simulate(NIGHT),water:Inputs={...NIGHT,water:'pump'},pump=simulate(water);
const rack=traces.find(f=>f.id==='post')!;

test('Two actual events in the pump trial and no fictitious empty tank without a pump',()=>{
 const empty=traceMoment('post-empty',pump,'en')!,start=traceMoment('post',pump,'en')!;
 assert.deepEqual([start.tick,start.start,start.end],[253,163,403]);
 assert.deepEqual([empty.tick,empty.start,empty.end],[927,777,1017]);
 assert.equal(traceMoment('post-empty',watch,'ru'),null);
 assert.deepEqual(traceMoment('post',watch,'en'),traceMoment('bench',watch,'en'));
 assert.doesNotMatch(postNote(watch,'en'),/\d/);
 assert.equal(postLive(watch,927,'ru'),'Вёдра · без насоса');
 assert.equal(postNote(pump,'ru'),'Вода шла 22,5 с. Бак опустел через 30,9 с от начала пожара.');
 assert.equal(postNote(pump,'en'),'Water flowed for 22.5 s. The tank ran dry 30.9 s into the fire.');
 assert.deepEqual([0,.0001,.0099999,.01,.3,.99,.995,1].map(reserveMark),
  ['0%','<1%','<1%','1%','30%','99%','>99%','100%']);
 assert.match(postLive(pump,252,'en'),/idle.*100%/);
 assert.match(postLive(pump,253,'en'),/Pumping.*>99%/);
 assert.match(postLive(pump,926,'ru'),/Вода идёт.*<1%/);
 assert.match(postLive(pump,927,'ru'),/Последний ход.*пуст/);
 assert.match(postLive(pump,928,'ru'),/Бак пуст.*встал/);
 for(const t of [1380,1381,1454,1800]){
  assert.equal(postLive(pump,t,'en'),postLive(pump,928,'en'));
  assert.ok(!localWaterAt(pump,t)!.pumping)
 }
});

test('Time of the last stroke follows the inspected design, independent of the window and language',()=>{
 const distinct=new Set<number>();
 for(const inputs of [water,{...water,work:'delay',fabric:'treated'},{...water,work:'hire',care:'neglect',fabric:'treated'}] as Inputs[]){
  const r=simulate(inputs),end=localWaterAt(r,LAST_TICK)!;
  assert.ok(end.startTick&&end.depletedTick&&end.activeTicks===end.depletedTick-end.startTick+1);
  distinct.add(end.depletedTick);
  for(const lang of ['en','ru'] as const){
   assert.equal(traceMoment('post-empty',r,lang)?.tick,end.depletedTick);
   assert.equal(traceMoment('post',r,lang)?.tick,end.startTick);
   const v=postNote(r,lang);assert.ok(v.length<87);
   assert.doesNotMatch(v,/NaN|undefined|Infinity/);
   assert.ok(v.includes((end.depletedTick/30).toFixed(1).replace('.',lang==='ru'?',':'.')))
  }
 }
 assert.equal(distinct.size,3)
});

for(const q of ['high','low'] as const)test('From the aisle, the first visible surface at the witness point is wood · '+q,()=>{
 const deck=createProtection(q),eye=new Vector3(postStand.x,1.77,postStand.z),probe=new Raycaster();
 try{
  for(const run of [watch,pump]){
   const installed=!!run.input.water;
   const wood=!installed?'water_watch_wood':q==='high'?'water_tank_wood':'water_base_wood';
   assert.deepEqual(postPoint(installed,0),positionTrace(rack,run,0));
   for(const t of [0,253,927,928,1280,1450,1800,0,1800]){
    const v=viewFor(run,t),state=localWaterAt(run,t)!,m=positionTrace(rack,run,t);
    deck.apply(v,run.input,{reserve:state.remaining,delivery:state.flowRate});
    deck.root.updateMatrixWorld(true);
    const target=new Vector3(m.x,m.y,m.z);
    probe.set(eye,target.clone().sub(eye).normalize());
    const hit=probe.intersectObject(deck.root,true).find(h=>{
     for(let o:typeof h.object|null=h.object;o;o=o.parent)if(!o.visible)return false;
     return true
    });
    assert.ok(hit);assert.equal(hit.object.name,wood);
    assert.ok(hit.point.distanceTo(target)<2e-6);
   }
  }
 }finally{deck.dispose()}
});

for(const stable of [true,false])test('Changing fire leaves the view and tick untouched, changing event selects a new window · stable '+stable,()=>{
 const cue=traceMoment('post',pump,'en')!,other=traceMoment('post-empty',pump,'en')!;
 const clip=new TraceReplay('post',pump,watch,false,'en',stable,cue);
 assert.equal(clip.tick,stable?cue.tick:cue.start);
 assert.equal(clip.jumpCue,other);assert.equal(clip.pumpDestination,'empty');
 clip.jump();assert.equal(clip.pumpDestination,'start');assert.equal(clip.cue,other);assert.equal(clip.playing,false);
 clip.pan(.45,.19);clip.scale(-11);clip.seek(926);
 const rest=new Walk('backstage',false,0).shot,frame=clip.shot(rest);
 clip.compare(true);
 assert.equal(clip.run,watch);assert.equal(clip.tick,926);assert.deepEqual(clip.shot(rest),frame);
 assert.equal(clip.jumpCue,traceMoment('post',watch,'en'));assert.equal(clip.pumpDestination,null);
 clip.compare(false);assert.equal(clip.tick,926);assert.deepEqual(clip.shot(rest),frame);
 assert.equal(clip.jumpCue,cue);clip.centre(true);assert.equal(clip.tick,other.start);
 let saw=false;for(let i=0;i<100;i++){clip.advance(.156);if(clip.tick===other.tick)saw=true}
 assert.ok(saw);assert.equal(clip.tick,other.end);assert.equal(clip.playing,false);
 clip.jump();assert.equal(clip.tick,253);assert.equal(clip.cue,cue);
 clip.compare(true);clip.jump();assert.equal(clip.tick,traceMoment('post',watch,'en')!.tick);
 clip.compare(false);clip.jump();assert.equal(clip.tick,253);assert.equal(clip.jumpCue,other);
});

test('Manual seeks update the offered destination and eight-second window on both sides',()=>{
 const first=traceMoment('post',pump,'ru')!,last=traceMoment('post-empty',pump,'ru')!;
 const clip=new TraceReplay('post',pump,watch,false,'ru',false,first);
 for(const t of [last.tick,1800,first.tick,last.start,600]){
  clip.seek(t);
  assert.equal(clip.pumpDestination,t<last.start?'empty':'start');
  assert.equal(clip.cue,t<last.start?first:last);
  assert.notEqual(clip.jumpCue?.tick,t);
 }
 clip.compare(true);clip.seek(last.tick);clip.compare(false);
 assert.equal(clip.tick,last.tick);assert.equal(clip.jumpCue,first);
 clip.seek(last.start-1);clip.toggle();clip.advance(.08);
 assert.equal(clip.cue,last);assert.equal(clip.pumpDestination,'start');
});

function finished(inputs:Inputs){
 const g=new Game({premiere:true,quick:true,replay:false},{lang:'ru',quality:'low',audio:false,stable:false},()=>{});
 g.unlocked=true;g.pair.input={...inputs};g.pair.guess='smoke-first';
 assert.ok(g.run());g.pair.seek(LAST_TICK);g.end();g.step(6);
 const t=new Inspection(g,'finish'),w=new Walk('house',false,0,t);
 g.walk=w;g.overlay='walk';return {g,w,t}
}
test('A walk reaches the same spot after adding a pump to the estimate and preserves it when comparing',()=>{
 const a=finished(NIGHT);assert.ok(a.w.visit('backstage/curtain'));
 const f=finds.find(u=>u.id==='post')!;
 a.t.cycle(a.w);assert.equal(a.t.target,f);
 a.t.examine(a.w,undefined);assert.ok(a.w.walking);
 for(let i=0;i<1200&&a.w.walking;i++)a.w.advance(1/60);
 assert.ok(a.t.close(a.w,f));assert.equal(a.t.found.size,0);
 assert.ok(a.t.examine(a.w,undefined,true));const mark=markTrace(a.g);
 assert.ok(mark);assert.equal(mark.link.station,'water');
 const b=finished(water);assert.ok(revisitTrace(b.w,mark));
 assert.ok(!b.t.shifted&&b.t.close(b.w,f));assert.equal(b.t.found.size,0);
 assert.ok(b.t.examine(b.w,undefined,true));
 const look=b.w.shot.look,eye=b.w.shot.pos;
 for(const layer of ['before','after','base','before','after']){
  b.t.switch(b.w,layer,true);
  assert.equal(b.t.reading,f);assert.equal(b.t.close(b.w,f),true);
  assert.deepEqual(b.w.shot.look,look);assert.deepEqual(b.w.shot.pos,eye);
  if(layer==='before')assert.deepEqual(b.t.point(f),b.t.run.input.water?postPoint(true,0):f)
 }
 assert.equal(questionFor('post',finished({...NIGHT,work:'hire',fabric:'treated'}).g)?.station,'service');
 assert.equal(b.g.pair.tick,LAST_TICK);
});
