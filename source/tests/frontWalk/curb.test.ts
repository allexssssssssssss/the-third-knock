import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../../src/app/session';
import {Inspection} from '../../src/app/inspection';
import {Walk,entrances} from '../../src/app/walk';
import {campusRoute} from '../../src/app/buildingRoute';
import {NIGHT,LAST_TICK} from '../../src/contracts';
import {walkTarget} from '../../src/walkTarget';
import {footRoute} from '../../src/footRoute';
import {frontEntries,frontStrip,openKnots,frontKnots,frontTread,canStroll} from '../../src/frontWalk';

const game=new Game({quick:true,premiere:true,replay:false},{lang:'ru',quality:'low',audio:false,stable:false},()=>{});
game.pair.input={...NIGHT,work:'hire',fabric:'treated'};
assert.ok(game.pair.run('smoke-first'));
game.pair.seek(LAST_TICK);
const [pavement,porch]=frontEntries;

type Point={x:number;z:number};
const xy=({x,z}:Point)=>({x,z});
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
function open(layer:string){
 const trip=new Inspection(game,'finish'),w=new Walk('forecourt',false,0,trip);
 trip.switch(w,layer);assert.equal(trip.fallenShelter,layer==='base');
 return {trip,w}
}

function check(start:Point,steps:readonly Point[],damaged:boolean){
 let a=start;
 for(const b of steps){
  assert.ok(dist(a,b)>1e-7);
  const n=Math.ceil(dist(a,b)/.007);
  for(let j=1;j<n;j++){
   if(!canStroll(a.x+(b.x-a.x)*j/n,a.z+(b.z-a.z)*j/n,damaged))
    assert.fail('exit between '+JSON.stringify([xy(a),xy(b)]))
  }
  for(const [x] of frontStrip)if(x>Math.min(a.x,b.x)&&x<Math.max(a.x,b.x))
   assert.ok(canStroll(x,a.z+(b.z-a.z)*((x-a.x)/(b.x-a.x)),damaged));
  assert.ok(canStroll(b.x,b.z,damaged));
  a=b
 }
}

test('both surveyed walks are followed exactly, including the reverse bends',()=>{
 for(const layer of ['base','before','after']){
  const {trip,w}=open(layer),line=trip.fallenShelter?frontKnots:openKnots;
  for(const points of [line,[...line].reverse()]){
   const end=points.at(-1)!;
   w.relocate(points[0].x,points[0].z);
   const path=walkTarget(w,end.x,end.z);
   assert.ok(path.kind==='clear');
   assert.deepEqual(path.path,points.slice(1));
   check(w,path.path,trip.fallenShelter)
  }
 }
});

test('lateral joins work from both ends of every section and from arbitrary feet',()=>{
 for(const layer of ['before','base']){
  const {trip,w}=open(layer),damaged=trip.fallenShelter;
  const positions=[{x:-3.44,z:.7},{x:-4.59,z:1.868},{x:-8.073,z:1.3}];
  for(const [x,a,b] of frontStrip){
   assert.ok(canStroll(x,frontTread,damaged));
   const top=damaged?b:7.25;
   positions.push({x,z:a},{x,z:top},{x,z:a+(top-a)*.37})
  }
  for(const [i,p] of positions.entries())for(const target of [pavement,porch,positions[(i+47)%positions.length]]){
   for(const [a,b] of [[p,target],[target,p]]){
    w.relocate(a.x,a.z);
    const result=walkTarget(w,b.x,b.z);
    if(result.kind==='here'){assert.ok(dist(a,b)<=.100001);continue}
    assert.ok(result.kind==='clear',JSON.stringify([a,b,result]));
    check(a,result.path,damaged);
    assert.deepEqual(result.path.at(-1),xy(b));
    assert.deepEqual(xy(w),xy(a))
   }
  }
 }
});

for(const hz of [30,120])test(hz+' Hz, campus guides use both actual thresholds and can be interrupted under the arcade',()=>{
 for(const layer of ['base','before','after']){
  const {trip,w}=open(layer);
  assert.ok(w.visit('vestibule'));
  for(const room of ['forecourt','vestibule'] as const){
   const plan=campusRoute(w,room);
   assert.ok(plan);
   assert.equal(plan.steps.length,1);
   assert.ok(w.takeRoute(plan,hz===120));
   let n=0,transfers=0;
   while(w.walking&&n++<hz*12){
    const before=xy(w),zone=w.room;
    w.advance(1/hz);
    if(w.room===zone)assert.ok(dist(w,before)<=1.95/hz);
    else{
     transfers++;
     if(w.room==='forecourt')assert.deepEqual(xy(w),xy(porch));
     else assert.ok(dist(before,porch)<=1.95/hz)
    }
    if(w.room==='forecourt')assert.ok(canStroll(w.x,w.z,trip.fallenShelter))
   }
   assert.equal(transfers,1);
   assert.ok(!w.walking);assert.equal(w.room,room);
   assert.deepEqual(xy(w),xy(entrances(room)[0]))
  }
  assert.ok(w.visit('forecourt/porch'));
  const plan=campusRoute(w,'forecourt');
  assert.ok(plan&&w.takeRoute(plan));
  for(let i=0;i<hz*2;i++)w.advance(1/hz);
  w.key('KeyA',true);assert.ok(!w.walking);w.key('KeyA',false);
  const p=xy(w);
  if(trip.fallenShelter)assert.equal(p.z,frontTread);
  w.advance(.15);
  assert.deepEqual(xy(w),p);
  const resume=campusRoute(w,'forecourt');
  assert.ok(resume&&w.takeRoute(resume));
  for(let i=0;i<hz*11&&w.walking;i++)w.advance(1/hz);
  assert.deepEqual(xy(w),xy(pavement))
 }
});

test('visibility and radius are destination tests, extra restrictions still cut the route',()=>{
 const radius=.70,goal={...pavement,radius};
 const seen=(x:number,z:number)=>{
  assert.ok(dist(goal,{x,z})<=radius+1e-9);
  return z>6.99
 };
 const path=footRoute('forecourt',porch,goal,canStroll,seen);
 assert.ok(path?.length);
 check(porch,path,true);
 const end=path.at(-1)!;
 assert.ok(seen(end.x,end.z));
 const near=footRoute('forecourt',porch,goal,canStroll);
 assert.ok(near?.length);
 assert.ok(Math.abs(dist(near.at(-1)!,goal)-(radius-.15))<1e-7);
 assert.deepEqual(footRoute('forecourt',pavement,goal,canStroll,seen),[]);
 const occupied={x:-7.28,z:.588,radius:.34};
 const edge=footRoute('forecourt',porch,occupied,canStroll);
 assert.ok(edge?.length&&dist(edge.at(-1)!,occupied)<occupied.radius-.15);
 check(porch,edge,true);
 const wall=(x:number,z:number)=>canStroll(x,z)&&Math.abs(x+3.145)>.17;
 assert.equal(footRoute('forecourt',porch,{...pavement,radius:0},wall),null);
 assert.deepEqual(footRoute('vestibule',porch,{...pavement,radius:0},()=>true),[xy(pavement)])
});
