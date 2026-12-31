import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import * as T from 'three';
import {createConnectorHall} from '../../src/connectorHall';

const kinds=['pit','landing','artists','service'] as const;
type Hall=ReturnType<typeof createConnectorHall>;
type Mesh=T.Mesh<T.BufferGeometry,T.ShaderMaterial>;

function objects(hall:Hall){
 const meshes:Mesh[]=[];
 hall.scene.traverse(o=>{if(o instanceof T.Mesh)meshes.push(o as Mesh)});
 return meshes
}

function fingerprint(hall:Hall){
 const hash=createHash('sha256');
 for(const m of objects(hall)){
  hash.update(m.name+(m.visible?'1':'0'));
  const geom=m.geometry;
  for(const a of [...Object.values(geom.attributes),geom.index!]){
   hash.update(new Uint8Array(a.array.buffer,a.array.byteOffset,a.array.byteLength))
  }
 }
 const u=objects(hall)[0].material.uniforms;
 hash.update(JSON.stringify([u.shape.value,u.lamps.value,u.damage.value]));
 hash.update(u.ground.value.image.data);
 return hash.digest('hex')
}

function survey(geometry:T.BufferGeometry,box:T.Box3){
 const {position:p,normal:n,stock,tint}=geometry.attributes;
 const idx=geometry.index!;
 const tr=new T.Triangle();
 assert.equal(idx.count%3,0);
 for(const attr of [p,n,tint,stock]){
  assert.equal(attr.count,p.count);
  assert(attr.array.every(Number.isFinite))
 }
 for(let i=0;i<p.count;i++){
  const length=Math.hypot(n.getX(i),n.getY(i),n.getZ(i));
  assert(Math.abs(length-1)<1e-5)
 }
 const aabb=new T.Box3();
 for(let i=0;i<idx.count;i+=3){
  const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
  assert(a<p.count&&b<p.count&&c<p.count);
  assert(stock.getX(a)===stock.getX(b)&&stock.getX(a)===stock.getX(c));
  tr.a.fromBufferAttribute(p,a);
  tr.b.fromBufferAttribute(p,b);
  tr.c.fromBufferAttribute(p,c);
  assert(tr.getArea()>1e-11);
  aabb.makeEmpty().expandByPoint(tr.a).expandByPoint(tr.b).expandByPoint(tr.c);
  if(aabb.intersectsBox(box))assert(!box.intersectsTriangle(tr),JSON.stringify(tr))
 }
 return idx.count/3
}

function line(hall:Hall,x:number,y:number,z:number,dx:number,dy:number,dz:number){
 const hits=new T.Raycaster(new T.Vector3(x,y,z),new T.Vector3(dx,dy,dz).normalize())
  .intersectObjects(hall.scene.children,true);
 assert(hits.length>0);
 return hits[0].distance
}

for(const quality of ['low','high'] as const){
 const limit=quality==='high'?100000:48000;
 for(const kind of kinds)test(quality+' '+kind+' keeps the entire walking prism clear with both doors open',()=>{
  const hall=createConnectorHall(quality);
  try{
   hall.apply(kind,1);
   hall.scene.updateMatrixWorld(true);
   const mesh=objects(hall);
   assert.equal(mesh.length,2);
   assert(mesh.every(m=>m.visible));
   // Test faces as well as corners, with 4 cm to spare on each side.
   const box=new T.Box3(new T.Vector3(-.9,.00001,-7.2),new T.Vector3(.9,2.05,0));
   const triangles=mesh.reduce((n,m)=>n+survey(m.geometry,box),0);
   assert(triangles<limit);
   for(const x of [-.86,0,.86]){
    for(const z of [-7.2,-4.97,-3.6,-2.23,0]){
     assert(Math.abs(line(hall,x,1.62,z,0,-1,0)-1.62)<1e-5);
     assert(line(hall,x,1.62,z,0,1,0)>.43);
     for(const side of [-1,1])assert(line(hall,x,1.62,z,side,0,0)>.08)
    }
   }
   for(const sign of [-1,1]){
    const z=sign<0?0:-7.2;
    assert(line(hall,0,1.62,z,0,0,sign)>8);
    assert(line(hall,0,1.62,z,0,0,-sign)>.5)
   }
   // Every active lamp point sits inside a real glass cup, on either LOD.
   const lights=mesh[0].material.uniforms.lamps.value as T.Vector4[];
   assert(lights.some(l=>l.w>0));
   for(const p of lights.filter(l=>l.w>0)){
    const ray=new T.Raycaster(new T.Vector3(p.x,p.y,p.z),new T.Vector3(-Math.sign(p.x),0,0));
    const hit=ray.intersectObject(mesh[0])[0];
    assert(hit.distance>.05&&hit.distance<.13);
    assert.equal(mesh[0].geometry.attributes.stock.getX(hit.face!.a),4)
   }
  }finally{hall.dispose()}
 });

 test(quality+' repeat, variant eviction and disposal do not leak or change the scene',()=>{
  const hall=createConnectorHall(quality);
  assert.equal(hall.scene.children.length,0);
  const hashes=new Map<string,string>(),seen=new Set<T.BufferGeometry>();
  const released=new Set<T.BufferGeometry>();
  let live=0,mat=0,map=0;
  let surface:T.ShaderMaterial|undefined;
  for(const kind of [...kinds,...kinds.slice().reverse()]){
   hall.apply(kind);
   const [body,chips]=objects(hall);
   assert(!chips.visible);
   assert.equal(body.material,chips.material);
   if(!surface){
    surface=body.material;
    surface.addEventListener('dispose',()=>mat++);
    (surface.uniforms.ground.value as T.Texture).addEventListener('dispose',()=>map++)
   }
   assert.equal(surface,body.material);
   for(const {geometry:g} of [body,chips]){
    assert(!released.has(g));
    if(seen.has(g))continue;
    seen.add(g);
    const count=g.index!.count/3;
    live+=count;
    g.addEventListener('dispose',()=>{
     assert(!released.has(g));
     released.add(g);live-=count
    })
   }
   assert(live<=limit);
   const clean=fingerprint(hall);
   if(hashes.has(kind))assert.equal(hashes.get(kind),clean);
   hashes.set(kind,clean);
   for(const amount of [1,.5,5,-1,NaN,0]){
    hall.apply(kind,amount);
    const d=body.material.uniforms.damage.value;
    assert.equal(d,Number.isFinite(amount)?Math.max(0,Math.min(1,amount)):0);
    assert.equal(objects(hall)[0],body);
    assert.equal(objects(hall)[1],chips);
    if(amount===1)assert(chips.visible)
   }
   assert.equal(fingerprint(hall),clean)
  }
  assert.equal(new Set(hashes.values()).size,4);
  hall.dispose();hall.dispose();hall.apply('pit',.7);
  assert.equal(mat,1);assert.equal(map,1);assert.equal(live,0);
  assert.equal(hall.scene.children.length,0);
  assert.equal(seen.size,released.size)
 })
}
