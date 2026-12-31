import assert from 'node:assert/strict';
import * as T from 'three';
import {createJoiners} from '../../src/joiners';
import type {Quality} from '../../src/contracts';

// Check what is actually submitted: transforms, opacity, uniforms and the
// contents (including normals) of all streaming geometry, even off-screen.
export function scrub(q:Quality){
 const {root,apply,dispose}=createJoiners(q);
 try{
  const mesh=(name:string)=>root.getObjectByName(name) as T.Mesh<T.BufferGeometry,T.Material>;
  const objects:T.Object3D[]=[],materials=new Set<T.Material>();
  const streams:T.BufferAttribute[]=[];
  root.traverse(o=>{
   objects.push(o);
   if(o instanceof T.Mesh){
    materials.add(o.material);
    for(const a of Object.values(o.geometry.attributes) as T.BufferAttribute[])
     if(a.usage===T.DynamicDrawUsage)streams.push(a)
   }
  });
  function snapshot(){
   const a:number[]=[];
   for(const m of objects)a.push(...m.matrixWorld.elements,+m.visible);
   for(const m of materials){
    a.push(m.opacity);
    for(const field of ['look','other','cut']){
     const u=m.userData[field];
     if(u)a.push(...u.toArray())
    }
   }
   for(const b of streams)a.push(...b.array);
   return new Float64Array(a)
  }
  // Infer the line of sight of EACH painted iris from the eye surface and
  // shader displacement. The socket plane is in mm and the eye radius 12 mm.
  const eyes=['planeMan','gauge'].map(id=>{
   const head=mesh(id+'.portrait'),eye=mesh(id+'.eyes'),p=eye.geometry.attributes.position;
   const uv=eye.geometry.attributes.uv,pt=new T.Vector3();
   const sockets=[-1,1].map(side=>{
    const hot=new T.Vector3();let total=0;
    for(let j=0;j<p.count;j++){
     if(p.getX(j)*side<0)continue;
     const w=Math.exp(-.105*(uv.getX(j)**2+uv.getY(j)**2));
     hot.addScaledVector(pt.fromBufferAttribute(p,j),w);total+=w
    }
    hot.multiplyScalar(1/total);hot.z-=.012;
    return hot
   });
   return {id,head,eye,sockets,work:0,atWork:0,peer:0,atPeer:0,checks:0}
  });
  const aim=new T.Vector3(),spot=new T.Vector3(),view=new T.Vector3(),base=new T.Vector3();
  const blade=mesh('mouth'),check=mesh('gauge.R.hand');
  let values=0,comparisons=0;
  for(let i=0;i<=480;i++){
   const t=i/60;
   apply(t);
   const a=snapshot();
   apply(((i*197+79)%479)/60+(i%2?-16:24));apply(t);
   const b=snapshot();values=b.length;
   assert.equal(a.length,b.length);
   for(let j=0;j<a.length;j++)if(!Number.isFinite(a[j])||a[j]!==b[j])assert.fail(q+' '+t+' slot '+j);
   comparisons+=a.length;
   const cut=(t>.32&&t<1.19)||(t>2.1&&t<2.89)||(t>3.78&&t<4.94);
   const exchange=t>=6.29&&t<=6.45;
   if(!cut&&!exchange)continue;
   for(const [j,o] of eyes.entries()){
    const {eye,sockets}=o,u=eye.material.userData;
    if(u.look.x>.18)continue;
    if(exchange){
     const other=eyes[1-j];
     spot.lerpVectors(other.sockets[0],other.sockets[1],.5).applyMatrix4(other.eye.matrixWorld)
    }else if(j===0)blade.getWorldPosition(spot);
    else check.getWorldPosition(spot);
    for(const [side,loc] of sockets.entries()){
     const iris=(side&&u.other)||u.look;
     const x=iris.z/12,y=-iris.y/12;
     base.copy(loc).applyMatrix4(eye.matrixWorld);
     aim.subVectors(spot,base).normalize();
     view.set(x,y,Math.sqrt(Math.max(0,1-x*x-y*y))).transformDirection(eye.matrixWorld);
     const angle=view.angleTo(aim)*180/Math.PI;
     assert.ok(Number.isFinite(angle));o.checks++;
     if(cut&&angle>o.work){o.work=angle;o.atWork=t}
     if(exchange&&angle>o.peer){o.peer=angle;o.atPeer=t}
    }
   }
  }
  return {q,samples:481,values,comparisons,eyeDegrees:eyes.map(({id,work,atWork,peer,atPeer,checks})=>({id,work,atWork,peer,atPeer,checks}))}
 }finally{dispose()}
}
