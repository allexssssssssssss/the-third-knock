import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {EMPTY_VIEW} from '../../src/contracts';
import {createTheatre} from '../../src/theatre';
import {createBoxSconce} from '../../src/boxSconce';
import {createDoorCraft} from '../../src/doorcraft';
import {passageTop,portals,threshold} from '../../src/finish/survey';
import {createHouseToday} from '../../src/houseToday';

const restored={...EMPTY_VIEW,era:'repaired' as const,time:4.45,age:.62};
type Glow=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
for(const q of ['high','low'] as const)test('House today: actual mounts, lit exits, private materials and release, '+q,()=>{
 const theatre=createTheatre(q),root=theatre.root,lamps=createBoxSconce(root,q);
 const doors=createDoorCraft(q);doors.apply(restored);doors.root.updateMatrixWorld(true);
 // Construction can be requested while the previous scene is a ruin.
 theatre.apply({...restored,era:'ruin',fall:{...restored.fall,hall:1}});
 const kit=createHouseToday(root,q);
 try{
  theatre.apply(restored);
  const bulbs=['hall_sconce_globes','hero_box_globes','lamp_gas_globes','era_repaired_bulbs'].map(name=>root.getObjectByName(name) as Glow);
  const materials=bulbs.map(o=>o.material),sources=materials.map(m=>m.emissiveIntensity);
  const ladder=root.getObjectByName('era_repair_shoring')!;
  const mask=ladder.layers.mask,original=root.children.slice();
  kit.apply(false,1);assert.deepEqual(root.children,original);
  kit.apply(true,0);
  const batch=root.getObjectByName('house_today')!;
  assert.ok(batch);assert.ok(ladder.visible);assert.equal(ladder.layers.mask,0);
  root.updateMatrixWorld(true);
  const bits:T.Mesh<T.BufferGeometry,T.Material>[]=[];
  batch.traverse(o=>{assert.equal(o instanceof T.Light,false);if(o instanceof T.Mesh)bits.push(o)});
  assert.ok(bits.length>0&&bits.length<=8);
  let faces=0;
  for(const {geometry:g} of bits){
   faces+=(g.index?.count??g.attributes.position.count)/3;
   for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite))
  }
  assert.ok(faces<=(q==='high'?24000:12000));
  const cast=(a:T.Vector3,b:T.Vector3,l:number,set:T.Object3D[])=>new T.Raycaster(a,b,0,l).intersectObjects(set,false)[0];
  const V=T.Vector3;
  const trim=doors.root.getObjectByName('doorcraft_joinery')!;
  for(const p of portals){
   const {x,z}=threshold(p,0,-1),dir=new V(Math.sin(p.yaw),0,Math.cos(p.yaw)),origin=new V(x,passageTop(p)+.04,z);
   const screen=cast(origin,dir,1,bits);
   assert.equal(screen.object.name,'lit_exits',p.id);
   const frame=cast(origin,dir,1,[trim]),back=cast(origin.clone().add(dir),dir.clone().negate(),1,bits);
   assert.ok(Math.abs(frame.distance+back.distance-1)<.005,p.id);
   origin.y=p.floor+1.84;
   assert.equal(cast(origin,dir,2,bits),undefined,'no projection into '+p.id)
  }
  // Opposed rays constrain the mount to a real surface of each quality.
  for(const side of [-1,1])for(const upper of [false,true])for(const z of [4.85,6.54,8.43]){
   const at=new V(side*6.6,upper?6.872:3.772,z),dir=new V(side,0,0);
   const face=root.getObjectByName(side<0?'hall_left_ivory':upper||z>6.9?'hall_right_ivory':'hero_box_velvet')!;
   const front=cast(at,dir,1,[face]),pad=cast(at.clone().add(dir),dir.clone().negate(),1,bits);
   const depth=front.distance+pad.distance-1;
   assert.ok(depth<0&&depth>-.006,String(depth))
  }
  const warm=bulbs[0].material.emissiveIntensity;
  const lens=(root.getObjectByName('profile_lenses') as Glow).material,low=lens.color.r;
  const green=(root.getObjectByName('lit_exits') as Glow).material,steady=green.color.clone();
  const active=bulbs.map(o=>o.material);
  active.forEach((m,i)=>{
   assert.notEqual(m,materials[i]);
   assert.equal(m.customProgramCacheKey(),materials[i].customProgramCacheKey())
  });
  const freed=new Set<object>();
  for(const r of [...active,...bits.flatMap(o=>[o.geometry,o.material])])r.addEventListener('dispose',()=>freed.add(r));
  theatre.apply(restored);kit.apply(true,1);
  assert.ok(bulbs[0].material.emissiveIntensity<warm);assert.ok(lens.color.r>low);
  assert.ok(green.color.equals(steady));assert.deepEqual(materials.map(m=>m.emissiveIntensity),sources);
  kit.apply(true,0);assert.equal(lens.color.r,low);assert.equal(bulbs[0].material.emissiveIntensity,warm);
  kit.apply(false,1);kit.apply(false,1);
  assert.equal(ladder.layers.mask,mask);assert.equal(batch.parent,null);
  assert.deepEqual(root.children,original);bulbs.forEach((o,i)=>assert.equal(o.material,materials[i]));
  kit.apply(true,1);
  theatre.apply({...restored,era:'ruin'});
  kit.dispose();kit.dispose();kit.apply(true,1);
  assert.equal(freed.size,bits.length*2+active.length);
  assert.equal(ladder.layers.mask,mask);assert.equal(ladder.visible,false);
  assert.equal(batch.parent,null);bulbs.forEach((o,i)=>assert.equal(o.material,materials[i]))
 }finally{
  kit.dispose();doors.dispose();lamps.dispose();theatre.dispose()
 }
})
