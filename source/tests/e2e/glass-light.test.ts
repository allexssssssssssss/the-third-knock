import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Vector4,Ray,Matrix4,Euler} from 'three';
import {facetPlanes,glassLighting} from '../../src/director/glassLight';
import {createPendant} from '../../src/glasswork';
import {atmosphere} from '../../src/director/air';
import {reading,expose} from '../../src/director/thermal';
import {historyView} from '../../src/director/score';
import {openFlow} from '../../src/director/transport';
import {viewFor} from '../../src/app/experiment';
import {NIGHT} from '../../src/contracts';
import {simulate} from '../../src/sim';

for(const q of ['high','low'] as const)test(q+' / optical planes recover the back face of the scaled, rotated solid',()=>{
 const g=createPendant(q),p=g.getAttribute('position'),planes=facetPlanes(g);
 assert.ok(planes.length>=12&&planes.length<=60);
 const point=new Vector3(),world=new Matrix4(),a=new Vector3(),b=new Vector3(),c=new Vector3();
 const start=new Vector3(),centre=new Vector3(),dir=new Vector3(),rt=new Ray(),inv=new Matrix4();
 for(const plane of planes)for(let i=0;i<p.count;i++){
  const v=point.fromBufferAttribute(p,i);
  assert.ok(v.x*plane.x+v.y*plane.y+v.z*plane.z-plane.w<1e-7);
 }
 for(const [x,y,z] of [[.76,1.42,.76],[.55,.72,.55],[1,1,1],[.98,1.127,.98]]){
  world.makeRotationFromEuler(new Euler(y,1.55,x)).scale(new Vector3(x,y,z)).setPosition(.153,.32,-1.62);
  inv.copy(world).invert();
  for(let i=0;i<p.count;i+=3){
   // A point on a facet and an arbitrary point in the interior.
   start.fromBufferAttribute(p,i).add(a.fromBufferAttribute(p,i+1)).add(b.fromBufferAttribute(p,i+2)).divideScalar(3);
   centre.set(.023*Math.sin(i+1),.093+.017*Math.cos(i),.004).applyMatrix4(world);
   rt.origin.copy(start).applyMatrix4(world);
   rt.direction.subVectors(centre,rt.origin).normalize();
   let brute=Infinity;
   for(let j=0;j<p.count;j+=3){
    if(j===i)continue;
    a.fromBufferAttribute(p,j).applyMatrix4(world);
    b.fromBufferAttribute(p,j+1).applyMatrix4(world);
    c.fromBufferAttribute(p,j+2).applyMatrix4(world);
    if(rt.intersectTriangle(a,b,c,false,point))brute=Math.min(brute,point.distanceTo(rt.origin))
   }
   dir.copy(rt.origin).add(rt.direction).applyMatrix4(inv).sub(start);
   let dist=Infinity;
   for(const f of planes){
    const den=dir.x*f.x+dir.y*f.y+dir.z*f.z;
    if(den>1e-6)dist=Math.min(dist,(f.w-start.x*f.x-start.y*f.y-start.z*f.z)/den)
   }
   assert.ok(dist>0&&Math.abs(dist-brute)<2e-7,'optical path '+i+' '+dist+' != '+brute);
  }
 }
 g.dispose()
});

test('The reflected light is local to the visible side, clears on rewind, and never derives fire from haze',()=>{
 const n=simulate(NIGHT),other=simulate({...NIGHT,store:'depot'}),out=new Vector4();
 const shot=(t:number)=>{
  const v=historyView(t),w=atmosphere(v),flow=openFlow(v),heat=flow?reading(flow):undefined;
  if(flow&&heat)expose(w,flow,heat);
  return glassLighting(v,w,heat,out).toArray()
 };
 const art=shot(65),burning=shot(2.8),ruin=shot(154);
 assert.equal(art[1],0);assert.equal(art[2],0);
 assert.ok(burning[1]>0);assert.equal(ruin[1],0);assert.equal(ruin[2],1);
 let split=false;
 for(let tick=0;tick<=1800;tick+=10){
  const pair=[n,other].map(r=>{
   const v=viewFor(r,tick),frame=r.at(tick),flow={run:r,frame,phase:v.time,scale:1};
   const w=atmosphere(v,frame),heat=reading(flow);
   expose(w,flow,heat);
   const state=glassLighting(v,w,heat,out).toArray();
   assert.ok(state.every(x=>Number.isFinite(x)&&x>=0&&x<=1));
   assert.equal(glassLighting(v,{...w,haze:1,smoke:1,burn:0},{...heat,direct:0,hall:0,roof:0},out).y,0);
   return state[1]
  });
  if(Math.abs(pair[0]-pair[1])>.05)split=true
 }
 assert.equal(split,true);
 assert.deepEqual(shot(2.8),burning);assert.deepEqual(shot(65),art)
})
