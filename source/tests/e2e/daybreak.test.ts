import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createTheatre} from '../../src/theatre';
import type {Quality} from '../../src/contracts';
import {GRAVITY_MPS2} from '../../src/kinetics';
import {Daybreak,daybreakDuration,daybreakShot} from '../../src/director/daybreak';
import {Lens} from '../../src/director/camera';
import {Fracture,releaseTimes} from '../../src/director/fracture';
import {historyView} from '../../src/director/score';

const close=(a:number,b:number,eps=1e-5)=>assert.ok(Math.abs(a-b)<eps,`${a} ≈ ${b}`);
const time=143.8;
function fixture(q:Quality){
 const theatre=createTheatre(q),v=historyView(time),root=theatre.root;
 const wreck=new Fracture(root,q);
 theatre.apply(v);wreck.apply(releaseTimes(v),540);root.add(wreck.root);
 root.updateMatrixWorld(true);
 const day=new Daybreak(root,q,{value:null});
 return {root,day,dispose(){day.dispose();wreck.dispose();theatre.dispose()}}
}
function shotState(day:Daybreak,t:number){
 day.apply(t);day.root.updateMatrixWorld(true);
 const values:number[]=[];
 day.root.traverse(node=>{
  if(!(node instanceof T.Mesh))return;
  values.push(+node.visible,...node.matrixWorld.elements);
  if(node instanceof T.InstancedMesh)values.push(node.count,...node.instanceMatrix.array);
  for(const a of Object.values(node.geometry.attributes) as T.BufferAttribute[]){
   if(a.usage===T.DynamicDrawUsage)values.push(...a.array)
  }
 });
 assert.ok(values.every(Number.isFinite));return values
}

// Compare the regions swept by the rails and the flying splinters with the
// triangle soup of the cold theatre. This includes the tipped velvet
// debris that a grid of single-sided vertical rays can miss.
const envelope=[
 new T.Box3(new T.Vector3(-4.25,0,-1.64),new T.Vector3(4.25,.3,-1.09)),
 new T.Box3(new T.Vector3(-4.25,.3,-1.64),new T.Vector3(4.25,13.28,-.966)),
 new T.Box3(new T.Vector3(-2,0,-1.96),new T.Vector3(2,11.4,-1.54)),
 new T.Box3(new T.Vector3(-4.9,0,-1.135),new T.Vector3(-2,11.8,-.79)),
 new T.Box3(new T.Vector3(2,0,-1.135),new T.Vector3(4.9,11.8,-.79))
];
function obstacles(root:T.Group){
 const m=new T.Matrix4(),b=new T.Box3(),tri=new T.Triangle();
 const objects:T.Mesh[]=[];
 root.traverseVisible(obj=>{
  if(!(obj instanceof T.Mesh)||obj.name==='stage_floor')return;
  objects.push(obj);
  const g=obj.geometry as T.BufferGeometry;
  g.computeBoundingBox();
  const index=g.getIndex(),p=g.getAttribute('position');
  const point=(v:T.Vector3,i:number)=>v.fromBufferAttribute(p,index?index.getX(i):i).applyMatrix4(m);
  for(let j=0;j<(obj instanceof T.InstancedMesh?obj.count:1);j++){
   if(obj instanceof T.InstancedMesh){obj.getMatrixAt(j,m);m.premultiply(obj.matrixWorld)}
   else m.copy(obj.matrixWorld);
   b.copy(g.boundingBox!).applyMatrix4(m);
   if(!envelope.some(region=>b.intersectsBox(region)))continue;
   for(let i=0;i<(index?index.count:p.count);i+=3){
    point(tri.a,i);point(tri.b,i+1);point(tri.c,i+2);
    assert.ok(!envelope.some(region=>region.intersectsTriangle(tri)),obj.name+' '+j+' '+i)
   }
  }
 });
 return objects
}

for(const q of ['low','high'] as const){
 test(q+' / actual suspension, free-flight continuity, raked landing and second contact',()=>{
  const {day,root,dispose}=fixture(q);
  try{
   const floor=root.getObjectByName('stage_floor')!;
   const ray=new T.Raycaster();
   for(const piece of day.spans){
    const {support,release,hit,slap,stop}=piece;
    close(support.rod.y,19.13);close(support.stay.y,12.2);
    close(support.rod.x,3.1*support.side);close(support.stay.z,-3.02);
    assert.ok(piece.joint<release&&release<hit&&hit<slap&&slap<stop&&stop<3.5);
    const heel=(t:number)=>new T.Vector3().applyMatrix4(piece.at(t));
    const toe=(t:number)=>new T.Vector3(-support.side*piece.length,0,0).applyMatrix4(piece.at(t));
    const centre=(t:number)=>{piece.at(t);return piece.centre.clone()};
    close(heel(0).distanceTo(heel(release)),0);
    assert.ok(toe(0).y-toe(piece.joint).y>.39);
    const dt=1e-5,a=centre(release),vin=a.clone().sub(centre(release-dt)).divideScalar(dt);
    const vout=centre(release+dt).sub(a).divideScalar(dt);
    close(vin.distanceTo(vout),0,.0002);
    const accel=centre(release+.6).add(centre(release+.2))
     .addScaledVector(centre(release+.4),-2).divideScalar(.04);
    close(accel.x,0);close(accel.z,0);close(accel.y,-GRAVITY_MPS2);
    for(const site of [piece.impact,piece.heel]){
     ray.set(site.clone().setY(1.2),new T.Vector3(0,-1,0));
     const h=ray.intersectObject(floor,false)[0];close(h.point.distanceTo(site),0);
    }
    close(toe(hit).distanceTo(piece.impact),0);
    close(toe(slap+.04).distanceTo(piece.impact),0);
    close(heel(slap).distanceTo(piece.heel),0);
    assert.ok(piece.height(heel(slap+.035))>0);
    close(heel(stop).distanceTo(piece.heel),0);
    for(const event of [hit,slap,stop]){
     assert.ok(heel(event-dt).distanceTo(heel(event+dt))<.0006);
     assert.ok(toe(event-dt).distanceTo(toe(event+dt))<.0006)
    }
   }
  }finally{dispose()}
 });
 test(q+' / 553 samples clear the walls, damaged stage, other half and floor',()=>{
  const {day,root,dispose}=fixture(q);
  try{
   day.apply(0);
   const visible=obstacles(root);
   assert.ok(visible.some(o=>o.name==='stage_fly_grid'));
   assert.ok(visible.some(o=>o.name==='debris_velvet_slats'));
   const p=new T.Vector3(),m=new T.Matrix4();
   const chips=day.root.getObjectByName('daybreak_chips') as T.InstancedMesh;
   const points=chips.geometry.getAttribute('position');
   const dust=day.root.getObjectByName('daybreak_cold_ash') as T.InstancedMesh;
   let maxCalls=0,maxTris=0,minFloor=Infinity,minSide=Infinity,minZ=Infinity,maxZ=-Infinity,maxY=0,maxX=0,near=-Infinity;
   for(let i=0;i<=552;i++){
    const t=i/120;
    day.apply(t);day.root.updateMatrixWorld(true);
    let calls=0,tris=0;
    day.root.traverseVisible(o=>{
     if(!(o instanceof T.Mesh))return;
     calls++;
     const g=o.geometry as T.BufferGeometry;
     tris+=(g.index?.count??g.getAttribute('position').count)/3*(o instanceof T.InstancedMesh?o.count:1)
    });
    maxCalls=Math.max(maxCalls,calls);maxTris=Math.max(maxTris,tris);
    if(i===0||i===552)assert.equal(dust.visible,false);
    if(i===370)assert.ok(dust.visible&&dust.count>0);
    for(let j=0;j<chips.count;j++){
     chips.getMatrixAt(j,m);
     let gap=Infinity;
     for(let k=0;k<points.count;k++){
      p.fromBufferAttribute(points,k).applyMatrix4(m);
      assert.ok(envelope[p.z<-1.24?2:p.x<0?3:4].containsPoint(p));
      gap=Math.min(gap,day.spans[0].height(p))
     }
     assert.ok(gap>-.000001);
     if(i===552)close(gap,0)
    }
    for(const half of day.spans){
     const side=half.support.side;
     const mesh=day.root.getObjectByName('daybreak_rail_'+(side>0?'right':'left')) as T.Mesh;
     const attr=mesh.geometry.getAttribute('position');
     let gap=Infinity;
     for(let k=0;k<attr.count;k++){
      p.fromBufferAttribute(attr,k).applyMatrix4(mesh.matrixWorld);
      gap=Math.min(gap,half.height(p));minSide=Math.min(minSide,side*p.x);
      // Both suspensions stop outboard of their shoes. Leave their
      // bearings before sweeping underneath them at deck level.
      if(p.y>11.54)assert.ok(side*p.x<=Math.abs(half.support.shoe.x)+1e-5);
      minZ=Math.min(minZ,p.z);maxZ=Math.max(maxZ,p.z);maxY=Math.max(maxY,p.y);
      maxX=Math.max(maxX,Math.abs(p.x));near=Math.max(near,p.z-p.y/24)
     }
     minFloor=Math.min(minFloor,gap);
     if(t>=half.hit)close(gap,0,1e-5);
     else assert.ok(gap>0)
    }
   }
   assert.ok(minFloor>=-1e-6&&minSide>=-1e-6);
   assert.ok(minZ>-1.64&&maxZ<-.966&&maxY<13.28&&maxX<4.25);
   assert.ok(near+.3/24<-1.09);
   assert.ok(maxCalls<=6&&maxTris<=(q==='high'?6000:3900));
   assert.equal(chips.count,q==='high'?42:21)
  }finally{dispose()}
 });
 test(q+' / reversible curtain cut, one camera, direct seek, finite stop and repeated disposal',()=>{
  const {root,day,dispose}=fixture(q);
  const cloth=['scorched_drapery','stage_borders_canvas'].map(n=>root.getObjectByName(n) as T.Mesh);
  const original=cloth.map(o=>o.geometry),source=original.map(g=>g.getAttribute('position').array.slice());
  const originalMaterials=cloth.map(m=>m.material);
  const unchanged=()=>cloth.forEach((mesh,i)=>{
   assert.equal(mesh.geometry,original[i]);assert.equal(mesh.material,originalMaterials[i]);
   assert.deepEqual(mesh.geometry.getAttribute('position').array,source[i])
  });
  try{
   assert.equal(day.root.userData.evidence,'invented');
   assert.equal(day.root.visible,false);unchanged();
   const a=shotState(day,2.72),cut=cloth.map(m=>m.geometry);
   const fabricTris=(list:T.BufferGeometry[])=>list.reduce((n,g)=>n+g.getAttribute('position').count/3,0);
   assert.ok(fabricTris(cut)-fabricTris(original)<=(q==='high'?820:420));
   const retained=(g:T.BufferGeometry)=>{
    const p=g.getAttribute('position'),out:number[]=[];
    for(let i=0;i<p.count;i++)if(p.getZ(i)<-5)out.push(p.getX(i),p.getY(i),p.getZ(i));
    return out
   };
   assert.deepEqual(retained(cut[1]),retained(original[1]));
   for(let i=0;i<2;i++)assert.notEqual(cut[i],original[i]);
   const b=shotState(day,daybreakDuration);
   assert.deepEqual(shotState(day,84),b);assert.notDeepEqual(a,b);
   assert.deepEqual(shotState(day,2.72),a);
   const intact=shotState(day,0);
   assert.deepEqual(shotState(day,-1),intact);
   day.apply();unchanged();assert.equal(day.root.visible,false);
   assert.deepEqual(shotState(day,2.72),a);
   cloth.forEach((m,i)=>assert.equal(m.geometry,cut[i]));
   const lens=new Lens();
   for(const [w,h] of [[1024,576],[800,600],[390,844]]){
    assert.deepEqual(daybreakShot(0,true,w/h),daybreakShot(4.6,true,w/h));
    for(const stable of [true,false])for(const t of [0,.95,1.4,1.9,2.3,2.5,2.75,3.2,4.6]){
     lens.set(daybreakShot(t,stable,w/h),w,h);
     for(const half of day.spans){
      half.at(t);
      assert.ok(lens.project(half.centre.toArray()).on,'outside frame '+w+' '+stable+' '+t)
     }
    }
   }
   day.dispose();day.dispose();unchanged();
   day.apply(1);assert.equal(day.root.visible,false);unchanged()
  }finally{dispose()}
 })
}
