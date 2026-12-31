import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Lens} from '../../src/director/camera';
import {JoineryStage,joineryShot} from '../../src/director/joineryStage';

test('Joiners / exact cuts, fixed tripods and absolute time',()=>{
 for(const aspect of [16/9,390/844,1]){
  for(const t of [0,.92,1.949,1.95,2.455,3.679,3.68,6.34,7.97]){
   for(const stable of [true,false]){
    const shot=joineryShot(t,stable,aspect);
    assert.deepEqual(joineryShot(t+8,stable,aspect),shot);
    assert.deepEqual(joineryShot(t-24,stable,aspect),shot)
   }
  }
  const fixed=(t:number)=>joineryShot(t,true,aspect);
  assert.deepEqual(fixed(0),fixed(1.949));
  assert.notDeepEqual(fixed(1.95),fixed(1.949));
  assert.deepEqual(fixed(1.95),fixed(3.679));
  assert.notDeepEqual(fixed(3.68),fixed(3.679));
  assert.deepEqual(fixed(3.68),fixed(7.999))
 }
 assert.deepEqual(joineryShot(NaN),joineryShot(0));
 assert.deepEqual(joineryShot(-Infinity),joineryShot(0))
});

for(const q of ['low','high'] as const){
 test('Joiners / '+q+' / two visible workers, blade, shavings and shoes',()=>{
  const shop=new JoineryStage(q),lens=new Lens();
  const marks=['planeMan.portrait','gauge.portrait','mouth','handle-1','handle1','gauge.R.hand','gauge.L.hand']
   .map(name=>shop.scene.getObjectByName(name)!);
  const boots=['planeMan.boots','gauge.boots'].map(n=>shop.scene.getObjectByName(n) as T.Mesh);
  const wood=shop.scene.getObjectByName('stock') as T.Mesh;
  const plane=shop.scene.getObjectByName('plane') as T.Mesh;
  const curl=shop.scene.getObjectByName('curl.0') as T.Mesh;
  const point=new T.Vector3();
  function project(t:number,name:string,v:T.Vector3){
   const p=lens.project([v.x,v.y,v.z]);
   assert.ok(p.on&&p.x>.018&&p.x<.982&&p.y>.025&&p.y<.975,name+' at '+t)
  }
  try{
   for(const [w,h] of [[800,450],[390,844],[320,820]]){
    for(const stable of [false,true]){
     for(const t of [0,.22,1.11,1.94,1.95,2.07,2.455,2.58,2.89,3.35,3.67,3.68,4.36,5.86,6.34,7.92]){
      lens.set(joineryShot(t,stable,w/h),w,h);
      shop.apply(t,lens.camera);
      const close=t>=1.95&&t<3.68;
      for(const o of close?marks.slice(2,5):marks)project(t,o.name,o.getWorldPosition(point));
      if(t<1.95){
       for(const feet of boots){
        const b=new T.Box3().setFromObject(feet,true);
        assert.ok(Math.abs(b.min.y)<1e-6);
        for(const x of [b.min.x,b.max.x])project(t,feet.name,point.set(x,b.min.y,b.max.z))
       }
      }
      if(t===2.455||t===2.58){
       assert.equal(curl.visible,true);
       const p=curl.geometry.getAttribute('position');
       for(let i=0;i<p.count;i++)project(t,'curl',point.fromBufferAttribute(p,i).applyMatrix4(curl.matrixWorld));
       const top=new T.Box3().setFromObject(wood,true).max.y;
       assert.ok(Math.abs(new T.Box3().setFromObject(plane,true).min.y-top)<.0001)
      }
     }
    }
   }
  }finally{shop.dispose()}
 });
 test('Joiners / '+q+' / batched set, deterministic sawdust and resource ownership',()=>{
  const shop=new JoineryStage(q),lens=new Lens();
  const scene=shop.scene,guest=scene.getObjectByName('joiners')!;
  assert.ok(guest);
  const dust=scene.getObjectByName('airborne_sawdust') as T.Points<T.BufferGeometry,T.ShaderMaterial>;
  const building=scene.getObjectByName('rough_sawn_horseshoe') as T.Mesh;
  const tracked=new Set<T.Material|T.BufferGeometry>();
  const draws:T.Object3D[]=[];
  const subtrees=new Set<T.Object3D>();
  guest.traverse(o=>subtrees.add(o));
  scene.traverse(o=>{
   assert.equal(o.userData.evidence,'invented');
   assert.ok(!o.castShadow);
   if(o instanceof T.Mesh||o instanceof T.Points){
    tracked.add(o.geometry);tracked.add(o.material);
    if(!subtrees.has(o))draws.push(o)
   }
  });
  assert.equal(draws.length,2);
  assert.ok((building.geometry.index?.count??0)/3<26000);
  for(const attr of Object.values(building.geometry.attributes))assert.ok(attr.array.every(Number.isFinite));
  const p=building.geometry.getAttribute('position'),normal=building.geometry.getAttribute('normal');
  const v=new T.Vector3();
  let deck=0;
  for(let i=0;i<p.count;i++){
   assert.ok(Math.abs(v.fromBufferAttribute(normal,i).length()-1)<1e-5);
   if(Math.abs(p.getY(i))<1e-6&&normal.getY(i)>.99)deck++
  }
  assert.ok(deck>200);
  // The scenery is single-sided. A reversed cap would become a bright
  // pinhole in the daylight bay even if the normals were all unit length.
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  const ix=building.geometry.index!;
  for(let i=0;i<ix.count;i+=3){
   a.fromBufferAttribute(p,ix.getX(i));
   b.fromBufferAttribute(p,ix.getX(i+1));
   c.fromBufferAttribute(p,ix.getX(i+2));
   v.fromBufferAttribute(normal,ix.getX(i));
   assert.ok(b.sub(a).cross(c.sub(a)).normalize().dot(v)>.999)
  }
  const ribbon=scene.getObjectByName('curl.0') as T.Mesh;
  const sample=(t:number)=>{
   lens.set(joineryShot(t),800,450);
   shop.apply(t,lens.camera);
   scene.updateMatrixWorld(true);
   const state:number[]=[dust.material.uniforms.phase.value,dust.material.uniforms.focus.value];
   scene.traverseVisible(o=>state.push(...o.matrixWorld.elements));
   if(ribbon.visible)state.push(...ribbon.geometry.getAttribute('position').array);
   assert.ok(state.every(Number.isFinite));
   return state
  };
  const before=sample(2.455);
  assert.notEqual(sample(6.34)[0],before[0]);
  sample(-8.16);sample(119);
  assert.deepEqual(sample(2.455),before);
  assert.deepEqual(sample(8),sample(0));
  const released=new Map<T.Material|T.BufferGeometry,number>();
  for(const o of tracked)o.addEventListener('dispose',()=>released.set(o,1+(released.get(o)??0)));
  shop.dispose();shop.dispose();shop.apply(6.34,lens.camera);
  assert.equal(scene.children.length,0);
  assert.equal(released.size,tracked.size);
  assert.ok([...released.values()].every(n=>n===1))
 })
}
