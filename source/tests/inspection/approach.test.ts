import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LAST_TICK,NIGHT} from '../../src/contracts';
import {Game} from '../../src/app/session';
import {Walk,entrances,walkable,walkRooms} from '../../src/app/walk';
import {Inspection,atFind,availableInspection,finds,type Find} from '../../src/app/inspection';
import {walkPage} from '../../src/ui/walk';

function open(cost:10|62){
 const g=new Game({quick:true,premiere:true,replay:false},{lang:'ru',quality:'low',audio:false,stable:false},()=>assert.fail('unexpected story cue'));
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
const here=(w:Walk)=>w.room+'/'+entrances(w.room)[w.entry].id;
const standing=(w:Walk)=>walkable(w.room,w.x,w.z)&&w.tour!.permits(w.room,w.x,w.z)&&
 (w.room!=='box'||w.door.allows(w.x,w.z));

// Use the same select values and trace IDs as walkPage, without DOM events.
// A failed link needs a second, explicit choice to return to another entry.
function menu(w:Walk){
 const html=walkPage(w);
 const doors=[...html.matchAll(/<option value="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(doors,walkRooms.flatMap(k=>entrances(k).map(e=>k+'/'+e.id)));
 assert.equal(new Set(doors).size,28);
 for(const f of finds)assert.ok(html.includes('data-act="notice:'+f.id+'"'),f.id);
 assert.ok(html.includes('data-act="notice"'));
 return doors
}
function drive(ctx:ReturnType<typeof open>,entry:string,f:Find,hz:30|120){
 const {g,w,trip}=ctx;
 assert.ok(w.visit(entry)&&standing(w),entry);
 const id=[trip.layer,hz,entry,f.id].join(' ');
 const initial=pos(w),score=trip.found.size;
 const p=trip.point(f),source=trip.before?f:atFind(f,trip.run);
 assert.deepEqual([p.x,p.y,p.z],[source.x,source.y,source.z],id);
 // Both pit doors now turn around the orchestra barrier. After the
 // full collapse, only the right-hand path to the front survives.
 const isolated=!trip.before&&trip.run.at(LAST_TICK).zones.hall.damage==='lost';
 const blocked=w.room==='house'&&(entry==='house/vestibule'||isolated&&!['house/front','house/east-pit'].includes(entry));
 if(!trip.close(w,f)){
  if(hz===30)trip.approach(w,f);
  else trip.examine(w,f.id);
  assert.deepEqual(pos(w),initial,id);
  assert.equal(trip.reading,null,id);
  assert.equal(trip.found.size,score,id);
  if(blocked){
   assert.equal(trip.blocked,f,id);
   assert.equal(trip.returnDoor,'house/front',id);
   assert.ok(!w.walking&&!w.route.length,id);
   for(let i=0;i<hz;i++)g.step(1/hz);
   assert.deepEqual(pos(w),initial,id);
   assert.equal(here(w),entry,id);
   return null
  }
  assert.ok(w.walking&&w.route.length>0,id)
 }
 assert.equal(blocked,false,id);
 let ticks=0,wait=0,longestWait=0,peak=0,dy=0,minZ=w.z;
 const startY=w.shot.pos[1],turn=entry==='staircase/lower';
 while(w.walking){
  const x=w.x,z=w.z,y=w.shot.pos[1];
  assert.ok(++ticks<20*hz,id+' timed out');
  g.step(1/hz);
  const moved=Math.hypot(w.x-x,w.z-z);
  peak=Math.max(peak,moved*hz);dy=Math.max(dy,Math.abs(w.shot.pos[1]-y));minZ=Math.min(minZ,w.z);
  wait=moved<1e-8?wait+1:0;longestWait=Math.max(wait,longestWait);
  assert.ok(standing(w)&&Number.isFinite(w.shot.look[0]+w.shot.look[1]+w.shot.look[2]),id);
  assert.equal(here(w),entry,id);
  assert.ok(!trip.blocked&&trip.reading===null&&trip.found.size===score,id)
 }
 assert.ok(peak<=2.1&&dy<.065&&longestWait<=1.85*hz,id);
 assert.ok(!w.route.length&&trip.close(w,f),id);
 if(turn)assert.ok(minZ< -3.60&&w.x>0&&w.shot.pos[1]>startY+4,id);
 if(entry==='box/passage'&&f.id==='notch')assert.ok(w.door.open&&w.x<9.35,id);
 const end=pos(w);
 for(let i=0;i<hz;i++)g.step(1/hz);
 assert.deepEqual(pos(w),end,id);
 assert.ok(here(w)===entry&&trip.close(w,f),id);
 const first=!trip.before&&!trip.found.has(f.id);
 const add=trip.examine(w,ticks&&hz===120?undefined:f.id,hz===120);
 assert.equal(add,first,id);
 assert.equal(trip.reading,f,id);
 assert.equal(trip.found.size,score+Number(first),id);
 return {x:w.x,z:w.z,seconds:ticks/hz,peak,dy,wait:longestWait/hz}
}

for(const cost of [10,62] as const)test('At 30 and 120 Hz, every entrance and every trace before and after the '+cost+'-coin trial',t=>{
 const ctx=open(cost),{g,w,trip}=ctx,doors=menu(w);
 const choice=g.pair.choice,base=g.pair.base,receipt=g.pair.result;
 let longest=0,peak=0,wait=0,dy=0,skew=0;
 for(const layer of ['before','after'] as const){
  trip.switch(w,layer);
  const reached=new Set<string>();
  let ok=0,unreachable=0;
  for(const entry of doors)for(const f of finds){
   if(!entry.startsWith(f.room+'/'))continue;
   const a=drive(ctx,entry,f,30),b=drive(ctx,entry,f,120);
   if(!a||!b){assert.equal(a,b);unreachable++;continue}
   ok++;reached.add(f.id);
   assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.002,entry);
   skew=Math.max(skew,Math.abs(a.seconds-b.seconds));
   for(const v of [a,b]){
    longest=Math.max(longest,v.seconds);peak=Math.max(peak,v.peak);dy=Math.max(dy,v.dy);wait=Math.max(wait,v.wait)
   }
  }
  // Both ends can see the fallen slab without crossing to the other side.
  const cutOff=layer==='after'&&cost===10?8:2;
  assert.deepEqual([ok,unreachable,reached.size],[42-cutOff,cutOff,13]);
  assert.equal(trip.found.size,layer==='before'?0:13)
 }
 assert.ok(skew<.15);
 assert.ok(g.pair.tick===LAST_TICK&&g.pair.choice===choice&&g.pair.base===base&&g.pair.result===receipt);
 assert.equal(g.overlay,'walk');
 t.diagnostic(JSON.stringify({cost,longest,peak,dy,wait,skew}))
});

test('Stop by the action button, WASD, looking, a layer change, or an explicit visit',()=>{
 const {g,w,trip}=open(62);
 const beam=clue('beam');
 for(const action of ['button','key','look','layer','visit'] as const){
  trip.switch(w,'after');
  w.visit('backstage/stage');
  trip.examine(w,'beam');
  assert.ok(w.walking&&w.route.length);
  for(let i=0;i<20;i++)g.step(1/60);
  const x=w.x,z=w.z;
  if(action==='button')trip.examine(w,undefined);
  if(action==='key')w.key('KeyD',true);
  if(action==='look')w.look(.21,-.03);
  if(action==='layer')trip.switch(w,'base');
  if(action==='visit')w.visit('staircase/lower');
  assert.ok(!w.walking&&w.route.length===0,action);
  if(action==='key'){
   for(let i=0;i<9;i++)g.step(1/60);
   w.key('KeyD',false);
   assert.ok(Math.hypot(w.x-x,w.z-z)>.09)
  }else if(action!=='visit')assert.deepEqual(pos(w),[x,z]);
  for(let i=0;i<120;i++)g.step(1/60);
  const stop=pos(w);
  for(let i=0;i<120;i++)g.step(1/60);
  assert.deepEqual(pos(w),stop);
  assert.equal(here(w),action==='visit'?'staircase/lower':'backstage/stage');
  assert.ok(!trip.close(w,beam)&&!trip.reading&&!trip.found.size&&standing(w))
 }
});

test('From a separated aisle only the explicit plan action may move to front',()=>{
 const {g,w,trip}=open(10);
 w.visit('house/east-stair');
 const from=pos(w);
 assert.equal(trip.link(w)?.to,'staircase/lower');
 trip.examine(w,'lamp');
 assert.equal(trip.returnDoor,'house/front');
 for(let i=0;i<150;i++)g.step(1/30);
 assert.deepEqual(pos(w),from);
 assert.ok(!trip.reading&&!w.walking&&!trip.found.size);
 trip.examine(w,undefined);
 assert.ok(here(w)==='house/front'&&standing(w));
 assert.ok(!trip.blocked&&!trip.reading&&!trip.found.size);
 assert.ok(trip.close(w,clue('lamp')));
 assert.ok(trip.examine(w,'lamp'));
 assert.ok(trip.found.has('lamp'));
 assert.equal(trip.examine(w,'lamp'),false);
 assert.equal(trip.examine(w,'lamp'),false);
 assert.equal(trip.found.size,1)
});

test('Manual walk across the former stage then explicit layer change out of a collapsed flat',()=>{
 const {w,g,trip}=open(10);
 trip.switch(w,'before');
 w.visit('backstage/curtain');
 assert.equal(trip.link(w)?.to,'house/front');
 w.look(-w.yaw,0);
 w.key('KeyW',true);
 for(let i=0;i<300&&w.z> -9.75;i++){
  g.step(1/60);assert.ok(standing(w)&&!w.walking)
 }
 w.stop();
 assert.ok(w.z<=-9.75&&here(w)==='backstage/curtain');
 const x=w.x,z=w.z;
 trip.switch(w,'after');
 assert.ok(trip.shifted&&standing(w)&&Math.hypot(w.x-x,w.z-z)<1);
 assert.ok(!w.walking&&!trip.found.size&&here(w)==='backstage/curtain');
 const clear=pos(w);
 for(let i=0;i<60;i++)g.step(1/60);
 assert.deepEqual(pos(w),clear);
 trip.switch(w,'before');
 assert.deepEqual(pos(w),clear)
});

test('Keyboard approach selects the workbench while the artists’ door is behind the backdrop',()=>{
 const {w,g,trip}=open(10);
 w.visit('backstage/stage');
 const f=clue('bench'),goal=trip.point(f);
 assert.ok(!trip.link(w)&&!trip.close(w,f));
 const artists=trip.links(w).find(p=>p.to==='dance/dance')!;
 assert.ok(artists.z< -22&&Math.hypot(artists.x-w.x,artists.z-w.z)>8);
 w.look(Math.atan2(goal.x-w.x,w.z-goal.z)-w.yaw,0);
 w.key('KeyW',true);
 for(let i=0;i<180&&!trip.close(w,f);i++){
  g.step(1/120);
  assert.ok(here(w)==='backstage/stage'&&standing(w)&&!w.walking)
 }
 w.key('KeyW',false);
 for(let i=0;i<120;i++)g.step(1/120);
 assert.ok(trip.close(w,f)&&!trip.reading&&!trip.found.size);
 assert.equal(trip.nearest(w),f);
 assert.ok(trip.examine(w,undefined));
 assert.equal(trip.reading,f);
 assert.deepEqual([...trip.found],[f.id])
});
