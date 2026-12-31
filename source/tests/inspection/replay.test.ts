import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LAST_TICK,NIGHT} from '../../src/contracts';
import {Game} from '../../src/app/session';
import {Walk} from '../../src/app/walk';
import {Inspection,availableInspection,finds} from '../../src/app/inspection';
import {TraceReplay} from '../../src/app/traceReplay';
import {beamEye} from '../../src/app/beamWatch';

function open(cost:10|62){
 const g=new Game({quick:true,premiere:true,replay:false},{lang:'en',quality:'low',audio:false,stable:false},()=>assert.fail('unexpected story cue'));
 g.pair.input=cost===10?{...NIGHT}:{...NIGHT,work:'hire',fabric:'treated'};
 assert.ok(g.pair.run('smoke-first'));
 g.pair.seek(LAST_TICK);g.mode='pair';g.overlay='finish';
 assert.equal(g.pair.choice.estimate.cost,cost);
 assert.equal(availableInspection(g),'finish');
 const trip=new Inspection(g,'finish'),w=new Walk('house',false,0,trip);
 g.walk=w;g.overlay='walk';
 return {g,w,trip}
}
const pos=(p:{x:number;z:number})=>[p.x,p.z];
const clue=(id:string)=>finds.find(f=>f.id===id)!;
function visit(cost:10|62,id:string,stable=false){
 const ctx=open(cost),{g,w,trip}=ctx,f=clue(id);
 w.visit(f.room);
 if(!trip.close(w,f)){
  trip.approach(w,f,true);for(let n=0;n<600&&w.walking;n++)g.step(1/30)
 }
 assert.ok(trip.close(w,f),id);assert.ok(trip.examine(w,id,true));
 const rest=w.shot;
 trip.rewind(w,'en',stable);
 return {...ctx,rest}
}
const clip=(trip:Inspection):TraceReplay=>{assert.ok(trip.replay);return trip.replay};
for(const cost of [10,62] as const)test('All observations use a private clock and a reversible camera at '+cost+' coins',()=>{
 for(const f of finds){
  const {w,g,trip,rest}=visit(cost,f.id),score=g.pair.result,room=w.room,door=w.door.value;
  if(f.room==='library'){assert.equal(trip.replay,null);continue}
  const a=clip(trip),cue=a.cue;
  assert.equal(a.tick,cue.start);assert.ok(a.playing);assert.equal(cue.end-cue.start,240);
  const seen=new Set<number>();
  for(let i=0;i<130;i++){
   g.step(.081);seen.add(a.tick);
   assert.ok(a.tick<=cue.end);
   const shot=a.shot(w.shot);
   assert.deepEqual(shot.pos,f.id==='beam'?beamEye:rest.pos);
   assert.deepEqual(w.shot,rest);
   assert.ok(shot.look.every(Number.isFinite));
   assert.equal(g.pair.tick,LAST_TICK);assert.equal(g.pair.result,score)
  }
  assert.ok(seen.has(cue.tick));assert.equal(a.playing,false);assert.equal(a.tick,cue.end);
  a.seek(cue.tick);const at=a.shot(w.shot);
  a.seek(0);a.seek(cue.tick);assert.deepEqual(a.shot(w.shot),at);
  const atTick=a.tick;
  trip.switch(w,'base');
  assert.equal(a.run,g.pair.base);assert.equal(a.tick,atTick);
  assert.deepEqual(a.shot(w.shot),at);
  trip.switch(w,'after');assert.equal(a.run,g.pair.choice);
  assert.deepEqual(a.shot(w.shot),at);
  w.look(.21,.17);w.zoom(-6);
  assert.notDeepEqual(a.shot(w.shot),at);
  assert.deepEqual(w.shot,rest);
  trip.returnToTrace();
  assert.equal(trip.replay,null);assert.deepEqual(w.shot,rest);assert.equal(w.room,room);
  assert.equal(w.door.value,door);assert.equal(trip.found.size,1);assert.equal(trip.reading?.id,f.id);
  trip.switch(w,'before',true);trip.rewind(w,'en');
  assert.equal(trip.replay,null)
 }
});
test('Stable camera starts on the cue. Restart, seek and exit never change the trial',()=>{
 const {w,g,trip}=visit(62,'lamp',true),xy=pos(w);
 const replay=clip(trip);
 assert.equal(replay.playing,false);assert.equal(replay.tick,replay.cue.tick);
 const shot=replay.shot(w.shot);
 replay.seek(-999);assert.equal(replay.tick,0);
 replay.seek(Infinity);assert.equal(replay.tick,0);
 replay.seek(99999);assert.equal(replay.tick,LAST_TICK);
 replay.toggle();assert.ok(replay.playing);assert.equal(replay.tick,replay.cue.start);
 assert.deepEqual(shot,replay.shot(w.shot));
 trip.switch(w,'base');assert.equal(replay.playing,false);
 const impact=replay.localCue!;
 replay.centre(false);assert.equal(replay.tick,impact.tick);
 replay.centre(true);assert.equal(replay.tick,impact.start);
 assert.deepEqual(pos(w),xy);
 w.key('KeyD',true);g.step(.12);w.key('KeyD',false);assert.equal(trip.replay,null);
 assert.notDeepEqual(pos(w),xy);assert.equal(g.pair.tick,LAST_TICK);
 w.home();trip.examine(w,'lamp',true);trip.rewind(w,'en');assert.ok(clip(trip).cue.title.match(/[A-Za-z]/));
 w.visit('library');assert.equal(trip.replay,null);assert.equal(trip.reading,null)
});

test('R returns to the last inspected design after a detour to the unburnt theatre',()=>{
 const {w,g,trip}=open(62);
 trip.switch(w,'base',true);trip.examine(w,'lamp',true);
 const original=w.shot,here=pos(w);
 trip.switch(w,'before',true);
 assert.equal(trip.resultLayer,'base');assert.equal(trip.run,g.pair.base);
 assert.equal(trip.moment('en'),null);
 trip.switch(w,trip.resultLayer,true);
 assert.equal(trip.layer,'base');assert.deepEqual(w.shot,original);assert.deepEqual(pos(w),here);
 trip.switch(w,'after',true);trip.switch(w,'before',true);
 assert.equal(trip.resultLayer,'after');assert.equal(trip.run,g.pair.choice)
});

test('The falling panel is still visible above the time bar at its contact with the floor',()=>{
 const {w,trip}=visit(10,'foyer-slab');
 const a=clip(trip);a.centre(false);
 const shot=a.shot(w.shot),p=trip.point(clue('foyer-slab'));
 const pitch=Math.asin(shot.look[1]-shot.pos[1]);
 const angle=Math.atan2(p.y-shot.pos[1],Math.hypot(p.x-shot.pos[0],p.z-shot.pos[2]));
 assert.ok(Math.abs(angle-pitch)<.17);
 a.seek(a.cue.end);a.seek(a.cue.tick);
 assert.deepEqual(a.shot(w.shot),shot)
});
