import assert from 'node:assert/strict';
import test from 'node:test';
import {NIGHT,LAST_TICK} from '../../src/contracts';
import {Walk,walkable,walkRooms,entrances} from '../../src/app/walk';
import {campusRoute} from '../../src/app/buildingRoute';
import {nearDoor,routes,destination} from '../../src/app/ways';
import {canStroll} from '../../src/frontWalk';
import {Game} from '../../src/app/session';
import {Inspection} from '../../src/app/inspection';

const game=new Game({quick:true,premiere:true,replay:false},{lang:'en',quality:'low',audio:false,stable:false},()=>{});
game.pair.input={...NIGHT,work:'hire',fabric:'treated'};
game.pair.run('smoke-first');game.pair.seek(LAST_TICK);
const setup=(layer='base')=>{
 const t=new Inspection(game,'finish'),w=new Walk('house',false,LAST_TICK,t);
 t.switch(w,layer);return {t,w}
};
function advance(w:Walk,seconds:number,hz=60){
 for(let i=0;i<Math.round(hz*seconds);i++)w.advance(1/hz)
}
function hold(w:Walk,key:string,secs:number,hz=60){
 w.key(key,true);advance(w,secs,hz);w.key(key,false);advance(w,.33,hz)
}
const stop=(w:Walk)=>[w.room,w.entry,w.x,w.z,w.crossing?.z];
test('historical side of the house and library wing have distinct entrances',()=>{
 const all=walkRooms.flatMap(k=>routes[k]);
 assert.equal(all.length,29);
 for(const room of walkRooms){
  assert.ok(routes[room].length);
  for(const g of routes[room]){
   const to=destination(g);
   assert.ok(entrances(to).some(e=>to+'/'+e.id===g.to));
   assert.ok(routes[to].some(e=>destination(e)===room),room+' to '+g.to);
   assert.ok(walkable(room,g.x,g.z))
  }
 }
 assert.deepEqual(routes.library.map(destination),['dance'])
});

for(const phase of ['before','base','after'])for(const hz of [24,120])test('held W, backpedal and re-enter at all physical bearings '+phase+' '+hz+'Hz',()=>{
 const {t,w}=setup(phase);
 for(const k of walkRooms)for(const g of routes[k]){
  if(g.bearing===undefined||!g.hall)continue;
  w.visit(k+'/'+entrances(k)[0].id);w.relocate(g.x,g.z);w.yaw=g.bearing;
  assert.equal(t.link(w),g);
  const p=stop(w);
  advance(w,2,hz);assert.deepEqual(stop(w),p);
  w.key('KeyW',true);
  let n=0;
  while(!w.crossing&&n++<4*hz)w.advance(1/hz);
  w.key('KeyW',false);
  const cut=()=>w.crossing;
  assert.equal(cut()?.gate,g,k+'/'+g.to);
  assert.equal(cut()?.guided,false);
  assert.equal(nearDoor(w),undefined);
  const {x,z}=w;
  hold(w,'KeyS',.51,hz);
  assert.equal(cut(),undefined);assert.deepEqual([w.room,w.x,w.z],[k,x,z]);
  hold(w,'KeyW',6,hz);
  assert.equal(w.room,destination(g));assert.equal(cut(),undefined)
 }
});


for(const phase of ['before','base','after'])for(const hz of [24,120])test('direct public doors open from a forward push '+phase+' '+hz+'Hz',()=>{
 const {w,t}=setup(phase);
 let tested=0;
 for(const room of walkRooms)for(const g of routes[room]){
  if(g.bearing===undefined||g.hall)continue;
  w.visit(room);w.relocate(g.x,g.z);w.yaw=g.bearing;
  assert.equal(t.link(w),g);
  advance(w,.75,hz);assert.equal(w.room,room);
  w.key('KeyW',true);advance(w,.145,hz);assert.equal(w.room,room);
  advance(w,.98,hz);w.key('KeyW',false);
  assert.equal(w.room,destination(g));assert.equal(w.crossing,undefined);
  assert(walkable(w.room,w.x,w.z)&&t.permits(w.room,w.x,w.z));
  tested++
 }
 assert.equal(tested,5)
});

test('the falling canopy cannot bury a replay observer or move the original walking position',()=>{
 const w=new Walk('street',true,0);
 w.relocate(0,4.06);w.yaw=.512;w.pitch=-.24;
 const start=w.shot;
 w.observe();
 assert.ok(w.watch&&canStroll(w.x,w.z));assert.notDeepEqual(w.shot.pos,start.pos);
 const point=w.shot;
 for(const tick of [0,1599,1602,1611,LAST_TICK,0]){
  w.seek(tick);assert.deepEqual(w.shot,point);w.switchSide();assert.deepEqual(w.shot,point)
 }
 w.observe();assert.deepEqual(w.shot,start);
 w.observe();w.visit('forecourt/porch');w.observe();
 assert.deepEqual([w.x,w.z],[0,-.35]);
 w.visit('forecourt/pavement');const safe=w.shot;w.observe();assert.deepEqual(w.shot,safe)
});

test('a sustained push into the front row offers a way out without taking control',()=>{
 for(const hz of [24,120]){
  const {w}=setup();
  hold(w,'KeyW',.34,hz);assert.ok(!w.needsExit);
  hold(w,'KeyW',1.5,hz);
  assert.ok(w.needsExit&&!w.guided&&!w.walking);assert.equal(w.room,'house');
  w.look(.06,0);assert.ok(!w.needsExit);
  hold(w,'KeyW',1.35,hz);assert.ok(w.needsExit);
  advance(w,3,hz);assert.ok(!w.needsExit)
 }
});

test('a blocked route and a stale route never jump across a wreck or a time change',()=>{
 const {w,t}=setup('before');
 const old=campusRoute(w,'vestibule')!;
 assert.ok(old.steps.some(g=>g.x<0||g.x>0));
 assert.ok(w.takeRoute(old));
 advance(w,.35);
 t.switch(w,'base');assert.ok(!w.walking&&!w.headingFor);const state=stop(w);
 advance(w,25);assert.deepEqual(stop(w),state);
 assert.ok(!w.headTo(routes.house[0]));
 assert.ok(!w.takeRoute({steps:[routes.dance[0]],room:'library',index:0}));
 assert.ok(!w.takeRoute({steps:[{...routes.house[5]}],room:'vestibule',index:0}));
 assert.ok(!w.takeRoute({...old,index:588}));
 assert.deepEqual(stop(w),state);
 assert.ok(!t.found.size)
});

test('turn, actual step, stopping on the landing and backing out all remove the continuation',()=>{
 for(const action of ['look','stop','key','hall','back','landing']){
  const {w}=setup();
  const plan=campusRoute(w,'box')!;
  assert.ok(w.takeRoute(plan));advance(w,.25);
  if(action==='look')w.look(.2,0);
  if(action==='stop')w.stop();
  if(action==='key')hold(w,'KeyA',.2);
  if(['hall','back','landing'].includes(action)){
   for(let i=0;i<1200&&!w.crossing;i++)w.advance(1/60);
   assert.ok(w.crossing);
   if(action==='hall')w.guideCrossing(false);
   else if(action==='back')w.finishCrossing(true);
   else{
    w.finishCrossing();assert.equal(w.room,'vestibule');assert.ok(w.headingFor);
    w.stop()
   }
  }
  assert.ok(!w.walking&&!w.guided);
  // Manual input has a deliberate short, damped release.
  advance(w,.32);const p=stop(w);
  advance(w,35);assert.deepEqual(stop(w),p,action);
  assert.equal(w.crossing?.guided??false,false)
 }
});

test('the same room can require a detour and re-entry from another door',()=>{
 const {w}=setup();
 for(const [place,goal] of [['house/vestibule','house'],['house/west-pit','house'],['foyer/east','foyer']] as const){
  assert.ok(w.visit(place));
  const p=campusRoute(w,goal)!;assert.ok(p.steps.length>=2,place);
  const where=p.steps.map(destination);
  assert.notEqual(where[0],goal);assert.equal(where.at(-1),goal);
  assert.ok(w.takeRoute(p,true));advance(w,100,24);
  assert.ok(!w.walking&&!w.crossing);assert.equal(w.room,goal);
  assert.equal(w.entry,0);
  const target=w.startAt(0);
  assert.ok(Math.hypot(w.x-target.x,w.z-target.z)<.11)
 }
});

test('the box and library can be visited without assigning a fire sensor, reading or experiment to a passage',()=>{
 const {w,t}=setup();
 const {tick,split,playing,estimate}=game.pair;
 for(const room of ['library','box','house'] as const){
  const plan=campusRoute(w,room)!;
  assert.ok(plan.length>0);
  const expected=plan.steps.map(destination);
  let last=w.room;
  assert.ok(w.takeRoute(plan));
  for(let i=0;i<6000;i++){
   if(last!==w.room){assert.equal(w.room,expected.shift());last=w.room}
   if(!w.walking&&!w.crossing)break;
   if(i%31===0)assert.ok(walkable(w.room,w.x,w.z)&&t.permits(w.room,w.x,w.z));
   w.advance(1/30)
  }
  assert.deepEqual(expected,[]);assert.equal(w.room,room);
  assert.equal(w.entry,0);assert.equal(t.found.size,0);assert.equal(t.layer,'base');
  assert.ok(!w.headingFor&&!w.crossing&&!w.walking)
 }
 assert.deepEqual([tick,split,playing,estimate.cost],[game.pair.tick,game.pair.split,game.pair.playing,game.pair.estimate.cost])
});
