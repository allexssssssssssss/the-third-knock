import {Mesh,Vector3 as V,Triangle,Box3,Ray} from 'three';
import {createHash} from 'node:crypto';
import {audit} from '../../tests/firstInvitation/audit';
import {createFirstInvitation} from '../../src/firstInvitation';
import {createMakerMark} from '../../src/makerMark';
import type {Quality} from '../../src/contracts';

type Range=[number,number];
function surface(m:Mesh){
 const p=m.geometry.attributes.position,I=m.geometry.index!;
 const points=Array.from({length:p.count},(_,i)=>new V().fromBufferAttribute(p,i).multiplyScalar(1000));
 const faces=[];
 for(let i=0;i<I.count;i+=3){
  const ids=[0,1,2].map(j=>I.getX(i+j)),[a,b,c]=ids.map(j=>points[j]);
  faces.push({ids,tri:new Triangle(a,b,c),box:new Box3().setFromPoints([a,b,c])})
 }
 return {points,faces}
}
function crosses(a:Triangle,b:Triangle){
 const ray=new Ray(),hit=new V();
 const edge=(x:V,y:V,t:Triangle)=>{
  ray.origin.copy(x);ray.direction.subVectors(y,x);
  if(!ray.intersectTriangle(t.a,t.b,t.c,false,hit))return false;
  const d=hit.distanceToSquared(x);
  return d>1e-12&&d<ray.direction.lengthSq()-1e-12
 };
 const cuts=(p:Triangle,t:Triangle)=>edge(p.a,p.b,t)||edge(p.b,p.c,t)||edge(p.c,p.a,t);
 return cuts(a,b)||cuts(b,a)
}
function interdigits(mesh:Mesh,ranges:Range[]){
 const {faces}=surface(mesh);
 const parts=ranges.map(([a,b])=>faces.filter(f=>f.ids.every(i=>i>=a+.25*(b-a)&&i<b)));
 const pairs=[];
 for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++){
  let count=0;
  for(const a of parts[i])for(const b of parts[j])if(a.box.intersectsBox(b.box)&&crosses(a.tri,b.tri))count++;
  if(count)pairs.push({i,j,count})
 }
 return pairs
}
function centre(points:V[],a:number,n:number){
 return points.slice(a,a+n).reduce((s,p)=>s.add(p),new V()).divideScalar(n)
}
export function measure(q:Quality){
 const high=q==='high',m=createMakerMark(q),item=createFirstInvitation(q);
 const mesh=(id:string)=>m.scene.getObjectByName('mark.'+id) as Mesh;
 const {points,faces}=surface(mesh('grasp')),ranges=mesh('grasp').userData.digits as Range[];
 const prop=['scales','fitting'].flatMap(id=>surface(mesh(id)).faces);
 const scratch=new V();
 const distances=points.map(p=>{
  let min=Infinity;
  for(const f of prop)if(f.box.distanceToPoint(p)<min)min=Math.min(min,f.tri.closestPointToPoint(p,scratch).distanceTo(p));
  return min
 });
 const fit=ranges.map(([a,b])=>{
  let area=0;
  for(const f of faces)if(f.ids[0]>=a&&f.ids[0]<b)area+=f.tri.getArea()*f.ids.filter(i=>distances[i]<.65).length/3;
  return {gapMM:Math.min(...distances.slice(a,b)),nearAreaMM2:area}
 });
 const n=high?40:24,p=surface(mesh('palm')).points;
 const rings=Array.from({length:p.length/(n+1)},(_,i)=>centre(p,i*(n+1),n));
 const angles=rings.slice(1).map((v,i)=>v.clone().sub(rings[i]).angleTo(new V(1,0,0))*180/Math.PI);
 const skin=item.root.children[1] as Mesh,span=skin.userData.ranges;
 const tip=surface(skin).points;
 const radius=(a:number)=>tip[a].distanceTo(tip[a+8])*.5;
 const thumb=span.thumb[1];
 const hash=createHash('sha256');
 for(const id of ['scales','fitting','iron','valley','shaving']){
  const g=mesh(id).geometry;
  for(const attr of Object.values(g.attributes))hash.update(attr.array);
  if(g.index)hash.update(g.index.array)
 }
 let triangles=0,draws=0;
 m.scene.traverse(o=>{if(o instanceof Mesh){draws++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3}});
 const knife={triangles,draws,fit,maxTiltDeg:Math.max(...angles),crossings:interdigits(mesh('grasp'),ranges),propHash:hash.digest('hex')};
 const {counts,draws:calls,triangles:total,stops,frames}=audit(q);
 const ticket={counts,draws:calls,triangles:total,stops,readProbes:frames.map(f=>f.probes),thumbCapRatio:radius(thumb-32)/radius(thumb-64),
  crossings:interdigits(skin,['thumb','index','middle','ring','little'].map(id=>span[id]))};
 item.dispose();m.dispose();
 return {q,knife,ticket}
}
