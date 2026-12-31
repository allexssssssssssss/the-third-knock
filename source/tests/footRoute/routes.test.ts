import {test} from 'node:test';
import assert from 'node:assert/strict';
import {footRoute} from '../../src/footRoute';
import {BoxDoor} from '../../src/app/boxDoor';
import {cases,check,plans} from '../../tools/footRoute/cases';

const visits=plans.map(cases);

for(const [i,group] of visits.entries())test('Reach every listed trace on the real floor, '+plans[i].estimate.cost+' coins',()=>{
 const reached=new Set<string>();
 for(const {room,entry,target,start,goal,allowed,reachable} of group){
  const id=[room,entry,target].join('/');
  assert.ok(allowed(start.x,start.z),id);
  const path=footRoute(room,start,goal,allowed);
  if(!reachable){assert.equal(path,null,id);continue}
  assert.ok(path,id);
  const {end}=check(start,path,allowed,.02);
  check(start,path,allowed,.004);
  assert.ok(Math.hypot(end.x-goal.x,end.z-goal.z)<=goal.radius-.12,id);
  assert.deepEqual(footRoute(room,start,goal,allowed),path,id);
  reached.add(target);
  if(target==='staircase-sconce'&&entry==='lower'){
   assert.ok(path.some(p=>p.z< -3.60),'visit the connecting landing');
   assert.ok(end.x>0)
  }
  if(target==='beam'&&entry==='stage'&&i===0)assert.ok(path.some(p=>Math.abs(p.x)>2),'round the scenery');
  if(entry==='curtain'){
   if(target==='beam')assert.deepEqual(path,[],'the beam can already be examined');
   if(target==='bench'){
    assert.ok(path.length>0);
    const around=footRoute(room,start,goal,allowed,(_,z)=>z< -15.75);
    assert.ok(around&&check(start,around,allowed,.003).end.z< -15.75,'return behind the last flat')
   }
  }
 }
 assert.ok(reached.has('post'),'fire watch from both sides of the comparison');
 assert.deepEqual(reached,new Set([
  'lamp','rail','bench','beam','post','rack','notch','soot','foyer-slab',
  'dance-mirror','vestibule-lintel','staircase-sconce','library-volume'
 ]),'the painted scenery and all earlier stops must remain reachable')
});

test('Both side aisles join the stairs only while the fallen plates leave them open',()=>{
 for(const [i,group] of visits.entries())for(const side of ['east','west']){
  const {start,allowed}=group.find(c=>c.entry===side+'-pit')!;
  const stair=group.find(c=>c.entry===side+'-stair')!.start;
  const path=footRoute('house',start,{...stair,radius:.4},allowed);
  if(i===0){assert.equal(path,null);continue}
  assert.ok(path);
  const {end}=check(start,path,allowed,.003);
  assert.ok(Math.hypot(end.x-stair.x,end.z-stair.z)<=.28)
 }
});

test('Do not inspect the bench through the last flat, even if it is in range',()=>{
 for(const group of visits){
  const {room,goal,allowed}=group.find(c=>c.target==='bench')!;
  const start={x:-4.15,z:-15.25};
  assert.deepEqual(footRoute(room,start,goal,allowed),[]);
  let checked=0;
  const path=footRoute(room,start,goal,allowed,(x,z)=>{
   checked++;
   assert.ok(Math.hypot(x-goal.x,z-goal.z)<=goal.radius);
   assert.ok(allowed(x,z));
   return z< -15.75
  });
  assert.ok(path&&path.length>0&&checked>1);
  const {end}=check(start,path,allowed,.004);
  assert.ok(end.z< -15.75&&Math.hypot(end.x-goal.x,end.z-goal.z)<=goal.radius-.12)
 }
});

test('The door can actually open while following the route from the passage',()=>{
 const {room,entry,start,goal,allowed}=visits[0].find(c=>c.target==='notch'&&c.entry==='passage')!;
 const path=footRoute(room,start,goal,allowed)!;
 const door=new BoxDoor();
 door.reset(entry);
 let x=start.x,z=start.z;
 for(const p of path){
  const dx=p.x-x,dz=p.z-z,n=Math.ceil(Math.hypot(dx,dz)/.02);
  const a=x,b=z;
  for(let i=1;i<=n;i++){
   const u=a+dx*i/n,v=b+dz*i/n;
   door.advance(1/80,x,z);
   for(let wait=0;!door.allows(u,v)&&wait<150;wait++)door.advance(1/80,x,z);
   assert.ok(door.allows(u,v),'cannot move through a closed door');
   x=u;z=v
  }
 }
 assert.ok(door.open&&Math.hypot(x-goal.x,z-goal.z)<goal.radius)
});

test('No forbidden shortcuts, no implicit relocation, admissible fringe and visibility fallback',()=>{
 const a={x:0,z:0},g={x:2,z:0,radius:.4};
 const room=(x:number,z:number)=>Math.abs(x)<3&&Math.abs(z)<1;
 const wall=(x:number,z:number)=>room(x,z)&&Math.abs(x-.60)>.035;
 assert.equal(footRoute('house',a,g,wall),null);
 assert.equal(footRoute('house',a,g,room,()=>false),null);
 assert.equal(footRoute('house',{x:NaN,z:0},g,room),null);
 assert.equal(footRoute('house',a,{...g,radius:-1},room),null);
 assert.equal(footRoute('house',a,g,()=>false),null);
 const edge=(x:number,z:number)=>room(x,z)&&x<=1.68;
 const path=footRoute('house',a,g,edge);
 assert.ok(path&&check(a,path,edge).end.x>=1.6);
 let requests=0;
 const closed=(x:number,z:number)=>{requests++;return x<.10};
 assert.equal(footRoute('house',a,g,closed),null);
 assert.ok(requests<100000,'bounded work on a disconnected plane')
});
