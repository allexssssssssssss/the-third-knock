import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createOpeningGuests} from '../../src/openingGuests';
import {marksFor} from '../../src/openingGuests/plan';
import {createStreet} from '../../src/street';
import {streetAt,streetCut} from '../../src/director/streetTime';
import {historyView} from '../../src/director/score';
import {Lens} from '../../src/director/camera';

type Section={id:string;start:number;waist:number;face:number;hand:number;end:number};
type Visitors=ReturnType<typeof createOpeningGuests>;
const geometry=(a:Visitors)=>(a.root.children[0] as T.Mesh).geometry;
const sections=(a:Visitors)=>a.root.children[0].userData.parts as Section[];
function copy(a:Visitors){
 const g=geometry(a);
 return Buffer.concat([g.attributes.position,g.attributes.normal,g.attributes.color].map(attr=>{
  const v=attr.array;return Buffer.from(v.buffer,v.byteOffset,v.byteLength)
 }))
}
function fan(a:Visitors){
 const {position,color}=geometry(a).attributes;
 const scarf=sections(a).find(p=>p.id==='fan')!;
 const v=new T.Vector3(),p=new T.Vector3();
 let n=0;
 for(let j=scarf.hand;j<scarf.end;j++){
  if(color.getX(j)>.98&&color.getY(j)>.93){
   v.add(p.fromBufferAttribute(position,j));n++
  }
 }
 assert.ok(n>20);return v.multiplyScalar(1/n)
}

for(const q of ['high','low'] as const){
 test(q+' · only the finished 1821 exterior ever builds or moves',()=>{
  const parent=new T.Scene(),v=createOpeningGuests(parent,q);
  assert.equal(parent.children[0],v.root);
  for(const t of [NaN,Infinity,-2,25.3,36.8,38,38.4599,41.17,42,106.98,112.2,138.9]){
   v.update(true,t);assert.equal(v.root.visible,false);assert.equal(v.root.children.length,0)
  }
  v.update(false,39.73);assert.equal(v.root.children.length,0);
  v.update(true,38.46);assert.equal(v.root.visible,true);
  const a=geometry(v).attributes.position as T.BufferAttribute;
  const prev=a.version;
  for(const t of [38,41.17,42,107.2,122.4])v.update(true,t);
  v.update(false,39.74);assert.equal(v.root.visible,false);assert.equal(a.version,prev);
  v.update(true,41.169);assert.equal(v.root.visible,true);
  v.dispose();v.dispose();v.update(true,39.59);
  assert.equal(v.root.visible,false);assert.equal(parent.children.length,0);
  assert.equal(v.root.children.length,0)
 });

 test(q+' · real treads, no sliding or neighbours in the lamps',()=>{
  const street=createStreet(q),scene=new T.Scene();
  scene.add(street.root);street.apply(streetAt({view:historyView(39.72)}));
  const supports=['vestibule_stairs','curb_and_forecourt','paves'].map(key=>{
   const o=street.root.getObjectByName(key)!;assert.ok(o?.visible);return o
  });
  const a=createOpeningGuests(scene,q);a.update(true,39.72);
  scene.updateMatrixWorld(true);
  const positions=geometry(a).attributes.position,plan=marksFor(q);
  const v=new T.Vector3(),ray=new T.Raycaster(),down=new T.Vector3(0,-1,0);
  const resting=new Map<number,T.Vector3>();
  const people=sections(a);assert.equal(people.length,plan.length);
  assert.equal(people.length,21);
  const layers=new Set<number>();
  for(let i=0;i<people.length;i++){
   const part=people[i],g=plan[i];let count=0,min=Infinity;
   assert.equal(g.id,part.id);layers.add(g.y);
   for(let j=part.start;j<part.waist;j++){
    v.fromBufferAttribute(positions,j);
    min=Math.min(min,v.y-g.y);
    if(v.y>g.y+.047)continue;
    resting.set(j,v.clone());
    ray.set(v.clone().addScaledVector(down,-.45),down);
    const first=ray.intersectObjects(supports,false)[0];
    assert.ok(first&&Math.abs(first.point.y-g.y)<1e-5,'support '+g.id);
    count++
   }
   assert.ok(count>=5&&min>=0&&min<.016,g.id+' contact')
  }
  assert.ok(layers.has(.3305)&&layers.has(.4705)&&layers.has(.494));
  const p=new T.Vector3();let lastFan:T.Vector3|undefined;
  let low=Infinity,high=-Infinity;
  for(let j=0;j<=81;j++){
   a.update(true,38.46+j/30);
   for(const [index,world] of resting)assert.ok(world.equals(p.fromBufferAttribute(positions,index)));
   for(const part of people)for(let k=part.start;k<part.end;k++){
    p.fromBufferAttribute(positions,k);
    assert.ok(Number.isFinite(p.x+p.y+p.z));
    assert.ok(Math.hypot(p.x+24.94,p.z-8.48)>.258);
    assert.ok(Math.hypot(p.x+17.62,p.z-8.03)>.258);
    if(part.id==='threshold'&&p.x< -23.47)assert.ok(p.z>7.144,'portal return');
    if(part.id==='side')assert.ok(p.x< -25.431,'closed side leaf')
   }
   const next=fan(a);
   if(lastFan)assert.ok(next.distanceTo(lastFan)<.042,'discontinuous silk');
   low=Math.min(low,next.y);high=Math.max(high,next.y);lastFan=next
  }
  assert.ok(high-low>.154);
  a.dispose();street.dispose()
 });

 test(q+' · fan and conversation are visible through the actual corner view',()=>{
  const street=createStreet(q),scene=new T.Scene(),lens=new Lens();
  scene.add(street.root);
  const a=createOpeningGuests(scene,q);
  const start=street.views[0],delta=new T.Vector3(...start.look).sub(new T.Vector3(...start.pos));
  delta.y=0;delta.normalize();
  for(const t of [38.93,39.72,41.08]){
   street.apply(streetAt({view:historyView(t)}));a.update(true,t);scene.updateMatrixWorld(true);
   const cut=streetCut(t,false)!;assert.equal(cut.index,0);
   const v=new T.Vector3(...start.pos).addScaledVector(delta,cut.track);
   const meshes:T.Mesh[]=[];
   scene.traverseVisible(o=>{if(o instanceof T.Mesh&&!o.material.transparent)meshes.push(o)});
   const silk=fan(a),target=new T.Vector3();
   for(const [w,h] of [[1280,720],[390,844]]){
    lens.set({...start,pos:v.toArray(),mask:cut.mask,roll:0,exterior:true},w,h);
    const coords=lens.project(silk.toArray());assert.ok(coords.on);
    assert.ok(coords.y<.773&&coords.y>.5,'fan above the captions');
    for(const id of ['fan','invitation','neck']){
     const part=sections(a).find(p=>p.id===id)!;
     const c=new T.Vector3();
     for(let k=part.face;k<part.hand;k++)c.add(target.fromBufferAttribute(geometry(a).attributes.position,k));
     c.multiplyScalar(1/(part.hand-part.face));
     assert.ok(lens.project(c.toArray()).on);
     const ray=new T.Raycaster(v,c.clone().sub(v).normalize(),.01,70);
     const hit=ray.intersectObjects(meshes,false)[0];
     assert.equal(hit?.object.name,'opening_evening_dress');
     assert.ok(hit.face!.a>=part.start&&hit.face!.a<part.end,id+' occlusion')
    }
   }
  }
  a.dispose();street.dispose()
 });

 test(q+' · arbitrary seeks, costs, materials and complete cleanup',()=>{
  const parent=new T.Group(),other=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());
  parent.add(other);
  const v=createOpeningGuests(parent,q);
  v.update(true,39.72);const pose=copy(v);
  v.update(true,41.08);assert.ok(!copy(v).equals(pose));
  v.update(false,39.72);v.update(true,38.64);v.update(true,39.72);assert.ok(copy(v).equals(pose));
  const counts=new Map<object,number>();
  let triangles=0,calls=0;
  v.root.traverseVisible(o=>{
   assert.ok(!(o instanceof T.Light||o instanceof T.Camera));
   if(!(o instanceof T.Mesh))return;
   assert.equal(o.userData.evidence,'invented');
   assert.equal(o.castShadow,false);assert.equal(o.geometry.groups.length,0);
   calls++;triangles+=o.geometry.index.count/3;
   for(const x of [o.geometry,o.material] as (T.Material|T.BufferGeometry)[])
    x.addEventListener('dispose',()=>counts.set(x,(counts.get(x)??0)+1))
  });
  assert.equal(calls,2);assert.ok(triangles<=(q==='high'?32000:16000));
  v.dispose();v.dispose();
  assert.equal(counts.size,4);assert.ok([...counts.values()].every(n=>n===1));
  assert.equal(parent.children.length,1);assert.equal(parent.children[0],other);
  other.geometry.dispose();other.material.dispose()
 })
}
