import assert from 'node:assert/strict';
import {Box3,Mesh,Vector3 as V,MeshStandardMaterial,BufferGeometry} from 'three';
import {createCrossingPerson} from '../../src/crossingCast';
import type {Quality} from '../../src/contracts';
type Role='guest'|'runner';
type Part=Mesh<BufferGeometry,MeshStandardMaterial>;

export function audit(role:Role,q:Quality){
 const run=role==='runner',speed=run?3.08:1.12,cycle=run?.704:1.14;
 const person=createCrossingPerson(role,q),{root}=person;
 const second=createCrossingPerson(role,q),parts:Part[]=[];
 root.traverse(o=>{
  assert.equal(o.userData.evidence,'invented');
  if(o instanceof Mesh){assert(!o.castShadow);parts.push(o)}
 });
 const travel=root.children[0],get=(name:string)=>root.getObjectByName(name) as Part;
 const geom=parts.map(m=>m.geometry);
 let triangles=0,nError=0;
 const v=new V();
 for(const m of parts){
  const g=m.geometry;triangles+=g.index!.count/3;
  const n=g.attributes.normal;
  for(let j=0;j<n.count;j++)nError=Math.max(nError,Math.abs(v.fromBufferAttribute(n,j).length()-1));
  for(const a of Object.values(g.attributes))assert(a.array.every(Number.isFinite));
  const other=second.root.getObjectByName(m.name) as Part;
  assert(other.material!==m.material&&other.geometry!==g)
 }
 assert(nError<1e-4&&parts.length<=16&&triangles<=(q==='high'?17500:9000));
 function apply(t:number,k:number){person.apply(t,k);root.updateMatrixWorld(true)}
 const snapshot=()=>parts.flatMap(m=>m.matrixWorld.toArray());
 const turn=[new V(),new V()];
 for(const k of [0,1]){
  apply(.389,k);turn[k].set(0,0,1).transformDirection(get('head').matrixWorld)
 }
 assert(turn[0].z<-.99&&turn[1].z>.32&&turn[1].x>.82);
 apply(.389,.4);const a=snapshot();
 const other=second.root.getObjectByName('head') as Mesh;
 const still=other.position.clone();
 apply(9.877,1);assert(still.equals(other.position));apply(.389,.4);assert.deepEqual(snapshot(),a);
 second.apply(2,0);assert.deepEqual(snapshot(),a);second.dispose();
 const sides=['right_','left_'].map(name=>{
  const boot=get(name+'boot'),femur=get(name+'thigh'),calf=get(name+'shin');
  const arm=get(name+'sleeve'),fore=get(name+'fore'),tail=get(name+'tail');
  const p=boot.geometry.attributes.position,points=Array.from({length:p.count},()=>new V());
  let prev=-1,first=new V(),drift=0,contact=0,toes=0,heels=0;
  let err=0,lowest=1,air=0,hemMin=1,hemMax=-1,maxSeam=0;
  const hip=new V(),knee=new V(),ankle=new V(),elbow=new V();
  const join=(m:Part,n:Part)=>{
   const a=new Box3().setFromObject(m,true),b=new Box3().setFromObject(n,true);
   maxSeam=Math.max(maxSeam,a.min.x-b.max.x,b.min.x-a.max.x,a.min.y-b.max.y,b.min.y-a.max.y,a.min.z-b.max.z,b.min.z-a.max.z)
  };
  function inspect(i:number){
   let y=Infinity;
   for(let j=0;j<p.count;j++)y=Math.min(y,points[j].fromBufferAttribute(p,j).applyMatrix4(boot.matrixWorld).y);
   lowest=Math.min(lowest,y);air=Math.max(air,y);
   const on=y<1e-7;
   if(on){
    contact++;
    // Follow the SAME sole vertex until lift or change of pivot. A flat
    // foot keeps the previous vertex until roll transfers to the toe.
    if(prev<0||points[prev].y>y+1e-8){
     prev=points.findIndex(o=>o.y<=y+1e-9);first.copy(points[prev])
    }
    drift=Math.max(drift,first.distanceTo(points[prev]));
    if(boot.rotation.x>.025){assert(p.getZ(prev)>.189);toes++}
    if(boot.rotation.x<-.025){assert(p.getZ(prev)<-.074);heels++}
   }else prev=-1;
   hip.setFromMatrixPosition(femur.matrixWorld);knee.setFromMatrixPosition(calf.matrixWorld);
   ankle.set(0,.08,0).applyMatrix4(boot.matrixWorld);elbow.setFromMatrixPosition(fore.matrixWorld);
   err=Math.max(err,Math.abs(hip.distanceTo(knee)-.45),Math.abs(ankle.distanceTo(knee)-.435),
    Math.abs(elbow.distanceTo(v.setFromMatrixPosition(arm.matrixWorld))-.306),
    knee.distanceTo(v.set(0,-.45,0).applyMatrix4(femur.matrixWorld)),
    ankle.distanceTo(v.set(0,-.435,0).applyMatrix4(calf.matrixWorld)),
    elbow.distanceTo(v.set(0,-.306,0).applyMatrix4(arm.matrixWorld)));
   if(i%8===0){
    join(boot,calf);join(calf,femur);join(femur,get('pelvis'));join(arm,fore);join(arm,get('chest'));join(get('chest'),get('head'));
    const z=v.fromBufferAttribute(tail.geometry.attributes.position,8*13).applyMatrix4(tail.matrixWorld).z-travel.position.z;
    hemMin=Math.min(hemMin,z);hemMax=Math.max(hemMax,z)
   }
   return on
  }
  function result(){
   const row={name,contact,toes,heels,lowest,air,drift,err,maxSeam,hemMin,hemMax};
   assert(contact>0&&toes>0&&heels>0&&lowest> -1e-6&&drift<1e-5&&err<1e-6&&maxSeam===0&&hemMax-hemMin>.02,JSON.stringify(row));
   return row
  }
  return {inspect,result}
 });
 const bounds=new Box3(),box=new Box3(),fps=240,total=10*fps+1;
 let gaitDelta=0,flight=0,both=0,span=0,shortest=2,delta=0;
 const samples:number[][]=[];
 for(let i=0;i<total;i++){
  const t=i/fps,k=i<800?0:i<1600?(i-800)/800:1;
  apply(t,k);assert(Math.abs(travel.position.z+t*speed)<1e-12);
  const u=sides[0].inspect(i),w=sides[1].inspect(i);
  if(!u&&!w)flight++;if(u&&w)both++;
  box.setFromObject(root,true);
  box.min.z-=travel.position.z;box.max.z-=travel.position.z;
  bounds.union(box);span=Math.max(span,box.max.x-box.min.x);shortest=Math.min(shortest,box.max.y);
  if(i%12===0)samples.push(snapshot())
 }
 assert(span<1&&bounds.max.y<1.84&&bounds.max.y>1.72);
 assert(run?flight>400&&both===0:flight===0&&both>300);
 for(let i=total-1;i>=0;i-=12){
  apply(i/fps,i<800?0:i<1600?(i-800)/800:1);
  assert.deepEqual(snapshot(),samples[i/12])
 }
 apply(.16,1);const loop=snapshot();apply(.16+cycle,1);
 snapshot().forEach((x,i)=>{const diff=Math.abs(x-loop[i]+(i%16===14?cycle*speed:0));delta=Math.max(delta,diff);if(/boot|thigh|shin/.test(parts[Math.floor(i/16)].name))gaitDelta=Math.max(gaitDelta,diff)});
 assert(gaitDelta<1e-10);
 const feet=sides.map(s=>s.result());
 root.position.set(4,3,2);root.rotation.y=1.113;root.visible=false;
 person.apply(0,1);assert(!root.visible&&root.rotation.y===1.113&&root.position.equals(new V(4,3,2)));
 let released=0;
 for(const [i,m] of parts.entries()){
  assert(geom[i]===m.geometry);m.geometry.addEventListener('dispose',()=>released++)
 }
 parts[0].material.addEventListener('dispose',()=>released++);
 person.dispose();person.dispose();person.apply(1,0);
 assert(released===parts.length+1&&root.children.length===0);
 return {role,q,total,fps,metres:10*speed,cycle,bounds,span,shortest,turn,feet,flight,both,nError,draws:parts.length,triangles,rewind:samples.length,gaitDelta,secondaryDelta:delta}
}
