import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createStreet} from '../../src/street';
import {Neighbours} from '../../src/director/neighbours';
import {createNeighbourFinish} from '../../src/neighbours';
import {historyView} from '../../src/director/score';
import {streetAt} from '../../src/director/streetTime';

const near=(got:number,want:number)=>assert.ok(Math.abs(got-want)<.00001,got+' vs '+want);
const cast=new T.Raycaster();
function hit(objects:T.Object3D[],from:number[],to:number[]){
 const a=new T.Vector3().fromArray(from);
 cast.set(a,new T.Vector3().fromArray(to).sub(a).normalize());
 const h=cast.intersectObjects(objects,false)[0];
 assert.ok(h,'No surface on ray '+from+' -> '+to);return h
}
function compile(m:T.Material){
 const s={vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader,
  uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0];
 m.onBeforeCompile(s,{} as T.WebGLRenderer);
 return s
}
for(const q of ['low','high'] as const)test(q+' · closed shops, exact pavement, real openings and reversible street weather',()=>{
 const model=createStreet(q),blocks=new Neighbours(q),root=model.root;
 const city=root.getObjectByName('adjoining_houses') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
 const curb=root.getObjectByName('curb_and_forecourt') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
 const originals=[city.geometry,city.material,curb.geometry,curb.material,root.children.length];
 const install=()=>createNeighbourFinish(root,blocks.root,q);
 let kit=install();
 try{
  const detail=city.getObjectByName('opposite_joinery') as T.Mesh;
  assert.equal(detail.parent,city);
  assert.equal(city.children.length,1);assert.equal(detail.castShadow,false);
  assert.equal(detail.material,city.material);assert.equal(detail.geometry.groups.length,0);
  assert.equal(city.userData.evidence,'estimate');assert.equal(detail.userData.evidence,'invented');
  assert.equal(curb.geometry,originals[2]);assert.equal(curb.material,originals[3]);
  assert.equal(root.children.length,originals[4]);assert.equal(blocks.root.children.length,6);
  const g=detail.geometry,pos=g.attributes.position,tri=new T.Triangle(),ids=g.index!.array;
  assert.ok(ids.length/3<=(q==='high'?5800:3200));
  assert.ok(g.boundingBox!.min.z>=5);
  assert.ok(g.boundingBox!.max.y<13.45);
  assert.ok(city.geometry.boundingBox!.containsBox(g.boundingBox!));
  for(let i=0;i<ids.length;i+=3){
   tri.setFromAttributeAndIndices(pos,ids[i],ids[i+1],ids[i+2]);
   assert.ok(tri.getArea()>1e-6,'all faces are non-degenerate');
   const normal=tri.getNormal(new T.Vector3());
   for(let j=i;j<i+3;j++){
    const k=ids[j];
    assert.ok(normal.dot(new T.Vector3().fromBufferAttribute(g.attributes.normal,k))>.999);
    const x=pos.getX(k),z=pos.getZ(k);
    assert.ok(x>=58.70||z>=21.8049,'stay across the street, outside the walk');
    assert.ok(pos.getY(k)>=0);
    assert.equal(g.attributes.tenancy.getZ(k),g.attributes.tenancy.getZ(ids[i]))
   }
  }
  root.updateMatrixWorld(true);
  for(const x of [-20.65,-5.41,0,6.59,22.31]){
   const street=hit([curb],[x,1,21.804],[x,0,21.804]);
   const slab=hit([detail],[x,1,21.806],[x,0,21.806]);
   near(street.point.y,.158);near(slab.point.y,street.point.y)
  }
  const ray=(x:number,y:number)=>hit([city,detail],[x,y,10],[x,y,23]);
  for(const x of [-14.46,0,14.46]){
   near(ray(x+.30,1.41).point.z,22.325);
   near(ray(x+.77,1.41).point.z,22.104);
   near(ray(x+.04,2.81).point.z,22.357);
   near(ray(x+.04,.23).point.z,21.893);
   for(const s of [-1,1])near(ray(x+1.37*s,2.12).point.z,22.566)
  }
  for(const x of [-17.2,0,17.2])for(let j=0;j<6;j++){
   for(const y of [5.01,8.02])near(ray(x+2.74*(j-2.5),y).point.z,22.566)
  }
  // The right edge of the pavement view points along the street, at
  // its return, perpendicular to the facade framed by the porch.
  const atEnd=(z:number,y:number)=>hit([city,detail],[41,y,z],[70,y,z]);
  near(atEnd(14,8.1).point.x,64+4*Math.cos(5)-5.5+.166);
  near(atEnd(15.61,1.6).point.x,64+4*Math.cos(5)-5.5-.247);
  near(hit([detail],[59.35,1,12],[59.35,0,12]).point.y,.158);
  // Compile both real hooks. The curb and the six rented batches keep
  // their original shader paths and the clock belongs to the weather.
  const street=compile(city.material),walk=compile(curb.material);
  const rental=compile((blocks.root.getObjectByName('rental_0') as T.Mesh).material as T.Material);
  for(const key of ['climate','ember','dirt','loss'])assert.equal(street.uniforms[key],walk.uniforms[key]);
  assert.match(street.fragmentShader,/bayLight/);
  for(const s of [walk,rental])assert.doesNotMatch(s.fragmentShader,/bayLight/);
  const state=(time:number)=>{
   const reading=streetAt({view:historyView(time)});
   model.apply(reading);
   return ['climate','ember','dirt','loss'].map(k=>street.uniforms[k].value.toArray())
  };
  const night=state(107),dawn=state(139.8);
  assert.notDeepEqual(night,dawn);state(121);assert.deepEqual(state(107),night);
  const old=Array.from(pos.array);
  let releases=0;g.addEventListener('dispose',()=>releases++);
  kit.dispose();kit.dispose();
  assert.equal(releases,1);assert.equal(city.children.length,0);assert.equal(city.geometry,originals[0]);
  assert.equal(city.material,originals[1]);
  kit=install();
  const fresh=city.getObjectByName('opposite_joinery') as T.Mesh;
  assert.deepEqual(old,Array.from(fresh.geometry.attributes.position.array))
 }finally{kit.dispose();blocks.dispose();model.dispose()}
})
