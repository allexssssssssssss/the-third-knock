import * as T from 'three';
import type {Quality} from '../../src/contracts';
import {createJoiners} from '../../src/joiners';

// Exact transverse edge/triangle hits on the two strips. Adjacent spans
// share a sewn edge and are excluded. World-space boxes prune distant spans.
export function ribbonContact(q:Quality){
 const {root,apply,dispose}=createJoiners(q);
 const get=(s:string)=>root.getObjectByName(s) as T.Mesh;
 const ribbon=[get('curl.0'),get('curl.1')];
 const n=ribbon[0].geometry.attributes.position.count/3-1;
 const spans=Array.from({length:n},()=>({box:new T.Box3(),faces:[] as T.Triangle[]}));
 const strips=ribbon.map(m=>{
  const p=m.geometry.attributes.position,ix=m.geometry.index!;
  const points=Array.from({length:p.count},()=>new T.Vector3());
  for(let i=0;i<ix.count;i+=3){
   const j=ix.getX(i),k=ix.getX(i+1),l=ix.getX(i+2);
   const index=Math.min(j%(n+1),k%(n+1),l%(n+1));
   spans[index].faces.push(new T.Triangle(points[j],points[k],points[l]))
  }
  return {p,m,points}
 });
 const ray=new T.Ray(),hit=new T.Vector3();
 function crosses(a:T.Vector3,b:T.Vector3,t:T.Triangle){
  ray.origin.copy(a);ray.direction.subVectors(b,a);
  const limit=ray.direction.lengthSq();
  if(!ray.intersectTriangle(t.a,t.b,t.c,false,hit))return false;
  const r=hit.distanceToSquared(a);
  return r>1e-18&&r<limit-1e-18
 }
 const clips=(a:T.Triangle,b:T.Triangle)=>crosses(a.a,a.b,b)||crosses(a.b,a.c,b)||crosses(a.c,a.a,b);
 const obstacles=['plane','blade','stock','bench','planeMan.R.hand','planeMan.L.hand'].map(name=>{
  const m=get(name),ix=m.geometry.index!,p=m.geometry.attributes.position;
  const vertices=Array.from({length:p.count},()=>new T.Vector3());
  const triangles=Array.from({length:ix.count/3},(_,i)=>new T.Triangle(
   vertices[ix.getX(i*3)],vertices[ix.getX(i*3+1)],vertices[ix.getX(i*3+2)]));
  return {name,m,p,vertices,triangles,hits:0,touches:0,first:0}
 });
 const bounds=new T.Box3(),faceBox=new T.Box3();
 let active=0,penetrating=0,maximum=0,at=0;
 try{
  for(let i=0;i<=480;i++){
   apply(i/60);
   if(!ribbon[0].visible)continue;
   active++;
   for(const s of spans)s.box.makeEmpty();
   for(const {p,m,points} of strips)for(let j=0;j<points.length;j++){
    const v=points[j].fromBufferAttribute(p,j).applyMatrix4(m.matrixWorld);
    const u=j%(n+1);
    if(u>0)spans[u-1].box.expandByPoint(v);
    if(u<n)spans[u].box.expandByPoint(v)
   }
   let hits=0;
   for(let j=0;j<n;j++)for(let k=j+2;k<n;k++){
    const a=spans[j],b=spans[k];
    if(!a.box.intersectsBox(b.box))continue;
    if(a.faces.some(t=>b.faces.some(u=>clips(t,u)||clips(u,t))))hits++
   }
   if(hits>0)penetrating++;
   if(hits>maximum){maximum=hits;at=i/60}
   bounds.makeEmpty();
   for(const s of spans)bounds.union(s.box);
   for(const o of obstacles){
    for(let j=0;j<o.vertices.length;j++)o.vertices[j].fromBufferAttribute(o.p,j).applyMatrix4(o.m.matrixWorld);
    for(const face of o.triangles){
     faceBox.makeEmpty().expandByPoint(face.a).expandByPoint(face.b).expandByPoint(face.c);
     if(!bounds.intersectsBox(faceBox))continue;
     if(spans.some(s=>s.box.intersectsBox(faceBox)&&s.faces.some(t=>clips(t,face)||clips(face,t)))){
      // An edge of the table's triangulation crosses the ribbon's resting
      // arris. Distinguish that exact contact from crossing the tabletop.
      if(o.name==='bench'&&bounds.min.y>=faceBox.max.y-1e-6){o.touches++;break}
      if(!o.hits)o.first=i/60;
      o.hits++;
      break
     }
    }
   }
  }
  return {q,active,penetrating,maximum,at,obstacles:obstacles.map(({name,hits,touches,first})=>({name,hits,touches,first}))}
 }finally{dispose()}
}
