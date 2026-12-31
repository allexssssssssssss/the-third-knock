import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {mountRemnant} from '../../src/vision/deposit';
import {across,crossing,type Fragment} from '../../src/vision/foley';
import {Glance,pull,knob} from '../../src/vision/gesture';
import {THRESHOLD,END_VISION,visitPose} from '../../src/vision/path';
import {Lens} from '../../src/director/camera';
import {createBoxPassage} from '../../src/boxpassage';
import {createPassageFilm} from '../../src/passageFilm';

test('C68 · no camera drift while pulling the opening-night door',()=>{
 const marks=[0,1,7,19,35,60,87,100,123,180];
 for(const h of [320,720,1080]){
  let last=THRESHOLD;
  for(const d of marks){
   const p=pull(-d,0,h);
   assert.deepEqual(p,pull(0,d,h));
   assert.ok(p.t>=last);last=p.t;
   assert.equal(visitPose(p.t).inward,0);
   if(d===0)assert.ok(!p.commit);
   if(d===180)assert.ok(p.commit)
  }
  assert.deepEqual(pull(400,-183,h),{t:THRESHOLD,commit:false})
 }
 assert.deepEqual(knob(0),[9.5025,4.10,4.957]);
 const lens=new Lens(),look=new Glance();
 look.start();look.move(700,-190,750,520);
 look.apply(lens,2.22);assert.ok(lens.yaw<-1&&lens.pitch>.54);
 for(const t of [THRESHOLD,8,8.57,9.15,13.6,END_VISION]){
  look.apply(lens,t);assert.ok(lens.yaw===0&&lens.pitch===0)
 }
 look.apply(lens,11.54);assert.ok(lens.yaw<-1);
 look.reset();look.apply(lens,11.54);assert.equal(lens.yaw,0)
});

test('C68 · an absolute sound edit never stacks stale cuts on a jump',()=>{
 for(const fps of [15,24,30,60,120]){
  const hit:Fragment[]=[];
  for(let i=0;i<fps*END_VISION;i++)crossing(i/fps,(i+1)/fps,s=>hit.push(s));
  assert.deepEqual(hit,across);
  for(const s of hit)assert.ok(s.offset>=0&&s.length>s.fade&&s.fade>0&&s.gain>0&&s.gain<=1)
 }
 const jump:Fragment[]=[];
 crossing(0,7.78,s=>jump.push(s));crossing(7.78,5.8,s=>jump.push(s));
 assert.equal(jump.length,0);
 crossing(7.8,11.5,s=>jump.push(s));
 assert.equal(jump.length,1);
 const [room]=jump;
 assert.equal(room.key,'seats');assert.ok(room.length<2)
});

for(const q of ['low','high'] as const)test('C68 · restore the real passage and its evidence wipe · '+q,()=>{
 const model=createBoxPassage(q),film=createPassageFilm(model.root,q);
 const mesh=model.root.getObjectByName('passage_plaster_shell') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
 const original=mesh.material.onBeforeCompile,key=mesh.material.customProgramCacheKey;
 const compile=()=>{
  const shader={...T.ShaderLib.standard,uniforms:{...T.ShaderLib.standard.uniforms}} as Parameters<typeof original>[0];
  mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer);return shader
 };
 try{
  film.wipe(.72,.24);
  const before=compile();
  assert.deepEqual(before.uniforms.uPassageWipe.value.toArray(),[.72,.24]);
  for(let i=0;i<2;i++){
   const overlay=mountRemnant(model.root);
   const layered=compile(),u=layered.uniforms.ttkRemnant;
   assert.deepEqual(layered.uniforms.uPassageWipe.value.toArray(),[.72,.24]);
   assert.equal(layered.fragmentShader.split('float coverage=ttkRemnant').length,2);
   for(const [state,value] of [['night',0],['warning',.32],['ashes',1],['alarm',0],['ashes',1]] as const){
    overlay.apply(state);assert.equal(u.value,value)
   }
   overlay.dispose();overlay.dispose();
   assert.equal(u.value,0);
   assert.equal(mesh.material.customProgramCacheKey,key);
   assert.equal(mesh.material.onBeforeCompile,original);
   assert.equal(compile().fragmentShader,before.fragmentShader)
  }
 }finally{film.dispose();model.dispose()}
});
