import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {EMPTY_VIEW} from '../../src/contracts';
import {boxShot,boxTake} from '../../src/director/encore';
import {Lens} from '../../src/director/camera';
import {createDrape} from '../../src/drape';
import {buildStage} from '../../src/theatre/stage';
import {Sculpt} from '../../src/theatre/vignetteSculpt';
import {createFirstEntrance} from '../../src/firstEntrance';
import {Pose,entrancePoint,floor} from '../../src/firstEntrance/pose';
import {gesture} from '../../src/firstEntrance/figure';

type Unit=ReturnType<typeof createFirstEntrance>;
const body=(a:Unit)=>a.root.children.slice(0,2) as T.Mesh[];
const cast=(a:Unit)=>a.root.getObjectByName('entrance_shadow_and_light') as T.Mesh<T.BufferGeometry,T.ShaderMaterial>;

function snapshot(a:Unit){
 const arrays=body(a).flatMap(m=>['position','normal','color'].map(id=>{
  const v=m.geometry.attributes[id].array;
  return Buffer.from(v.buffer,v.byteOffset,v.byteLength)
 }));
 arrays.push(Buffer.from(JSON.stringify(cast(a).material.uniforms)));
 return Buffer.concat(arrays)
}

test('The glance precedes the offered hand. Both wrists follow two rigid segments',()=>{
 const p=new Pose(),u=new T.Vector3(),v=new T.Vector3(),hand=new T.Vector3();
 let low=Infinity,high=0;
 for(let i=0;i<=500;i++){
  const t=19.15+i/100;p.apply(t);
  for(const r of [p.lead,p.reply]){
   u.copy(r.shoulder).sub(r.elbow);v.copy(r.wrist).sub(r.elbow);
   const elbow=u.angleTo(v)*180/Math.PI;
   const flex=v.angleTo(hand.set(0,0,1).transformDirection(r.palm))*180/Math.PI;
   assert.ok(Math.abs(u.length()-.293)<1e-10&&Math.abs(v.length()-.249)<1e-10);
   assert.ok(elbow>60&&elbow<128);
   assert.ok(flex<26);
   assert.ok(hand.setFromMatrixPosition(r.palm).distanceTo(r.wrist)<1e-10);
   assert.ok(Math.abs(r.palm.determinant()-1)<1e-10)
  }
  const height=hand.set(0,0,.151).applyMatrix4(p.lead.palm).applyMatrix4(p.chest).y;
  low=Math.min(low,height);high=Math.max(high,height)
 }
 assert.ok(high-low>.53&&high<1.63);
 p.apply(20.20);assert.equal(p.phrase,0);
 assert.ok(p.breath>.47);
 p.apply(21.36);assert.equal(p.phrase,1)
});

for(const q of ['high','low'] as const){
 test(q+' · planted shoes, raked hem and actual moving drop',()=>{
  const stage=buildStage({} as Parameters<typeof buildStage>[0],q);
  const wood=stage.group.getObjectByName('stage_floor') as T.Mesh;
  const a=createFirstEntrance(q),d=createDrape(q,'cached');
  assert.ok(a.root.position.distanceTo(new T.Vector3(...entrancePoint))<1e-9);
  stage.group.updateMatrixWorld(true);a.root.updateMatrixWorld(true);
  const skirt=body(a)[0],p=new T.Vector3(),ray=new T.Raycaster();
  const cloth=d.root.getObjectByName('grand_pleated_drop_and_fixed_returns') as T.Mesh;
  const ca=cloth.geometry.attributes.position;
  const marks=new Set<number>();
  const hem=q==='high'?106:68;
  a.apply(true,21.36);
  for(let i=0;i<skirt.userData.waist;i++){
   p.fromBufferAttribute(skirt.geometry.attributes.position,i).applyMatrix4(skirt.matrixWorld);
   const h=p.y-floor(p.z);
   assert.ok(h>-.00001);
   if(i<hem||Math.abs(h)<.00001){
    ray.ray.origin.set(p.x,2,p.z);ray.ray.direction.set(0,-1,0);
    const contact=ray.intersectObject(wood,false)[0];
    assert.ok(contact);assert.ok(Math.abs(contact.point.y-floor(p.z))<1e-6);
    if(i<hem)assert.ok(h>.003&&h<.046);
    else marks.add(Math.sign(p.x-entrancePoint[0]))
   }
  }
  assert.equal(marks.size,2);
  let clearance=Infinity;
  for(let i=0;i<=32;i++){
   const t=19.15+i/10;
   d.apply({...EMPTY_VIEW,era:'repaired',time:t},'grand',boxTake(t,0).lift);
   a.apply(true,t);let front=-Infinity,back=Infinity;
   for(const m of body(a)){
    const pos=m.geometry.attributes.position;
    for(let j=0;j<pos.count;j++){
     p.fromBufferAttribute(pos,j).applyMatrix4(m.matrixWorld);
     assert.ok(Math.abs(p.x)<1.07&&p.y>=floor(p.z)-1e-6&&p.y<2.1);
     front=Math.max(front,p.z)
    }
   }
   for(let j=0;j<ca.count;j++)if(Math.abs(ca.getX(j))<1.42&&ca.getY(j)<2.4)back=Math.min(back,ca.getZ(j));
   clearance=Math.min(clearance,back-front)
  }
  assert.ok(clearance>.22&&clearance<.80);
  console.log(q,'minimum conservative curtain clearance (m)',clearance);
  d.dispose();a.dispose();stage.geometries.forEach(g=>g.dispose());
  stage.group.traverse(o=>{if(o instanceof T.Mesh)o.material.dispose()})
 });

 test(q+' · one connected surface around the bending elbow',()=>{
  const p=new Pose(),detail=q==='high';
  for(const r of [p.lead,p.reply]){
   const s=new Sculpt(detail),move=gesture(s,r,r===p.lead?-1:1);
   const geo=s.finish(),positions=geo.attributes.position,normals=geo.attributes.normal,index=geo.index!;
   const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),n=new T.Vector3();
   let alignment=1,area=Infinity;
   for(let i=0;i<=70;i++){
    p.apply(19.15+i*.05);move();
    for(let j=0;j<(detail?18:12)*23*6;j+=3){
     const u=index.getX(j),v=index.getX(j+1),w=index.getX(j+2);
     a.fromBufferAttribute(positions,u);b.fromBufferAttribute(positions,v);c.fromBufferAttribute(positions,w);
     n.fromBufferAttribute(normals,u);
     const cross=b.sub(a).cross(c.sub(a));
     area=Math.min(area,cross.length());alignment=Math.min(alignment,cross.normalize().dot(n))
    }
   }
   assert.ok(area>1e-8,'elbow skin has a collapsed triangle');
   assert.ok(alignment>.20,'elbow skin has an inverted triangle '+alignment);
   geo.dispose()
  }
 });

 test(q+' · framing from the first box and absolute rewind',()=>{
  const a=createFirstEntrance(q),lens=new Lens();
  assert.equal(a.root.visible,false);a.apply(true,21.36);
  const sample=snapshot(a);
  for(const [w,h,min] of [[1280,720,199],[390,844,137]]){
   lens.set({pos:[7.37,4.47,5.56],look:[-.06,1.66,-3.11],fov:27,roll:0,mask:0},w,h);
   a.root.updateMatrixWorld(true);
   const v=new T.Vector3();
   let y0=Infinity,y1=-Infinity;
   for(const m of body(a)){
    const pos=m.geometry.attributes.position;
    for(let j=0;j<pos.count;j++){
     v.fromBufferAttribute(pos,j).applyMatrix4(m.matrixWorld).project(lens.camera);
     assert.ok(Math.abs(v.x)<.61&&Math.abs(v.y)<.79);
     y0=Math.min(y0,v.y);y1=Math.max(y1,v.y)
    }
   }
   assert.ok((y1-y0)*h*.5>min)
  }
  for(const [w,h] of [[1280,720],[390,844]]){
   for(const t of [19.96,20.23,20.80,21.36,22.26]){
    const shot=boxShot(boxTake(t,0),w/h);
    lens.set(shot,w,h);a.apply(true,t);a.root.updateMatrixWorld(true);
    for(const m of body(a)){
     const pos=m.geometry.attributes.position,v=new T.Vector3();
     for(let j=0;j<pos.count;j++){
      v.fromBufferAttribute(pos,j).applyMatrix4(m.matrixWorld).project(lens.camera);
      assert.ok(Math.abs(v.x)<.72&&Math.abs(v.y)<.79)
     }
    }
   }
  }
  a.apply(true,19.63);assert.ok(!sample.equals(snapshot(a)));
  a.apply(false,23);assert.equal(a.root.visible,false);
  a.apply(true,22.34);a.apply(true,21.36);assert.ok(sample.equals(snapshot(a)));
  a.apply(true,NaN);const start=snapshot(a);a.apply(true,19.15);assert.ok(start.equals(snapshot(a)));
  a.dispose()
 });

 test(q+' · no global lights, exact ownership and budgets',()=>{
  const a=createFirstEntrance(q),host=new T.Group();
  host.add(a.root);a.apply(true,20.23);
  let tris=0,calls=0;
  const events=new Map<T.BufferGeometry|T.Material,number>();
  a.root.traverseVisible(o=>{
   assert.ok(!(o instanceof T.Light||o instanceof T.Camera));
   if(!(o instanceof T.Mesh))return;
   assert.equal(o.userData.evidence,'invented');
   assert.ok(!Array.isArray(o.material));
   assert.equal(o.geometry.groups.length,0);
   calls++;tris+=o.geometry.index.count/3;
   for(const item of [o.geometry,o.material] as (T.BufferGeometry|T.Material)[])
    item.addEventListener('dispose',()=>events.set(item,(events.get(item)??0)+1))
  });
  assert.equal(calls,3);assert.ok(tris<(q==='high'?28000:16000));
  a.dispose();a.dispose();a.apply(true,21.32);
  assert.equal(events.size,6);assert.ok([...events.values()].every(n=>n===1));
  assert.equal(a.root.visible,false);assert.equal(a.root.parent,null);assert.equal(host.children.length,0);
  assert.equal(a.root.children.length,0)
 })
}
