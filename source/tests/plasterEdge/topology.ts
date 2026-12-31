import assert from 'node:assert/strict';
import {Box3,Triangle,Vector3,type BufferGeometry,type Mesh} from 'three';
import type {Quality} from '../../src/contracts';
import {foyerAllowsAtCollapse} from '../../src/foyerFloor';
import {depth,left,near,span} from '../../src/chipShade/mask';

type P=readonly [number,number];
// Strict positive-area intersection test. Exact common edges and vertices
// are expected in a triangulation. Check each potential separating axis.
function overlap(a:P[],b:P[]){
 for(const poly of [a,b])for(let i=0;i<3;i++){
  const p=poly[i],q=poly[(i+1)%3];
  const project=(v:P)=>(q[1]-p[1])*(v[0]-p[0])-(q[0]-p[0])*(v[1]-p[1]);
  const s=a.map(project),t=b.map(project);
  if(Math.max(...s)<=Math.min(...t)+1e-10||Math.max(...t)<=Math.min(...s)+1e-10)return false
 }
 return true
}

export function topology(m:Mesh<BufferGeometry>,old:BufferGeometry,q:Quality){
 const g=m.geometry,ids=g.index!.array,pos=g.attributes.position;
 const p=Array.from({length:pos.count},(_,i)=>new Vector3().fromBufferAttribute(pos,i));
 const first=old.index!.count/3-3,extra=ids.length/3-old.index!.count/3;
 assert.ok(extra>0&&extra<=(q==='high'?500:240));assert.ok(ids instanceof Uint16Array);
 assert.deepEqual(g.boundingBox,old.boundingBox);
 assert.deepEqual(g.boundingSphere,old.boundingSphere);
 assert.deepEqual(Object.keys(g.attributes).sort(),Object.keys(old.attributes).sort());
 for(const key of Object.keys(old.attributes)){
  const a=old.attributes[key],b=g.attributes[key];
  assert.ok(b.array.every(Number.isFinite));
  assert.deepEqual(b.array.slice(0,a.array.length),a.array)
 }
 const unchanged=Array.from(old.index!.array);unchanged.splice(24,6);unchanged.splice(9,3);
 assert.deepEqual(Array.from(ids.slice(0,3*first)),unchanged);
 assert.equal(new Set(ids).size,p.length);
 const west=p[0].x,x1=p[6].x,y0=p[0].y,y1=p[4].y,z0=p[4].z,z1=p[7].z,z2=p[6].z;
 const key=(p:Vector3)=>p.toArray().join(',');
 const verts=new Set(p.map(key)),edges=new Map<string,number>(),patch=new Box3();
 const projected:{front:P[][];back:P[][]}={front:[],back:[]};
 let minArea=Infinity,frontArea=0,backArea=0,volume=0,receiverError=0,receivers=0;
 for(let i=0;i<ids.length;i+=3){
  const tri=new Triangle(p[ids[i]],p[ids[i+1]],p[ids[i+2]]);
  const v=[tri.a,tri.b,tri.c],n=tri.getNormal(new Vector3()),area=tri.getArea();
  assert.ok(area>1e-7);minArea=Math.min(minArea,area);
  for(let j=0;j<3;j++){
   const k=[key(v[j]),key(v[(j+1)%3])].sort().join(';');
   edges.set(k,(edges.get(k)??0)+1)
  }
  if(i<first*3)continue;
  const back=v.every(a=>a.y===y1);
  // New triangles are either graphs x=f(y,z) or subdivisions of the
  // original back on y=y1. Respective projections tile without overlap.
  if(back){
   assert.ok(n.y<-.99999);
   backArea+=area;
   projected.back.push(v.map(a=>[a.x,a.z]))
  }else{
   assert.ok(n.x<-.001);
   frontArea-=n.x*area;
   volume+=-n.x*area*(tri.getMidpoint(new Vector3()).x-west)*.912*.81;
   projected.front.push(v.map(a=>[a.z,a.y]));
   if(v.some(a=>a.x>west))for(const point of v)patch.expandByPoint(m.localToWorld(point.clone()))
  }
  for(const [j,a] of v.entries()){
   const id=ids[i+j],normal=new Vector3().fromBufferAttribute(g.attributes.normal,id);
   assert.ok(normal.dot(n)>.99999);
   assert.ok(a.y>=y0&&a.y<=y1&&a.x>=west&&a.x<=x1&&a.z>=z0&&a.z<=z2);
   // The original, unmodified half-triangle lies across this diagonal.
   const u=(a.x-west)/(x1-west);
   assert.ok(u<=(a.z-z0)/(z2-z0)+1e-7);
   if(back){
    const t=(a.z-z0-u*(z2-z1))/(z1-z0);
    assert.ok(Math.abs(g.attributes.uv.getX(id)-u)<1e-6&&Math.abs(g.attributes.uv.getY(id)-t)<1e-6);
    receivers++;
    const expected=new Vector3(a.x*.912-.692,.127,a.z*.81-.23);
    receiverError=Math.max(receiverError,expected.distanceTo(m.localToWorld(a.clone())))
   }else{
    // Raised relief cannot touch either longitudinal wall, the original
    // underside or the first unbroken top triangle.
    assert.ok(a.z<=z1);
    if(a.x>west)assert.ok(a.z>-.02&&a.z<.63&&a.y>y0+.009&&a.x<west+.176);
    assert.ok(Math.abs(normal.y)<.999)
   }
  }
 }
 assert.ok(receiverError<1e-6&&receivers>0);
 assert.ok([...edges.values()].every(n=>n===2));
 assert.equal(verts.size-edges.size+ids.length/3,2);
 assert.ok(Math.abs(frontArea-(y1-y0)*(z1-z0))<1e-8);
 assert.ok(backArea<(x1-west)*(z1-z0)/2&&backArea>0);
 let pairs=0;
 for(const poly of [projected.front,projected.back])for(let i=0;i<poly.length;i++)for(let j=i+1;j<poly.length;j++){
  assert.ok(!overlap(poly[i],poly[j]),'positive overlap '+i+'/'+j);pairs++
 }
 let footprintSamples=0;
 for(let x=patch.min.x;x<=patch.max.x;x+=.01)for(let z=patch.min.z;z<=patch.max.z;z+=.01){
  assert.ok(!foyerAllowsAtCollapse(.59,x,z)&&!foyerAllowsAtCollapse(1,x,z));footprintSamples++
 }
 return {patch,stats:{triangles:ids.length/3,extra,vertices:p.length,originalVertices:old.attributes.position.count,
  weldedVertices:verts.size,edges:edges.size,minArea,pairs,volume,receiverError,footprintSamples,
  patchMin:patch.min.toArray(),patchMax:patch.max.toArray()}}
}

export function clearance(m:Mesh,patch:Box3){
 const {position:p}=m.geometry.attributes,idx=m.geometry.index!.array;
 const point=(i:number)=>new Vector3().fromBufferAttribute(p,idx[i]).applyMatrix4(m.matrixWorld);
 const box=new Box3();let gap=Infinity;
 for(let i=0;i<idx.length;i+=3){
  const t=new Triangle(point(i),point(i+1),point(i+2));
  assert.ok(!patch.intersectsTriangle(t));
  box.setFromPoints([t.a,t.b,t.c]);
  gap=Math.min(gap,Math.max(...(['x','y','z'] as const).map(d=>Math.max(box.min[d]-patch.max[d],patch.min[d]-box.max[d]))))
 }
 assert.ok(gap>.12);return gap
}

export function shadowClearance(mask:{data:Uint8Array,width:number,height:number},patch:Box3){
 const {data,width,height}=mask;
 let gap=Infinity;
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  if(!data[j*width+i])continue;
  // Include full support of G27's bilinear filter around each texel.
  const x=left+(i+.5)*span/width,z=near+(j+.5)*depth/height;
  const dx=Math.max(x-patch.max.x,patch.min.x-x)-span/width;
  const dz=Math.max(z-patch.max.z,patch.min.z-z)-depth/height;
  gap=Math.min(gap,Math.max(dx,dz))
 }
 assert.ok(gap>.08);return gap
}
