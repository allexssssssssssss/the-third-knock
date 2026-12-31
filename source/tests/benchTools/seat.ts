import assert from 'node:assert/strict';
import {Mesh,Vector3} from 'three';
import {createBackstage} from '../../src/backstage';
import {createBenchSupport} from '../../src/benchSupport';
import {createBenchTools} from '../../src/benchTools';
import {makeTools} from '../../src/benchTools/geometry';
import type {Quality} from '../../src/contracts';

export function seat(q:Quality,withSupport:boolean,baseline=false){
 const scene=createBackstage(q),root=scene.root;
 const support=withSupport?createBenchSupport(root,q):null;
 const tools=createBenchTools(root,q);
 const craft=root.getObjectByName('bench_craft') as Mesh;
 const body=root.getObjectByName('bench_body') as Mesh;
 const {geometry,ranges}=makeTools(q);geometry.dispose();
 const pos=craft.geometry.attributes.position;
 // Recover the individual lofts in the plane's own millimetre frame.
 let i=ranges.find(r=>r.name==='plane')!.start;
 const parts=[108,108,20,12,20,28,124,q==='high'?284:122].map(n=>
  Array.from({length:3*n},()=>new Vector3().fromBufferAttribute(pos,i++).sub(new Vector3(.08,.86,.171))
   .applyAxisAngle(new Vector3(0,1,0),.31).multiplyScalar(1000)));
 const [cheekA,cheekB,rear,bed,iron,key,palm,button]=parts;
 const axis=(p:Vector3)=>(p.x-.7*p.y)/Math.hypot(1,.7);
 const min=(p:Vector3[])=>Math.min(...p.map(v=>v.y));
 const max=(p:Vector3[])=>Math.max(...p.map(v=>v.y));
 const gap=Math.min(...iron.map(axis))-Math.max(...key.map(axis));
 const bedGap=Math.min(...bed.map(axis))-Math.max(...iron.map(axis));
 const flat=[cheekA,cheekB,rear,bed].map(min);
 const eps=.00015;
 const contact=key.filter(p=>Math.abs(axis(p)-Math.min(...iron.map(axis)))<eps);
 if(!baseline){
  assert.ok(Math.abs(gap)<eps,String(gap));
  for(const height of [4,61,73])for(const side of [-1,1])
   assert.ok(contact.some(p=>Math.abs(p.y-height)<eps&&side*p.z>15&&side*p.z<21.5))
 }
 assert.ok([bedGap,min(palm)-max(rear),min(button)-max(bed),...flat].every(v=>Math.abs(v)<eps));
 assert.ok(Math.abs(min(key)-4)<eps);
 let err=0;
 for(let n=0;n<=100;n++){
  const f=n/100;
  scene.apply({era:'opera',age:.9,build:1,time:0,device:null,fall:{stage:f,hall:0,lamp:0,roof:0},soot:{hall:0,stage:f,roof:0}},0);
  support?.update(f);tools.update(f);root.updateMatrixWorld(true);
  const a=body.geometry.attributes.position;
  const top=new Vector3().fromBufferAttribute(a,0);
  for(let k=1;k<36;k++)if(a.getY(k)>top.y)top.fromBufferAttribute(a,k);
  assert.ok(Math.abs(top.y-.86)<1e-6);
  for(const v of bed.filter(p=>Math.abs(p.y)<eps)){
   const world=craft.localToWorld(v.clone().multiplyScalar(.001).applyAxisAngle(new Vector3(0,1,0),-.31).add(new Vector3(.08,.86,.171)));
   err=Math.max(err,Math.abs(body.worldToLocal(world).y-top.y)*1000)
  }
 }
 assert.ok(err<eps);
 tools.dispose();support?.dispose();scene.dispose();
 return {q,withSupport,poses:101,gapMm:gap,bedGapMm:bedGap,keyHeightMm:min(key),flatMm:flat,maxSupportErrorMm:err,epsMm:eps}
}
