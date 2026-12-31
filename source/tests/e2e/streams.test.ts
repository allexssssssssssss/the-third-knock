import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {NIGHT,LAST_TICK,FPS} from '../../src/contracts';
import {createStreet} from '../../src/street';
import {jets} from '../../src/street/street';
import {arcPoint,Streams} from '../../src/director/streams';
import {historyView} from '../../src/director/score';
import {streetAt} from '../../src/director/streetTime';
import {viewFor} from '../../src/app/experiment';
import {simulate} from '../../src/sim';
import {getJet1BrassGeometry,ladderRungCenter,LADDER_RUNG_COUNT} from '../../src/lance';
import {route} from '../../src/director/hoseLine';

const near=(a:number,b:number,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' ≠ '+b);
const refs=(s:Streams)=>(s.root.children[0] as T.Mesh<T.BufferGeometry,T.ShaderMaterial>).material.uniforms;
const impact=(s:Streams)=>refs(s).impact.value as T.Vector4[];
const wet=(s:Streams)=>refs(s).wet.value as T.Vector4[];
const position=(j:number,u:number)=>new T.Vector3(...arcPoint(jets[j],j,u));
const read=(t:number)=>streetAt({view:historyView(t)});

// A separate narrow-chord ray test traverses real G8 geometry in launch
// order. The water implementation itself solves the quadratic in each face.
function rayHit(root:T.Group,j:number){
 const ray=new T.Raycaster(),candidates:T.Mesh[]=[];
 const bounds=new T.Box3().setFromPoints(Array.from({length:129},(_,k)=>position(j,k/128))).expandByScalar(.01);
 root.traverseVisible(o=>{
  if(o instanceof T.Mesh&&bounds.intersectsBox(new T.Box3().setFromObject(o)))candidates.push(o);
 });
 for(let k=0;k<96;k++){
  const a=position(j,k/96),b=position(j,(k+1)/96);
  ray.far=a.distanceTo(b);
  ray.set(a,b.sub(a).normalize());
  const hit=ray.intersectObjects(candidates,false)[0];
  if(hit)return hit;
 }
}

for(const q of ['low','high'] as const){
 test(q+' / launch, free flight, budget and one-time release',()=>{
  const s=new Streams(jets,q),uniforms=refs(s);
  let triangles=0,points=0,calls=0,disposed=0;
  for(const o of s.root.children){
   assert.equal(o.userData.evidence,'invented');
   assert.ok(o instanceof T.Mesh||o instanceof T.Points);
   const g=o.geometry as T.BufferGeometry,m=o.material as T.ShaderMaterial;
   assert.ok(m.transparent&&!m.depthWrite);
   assert.ok(m.side!==T.DoubleSide||m.forceSinglePass);
   if(o instanceof T.Points)points+=g.attributes.position.count;
   else triangles+=(g.index?.count??g.attributes.position.count)/3;
   calls++;
   for(const resource of [g,m])resource.addEventListener('dispose',()=>disposed++);
  }
  assert.ok(calls<=7&&triangles<=(q==='low'?6000:12000)&&points<=(q==='low'?4200:8000));
  assert.ok(!s.root.visible);
  for(const power of [0,.01,.02,.1,.25,.5,.76,1]){
   s.apply(power,115.8);
   assert.equal(s.root.visible,power>.01);
   assert.equal(uniforms.live.value,power);
   assert.equal(uniforms.phase.value,115.8);
   if(power===.1)assert.ok(uniforms.reach.value>.1&&uniforms.reach.value<.2);
   if(power===1)assert.ok(uniforms.reach.value>=1.55);
  }
  for(let j=0;j<jets.length;j++){
   const v=uniforms.motion.value[j] as T.Vector4;
   const nozzle=uniforms.mouth.value[j] as T.Vector4;
   const start=new T.Vector3(nozzle.x,nozzle.y,nozzle.z);
   near(start.distanceTo(position(j,0)),0);
   assert.ok(nozzle.w>0&&nozzle.w<(j===2?.036:.043));
   near(v.w,j===2?1.22:1.55);
   const speed=new T.Vector3(v.x,v.y,v.z);
   assert.ok(speed.angleTo(position(j,1e-6).sub(start))<1e-5);
   for(let k=0;k<=96;k++){
    const t=v.w*k/96,p=start.clone().addScaledVector(speed,t);p.y-=.5*9.81*t*t;
    near(p.distanceTo(position(j,k/96)),0);
   }
   assert.ok(impact(s)[j].w>1);
   assert.equal(wet(s)[j].lengthSq(),0);
  }
  s.dispose();s.dispose();s.apply(1,2);
  assert.equal(disposed,calls*2);assert.equal(s.root.children.length,0);assert.ok(!s.root.visible);
 });

 test(q+' / G8 first physical contacts, free second stream and packed instance rewind',()=>{
  const house=createStreet(q),s=new Streams(house.jets,q),scene=new T.Scene();
  scene.add(house.root,s.root);
  try{
   const sample=(t:number)=>{
    const cue=read(t);house.apply(cue);s.apply(cue.water,cue.time);
    return [...impact(s),...wet(s)].map(v=>v.toArray());
   };
   const first=sample(114);
   for(const t of [114,132]){
    sample(t);
    for(let j=0;j<3;j++){
     const e=impact(s)[j],hit=rayHit(house.root,j);
     if(j===1){
      assert.equal(hit,undefined);assert.ok(e.w>1);assert.equal(wet(s)[j].lengthSq(),0);
      continue;
     }
     assert.ok(hit&&e.w>0&&e.w<1);
     assert.equal(hit.object.name,j===0?'frieze_and_parapet':'hall_shell');
     near(position(j,e.w).distanceTo(hit.point),0,.00035);
     assert.ok(new T.Vector3(e.x,e.y,e.z).dot(position(j,e.w+.001).sub(position(j,e.w)))<0);
     const limits=wet(s)[j];
     assert.ok(limits.x<0&&limits.y<0&&limits.z>0&&limits.w>0);
    }
   }
   assert.deepEqual(sample(114),first);
   sample(141);assert.ok(!s.root.visible);
   assert.ok(impact(s).every(h=>h.w>1));assert.ok(wet(s).every(h=>h.lengthSq()===0));
   assert.deepEqual(sample(114),first);
   const wall=house.root.getObjectByName('hall_shell') as T.Mesh;
   wall.visible=false;s.apply(1,99);
   assert.ok(impact(s)[2].w>1);assert.equal(wet(s)[2].lengthSq(),0);
   assert.deepEqual(sample(114),first);
   house.root.visible=false;s.apply(1,114);
   assert.ok(impact(s).every(h=>h.w>1));assert.ok(wet(s).every(h=>h.lengthSq()===0));
  }finally{s.dispose();house.dispose()}
 });
}

test('east nozzle clears the actual 37th and 38th rungs from coupling through launch',t=>{
 const boxes=Array.from({length:LADDER_RUNG_COUNT-1},(_,i)=>
  new T.Box3().setFromCenterAndSize(ladderRungCenter(i+1),new T.Vector3(.611,.064,.074)));
 const clearance=(points:T.Vector3[],radius:number)=>Math.min(...boxes.map(b=>Math.min(...points.map(p=>b.distanceToPoint(p)))-radius));
 const along=(a:T.Vector3,b:T.Vector3)=>Array.from({length:129},(_,j)=>a.clone().lerp(b,j/128));
 const {mouth,rear,tip}=getJet1BrassGeometry();
 const margins={
  linen:clearance(route().lift.getPoints(1024),.0435),
  joint:clearance(along(rear.clone().add(new T.Vector3(0,-.029,.008)),rear.clone().add(new T.Vector3(0,.033,-.004))),.064),
  barrel:clearance(along(rear,tip),.056),lip:clearance(along(tip,mouth),.049),
  jet:clearance(Array.from({length:401},(_,i)=>position(1,i/1600)),.037)
 };
 t.diagnostic('Minimum radial clearance, mm '+JSON.stringify(Object.fromEntries(Object.entries(margins).map(([k,v])=>[k,Math.round(1000*v)]))));
 assert.ok(margins.linen>.02&&margins.joint>.008&&margins.barrel>.04&&margins.lip>.04&&margins.jet>.055);
});

test('no inferred impact in a missing draw range or an empty instance slot',()=>{
 const s=new Streams([jets[0]],'low'),scene=new T.Scene(),model=new T.Group();
 const wall=new T.InstancedMesh(new T.PlaneGeometry(5,5),new T.MeshBasicMaterial(),2);
 model.name='rue_le_peletier';model.add(wall);scene.add(model,s.root);
 const place=(i:number,u:number)=>wall.setMatrixAt(i,new T.Matrix4().setPosition(position(0,u)));
 const run=()=>{scene.updateMatrixWorld(true);s.apply(1,33);return impact(s)[0].w};
 try{
  place(0,.7);place(1,.3);near(run(),.3);
  wall.count=1;near(run(),.7);
  wall.geometry.setDrawRange(0,0);assert.ok(run()>1);
  wall.geometry.setDrawRange(0,6);place(0,.2);near(run(),.2);
  wall.count=2;place(0,.7);near(run(),.3);
  wall.material.visible=false;assert.ok(run()>1);
  wall.material.visible=true;near(run(),.3);
 }finally{s.dispose();wall.dispose();wall.geometry.dispose();wall.material.dispose()}
});

test('city service in both experimental passes is an absolute, non-mutating sample',()=>{
 const runs=[simulate(NIGHT),simulate({...NIGHT,store:'depot',water:'pump',attic:'partition'})];
 const s=new Streams(jets,'low'),uniforms=refs(s);
 try{
  for(const run of runs){
   const frame=(tick:number)=>{
    const state=run.at(tick),before=JSON.stringify(state);
    const a=streetAt({view:viewFor(run,tick),run,frame:state});
    s.apply(a.water,a.time);
    assert.equal(JSON.stringify(state),before);assert.equal(uniforms.phase.value,tick/FPS);
    assert.equal(uniforms.live.value,a.water);assert.equal(s.root.visible,a.water>.01);
    return [a.time,a.water,uniforms.reach.value];
   };
   const short=frame(1465),active=frame(1612);
   assert.ok(short[1]>.01&&short[2]<.4&&active[1]>.9&&active[2]>1.2);
   assert.equal(frame(0)[1],0);assert.equal(frame(LAST_TICK)[1],0);
   assert.deepEqual(frame(1612),active);assert.deepEqual(frame(1465),short);
  }
 }finally{s.dispose()}
});
