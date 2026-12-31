import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createJambFinish} from '../../src/jambFinish';
import {makeGrain} from '../../src/jambFinish/grain';
import {createTheatre} from '../../src/theatre';
import {NIGHT,SITE} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {viewFor} from '../../src/app/experiment';
import {InteriorFinish} from '../../src/director/interiorFinish';
import {Cinders} from '../../src/director/cinders';
import {sightingLens,type Sighting,chalkFace} from '../../src/app/sighting';
import {Lens} from '../../src/director/camera';

const names=['proscenium_frame','proscenium_gilt','proscenium_velvet_panels','device_bottom_beam','device_right_guide_channel'];
const actor=simulate({...NIGHT,work:'delay',care:'repair',fabric:'treated'});
const at=actor.markTick!;
type Shader=Parameters<T.MeshStandardMaterial['onBeforeCompile']>[0];
const program=(m:T.MeshStandardMaterial)=>{
 const s={...T.ShaderLib.standard,uniforms:{...T.ShaderLib.standard.uniforms}} as Shader;
 m.onBeforeCompile(s,{} as T.WebGLRenderer);
 return s
};
for(const q of ['high','low'] as const)test('Jamb '+q+': same bearings and chalk, inherited finishes and clean removal',()=>{
 const scene=createTheatre(q),root=scene.root;
 new Cinders(root);
 const host=new InteriorFinish(root,q);
 const mesh=(name:string)=>root.getObjectByName(name) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
 const targets=names.map(mesh),beam=mesh('device_bottom_beam'),guide=mesh('device_right_guide_channel');
 const rule=mesh('chalk_mark'),point=SITE.chalk.slice();
 const chalk=[rule.material,rule.material.map,rule.material.customProgramCacheKey(),rule.geometry] as const;
 const originals=targets.map(o=>({mat:o.material,key:o.material.customProgramCacheKey,hook:o.material.onBeforeCompile,geo:o.geometry}));
 const read=(tick:number,jam=false)=>{
  const v=viewFor(actor,tick);
  if(jam)v.device={...v.device!,fit:.27,jammed:true};
  scene.apply(v);host.apply(v);root.updateMatrixWorld(true);
  const min=new T.Box3().setFromObject(beam,true).min;
  assert.ok(Math.abs(min.y-(1-v.device!.closure)*SITE.portalHeight)<.0001);
  return [min.y,...guide.matrixWorld.elements,...beam.matrixWorld.elements,...rule.geometry.attributes.position.array,
   ...rule.geometry.attributes.uv.array,...targets.flatMap(o=>[...o.material.color.toArray(),o.material.roughness,o.material.metalness])]
 };
 const old=[read(at-1),read(at),read(at,true)];
 assert.ok(old[0][0]>SITE.chalk[1]&&old[1][0]<SITE.chalk[1]);
 const kit=createJambFinish(root,q);
 try{
  const face=program(targets[0].material),grain=face.uniforms.jambGrain.value as T.DataTexture;
  assert.ok(grain.isDataTexture);
  const other=makeGrain(q);
  assert.deepEqual(grain.image.data,other.image.data);other.dispose();
  assert.ok(grain.generateMipmaps);
  assert.equal(grain.image.width,q==='high'?256:128);
  assert.equal(grain.wrapS,T.RepeatWrapping);assert.equal(grain.wrapT,T.RepeatWrapping);
  assert.equal(new Set(targets.map(o=>o.material)).size,4);
  for(const [i,target] of targets.entries()){
   assert.equal(target.material,originals[i].mat);
   assert.equal(target.geometry,originals[i].geo);
   const p=program(target.material);
   assert.equal(p.uniforms.jambGrain.value,grain);
   assert.equal(p.fragmentShader.split('uniform sampler2D jambGrain').length,2);
   assert.ok(p.fragmentShader.includes('#include <clipping_planes_fragment>'));
   assert.ok(p.fragmentShader.includes('#include <normal_fragment_maps>'));
   if(i<3)assert.ok(p.uniforms.benchState&&p.uniforms.benchStock);
   else assert.equal(p.uniforms.jambTrack.value,guide.matrixWorld)
  }
  assert.ok(program(targets[2].material).uniforms.frontGlow);
  assert.throws(()=>createJambFinish(root,q));
  assert.deepEqual(read(at),old[1]);
  assert.deepEqual(read(at,true),old[2]);
  assert.deepEqual(read(at-1),old[0]);
  assert.deepEqual(read(at),old[1]);
  assert.deepEqual(SITE.chalk,point);
  assert.equal(rule.material,chalk[0]);assert.equal(rule.material.map,chalk[1]);
  assert.equal(rule.material.customProgramCacheKey(),chalk[2]);assert.equal(rule.geometry,chalk[3]);
  const lens=new Lens();
  for(const [w,h] of [[1280,720],[390,844]]){
   const view=sightingLens({target:'guide'} as Sighting,w/h);
   lens.set(view,w,h);
   const p=lens.project(chalkFace);
   assert.ok(p.x>.5&&p.x<1&&p.y>0&&p.y<1&&p.on)
  }
  let release=0;grain.addEventListener('dispose',()=>release++);
  kit.dispose();kit.dispose();
  assert.equal(release,1);
  targets.forEach((o,i)=>{
   assert.equal(o.material.onBeforeCompile,originals[i].hook);
   assert.equal(o.material.customProgramCacheKey,originals[i].key);
   assert.equal(program(o.material).uniforms.jambGrain,undefined)
  });
  assert.deepEqual(read(at),old[1])
 }finally{kit.dispose();host.dispose();scene.dispose()}
})
