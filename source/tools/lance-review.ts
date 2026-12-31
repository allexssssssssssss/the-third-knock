// Independent A11 acceptance. Run with node --import tsx tools/lance-review.ts
// Reads the final surfaces. Only the review folder receives output.
import * as T from 'three';
import {mkdirSync,writeFileSync} from 'node:fs';
import type {Quality} from '../src/contracts';
import {createLance} from '../src/lance';
import {createStreet} from '../src/street';
import {jets} from '../src/street/street';

import {arcPoint} from '../src/director/streams';
import {streetAt} from '../src/director/streetTime';
import {historyView} from '../src/director/score';
import {Neighbours} from '../src/director/neighbours';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

import {outfit,route} from '../src/director/hoseLine';
const out='evidence/codex/c36-lance-review-after';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const mm=(n:number)=>+(n*1000).toFixed(3);
const deg=(n:number)=>+(n*180/Math.PI).toFixed(3);
const fmt=(v:T.Vector3)=>v.toArray().map(n=>+n.toFixed(5));
const file=(name:string,data:unknown)=>writeFileSync(out+'/'+name+'.json',JSON.stringify(data,null,2)+'\n');
const awake=streetAt({view:historyView(122.75)});
const world=(o:T.Object3D,x=0,y=0,z=0)=>V(x,y,z).applyMatrix4(o.matrixWorld);
const obj=(root:T.Object3D,name:string)=>{const o=root.getObjectByName(name);assert.ok(o,name);return o};
const mesh=(root:T.Object3D,name:string)=>{const o=obj(root,name);assert.ok(o instanceof T.Mesh);return o};
type Face=T.Triangle;
type Leaf={key:string;points:T.Vector3[];faces:Face[];box:T.Box3};

function leaves(o:T.Object3D,only?:Set<string>){
 const chunks=new Map<string,Leaf>();
 o.traverseVisible(m=>{
  if(!(m instanceof T.Mesh)||only&&!only.has(m.name))return;
  const p=m.geometry.getAttribute('position'),ix=m.geometry.index,b=m.geometry.getAttribute('skinIndex');
  const seen=new Map<number,T.Vector3>(),indices=new Set<number>();
  const point=(i:number)=>{
   if(!seen.has(i))seen.set(i,m.getVertexPosition(i,V()).applyMatrix4(m.matrixWorld));
   return seen.get(i)!;
  };
  for(let k=0;k<(ix?.count??p.count);k+=3){
   const a=ix?.getX(k)??k,c=ix?.getX(k+1)??k+1,d=ix?.getX(k+2)??k+2;
   const key=m instanceof T.SkinnedMesh?m.skeleton.bones[b.getX(a)].name:m.name;
   if(!chunks.has(key))chunks.set(key,{key,points:[],faces:[],box:new T.Box3()});
   const chunk=chunks.get(key)!;
   for(const z of [a,c,d])if(!indices.has(z)){
    indices.add(z);const v=point(z);chunk.points.push(v);chunk.box.expandByPoint(v);
   }
   chunk.faces.push(new T.Triangle(point(a),point(c),point(d)));
  }
 });
 return [...chunks.values()];
}

type Shot=[string,number[],number[],number,string];
const views:Shot[]=[
 ...Array.from({length:12},(_,i):Shot=>{
  const a=i*Math.PI/6;
  return ['reverse'+i,[13.055+.72*Math.cos(a),10.82,3.474+.72*Math.sin(a)],[13.059,10.464,3.483],33,'bone_ladder_handR'];
 }),
 ['author05',[13.52,10.72,4.18],[12.98,10.28,3.48],34,'bone_ladder_handR'],
 ['nozzle',[12.46,10.47,2.871],[13.063,10.299,3.43],33,'bone_ladder_handR'],
 ['under',[13.56,9.796,2.635],[13.104,10.258,3.486],34,'bone_ladder_handR'],
 ['rail',[12.083,10.25,4.203],[12.735,9.994,3.803],29,'bone_ladder_handL'],
 ['rail2',[13.09,9.572,3.566],[12.722,9.977,3.799],44,'bone_ladder_handL'],
 ['rail3',[13.13,10.018,4.255],[12.727,9.968,3.805],34,'bone_ladder_handL'],
 ['rail4',[12.415,9.767,4.317],[12.744,10.105,3.707],34,'bone_ladder_handL'],
 ['platform',[11.50,10.43,4.508],[13.025,10.35,3.918],40,'bone_ladder_head'],
 ['steps',[11.07,9.417,5.561],[13,9.565,4.34],34,'bone_ladder_root'],
 ['pair',[-21.58,1.32,-8.90],[-23.55,.90,-12.05],31,'bone_ground_2_head'],
 ['belay',[13.987,10.122,3.231],[13.206,10.106,3.883],38,'ladder_rail_loop'],
 ['ground',[-21.64,1.59,-13.4],[-23.117,1.022,-12.294],31,'bone_ground_1_handL'],
 ['ground2',[-22.01,1.132,-12.854],[-23.19,1.069,-12.344],35,'bone_ground_1_handR'],
 ['helper',[-23.04,.244,-10.852],[-23.681,.657,-11.729],38,'bone_ground_2_handL'],
 ['helper2',[-24.228,1.135,-10.585],[-23.755,.586,-11.731],34,'bone_ground_2_handR'],
];
function sight(chunks:Leaf[]){
 const ray=new T.Ray(),hit=V();
 const result=views.map(([id,pos,look,fov,name])=>{
  const o=chunks.find(c=>c.key===name)!;
  const camera=new T.PerspectiveCamera(fov,16/9,.05,90);camera.position.fromArray(pos);
  camera.lookAt(V().fromArray(look));camera.updateMatrixWorld();
  const block:Record<string,number>={};let visible=0;
  for(let k=0;k<60;k++){
   const target=o.points[Math.round((o.points.length-1)*(k+.5)/60)];
   const ndc=target.clone().project(camera);
   if(Math.max(Math.abs(ndc.x),Math.abs(ndc.y))>1){block.cropped=(block.cropped??0)+1;continue}
   ray.origin.copy(camera.position);ray.direction.subVectors(target,ray.origin).normalize();
   let stop=target.distanceTo(ray.origin)-.0001,by='';
   for(const chunk of chunks){
    if(chunk===o||!ray.intersectsBox(chunk.box))continue;
    for(const f of chunk.faces){
     if(ray.intersectTriangle(f.a,f.b,f.c,false,hit)){
      const d=hit.distanceTo(ray.origin);
      if(d<stop){stop=d;by=chunk.key}
     }
    }
   }
   if(by)block[by]=(block[by]??0)+1;
   else visible++;
  }
  return {id,pos,look,fov,name,visible,samples:60,block};
 });
 file('views',result);console.log(result.map(r=>[r.id,r.visible,r.block]));
}

type Solid={faces:Face[];planes:T.Plane[];box:T.Box3};
function solid(faces:Face[]):Solid{
 const points=faces.flatMap(t=>[t.a,t.b,t.c]),box=new T.Box3().setFromPoints(points);
 const center=box.getCenter(V()),planes:T.Plane[]=[];
 for(const f of faces){
  if(f.getArea()<1e-9)continue;
  const p=f.getPlane(new T.Plane());
  if(p.distanceToPoint(center)>0)p.negate();
  if(!planes.some(g=>g.normal.dot(p.normal)>.9999999&&Math.abs(g.constant-p.constant)<.0001))planes.push(p);
 }
 assert.ok(planes.length>=6);
 return {faces,planes,box};
}
// For a point inside a convex rod, the least depth below its planes is
// the true depth to the surface. Outside, use the actual triangle distance.
const edge=V();
function signed(c:Solid,p:T.Vector3){
 let d=-Infinity;
 for(const f of c.planes)d=Math.max(d,f.distanceToPoint(p));
 if(d<=0||d>.08)return d;
 let dist=Infinity;
 for(const tri of c.faces)dist=Math.min(dist,tri.closestPointToPoint(p,edge).distanceToSquared(p));
 return Math.sqrt(dist);
}
function boxDepth(b:T.Box3,p:T.Vector3){
 if(!b.containsPoint(p))return b.distanceToPoint(p);
 return Math.max(p.x-b.max.x,p.y-b.max.y,p.z-b.max.z,b.min.x-p.x,b.min.y-p.y,b.min.z-p.z);
}
function ladder(parts:Leaf[]){
 const faces=parts[0].faces;
 const steps:Record<number,T.Box3>={};
 for(const i of [30,31,32,33,34,35,36,37,38,39,40,41]){
  const h=.06+13.48*i/49;
  const step=faces.filter(f=>[f.a,f.b,f.c].every(p=>Math.abs(p.y-h)<.034&&Math.abs(p.x-13)<.31));
  assert.equal(step.length,12);
  steps[i]=new T.Box3().setFromPoints(step.flatMap(f=>[f.a,f.b,f.c]));
 }
 const rails=[12.726,13.274].map(x=>solid(faces.filter(f=>[f.a,f.b,f.c].every(p=>Math.abs(p.x-x)<.058&&(p.y<.2||p.y>13.4)))));
 return {steps,rails};
}
function unique(points:T.Vector3[]){
 const seen=new Set<string>();
 return points.filter(v=>{const s=v.toArray().join(',');if(seen.has(s))return false;seen.add(s);return true});
}
function sampleBone(m:T.SkinnedMesh,b:T.Object3D){
 const g=m.geometry,attr=g.getAttribute('position'),ix=g.getAttribute('skinIndex');
 const pts:T.Vector3[]=[];
 for(let i=0;i<attr.count;i++)if(m.skeleton.bones[ix.getX(i)]===b){
  const p=V().fromBufferAttribute(attr,i);pts.push(p);
  if(pts.length===2)assert.ok(p.clone().applyMatrix4(b.matrixWorld).distanceTo(m.getVertexPosition(i,V()).applyMatrix4(m.matrixWorld))<1e-7);
 }
 return unique(pts);
}
function station(barrel:Solid){
 const centers=new Map<string,{p:T.Vector3;n:number}>();
 for(const tri of barrel.faces)for(const p of [tri.a,tri.b,tri.c]){
  const key=p.toArray().join(',');
  if(!centers.has(key))centers.set(key,{p,n:0});
  centers.get(key)!.n++;
 }
 const caps=[...centers.values()].filter(v=>v.n>=8);
 assert.equal(caps.length,2);
 return caps.map(v=>v.p);
}
function jetsCheck(barrels:Solid[],j:number){
 const mouth=V(...jets[j].start),aim=V(...arcPoint(jets[j],j,.0001)).sub(mouth).normalize();
 const caps=barrels.flatMap(b=>station(b));
 const lip=caps.sort((a,b)=>a.distanceToSquared(mouth)-b.distanceToSquared(mouth))[0];
 const other=caps.reduce((best,p)=>Math.abs(p.distanceTo(mouth)-.06)<Math.abs(best.distanceTo(mouth)-.06)?p:best);
 const axis=lip.clone().sub(other).normalize();
 const angle=deg(axis.angleTo(aim));
 return {lip:fmt(lip),requested:fmt(mouth),errorMm:mm(lip.distanceTo(mouth)),axis:fmt(axis),angle};
}
function collarAndButtons(r:T.Object3D,id:string){
 const spine=obj(r,'bone_'+id+'_spine');
 const cloth=mesh(r,'ff_'+id+'_wool') as T.SkinnedMesh;
 const skin=sampleBone(mesh(r,'ff_'+id+'_skin') as T.SkinnedMesh,spine);
 const collar=sampleBone(cloth,spine).filter(p=>p.y>.527);
 const top=Math.max(...collar.map(p=>p.y));
 const ring=skin.filter(p=>p.y<.49);
 assert.ok(ring.length>=10);
 const brass=sampleBone(mesh(r,'ff_'+id+'_brass') as T.SkinnedMesh,spine);
 // Front face of the actual tunic, including its polygon facets.
 const n=Math.round((collar.length-1));
 const a=cloth.geometry.getAttribute('position'),ix=cloth.geometry.getAttribute('skinIndex'),facets:Face[]=[];
 for(let i=0;i<a.count;i+=3){
  if(cloth.skeleton.bones[ix.getX(i)]!==spine)continue;
  const p=[0,1,2].map(k=>V().fromBufferAttribute(a,i+k));
  if(p.every(v=>v.x>.08)&&p.some(v=>Math.abs(v.z)>.03)&&p.every(v=>v.y<.51))facets.push(new T.Triangle(p[0],p[1],p[2]));
 }
 const gaps=[];
 for(const y of [.18,.26,.34,.41])for(const side of [-1,1]){
  const points=brass.filter(p=>Math.abs(p.y-y)<.02&&Math.abs(p.z-side*.052)<.02);
  const ray=new T.Ray(V(),V(-1,0,0)),hit=V();
  let d=Infinity;
  for(const p of points){
   ray.origin.copy(p);ray.origin.x+=.03;
   for(const f of facets)if(ray.intersectTriangle(f.a,f.b,f.c,false,hit))d=Math.min(d,p.x-hit.x);
  }
  assert.ok(Number.isFinite(d));
  gaps.push(mm(d));
 }
 return {neckBelowCollarMm:mm(top-Math.max(...ring.map(p=>p.y))),neckRingSamples:ring.length,buttonXGapMm:gaps,collarSamples:n};
}
function geoSetup(q:Quality,crew:T.Group,road:Leaf[],line:Leaf[]){
 const {steps,rails}=ladder(road);
 const outer=line[0].faces;
 const step=(q==='high'?12:8)*4;
 // Last five cylinders are the rear elbow, barrel, taper, mouth, and retaining pin.
 const above=Array.from({length:5},(_,i)=>solid(outer.slice(outer.length-(5-i)*step,outer.length-(4-i)*step)));
 const ground=leaves(mesh(crew,'ground_lance_brass'))[0].faces,span=(q==='high'?16:10)*4;
 const lower=Array.from({length:5},(_,i)=>solid(ground.slice(i*span,(i+1)*span)));
 const first=jetsCheck(above.slice(0,4),1),second=jetsCheck(lower,2);
 return {steps,rails,above,lower,first,second};
}
type Setup=ReturnType<typeof geoSetup>;
const rigid=(m:T.Object3D)=>m as T.SkinnedMesh;
function vertexSets(root:T.Group){
 return ['ladder','ground_1','ground_2'].map(id=>{
  const bone=(name:string)=>obj(root,'bone_'+id+'_'+name);
  const part=(mat:string)=>rigid(mesh(root,'ff_'+id+'_'+mat));
  const arms=['L','R'].map((s,i)=>{
   const x=bone('hand'+s),y=bone('farm'+s);
   return {
    id,side:s,hand:x,fore:y,upper:bone('uarm'+s),shin:bone('shin'+s),
    wrist:obj(root,'contact_'+id+(i?'_right_wrist':'_left_wrist')),
    boot:obj(root,'contact_'+id+(i?'_right_boot':'_left_boot')),
    thigh:bone('thigh'+s),facePoints:surfaceOnBone(part('leather'),x),
    palmPoints:sampleBone(part('leather'),x),cuffPoints:sampleBone(part('wool'),y)
   };
  });
  const body=(part('wool').skeleton.bones.filter(b=>!b.name.includes('_hand'))).map(b=>({
   b,pts:['wool','brass','skin','leather'].flatMap(mat=>sampleBone(part(mat),b))
  })).filter(p=>p.pts.length);
  return {id,arms,body,head:bone('head'),skull:sampleBone(part('skin'),bone('head'))};
 });
}
function rungGap(g:Setup,p:T.Vector3){
 const k=Math.round((p.y-.06)*49/13.48);
 let d=Infinity;
 for(let j=k-1;j<=k+1;j++)if(g.steps[j])d=Math.min(d,boxDepth(g.steps[j],p));
 return d;
}
function depth(obj:Solid,p:T.Vector3){
 let d=-Infinity;
 for(const face of obj.planes)d=Math.max(d,face.distanceToPoint(p));
 return d;
}
function minimum(){
 const values:Record<string,number>={};
 const add=(n:string,x:number)=>{if(Number.isFinite(x))values[n]=Math.min(x,values[n]??Infinity)};
 return {add,report:()=>Object.fromEntries(Object.entries(values).map(([k,v])=>[k,mm(v)]))};
}
function rungOverlap(g:Setup,pieces:Leaf[]){
 const boots=pieces.find(p=>p.key==='bone_ladder_root')!;
 return [33,34].map(n=>{
  const b=g.steps[n],face=boots.faces.filter(f=>[f.a,f.b,f.c].every(v=>Math.abs(v.y-b.max.y)<.0001));
  const low=b.min.clone(),high=b.max.clone();
  const footprint=new T.Box3().setFromPoints(face.flatMap(f=>[f.a,f.b,f.c]));
  const ray=new T.Ray(V(),V(0,1,0)),hit=V();
  let area=0,supported=0;
  for(let x=footprint.min.x;x<footprint.max.x;x+=.002)for(let z=footprint.min.z;z<footprint.max.z;z+=.002){
   ray.origin.set(x,high.y-.01,z);
   if(!face.some(f=>ray.intersectTriangle(f.a,f.b,f.c,false,hit)))continue;
   area++;if(x>=low.x&&x<=high.x&&z>=low.z&&z<=high.z)supported++;
  }
  return {rung:n,soleErrorMm:mm(footprint.min.y-high.y),supportedCm2:+(supported*.04).toFixed(1),
   contactFraction:+(supported/area).toFixed(3),depthMm:mm(high.z-low.z)};
 });
}

function groundRings(root:T.Group,q:Quality){
 const pos=mesh(root,'ground_hose_linen').geometry.getAttribute('position');
 const n=q==='high'?10:7;
 return Array.from({length:pos.count/(n+1)},(_,i)=>{
  const origin=V();
  for(let j=0;j<n;j++)origin.add(V().fromBufferAttribute(pos,i*(n+1)+j));
  origin.divideScalar(n);
  return {origin,r:V().fromBufferAttribute(pos,i*(n+1)).distanceTo(origin)};
 });
}
// Minimum signed supporting-plane distance over a whole triangle.
// Clipping against the same inset on every plane tests its interior,
// e.g. a chord between two glove vertices crossing the brass.
function clippedDepth(s: Solid, a: T.Vector3, b: T.Vector3, c: T.Vector3, current: number) {
 let lo = -Infinity;
 for (const plane of s.planes) {
  const d = Math.min(plane.distanceToPoint(a),plane.distanceToPoint(b),plane.distanceToPoint(c));
  if (d >= current) return current;
  lo = Math.max(lo,d);
 }
 let hi = Math.min(current,depth(s,a),depth(s,b),depth(s,c));
 while (hi-lo > 0.000015) {
  const threshold = (lo+hi)/2;
  let polygon = [a,b,c];
  for (const plane of s.planes) {
   const clipped:T.Vector3[]=[];
   let p = polygon[polygon.length-1], dp = plane.distanceToPoint(p)-threshold;
   for (const q of polygon) {
    const dq = plane.distanceToPoint(q)-threshold;
    if ((dp < 0) !== (dq < 0)) clipped.push(p.clone().lerp(q,dp/(dp-dq)));
    if (dq <= 0) clipped.push(q);
    p=q;dp=dq;
   }
   polygon=clipped;
   if(!polygon.length)break;
  }
  if(polygon.length)hi=threshold;else lo=threshold;
 }
 return hi;
}
function contactDepth(points:T.Vector3[],shapes:Solid[]) {
 let d=Infinity;
 for(const s of shapes) {
  for(const p of points)d=Math.min(d,depth(s,p));
  for(let j=0;j<points.length;j+=3)d=clippedDepth(s,points[j],points[j+1],points[j+2],d);
 }
 return d;
}
// Take the actual skin triangles from the mesh. The A11 skeleton uses
// rigid weights and identity bind matrices, checked by sampleBone above.
function surfaceOnBone(body:T.SkinnedMesh,bone:T.Object3D) {
 const p=body.geometry.getAttribute('position'),ix=body.geometry.getAttribute('skinIndex');
 const a:T.Vector3[]=[];
 assert.equal(body.geometry.index,null);
 for(let k=0;k<p.count;k++)if(body.skeleton.bones[ix.getX(k)]===bone)a.push(V().fromBufferAttribute(p,k));
 assert.ok(a.length>0&&a.length%3===0);
 const work=a.map(()=>V());
 return ()=>{
  for(let i=0;i<a.length;i++)work[i].copy(a[i]).applyMatrix4(bone.matrixWorld);
  return work;
 };
}
function gripTube(root:T.Object3D,q:Quality,side:number) {
 const hose=mesh(root,'ground_hose_linen'),a=hose.geometry.getAttribute('position'),ix=hose.geometry.index!;
 const sides=q==='high'?10:7, stride=sides+1;
 const ring=(a.count/stride-1)*(side?4:3)/12;
 const pt=(k:number)=>V().fromBufferAttribute(a,k).applyMatrix4(hose.matrixWorld);
 const faces:Face[]=[];
 for(let i=(ring-1)*sides*6;i<(ring+1)*sides*6;i+=3){
  faces.push(new T.Triangle(pt(ix.getX(i)),pt(ix.getX(i+1)),pt(ix.getX(i+2))));
 }
 // The two end planes are outside the fingers by construction.
 for(const k of [ring-1,ring+1])faces.push(new T.Triangle(pt(k*stride),pt(k*stride+2),pt(k*stride+4)));
 return solid(faces);
}
function interval() {
 const ranges:Record<string,number[]>={};
 function add(id:string,val:number){
  const p=ranges[id]??(ranges[id]=[Infinity,-Infinity]);
  p[0]=Math.min(p[0],val);p[1]=Math.max(p[1],val);
 }
 return {ranges,add};
}
function checkCrew(root:T.Group,q:Quality,g:Setup,pieces:Leaf[],tick:(s:number,w:number)=>void){
 const full=vertexSets(root);
 const raw=minimum();
 const max={wrist:0,ankle:0,bend:0};
 const contact=interval(),angles=interval(),gaze=interval(),tether=interval();
 const hinge=(a:T.Vector3,b:T.Vector3,c:T.Vector3)=>deg(a.clone().sub(b).angleTo(c.clone().sub(b)));
 const bolt=mesh(root,'ladder_safety_tether');
 const loop=pieces.find(o=>o.key==='ladder_rail_loop')!;
 const loopGap=contactDepth(loop.faces.flatMap(t=>[t.a,t.b,t.c]),[g.rails[1]]);
 const end=world(bolt,0,1),endGap=depth(g.rails[1],end);
 const distToLoop=Math.min(...loop.faces.map(t=>t.closestPointToPoint(end,V()).distanceTo(end)));
 const bangle=station(g.above[1]).sort((a,b)=>a.y-b.y);
 const spine=obj(root,'bone_ladder_spine');
 const studs=sampleBone(mesh(root,'ff_ladder_brass') as T.SkinnedMesh,spine);
 const hipEye=new T.Box3().setFromPoints(studs.filter(p=>p.z>.17&&p.y<.12)).getCenter(V());
 const railEye=new T.Box3().setFromPoints(loop.faces.slice(24*8*2).flatMap(t=>[t.a,t.b,t.c])).getCenter(V());
 const lineAttr=bolt.geometry.getAttribute('position'),lineIndex=bolt.geometry.index!;
 const linePoints=Array.from({length:lineAttr.count},()=>V());
 const lineTriangles=Array.from({length:lineIndex.count},(_,i)=>linePoints[lineIndex.getX(i)]);
 const ropeRings=Array.from({length:11},()=>V());
 const join=g.above[1].box,lowerCaps=g.lower.map(b=>station(b));
 const barrel={axisV:fmt(bangle[1].clone().sub(bangle[0]).normalize()),box:[fmt(join.min),fmt(join.max)]};
 const positions=full.map(c=>({id:c.id,neck:collarAndButtons(root,c.id)}));
 const v=V(),near=V();
 let span=0;
 for(const w of [0,.5,1])for(let frame=0;frame<=180;frame++){
  tick(frame/30,w);
  const detailed=frame%9===0;
  const rings=detailed?groundRings(root,q):[];
  if(detailed)span++;
  tether.add('beltBossGapMm',mm(world(bolt).distanceTo(hipEye.clone().applyMatrix4(spine.matrixWorld))));
  tether.add('railBossGapMm',mm(world(bolt,0,1).distanceTo(railEye)));
  tether.add('spanMm',mm(world(bolt).distanceTo(world(bolt,0,1))));
  if(detailed){
   for(let j=0;j<linePoints.length;j++)linePoints[j].fromBufferAttribute(lineAttr,j).applyMatrix4(bolt.matrixWorld);
   let length=0;
   for(let r=0;r<ropeRings.length;r++){
    const center=ropeRings[r].set(0,0,0);
    for(let i=0;i<8;i++)center.add(linePoints[r*9+i]);
    center.divideScalar(8);
    if(r)length+=center.distanceTo(ropeRings[r-1]);
   }
   tether.add('lineLengthMm',mm(length));
   tether.add('eyeErrorMm',mm(Math.max(ropeRings[0].distanceTo(railEye),ropeRings[10].distanceTo(hipEye.clone().applyMatrix4(spine.matrixWorld)))));
   tether.add('ropeWoodGapMm',mm(contactDepth(lineTriangles,[g.rails[1]])));
   tether.add('ropeStepGapMm',mm(Math.min(...linePoints.map(p=>rungGap(g,p)))));
  }
  for(const {id,arms,body,head} of full){
   const eyes=world(head,.10,.194),sight=V(1,0,0).applyQuaternion(head.quaternion);
   const target=id==='ladder'?V(...arcPoint(jets[1],1,.66)):id==='ground_1'?V(...jets[2].target):
    V(...jets[2].start).lerp(world(obj(root,'bone_ground_1_head')),.20);
   const neck=world(obj(root,'bone_'+id+'_spine'),.014,.608);
   raw.add(id+'SkullPivotError',-neck.distanceTo(world(head,-.004,.125)));
   if(w===1)gaze.add(id,deg(sight.angleTo(target.sub(eyes))));
   if(detailed&&id==='ladder')for(const {b,pts} of body){
    for(const local of pts){
     v.copy(local).applyMatrix4(b.matrixWorld);
     if(b.name==='bone_ladder_root')raw.add('ladderBootstrapRungs',rungGap(g,v));
     else raw.add('ladderGarmentsRungs',rungGap(g,v));
     raw.add('ladderGarmentsRails',Math.min(depth(g.rails[0],v),depth(g.rails[1],v)));
    }
   }
   for(const arm of arms){
    const hand=world(arm.hand),fore=world(arm.fore),tip=world(arm.fore,0,.31),wrist=world(arm.wrist);
    const bend=deg(tip.clone().sub(fore).angleTo(hand.clone().sub(wrist)));
    const joint=id+arm.side;
    angles.add(joint+'Elbow',hinge(world(arm.upper),fore,wrist));
    angles.add(joint+'Knee',hinge(world(arm.thigh),world(arm.shin),world(arm.boot,0,.095)));
    angles.add(joint+'Wrist',bend);
    if(id==='ladder'){
     const b = g.steps[arm.side==='L'?34:33], pt = world(arm.boot);
     raw.add(joint+'AnkleSupport',Math.min(pt.z-b.min.z,b.max.z-pt.z));
    }
    max.bend=Math.max(max.bend,bend);
    max.wrist=Math.max(max.wrist,wrist.distanceTo(tip));
    max.ankle=Math.max(max.ankle,world(arm.boot,0,.095).distanceTo(world(arm.shin,0,.44)));
    if(!detailed)continue;
    const side=arm.side==='L'?0:1,base=id+arm.side;
    const gloveSurface=arm.facePoints();
    const objects=id==='ladder'?(side?g.above:[g.rails[0]]):id==='ground_1'?g.lower:[gripTube(root,q,side)];
    contact.add(base,mm(contactDepth(gloveSurface,objects)));
    const k=(rings.length-1)*(side?4:3)/12;
    const segment=new T.Line3();
    const rr=()=>{let d=Infinity;
     for(let j=k-2;j<=k+1;j++){
      segment.set(rings[j].origin,rings[j+1].origin);
      const f=segment.closestPointToPointParameter(v,true);
      d=Math.min(d,segment.at(f,near).distanceTo(v)-T.MathUtils.lerp(rings[j].r,rings[j+1].r,f));
     }return d};
    if(id==='ground_2')raw.add(base+'GripAxis',-rings[k].origin.distanceTo(hand));
    if(id==='ground_1')raw.add(base+'GripAxis',-new T.Line3(...lowerCaps[side?3:1] as [T.Vector3,T.Vector3]).closestPointToPoint(hand,true,near).distanceTo(hand));
    if(id==='ladder'&&side)raw.add(base+'GripAxis',-new T.Line3(...bangle as [T.Vector3,T.Vector3]).closestPointToPoint(hand,true,near).distanceTo(hand));
    for(const glove of [true,false]){
     const field=base+(glove?'Glove':'Forearm'),points=glove?arm.palmPoints:arm.cuffPoints;
     const axis=glove?arm.hand:arm.fore;
     let nearest=Infinity;
     for(const p of points){
      v.copy(p).applyMatrix4(axis.matrixWorld);
      if(id==='ladder'){
       raw.add(field+'Rung',rungGap(g,v));
       raw.add(field+'Rail',depth(g.rails[side],v));
       if(!side)continue;
      }
      if(id==='ground_2')nearest=Math.min(nearest,rr());
      else for(const shape of id==='ladder'?g.above:g.lower){
       if(shape.box.distanceToPoint(v)<.11&&depth(shape,v)<nearest)nearest=Math.min(nearest,signed(shape,v));
      }
     }
     raw.add(field+(id==='ground_2'?'Hose':'Nozzle'),nearest);
    }
   }
  }
 }
 return {samples:543,surfaceSamples:span,boneErrorMm:{ankle:mm(max.ankle),wrist:mm(max.wrist)},maxBend:max.bend,
  gapMm:raw.report(),positions,barrel,contactMm:contact.ranges,anglesDeg:angles.ranges,gazeDeg:gaze.ranges,
  tether:{
   loopRailMm:mm(loopGap),tetherTipRailMm:mm(endGap),tipToLoopSurfaceMm:mm(distToLoop),
   beltBossGapMm:tether.ranges.beltBossGapMm,railBossGapMm:tether.ranges.railBossGapMm,
   spanMm:tether.ranges.spanMm,lineLengthMm:tether.ranges.lineLengthMm,eyeErrorMm:tether.ranges.eyeErrorMm,
   ropeWoodGapMm:tether.ranges.ropeWoodGapMm,ropeStepGapMm:tether.ranges.ropeStepGapMm,
  }};
}
function environment(city:T.Group,context:Neighbours,pieces:Leaf[],root:T.Group){
 const camera=new T.PerspectiveCamera(100,1.78,.1,180);
 camera.position.set(-25,8,0);camera.lookAt(-25,0,-11);camera.updateMatrixWorld();
 context.apply(awake,camera);context.root.updateMatrixWorld(true);
 const bounds=new T.Box3(V(-37,-1,-18),V(-17,6,-4));
 const faces:{box:T.Box3;f:Face;name:string}[]=[];
 for(const layer of [city,context.root])layer.traverseVisible(m=>{
  if(!(m instanceof T.Mesh)||m.name==='paves')return;
  const g=m.geometry,a=g.getAttribute('position'),ix=g.index,limit=Math.min(g.drawRange.count,ix?ix.count:a.count);
  if(!g.boundingBox)g.computeBoundingBox();
  for(let j=0;j<(m instanceof T.InstancedMesh?m.count:1);j++){
   const mat=m.matrixWorld.clone();
   if(m instanceof T.InstancedMesh){const local=new T.Matrix4();m.getMatrixAt(j,local);mat.multiply(local)}
   if(!g.boundingBox!.clone().applyMatrix4(mat).intersectsBox(bounds))continue;
   const point=(i:number)=>V().fromBufferAttribute(a,ix?ix.getX(i):i).applyMatrix4(mat);
   for(let i=0;i<limit;i+=3){
    const f=new T.Triangle(point(i),point(i+1),point(i+2));
    const box=new T.Box3().setFromPoints([f.a,f.b,f.c]);
    if(box.intersectsBox(bounds))faces.push({f,box,name:m.name});
   }
  }
 });
 const gap=(samples:T.Vector3[])=>{
  let d=Infinity,id='',where=V();
  for(const v of samples)for(const {f,box,name} of faces){
   if(box.distanceToPoint(v)>d)continue;
   const dist=f.closestPointToPoint(v,edge).distanceTo(v);
   if(dist<d){id=name;d=dist;where=v}
  }
  return {dMm:mm(d),id,at:fmt(where)};
 };
 const ground=pieces.filter(p=>p.key.startsWith('bone_ground_'));
 const boots=[];
 for(const id of ['ground_1','ground_2'])for(const side of ['left','right']){
  const origin=world(obj(root,'contact_'+id+'_'+side+'_boot'));
  const ray=new T.Raycaster(origin.clone().add(V(0,.4,0)),V(0,-1,0),0,.8);
  const hit=ray.intersectObjects([city,context.root],true).find(h=>h.object.visible)!;
  boots.push({id,side,surface:hit.object.name,heightMm:mm(hit.point.y)});
 }
 const bodies=ground.map(o=>({key:o.key,base:mm(o.box.min.y)})).filter(o=>o.key.endsWith('_root'));
 const obstacles=gap(ground.flatMap(l=>unique(l.points)));
 const pipe=gap(pieces.find(p=>p.key==='ground_hose_linen')!.points);
 const jetClearance=[1,2].map(j=>{
  const beam=new T.Line3(V(...jets[j].start),V(...arcPoint(jets[j],j,.11)));
  const faces=pieces.filter(p=>p.key.endsWith('_head')&&(j===1?p.key.includes('ladder'):p.key.includes('ground')));
  const distance=Math.min(...faces.flatMap(face=>unique(face.points).map(v=>beam.closestPointToPoint(v,true,edge).distanceTo(v))));
  return {jet:j,headToInitialSegmentMm:mm(distance)};
 });
 return {boots,bodies,obstacles,pipe,jetClearance};
}
// Compare the issued brass and actual linen to the inclining rails, oak
// treads and moving jet core. No coordinates are substituted.
function checkShift(q:Quality,root:T.Group,g:Setup,gear:T.Mesh){
 const tube=route().lift;
 const boxes=Object.entries(g.steps);
 function edges(geometry:T.BufferGeometry){
  const a=geometry.getAttribute('position'),ix=geometry.index!;
  const faces:Face[]=[];
  for(let i=0;i<ix.count;i+=3){
   const v=(k:number)=>V().fromBufferAttribute(a,ix.getX(i+k));
   if(a.getY(ix.getX(i))>8.8)faces.push(new T.Triangle(v(0),v(1),v(2)));
  }
  return faces;
 }
 const ray=new T.Ray(),p=V();
 function hit(a:Face,b:Face){
  for(const [start,end] of [[a.a,a.b],[a.b,a.c],[a.c,a.a]]){
   const len=start.distanceTo(end);
   ray.origin.copy(start);ray.direction.subVectors(end,start).normalize();
   if(ray.intersectTriangle(b.a,b.b,b.c,false,p)&&p.distanceTo(start)<=len+1e-7)return true;
  }
  return false;
 }
 function scan(faces:Face[]){
  const s:Record<string,number>={};
  for(const f of faces)for(const [j,box] of boxes){
   if(f.intersectsBox(box))s[j]=(s[j]??0)+1;
  }
  return s;
 }
 const currentGear=scan(edges(gear.geometry));
 const waterLimit=V(),tip=V(...jets[1].start);
 const axisMin={rung:Infinity,rail:Infinity};
 let wetGap=Infinity,wetAt=0;
 for(let k=0;k<=1200;k++){
  const u=k*.0001,v=V(...arcPoint(jets[1],1,u));
  const d=Math.min(...boxes.map(([,box])=>box.distanceToPoint(v)));
  axisMin.rung=Math.min(axisMin.rung,d);
  axisMin.rail=Math.min(axisMin.rail,...g.rails.map(r=>signed(r,v)));
  // Bound of all core wave amplitudes, including the moving axis. This
  // bound follows the release coordinate instead of inflating the lip.
  const smooth=(a:number,b:number)=>T.MathUtils.smoothstep(u,a,b);
  const shred=smooth(.06,.83),spread=smooth(0,.098);
  const radius=.031*(1+.92*smooth(0,.048)+.66*shred+Math.SQRT2*spread*(.38+1.78*shred));
  if(d-radius<wetGap){wetGap=d-radius;wetAt=u;waterLimit.copy(v)}
 }
 const tests=[];
 for(const z of [tube.points[10].z]){
  const n=q==='high'?152:96,count=q==='high'?10:7;
  let rung=Infinity,rail=Infinity;
  const nominal=new T.TubeGeometry(tube,n,.0435,count,false);
  const swollen=new T.TubeGeometry(tube,n,.04545,count,false);
  const f=edges(nominal),outer=edges(swollen);
  const railCrossings=outer.filter(tri=>g.rails.some(r=>r.faces.some(b=>hit(tri,b)||hit(b,tri)))).length;
  for(const a of tube.getSpacedPoints(8192))if(a.y>8.8){
   for(const [,box] of boxes)rung=Math.min(rung,box.distanceToPoint(a)-.04545);
   for(const r of g.rails)rail=Math.min(rail,depth(r,a)-.04545);
  }
  tests.push({z,nominalRungIntersections:scan(f),maximumRungIntersections:scan(outer),railCrossings,
   maximumClearanceRungMm:mm(rung),maximumClearanceRailMm:mm(rail)});
  nominal.dispose();swollen.dispose();
 }
 return {start:fmt(tip),jet:g.first,axisToRungsMm:mm(axisMin.rung),axisToRailAtLeastMm:mm(axisMin.rail),
  coreRungGapMm:mm(wetGap),wetAt,waterLimit:fmt(waterLimit),lipRadiusMm:31,
  gearAsLoaded:currentGear,tests,
  rightGrip:fmt(world(obj(root,'bone_ladder_handR')))};
}
export function review(q:Quality,saveViews=false){
 const crew=createLance(q),city=createStreet(q),g=outfit(q,{value:new T.Vector4(1,1,0,1.2)});
 const neighbours=new Neighbours(q);
 try{
  crew.apply(1.2,1,1);city.apply(awake);g.line.updateMatrixWorld();
  const pieces=leaves(crew.root),road=leaves(city.root,new Set(['scaling_ladders'])),line=leaves(g.line);
  if(saveViews)sight([...pieces,...road,...line]);
  const geo=geoSetup(q,crew.root,road,line);
  const route=checkShift(q,crew.root,geo,g.line);
  const feet=rungOverlap(geo,pieces);
  const rig=checkCrew(crew.root,q,geo,pieces,(s,w)=>crew.apply(s,1,w));
  const scene=environment(city.root,neighbours,pieces,crew.root);
  return {q,feet,rig,jet1:geo.first,jet2:geo.second,route,scene};
 }finally{crew.dispose();city.dispose();g.dispose();neighbours.dispose()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 mkdirSync(out,{recursive:true});
 for(const q of ['high','low'] as const){
  const summary=review(q,q==='high'&&!process.argv.includes('--numbers'));
  file(q,summary);
  console.log(q,summary.rig.contactMm,summary.rig.tether,summary.route.gearAsLoaded);
 }
}
