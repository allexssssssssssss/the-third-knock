import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Matrix4,Plane,Ray,Triangle,Vector3,type BufferGeometry} from 'three';
import {createChandelierGeometries} from '../../src/theatre/geometry';

const eps=1e-7; // local metres, on the scale of Float32 rounding at a hoop
function triangles(g:BufferGeometry){
 const pos=g.getAttribute('position'),index=g.index;
 const point=(i:number)=>new Vector3().fromBufferAttribute(pos,index?index.getX(i):i);
 return Array.from({length:(index?.count??pos.count)/3},(_,i)=>
  new Triangle(point(3*i),point(3*i+1),point(3*i+2)));
}

// Clip the actual triangle against the strict interior of a convex cut.
// This also finds crossings where neither solid has a vertex in the other.
function clip({a,b,c}:Triangle,intoCut:Matrix4,planes:Plane[]){
 let polygon=[a,b,c].map(p=>p.clone().applyMatrix4(intoCut));
 for(const p of planes){
  const next:Vector3[]=[];
  let u=polygon[polygon.length-1],du=p.distanceToPoint(u)+eps;
  for(const v of polygon){
   const dv=p.distanceToPoint(v)+eps;
   if((du<0)!==(dv<0))next.push(u.clone().lerp(v,du/(du-dv)));
   if(dv<0)next.push(v);
   u=v;du=dv;
  }
  if(!next.length)return next;
  polygon=next;
 }
 return polygon;
}

for(const q of ['high','low'] as const)test(`intact ${q} pendants clear one another and only the finial enters the bare frame`,()=>{
 // Same frame and instance placement as the live lamp, excluding only the
 // small fasteners. Their deliberate contacts have separate joint tests.
 const {frameGeo,prismGeo,prismMatrices,globeGeo,chainsGeo}=createChandelierGeometries(q,false);
 try{
  frameGeo.computeBoundingBox();
  const axis=frameGeo.boundingBox!.getCenter(new Vector3());
  const frame=triangles(frameGeo).map(t=>({t,box:new Box3().setFromPoints([t.a,t.b,t.c])}));
  const glass=triangles(prismGeo),planes=glass.map(t=>t.getPlane(new Plane()));
  const points=glass.flatMap(t=>[t.a,t.b,t.c]),bounds=new Box3().setFromPoints(points);
  const centre=points.reduce((sum,p)=>sum.add(p),new Vector3()).divideScalar(points.length);
  const peak=points.reduce((a,b)=>a.y>b.y?a:b);
  const inside=(v:Vector3)=>planes.every(p=>p.distanceToPoint(v)<-eps);
  assert.ok(inside(centre)&&planes.every(p=>points.every(v=>p.distanceToPoint(v)<=eps)),'convex cut required');
  const drops=prismMatrices.map(source=>{
   const matrix=new Matrix4().fromArray(new Float32Array(source.elements));
   assert.ok(matrix.determinant()!==0,'degenerate glass instance');
   return {matrix,inverse:matrix.clone().invert(),box:bounds.clone().applyMatrix4(matrix)};
  });
  assert.ok(drops.length>1);
  let sockets=0;
  for(const [i,{matrix,inverse,box}] of drops.entries()){
   for(let j=0;j<i;j++){
    const other=drops[j];
    if(!box.intersectsBox(other.box))continue;
    // Either the other boundary enters this cut, or this body
    // is enclosed (also catches two coincident copies).
    const relative=new Matrix4().multiplyMatrices(inverse,other.matrix);
    assert.ok(!glass.some(t=>clip(t,relative,planes).length)&&
     !inside(centre.clone().applyMatrix4(relative.invert())),`overlapping prisms ${j} and ${i}`);
   }
   const central=inside(axis.clone().setY((box.min.y+box.max.y)/2).applyMatrix4(inverse));
   const tip=peak.clone().applyMatrix4(matrix);
   const socket:Triangle[]=[];
   for(const {t,box:part} of frame){
    if(!part.intersectsBox(box))continue;
    const cut=clip(t,inverse,planes);
    if(!cut.length)continue;
    assert.ok(central,`bare frame cuts through prism ${i}`);
    assert.ok(cut.every(p=>p.y>(bounds.min.y+bounds.max.y)/2)&&t.getPlane(new Plane()).distanceToPoint(tip)<-eps,
     'the socket must hold the upper end and leave the lower half exposed');
    socket.push(t);
   }
   if(!central)continue;
   sockets++;
   // The spindle must surround the buried tip on all four sides.
   for(const [x,z] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const ray=new Ray(tip,new Vector3(x,0,z));
    assert.ok(socket.some(t=>ray.intersectTriangle(t.a,t.b,t.c,false,new Vector3())),'open finial socket');
   }
  }
  assert.equal(sockets,1,'expected one finial on the spindle axis');
 }finally{for(const g of [frameGeo,prismGeo,globeGeo,chainsGeo])g.dispose()}
});
