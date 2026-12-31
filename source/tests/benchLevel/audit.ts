import assert from 'node:assert/strict';
import {Box3,Mesh,Vector3 as V,Triangle,PerspectiveCamera,Raycaster,Matrix4,type Group} from 'three';
import {createBackstage} from '../../src/backstage';
import {createBenchSupport} from '../../src/benchSupport';
import {createBenchTools} from '../../src/benchTools';
import {createBenchLevel} from '../../src/benchLevel';
import type {Quality,View} from '../../src/contracts';
const pose=(f:number):View=>({era:'opera',age:.9,build:1,time:0,device:null,fall:{stage:f,hall:0,lamp:0,roof:0},soot:{hall:0,stage:f,roof:0}});
const eye=new V(-4.52,2.39,-18.48);
const mark=new V(0,.02546,-.019);
export function lens(body:Mesh,fov:number){
 const cam=new PerspectiveCamera(fov,16/9,.028,85);
 cam.position.copy(eye);cam.lookAt(body.localToWorld(new V(0,.86,0)));cam.updateMatrixWorld();return cam
}
const pixel=(p:V,c:PerspectiveCamera)=>{
 const v=p.clone().project(c);return [(1+v.x)*640,(1-v.y)*360]
};
type Draw=(body:Mesh,craft:Mesh,frame:Group,f:number)=>void;
export function audit(q:Quality,draw?:Draw){
 const stage=createBackstage(q),host=stage.root,bench=host.getObjectByName('backstage_bench')!;
 const body=bench.getObjectByName('bench_body') as Mesh,craft=bench.getObjectByName('bench_craft') as Mesh;
 const support=createBenchSupport(host,q),tools=createBenchTools(host,q);
 const install=()=>createBenchLevel(host,q);
 const h=install(),frame=h.root;
 assert.ok(h===install()&&!frame.visible);
 const stock=frame.getObjectByName('level_stock') as Mesh,bob=frame.getObjectByName('level_bob') as Mesh;
 const cord=frame.getObjectByName('level_thread') as Mesh,hang=cord.parent!;
 const ms=[stock,cord,bob],gs=ms.map(o=>o.geometry);
 let triangles=0,freed=0;
 frame.traverse(o=>{assert.ok(o.userData.evidence==='invented'&&o.userData.basis);if(o instanceof Mesh){
  assert.ok(ms.includes(o)&&!o.material.map&&!o.material.transparent&&!o.castShadow);
  const a=(o as Mesh).geometry.attributes;
  for(const att of Object.values(a))assert.ok(att.array.every(Number.isFinite));
  triangles+=a.position.count/3;
  const v=(i:number)=>new V().fromBufferAttribute(a.position,i);
  for(let i=0;i<a.position.count;i+=3)assert.ok(new Triangle(v(i),v(i+1),v(i+2)).getArea()>1e-12);
  for(const resource of [o.geometry,o.material])resource.addEventListener('dispose',()=>freed++)
 }});
 assert.ok(triangles<=(q==='high'?4500:1900),String(triangles));
 const stockBox=stock.geometry.boundingBox!;
 const edge=Math.min(.36+stockBox.min.z+frame.position.z,.96-frame.position.x-stockBox.max.x);
 assert.ok(edge>.02);
 const cp=cord.geometry.boundingBox!,bp=bob.geometry.boundingBox!;
 assert.ok(Math.abs(cp.max.y)<1e-8&&Math.abs(cp.min.y-bp.max.y)<1e-8&&Math.abs(bp.min.y+.192)<1e-8);
 const point=new V(),v=new V(),ray=new Raycaster(),samples:number[][]=[],projections:{f:number;fov:number;mark:number[];tip:number[];shift:number;area:number;facing:number;diffuseProxy:number;threadHit:string;bobHit:string;markHit:string}[]=[];
 let maxAngleError=0,maxOffsetError=0,maxTipError=0,maxSoleError=0,minTool=Infinity,minBody=Infinity;
 let minLip=Infinity,minBack=Infinity,minSide=Infinity,maxCordError=0,traceRays=0;
 const set=(f:number,a=1)=>{
  stage.apply(pose(f),1);support.update(f);tools.update(f);h.update(a);host.updateMatrixWorld(true)
 };
 const offset=()=>hang.localToWorld(new V(0,bp.min.y,0));
 const project=(f:number)=>{
  const tip=offset(),line=frame.localToWorld(mark.clone());
  const all:Mesh[]=[];host.traverseVisible(o=>{if(o instanceof Mesh)all.push(o)});
  const hit=(p:V)=>{
   ray.set(eye,p.clone().sub(eye).normalize());
   return ray.intersectObjects(all,false)[0]?.object.name
  };
  const threadHit=hit(hang.localToWorld(new V(0,-.101,0))),bobHit=hit(hang.localToWorld(new V(0,-.165,0)));
  const markHit=hit(frame.localToWorld(new V(0,.017,-.029)));
  assert.equal(threadHit,cord.name);assert.equal(bobHit,bob.name);assert.equal(markHit,stock.name);
  for(const fov of [36,39,42]){
   const cam=lens(body,fov),a=pixel(line,cam),b=pixel(tip,cam);
   const shift=Math.hypot(a[0]-b[0],a[1]-b[1]);
   const bounds=new Box3();
   let facing=0,area=0,brightness=0;
   for(const m of ms){
    const {position,normal,color}=m.geometry.attributes;
    for(let i=0;i<position.count;i+=3){
     const pv=[i,i+1,i+2].map(j=>{
      const w=m.localToWorld(new V().fromBufferAttribute(position,j));bounds.expandByPoint(w.clone().project(cam));return w
     });
     const n=new V().fromBufferAttribute(normal,i).transformDirection(m.matrixWorld);
     if(n.dot(eye.clone().sub(pv[0]))<=0)continue;
     const [[x,y],[u,b],[r,t]]=pv.map(w=>pixel(w,cam));
     const size=Math.abs((u-x)*(t-y)-(b-y)*(r-x))/2;
     const cosine=n.dot(new V(-5,11,-14).normalize());
     area+=size;facing+=size*Number(cosine>0);
     brightness+=size*(.16+.84*Math.max(0,cosine))*(.2126*color.getX(i)+.7152*color.getY(i)+.0722*color.getZ(i))
    }
   }
   assert.ok(Math.max(Math.abs(bounds.min.x),Math.abs(bounds.min.y),Math.abs(bounds.max.x),Math.abs(bounds.max.y))<1,JSON.stringify(bounds));
   if(!f)assert.ok(shift<.1);if(f===1)assert.ok(shift>9);
   projections.push({f,fov,mark:a,tip:b,shift,area,facing:facing/area,diffuseProxy:brightness/area,threadHit,bobHit,markHit})
  }
  draw?.(body,craft,frame,f)
 };
 // The rear plate and the bearing lands are separate. At rest the
 // dark stroke lies on the upper surface directly under the apex.
 const attr=stock.geometry.attributes.position;
 for(const x of [-.132,.132]){
  ray.set(new V(x,-.01,0),new V(0,1,0));
  const probe=new Mesh(stock.geometry,stock.material);assert.ok(attr.count>0);
  assert.ok(Math.abs(ray.intersectObject(probe,false)[0].point.y)<1e-8)
 }
 const original=body.geometry;
 const upper=original.attributes.position;
 const top=Math.max(...Array.from({length:36},(_,i)=>upper.getY(i)));
 const shelf=new Box3(),temp=new Box3();
 function separation(mesh:Mesh,matrix:Matrix4,skipDeck:boolean){
  let gap=Infinity;
  const p=mesh.geometry.attributes.position;
  for(let i=0;i<p.count;i+=3){
   temp.makeEmpty();
   for(let j=0;j<3;j++)temp.expandByPoint(point.fromBufferAttribute(p,i+j).applyMatrix4(matrix));
   if(skipDeck&&temp.max.y<=top+.000001)continue;
   gap=Math.min(gap,Math.max(temp.min.x-shelf.max.x,shelf.min.x-temp.max.x,temp.min.z-shelf.max.z,shelf.min.z-temp.max.z))
  }
  return gap
 }
 const id=new Matrix4();
 for(let n=0;n<=100;n++){
  const f=n/100;set(f);
  assert.ok(frame.visible&&ms.every((m,i)=>m.geometry===gs[i]));
  const origin=hang.getWorldPosition(new V()),tip=offset(),line=frame.localToWorld(mark.clone());
  const left=body.localToWorld(new V(-.132,top,-.298)),right=body.localToWorld(new V(.132,top,-.298));
  const axis=right.clone().sub(left).normalize();
  const angle=Math.asin(axis.y)*180/Math.PI,mm=tip.clone().sub(line).dot(axis)*1000;
  const {offsetMm,angleDeg}=h.reading();
  maxAngleError=Math.max(maxAngleError,Math.abs(angle-angleDeg));
  maxOffsetError=Math.max(maxOffsetError,Math.abs(mm-offsetMm));
  maxTipError=Math.max(maxTipError,tip.distanceTo(origin.clone().add(new V(0,-.192,0)))*1000);
  maxCordError=Math.max(maxCordError,Math.abs(origin.distanceTo(cord.localToWorld(new V(0,cp.min.y,0)))*1000-143));
  assert.ok(n?offsetMm>0&&angleDeg<0:Math.abs(offsetMm)<1e-8);
  samples.push([f,angleDeg,offsetMm]);
  for(const x of [-.132,.132]){
   const foot=frame.localToWorld(new V(x,stockBox.min.y,0));
   maxSoleError=Math.max(maxSoleError,1000*Math.abs(body.worldToLocal(foot).y-top))
  }
  shelf.copy(stockBox).translate(frame.position);
  minTool=Math.min(minTool,separation(craft,craft.matrix,false));
  minBody=Math.min(minBody,separation(body,id,true));
  // All moving vertices stay in front of the backing. Struts and crown
  // start at z=+5 mm, the pale insert at +4 mm. Lip ends at 25.46 mm.
  for(const m of [bob,cord]){
   const p=m.geometry.attributes.position;
   for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i).applyMatrix4(hang.matrix);
    minLip=Math.min(minLip,v.y-.02546);minBack=Math.min(minBack,.004-v.z);
    minSide=Math.min(minSide,.163-Math.abs(v.x))
   }
  }
  const corner=body.localToWorld(new V(.58,.86,.35));
  for(const pos of [eye,body.localToWorld(new V(.58,1.56,.35)),body.localToWorld(new V(1.34,1.52,.68))]){
   ray.set(pos,corner.clone().sub(pos).normalize());
   assert.equal(ray.intersectObjects(ms,false).length,0);traceRays++
  }
  if(n===0||n===50||n===100)project(f)
 }
 assert.ok(maxAngleError<1e-8&&Math.max(maxOffsetError,maxCordError,maxTipError,maxSoleError)<.001);
 assert.ok(Math.min(minTool,minBody,minLip,minBack,minSide)>0,JSON.stringify({minTool,minBody,minLip,minBack}));
 for(const n of [0,100,27,83,27,0]){
  for(const a of [0,.5,1,.5,0]){
   set(n/100,a);assert.equal(frame.visible,a>0);
   assert.ok(Math.abs(frame.position.y-top-.105*(1-a))<1e-7);
   assert.equal(h.reading().offsetMm,samples[n][2]);
   let calls=0;frame.traverseVisible(o=>{if(o instanceof Mesh)calls++});
   assert.equal(calls,a?3:0)
  }
 }
 // Rotate the stock independently of the timeline. Cross-slope alone
 // must yield zero, rising +X must send the tip toward -X.
 set(0);bench.rotation.set(.035,0,0);h.update(1);
 assert.ok(Math.abs(h.reading().offsetMm)<1e-8);
 bench.rotation.set(0,0,.07);h.update(1);
 assert.ok(Math.abs(h.reading().offsetMm+192*Math.sin(.07))<1e-9);
 h.dispose();h.dispose();assert.equal(freed,6);assert.ok(!frame.parent);
 const again=install();assert.ok(!again.root.visible);
 set(0);again.update(1);assert.ok(Math.abs(again.reading().offsetMm)<1e-8);
 const other=createBenchLevel(host,q==='high'?'low':'high');
 assert.ok(!again.root.parent&&!other.root.visible);
 tools.dispose();support.dispose();stage.dispose();assert.ok(!other.root.parent);other.dispose();
 return {q,triangles,edge,minTool,minBody,minBack,minLip,minSide,maxSoleError,maxAngleError,maxOffsetError,
  maxTipError,maxCordError,traceRays,freed,projections,samples}
}
