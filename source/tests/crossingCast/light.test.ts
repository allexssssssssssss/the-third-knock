import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Mesh,MeshStandardMaterial,MeshBasicMaterial,ShaderLib,type Vector2,type WebGLRenderer} from 'three';
import {createCastLight} from '../../src/crossingCast/light';
import {createCrossingPerson} from '../../src/crossingCast';
import {createBoxGuest} from '../../src/boxGuests';
import {DOOR_CENTER_Z,DOOR_WALL_INNER_X,EAST_WALL_INNER_X,SCONCE_POSITIONS_Z} from '../../src/boxpassage/collision';

type Shader=Parameters<MeshStandardMaterial['onBeforeCompile']>[0];
function inspect(m:MeshStandardMaterial){
 const s={...ShaderLib.standard,uniforms:{}} as unknown as Shader;
 m.onBeforeCompile(s,{} as WebGLRenderer);
 assert.equal(s.vertexShader.split('vec3 castP=').length,2);
 assert.equal(s.fragmentShader.split('uCastLight;').length,2);
 assert.equal(s.fragmentShader.split('material.diffuseColor*castReturn').length,2);
 assert.ok(s.vertexShader.includes((EAST_WALL_INNER_X-.20).toFixed(4)));
 for(const z of [...SCONCE_POSITIONS_Z,DOOR_CENTER_Z,DOOR_WALL_INNER_X])assert.ok(s.vertexShader.includes(z.toFixed(4)));
 return {s,u:s.uniforms.uCastLight.value as Vector2}
}

for(const q of ['high','low'] as const)
 test(q+' / one response per actor material, night and warning survive continuous seek',()=>{
  const cast=[createCrossingPerson('guest',q),createCrossingPerson('runner',q),
   createBoxGuest('lady',q),createBoxGuest('usher',q)];
  const mats=new Set<MeshStandardMaterial>();
  let meshes=0;
  function collect(){
   meshes=0;
   for(const {root} of cast)root.traverse(o=>{
    if(o instanceof Mesh){mats.add(o.material);meshes++}
   })
  }
  collect();
  const original=meshes,prior=Array.from(mats,m=>[m,m.onBeforeCompile,m.customProgramCacheKey,m.customProgramCacheKey(),Object.hasOwn(m,'onBeforeCompile'),Object.hasOwn(m,'customProgramCacheKey')] as const);
  assert.equal(mats.size,4);
  const light=createCastLight(cast.map(c=>c.root));
  try{
   const uniforms=prior.map(([m,,,key])=>{assert.notEqual(m.customProgramCacheKey(),key);return inspect(m).u});
   const u=uniforms[0];
   for(const v of uniforms)assert.equal(u,v);
   collect();assert.equal(original,meshes);
   light.apply(3.16,true);const start=u.toArray();
   assert.ok(u.y>.8&&u.x<.35);
   let last=u.y;
   for(let i=380;i<514;i++){
    light.apply(i/120,true);assert.ok(Math.abs(u.y-last)<.008);last=u.y
   }
   light.apply(7.93,false);assert.deepEqual(u.toArray(),[1,0]);
   light.apply(3.16,true);assert.deepEqual(u.toArray(),start);
   light.apply(NaN,true);assert.ok(Number.isFinite(u.y));
   light.dispose();light.dispose();light.apply(3.16,true);assert.deepEqual(u.toArray(),[0,0]);
   for(const [m,a,b,key,ownA,ownB] of prior){
    assert.equal(m.onBeforeCompile,a);assert.equal(m.customProgramCacheKey,b);
    assert.equal(m.customProgramCacheKey(),key);
    assert.equal(Object.hasOwn(m,'onBeforeCompile'),ownA);assert.equal(Object.hasOwn(m,'customProgramCacheKey'),ownB)
   }
   const again=createCastLight(cast.map(c=>c.root));
   try{assert.notEqual(inspect(prior[0][0]).u,u)}finally{again.dispose()}
  }finally{light.dispose();for(const c of cast)c.dispose()}
 });

test('an existing shader hook and a changing program key survive an A/B round trip',()=>{
 const m=new MeshStandardMaterial(),b=new MeshBasicMaterial(),other=b.onBeforeCompile;
 let version='v1',called=0;
 const hook:typeof m.onBeforeCompile=function(this:MeshStandardMaterial,shader){
  assert.equal(this,m);called++;
  shader.vertexShader='// costume\n'+shader.vertexShader;
  shader.uniforms.uCostume={value:1}
 };
 const key=()=>version;
 m.onBeforeCompile=hook;m.customProgramCacheKey=key;
 const group=new Group(),mesh=new Mesh(undefined,[m,b,m]);group.add(mesh);
 const light=createCastLight([group,group]);
 try{
  const {s}=inspect(m);assert.ok(s.vertexShader.includes('// costume'));
  assert.equal(s.uniforms.uCostume.value,1);assert.equal(called,1);assert.equal(other,b.onBeforeCompile);
  const old=m.customProgramCacheKey();version='v2';assert.notEqual(old,m.customProgramCacheKey());
  light.dispose();assert.equal(m.onBeforeCompile,hook);assert.equal(m.customProgramCacheKey,key)
 }finally{light.dispose();m.dispose();b.dispose();mesh.geometry.dispose()}
});
