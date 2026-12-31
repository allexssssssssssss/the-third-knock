import assert from 'node:assert/strict';
import {Mesh,Vector3,Raycaster,Triangle,Box3,type BufferGeometry} from 'three';
import {createHash} from 'node:crypto';
import type {Quality,View} from '../../src/contracts';
import {createBackstage} from '../../src/backstage';
import {traces} from '../../src/afterTrace';
import {createBenchTools} from '../../src/benchTools';
import {makeTools} from '../../src/benchTools/geometry';

function digest(g:BufferGeometry){
 const h=createHash('sha256');
 for(const a of Object.values(g.attributes))h.update(new Uint8Array(a.array.buffer,a.array.byteOffset,a.array.byteLength));
 return h.digest('hex')
}
const pose=(f:number):View=>({era:'opera',build:1,age:.9,fall:{stage:f,hall:0,roof:0,lamp:0},
 device:null,soot:{stage:f,hall:0,roof:0},time:0});
export function audit(q:Quality){
 const scene=createBackstage(q),root=scene.root;
 const bench=root.getObjectByName('backstage_bench')!,craft=bench.getObjectByName('bench_craft') as Mesh;
 const body=bench.getObjectByName('bench_body') as Mesh;
 const material=craft.material,meta=JSON.stringify(craft.userData),original=craft.geometry;
 const snapshot=()=>{const ids:number[]=[];root.traverse(o=>ids.push(o.id));return ids};
 const before=snapshot(),handle=createBenchTools(root,q);
 assert.ok(createBenchTools(root,q)===handle);
 const g=craft.geometry,hash=digest(g),p=g.attributes.position;
 const triangles=p.count/3,stock=original.attributes.position.count/3;
 assert.ok(triangles-stock<=(q==='high'?5000:1800),JSON.stringify({triangles,stock}));
 assert.deepEqual(Object.keys(g.attributes).sort(),Object.keys(original.attributes).sort());
 for(const [name,a] of Object.entries(g.attributes)){
  assert.equal(a.itemSize,original.attributes[name].itemSize);
  assert.equal(a.count,p.count);assert.ok(a.array.every(Number.isFinite))
 }
 assert.ok(!g.index);
 const points=Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i));
 let smallest=Infinity;
 for(let i=0;i<p.count;i+=3)smallest=Math.min(smallest,new Triangle(points[i],points[i+1],points[i+2]).getArea());
 assert.ok(smallest>1e-11,String(smallest));
 const {geometry,ranges}=makeTools(q);
 assert.equal(digest(geometry),hash);geometry.dispose();
 const bounds=ranges.map(({name,start,end})=>{
  const box=new Box3().setFromPoints(points.slice(start,end));
  assert.ok(Math.abs(box.min.y-.86)<1e-6,name+' height '+box.min.y);
  return {name,min:box.min,max:box.max}
 });
 // Convex support intervals. Any separating axis proves the two complete
 // bodies disjoint. The cross-rail shares a shoulder with the long rail.
 const gaps=[];
 const axes=[0,Math.PI/2,-.045,Math.PI/2-.045,.31,-.69,Math.PI/2-.69,-.52];
 const intervals=ranges.map(({start,end})=>axes.map(angle=>{
  let lo=Infinity,hi=-Infinity;
  for(let i=start;i<end;i++){
   const k=points[i].x*Math.cos(angle)+points[i].z*Math.sin(angle);
   lo=Math.min(lo,k);hi=Math.max(hi,k)
  }
  return [lo,hi]
 }));
 for(let i=0;i<ranges.length;i++)for(let j=0;j<i;j++){
  const gap=Math.max(...axes.map((_,k)=>{
   const [a,b]=intervals[i][k],[c,d]=intervals[j][k];
   return Math.max(a-d,c-b)
  }));
  assert.ok(gap>=-1e-6,ranges[i].name+'/'+ranges[j].name+' '+gap);
  gaps.push(gap)
 }
 const jaw=new Box3(),dog=new Box3(),worktop=new Box3(),bp=body.geometry.attributes.position;
 for(let i=0;i<bp.count;i++){
  const v=new Vector3().fromBufferAttribute(bp,i);
  if(v.y>.86+1e-5)(v.z>.36?jaw:dog).expandByPoint(v);
  if(Math.abs(v.y-.86)<1e-6)worktop.expandByPoint(v)
 }
 assert.ok(!jaw.isEmpty()&&!dog.isEmpty()&&!worktop.isEmpty());
 const trace=traces.find(t=>t.id==='bench')!;
 let edge=Infinity,vise=Infinity,peg=Infinity,approach=Infinity,maxGap=0,rays=0,rayError=0;
 const target=new Vector3(.58,.86,.35),ray=new Raycaster(),v=new Vector3();
 const steps=[];
 for(const n of [...Array.from({length:101},(_,i)=>i),75,25,0,100,0]){
  const f=n/100;
  scene.apply(pose(f),0);
  const old=craft.position.clone(),quaternion=craft.quaternion.clone(),parent=bench.position.clone();
  handle.update(f);root.updateMatrixWorld(true);
  assert.equal(craft.position.x,old.x);assert.equal(craft.position.z,old.z);
  assert.ok(quaternion.equals(craft.quaternion)&&parent.equals(bench.position));
  assert.ok(craft.geometry===g&&craft.material===material);
  const t=target.clone().applyMatrix4(bench.matrixWorld);
  if(!n)assert.ok(t.distanceTo(new Vector3(trace.x,trace.y,trace.z))<1e-6);
  const box=new Box3();
  for(const a of points){
   v.copy(a).applyMatrix4(craft.matrix);box.expandByPoint(v);
   edge=Math.min(edge,v.x-worktop.min.x,worktop.max.x-v.x,v.z-worktop.min.z,worktop.max.z-v.z);
   approach=Math.min(approach,Math.hypot(v.x-target.x,v.z-target.z))
  }
  maxGap=Math.max(maxGap,Math.abs(box.min.y-worktop.max.y));
  // Positive axial separation for the whole swept set, including the
  // actual jaw rather than the AABB of the bench and its saw-horse.
  vise=Math.min(vise,jaw.min.z-box.max.z);peg=Math.min(peg,box.min.x-dog.max.x);
  for(const eye of [new Vector3(.58,1.56,.35),new Vector3(1.34,1.52,.68),new Vector3(.21,1.46,1.21)]){
   eye.applyMatrix4(bench.matrixWorld);
   ray.set(eye,t.clone().sub(eye).normalize());
   const hit=ray.intersectObjects([body,craft],false)[0];
   assert.ok(hit?.object===body,'ray '+n);
   rayError=Math.max(rayError,hit.point.distanceTo(t));rays++
  }
  handle.apply(false);assert.ok(craft.geometry===original&&craft.position.distanceTo(old)<1e-10);
  handle.apply(true);assert.ok(craft.geometry===g);
  steps.push([f,craft.position.x,craft.position.y,craft.position.z,craft.rotation.y])
 }
 assert.ok(Math.min(edge,vise,peg)>0&&maxGap<1e-6&&rayError<1e-6,JSON.stringify({edge,vise,peg,maxGap,rayError}));
 assert.deepEqual(snapshot(),before);assert.equal(meta,JSON.stringify(craft.userData));
 assert.equal(digest(g),hash);
 let freed=0;g.addEventListener('dispose',()=>freed++);
 handle.dispose();handle.dispose();assert.equal(freed,1);assert.ok(craft.geometry===original);
 const again=createBenchTools(root,q);assert.equal(digest(craft.geometry),hash);
 scene.apply(pose(1),0);again.update(1);again.dispose();
 assert.ok(craft.geometry===original&&Math.abs(craft.position.y-.005)<1e-9);
 const auto=createBenchTools(root,q);
 let released=0;craft.geometry.addEventListener('dispose',()=>released++);
 scene.dispose();auto.dispose();assert.equal(released,1);
 return {q,triangles,stock,delta:triangles-stock,hash,smallest,bounds,pairs:gaps.length,minGapExcludingJoint:Math.min(...gaps.slice(1)),
  edge,vise,peg,approach,maxGap,rayError,rays,freed,released,steps}
}
