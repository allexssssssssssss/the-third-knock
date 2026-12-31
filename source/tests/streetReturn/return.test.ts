import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createStreetReturn} from '../../src/streetReturn';
import {bands,updateField} from '../../src/streetReturn/field';
import {StreetStage} from '../../src/director/streetStage';
import {streetAt} from '../../src/director/streetTime';
import {Transport} from '../../src/director/transport';
import {historyView} from '../../src/director/score';

const read=(t:number)=>streetAt({view:historyView(t)});
const all=Array(10).fill(1);
test('P38 / independent heat gates, cold, damage, invalid power and rewind',()=>{
 const s=read(122.6),field=new Float32Array(40);
 const full={...s,release:{stage:10,hall:10}};
 assert.equal(updateField(field,full,all),10);
 const first=field.slice();
 for(let i=0;i<10;i++){
  const solo=all.map((_,j)=>i===j?1:0);
  assert.equal(updateField(field,full,solo),1);
  for(let j=0;j<40;j++)assert.equal(field[j],Math.floor(j/4)===i?first[j]:0);
 }
 assert.equal(updateField(field,s,all),8);
 assert.equal(updateField(field,{...full,heat:{stage:0,hall:0,roof:0}},all),5);
 assert.equal(updateField(field,{...full,foyer:{...s.foyer,heat:0}},all),5);
 for(const t of [34,38.8,118.4,132.85,142]){
  assert.equal(updateField(field,read(t),all),0);
  assert(field.every(v=>v===0))
 }
 for(const p of [[],[.014,-1,NaN,Infinity],all.map(()=>0)]){
  assert.equal(updateField(field,full,p),0);
  assert(field.every(v=>v===0))
 }
 updateField(field,{...full,time:full.time+.243},all);
 const ratios=all.map((_,i)=>field[4*i+3]/first[4*i+3]);
 assert(Math.max(...ratios)-Math.min(...ratios)>.1);
 assert.equal(updateField(field,full,all),10);assert.deepEqual(field,first)
});

for(const q of ['low','high'] as const)test('P38 / '+q+' actual ports, materials, packed batches and lifecycle',()=>{
 const gas=new Transport(),post=new T.ShaderMaterial(),street=new StreetStage(q,gas,post,x=>x);
 // The integrated stage owns the initial attachment. Exercise removal
 // and reattachment against precisely its original, unlit materials.
 assert.ok(street.reflected);
 street.reflected.dispose();
 const {fire,surroundings,power}=street as unknown as {fire:{group:T.Group},surroundings:{root:T.Group},power:number[]};
 const root=surroundings.root,parts=root.children as T.InstancedMesh<T.BufferGeometry,T.Material>[];
 const states=parts.map(o=>({o,g:o.geometry,m:o.material,a:o.geometry.attributes.position.array.slice()}));
 const materials=[...new Set(parts.map(o=>o.material))];
 const hooks=materials.map(m=>[m.onBeforeCompile,m.customProgramCacheKey,m.customProgramCacheKey()] as const);
 assert.equal(materials.length,2);assert.equal(parts.length,6);
 assert.equal(fire.group.children.length,10);
 fire.group.children.forEach((obj,i)=>{
  const [x,y,z,h]=bands[i];
  assert(Math.hypot(x-obj.position.x,y+h/2-obj.position.y,z-obj.position.z,h-obj.scale.y)<1e-8)
 });
 const kit=createStreetReturn(root,q);
 try{
  assert.throws(()=>createStreetReturn(root,q));
  const shaders=materials.map((m,i)=>{
   const basic=m.type==='MeshBasicMaterial',lib=basic?T.ShaderLib.basic:T.ShaderLib.standard;
   const shader={uniforms:{},vertexShader:lib.vertexShader,fragmentShader:lib.fragmentShader} as Parameters<T.Material['onBeforeCompile']>[0];
   m.onBeforeCompile(shader,{} as T.WebGLRenderer);
   assert(m.customProgramCacheKey().startsWith(hooks[i][2]+'-street-return'));
   assert(shader.vertexShader.includes('relief=tenancy'));
   assert(shader.fragmentShader.includes('casement(')&&shader.fragmentShader.includes('srSide('));
   assert(shader.fragmentShader.includes('#include <fog_fragment>'));
   if(!basic)assert(shader.uniforms.climate&&shader.fragmentShader.includes('limewash('));
   return shader
  });
  assert.equal(shaders[0].uniforms.srBands,shaders[1].uniforms.srBands);
  const cam=new T.PerspectiveCamera(56,16/9,.1,225);
  const sample=(t:number,side:'A'|'B',index:number)=>{
   const shot=street.shot(index),take={view:historyView(t)};
   cam.position.fromArray(shot.pos);cam.lookAt(...shot.look);cam.updateMatrixWorld(true);
   street.apply(take,cam,gas,side);
   const packed=parts.map(m=>m.instanceMatrix.array.slice(0,m.count*16));
   const raw=power.slice();
   kit.apply(streetAt(take),power);
   assert.deepEqual(power,raw);
   parts.forEach((m,j)=>assert.deepEqual(m.instanceMatrix.array.slice(0,m.count*16),packed[j]));
   return {field:shaders[0].uniforms.srBands.value.slice() as Float32Array,packed}
  };
  const before=sample(120.8,'A',5);
  assert(before.field[4*4+3]>0&&before.field[4*2+3]===0);
  assert(sample(132.85,'B',12).field.every(v=>v===0));
  assert.deepEqual(sample(120.8,'A',5),before);
  assert.notDeepEqual(sample(124.87,'B',8).field,before.field);
  assert.deepEqual(sample(120.8,'B',5),before);
  kit.dispose();kit.dispose();kit.apply(read(120.8),all);
  assert.equal(shaders[1].uniforms.srEnabled.value,0);
  materials.forEach((m,i)=>{
   assert.equal(m.onBeforeCompile,hooks[i][0]);assert.equal(m.customProgramCacheKey,hooks[i][1]);
   assert.equal(m.customProgramCacheKey(),hooks[i][2])
  });
  for(const {o,g,m,a} of states){
   assert.equal(o.geometry,g);assert.equal(o.material,m);assert.deepEqual(g.attributes.position.array,a)
  }
  createStreetReturn(root,q).dispose()
 }finally{kit.dispose();street.dispose();post.dispose();gas.dispose()}
});
