import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Box3,Mesh,MeshStandardMaterial,BufferGeometry,Vector3 as V,Raycaster,DataTexture} from 'three';
import {createFirstInvitation} from '../../src/firstInvitation';
import type {Quality} from '../../src/contracts';

function digest(parts:Mesh[]){
 const hash=createHash('sha256');
 for(const m of parts){
  hash.update(JSON.stringify(m.matrixWorld.elements));
  for(const a of Object.values(m.geometry.attributes))hash.update(a.array)
 }
 return hash.digest('hex')
}
function verify(m:Mesh){
 const g=m.geometry;
 for(const a of Object.values(g.attributes))assert(a.array.every(Number.isFinite));
 const p=new V(),n=g.attributes.normal;
 let error=0;
 for(let i=0;i<n.count;i++)error=Math.max(error,Math.abs(p.fromBufferAttribute(n,i).length()-1));
 assert(error<.00001,m.name+' normals '+error);
 return error
}
export function audit(q:Quality){
 const item=createFirstInvitation(q),other=createFirstInvitation(q),{root}=item;
 const parts=root.children as Mesh<BufferGeometry,MeshStandardMaterial[]>[];
 const [paper,skin,nail,cuff]=parts;
 const geos=parts.map(m=>m.geometry);
 const map=paper.material[0].map as DataTexture;
 const independent=other.root.children[0] as typeof paper;
 assert(independent.material[0].map!==map&&map.image.width===1024&&map.image.height===512);
 const before=digest(other.root.children as Mesh[]);
 const counts=parts.map(m=>m.geometry.index!.count/3),triangles=counts.reduce((a,b)=>a+b);
 const draws=parts.reduce((n,m)=>n+Math.max(1,m.geometry.groups.length),0);
 assert(draws<=10&&triangles<=(q==='high'?14000:8000));
 let normalError=0;
 const mats=new Set(parts.flatMap(m=>m.material));
 for(const [i,m] of parts.entries()){
  assert.equal(m.userData.evidence,'invented');assert(!m.castShadow);
  assert(m.geometry!==(other.root.children[i] as Mesh).geometry);
  normalError=Math.max(normalError,verify(m))
 }
 function apply(d:number,p:number){item.apply(d,p);root.updateMatrixWorld(true)}
 const face=paper.geometry.attributes.position,uv=paper.geometry.attributes.uv,faces=paper.geometry.index!;
 const front=paper.userData.frontVertices;
 const ray=new Raycaster(),eye=new V(-.05,.058,.38);
 function read(){
  // All rays to the type block and the small mark must hit recto first.
  let probes=0;
  for(const [u0,u1,v0,v1] of [[180,810,82,172],[120,854,204,324],[424,566,388,428]]){
   for(let x=u0;x<=u1;x+=22)for(let y=v0;y<=v1;y+=17){
    const point=new V(.162*(x/1024-.5),.082*(.5-y/512),0);
    ray.set(eye,point.sub(eye).normalize());
    const h=ray.intersectObjects(parts)[0];
    assert(h.object===paper&&h.face!.materialIndex===0&&h.face!.normal.z>.8,JSON.stringify([x,y,h.object.name]));
    assert(Math.abs(h.uv!.x-x/1024)<.016&&Math.abs(h.uv!.y-(1-y/512))<.023);probes++
   }
  }
  return probes
 }
 function contact(){
  // At the grip the leaf is planar. Verify the plane directly from
  // both sheets of the live mesh, including triangles bordering the grip.
  const plus=face.getZ(front-1),minus=face.getZ(2*front-1);
  assert(Math.abs(plus-minus-.00062)<1e-8);
  for(let i=0;i<paper.geometry.groups[0].count;i+=3){
   const a=faces.getX(i),b=faces.getX(i+1),c=faces.getX(i+2);
   const D=(face.getX(b)-face.getX(a))*(face.getY(c)-face.getY(a))-(face.getY(b)-face.getY(a))*(face.getX(c)-face.getX(a));
   assert(D>0,'foldover');
   if(Math.max(face.getX(a),face.getX(b),face.getX(c))>.045)
    for(const j of [a,b,c])assert(face.getZ(j)===plus&&face.getZ(j+front)===minus)
  }
  const pads=[new V(),new V()],area=[0,0];
  let gap=Infinity,otherGap=Infinity;
  for(const m of [skin,nail,cuff]){
   const p=m.geometry.attributes.position,I=m.geometry.index!;
   const A=new V(),B=new V(),C=new V();
   for(let i=0;i<I.count;i+=3){
    const id=I.getX(i);
    A.fromBufferAttribute(p,id).applyMatrix4(m.matrixWorld);
    B.fromBufferAttribute(p,I.getX(i+1)).applyMatrix4(m.matrixWorld);
    C.fromBufferAttribute(p,I.getX(i+2)).applyMatrix4(m.matrixWorld);
    if(Math.min(A.x,B.x,C.x)>.081001||Math.max(A.y,B.y,C.y)<-.041001)continue;
    assert(Math.min(A.x,B.x,C.x)>.045,m.name+' outside flat region');
    const lo=Math.min(A.z,B.z,C.z),hi=Math.max(A.z,B.z,C.z);
    const g=Math.max(lo-plus,minus-hi);
    assert(g>=-1e-8,m.name+' penetration '+g);
    gap=Math.min(gap,g);
    const pad=m!==skin?-1:id>=m.userData.ranges.thumb[0]&&id<m.userData.ranges.thumb[1]?0:
     id>=m.userData.ranges.index[0]&&id<m.userData.ranges.index[1]?1:-1;
    if(pad<0)otherGap=Math.min(otherGap,g);
    if(pad<0||g>1e-8||hi-lo>1e-8)continue;
    assert(pad===0?lo>plus-1e-8:hi<minus+1e-8);
    assert(Math.max(A.x,B.x,C.x)<.081&&Math.min(A.y,B.y,C.y)>-.041);
    const w=.5e6*Math.abs((B.x-A.x)*(C.y-A.y)-(B.y-A.y)*(C.x-A.x));
    area[pad]+=w;
    for(const p of [A,B,C])pads[pad].addScaledVector(p,w/3)
   }
  }
  assert(area.every(a=>a>10)&&otherGap>.0002,JSON.stringify({area,otherGap}));
  return {areaMM2:area,centres:pads.map((v,i)=>v.divideScalar(area[i]).toArray()),gap,otherGap}
 }
 const frames=[];
 let prev=0;
 for(let i=0;i<=32;i++){
  const d=i/32,p=(i*13%33)/32;
  apply(d,p);const fit=contact();
  normalError=Math.max(normalError,verify(paper));
  let loss=0;
  for(let j=0;j<front;j++){
   assert(Math.abs(uv.getX(j)-(.5+face.getX(j)/.162))<1e-6);
   assert(Math.abs(uv.getY(j)-(.5+face.getY(j)/.082))<1e-6);
   if(!j||face.getY(j)!==face.getY(j-1))loss=Math.max(loss,face.getX(j)+.081)
  }
  assert(loss>=prev-1e-8);prev=loss;
  if(i%8===0)frames.push({d,p,loss,fit,probes:read()})
 }
 assert(prev>.008&&prev<.016);assert.equal(before,digest(other.root.children as Mesh[]));other.dispose();
 const sleeve=new Box3();
 const stops=[];
 for(const p of [0,1]){
  apply(0,p);stops.push(contact());sleeve.union(new Box3().setFromObject(cuff,true));
  const zero=digest(parts);
  apply(1,p);const fire=digest(parts);assert.notEqual(fire,zero);
  apply(.728,.781);apply(1,p);assert.equal(digest(parts),fire);
  apply(0,p);apply(0,p);assert.equal(digest(parts),zero)
 }
 apply(0,0);const clean=new Box3().setFromObject(paper,true);
 assert(Math.abs(clean.max.x-.081)<1e-7&&Math.abs(clean.min.y+.041)<1e-7);
 const center=new Raycaster(new V(0,0,1),new V(0,0,-1)).intersectObject(paper)[0];
 assert(Math.abs(center.point.z-.00031)<1e-7);
 let releases=0;
 for(const resource of [...mats,...geos,map])resource.addEventListener('dispose',()=>releases++);
 root.visible=false;root.position.set(1,2,3);root.rotation.x=.471;
 item.apply(1,.231);
 assert(!root.visible&&root.position.equals(new V(1,2,3))&&root.rotation.x===.471);
 for(const [i,m] of parts.entries())assert(m.geometry===geos[i]);
 item.dispose();item.dispose();item.apply(0,0);
 assert.equal(releases,mats.size+geos.length+1);assert.equal(root.children.length,0);
 return {q,draws,triangles,counts,clean,sleeve,frames,stops,normalError,releases}
}
