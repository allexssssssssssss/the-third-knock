import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Ray,Triangle,Mesh,Vector3,Raycaster,Box3} from 'three';
import {createBoxGuest} from '../../../src/boxGuests';
import type {Features} from '../../../src/boxGuests/likeness';
import type {Quality} from '../../../src/contracts';
import {pulse} from '../../../src/director/math';
import {visitPose} from '../../../src/vision/path';

// The hand and the prop form one rigid mesh. Test both edge directions
// for transverse cuts, excluding a tangent hit at a grip vertex.
function crossing(held:Mesh,start:number){
 const g=held.geometry,p=g.attributes.position,idx=g.index!;
 const hand:Triangle[]=[],item:Triangle[]=[];
 for(let i=0;i<idx.count;i+=3){
  const v=(j:number)=>new Vector3().fromBufferAttribute(p,idx.getX(i+j));
  (idx.getX(i)<start?hand:item).push(new Triangle(v(0),v(1),v(2)))
 }
 const ray=new Ray(),target=new Vector3(),d=new Vector3();
 function cut(x:Vector3,y:Vector3,t:Triangle){
  const length=d.subVectors(y,x).length();
  ray.set(x,d.normalize());
  if(!ray.intersectTriangle(t.a,t.b,t.c,false,target))return false;
  const h=target.distanceTo(x);
  return h>1e-7&&h<length-1e-7
 }
 function through(t:Triangle,u:Triangle){
  return cut(t.a,t.b,u)||cut(t.b,t.c,u)||cut(t.c,t.a,u)
 }
 let cuts=0;
 for(const t of hand)for(const u of item)if(through(t,u)||through(u,t))cuts++;
 return cuts
}

export function inspect(role:'lady'|'usher',q:Quality){
 const {root,apply,dispose}=createBoxGuest(role,q);
 const get=(name:string)=>root.getObjectByName(name) as Mesh;
 const lady=role==='lady',head=get('portrait'),torso=get('torso');
 const m=head.userData.features as Features,p=head.geometry.attributes.position;
 const when=lady?[2.615,2.702,2.84]:[4.32,4.398,4.55];
 const ray=new Raycaster(),up=new Vector3(0,1,0);
 const neck=torso.geometry.attributes.position;
 const rim=new Box3(),sample=new Vector3();
 const top=lady?1.515:1.636;
 for(let j=0;j<neck.count;j++){
  sample.fromBufferAttribute(neck,j);
  if(Math.abs(sample.y-top)<1e-6&&Math.abs(sample.x)<.07)rim.expandByPoint(sample)
 }
 const centre=rim.getCenter(new Vector3());
 assert(Math.abs(centre.z-(lady?.019:.056))<.003);
 let overlap=Infinity,minGap=1,count=0;
 const free=get('free_hand'),held=get('hold_hand'),a=new Box3(),b=new Box3();
 const [start,end]=held.userData.grip.prop;
 const cuts=crossing(held,start);
 assert.equal(cuts,0);
 // Ring in the torso's local horizontal plane. Compare every edge,
 // including the facets between samples of the collar trim.
 const ring:Vector3[]=[];
 for(let j=0;j<neck.count;j++){
  sample.fromBufferAttribute(neck,j);
  if(Math.abs(sample.y-(lady?1.416:1.541))<1e-6)ring.push(sample.clone())
 }
 assert(ring.length>=10);
 let rimMargin=1;
 function pose(t:number,k:number){
  apply(t,k);root.updateMatrixWorld(true);
  const point=centre.clone().applyMatrix4(torso.matrixWorld);
  ray.set(point.clone().addScaledVector(up,-.18),up);
  const hit=ray.intersectObject(head,false).find(h=>h.face!.a<m.face);
  assert(hit,'neck axis misses head');
  overlap=Math.min(overlap,point.y-hit.point.y);
  const axis=torso.worldToLocal(head.getWorldPosition(sample));
  for(let j=0;j<ring.length;j++){
   const e=ring[j],f=ring[(j+1)%ring.length],dx=f.x-e.x,dz=f.z-e.z;
   rimMargin=Math.min(rimMargin,(dz*(axis.x-e.x)-dx*(axis.z-e.z))/Math.hypot(dx,dz))
  }
  a.setFromObject(free,true);b.makeEmpty();
  for(let j=start;j<end;j++)b.expandByPoint(sample.fromBufferAttribute(held.geometry.attributes.position,j).applyMatrix4(held.matrixWorld));
  minGap=Math.min(minGap,Math.max(a.min.x-b.max.x,b.min.x-a.max.x,a.min.y-b.max.y,b.min.y-a.max.y,a.min.z-b.max.z,b.min.z-a.max.z));
  count++;
  return createHash('sha256').update(p.array).update(JSON.stringify(head.matrixWorld.elements)).digest('hex')
 }
 const replay=(f:(i:number)=>string,n:number)=>{
  const hashes=Array.from({length:n+1},(_,i)=>f(i));
  for(let i=n;i>=0;i--)assert.equal(f(i),hashes[i])
 };
 replay(i=>{
  const t=i/60;
  return pose(t,lady?pulse(.73,2.65,3.81,4.65,t):pulse(1.45,3.9,4.95,5.78,t))
 },360);
 for(const t of when)replay(i=>pose(t,i/100),100);
 const phases=when.map(t=>{
  assert(visitPose(t).guestVisible);
  pose(t,1);
  const lids=[0,2].map(i=>{
   const w=(m.lids[i+1]-m.lids[i])/10;
   const low=m.lids[i]+3*w+Math.floor(w/2);
   return (p.getY(low+w)-p.getY(low))*1000
  });
  const seam=m.lips[0]+2*(q==='high'?13:9);
  const smile=(p.getY(seam)-p.getY(seam+(q==='high'?6:4)))*1000;
  return {t,lids,smile}
 });
 assert(phases[1].lids.every(mm=>mm<.4)&&phases[2].lids.every(mm=>mm>6));
 assert(phases[2].smile>phases[0].smile+1);
 pose(when[1]-.04,1);
 const w=(m.lids[1]-m.lids[0])/10;
 const margin=(i:number)=>p.getY(m.lids[i]+4*w+Math.floor(w/2))-p.getY(m.lids[i]+3*w+Math.floor(w/2));
 const difference=1000*Math.abs(margin(0)-margin(2));
 assert(difference>.4);
 assert(rimMargin>0&&overlap>0&&minGap>0,JSON.stringify({rimMargin,overlap,minGap}));
 const bytes=Object.values(head.geometry.attributes).reduce((sum,a)=>sum+a.array.byteLength,head.geometry.index!.array.byteLength);
 dispose();
 return {cuts,rimMargin,phases,difference,overlap,minGap,count,bytes,positionBytes:p.array.byteLength}
}
