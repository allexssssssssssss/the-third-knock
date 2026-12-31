import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createAnnex} from '../../src/annex';
import {createFoyerRubble} from '../../src/foyerRubble';
import {createSlabSurface} from '../../src/slabSurface';
import {FPS,LAST_TICK,NIGHT} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {galleryAt} from '../../src/sim/galleries';
import {traceMoment} from '../../src/traceMoment';
import {TraceReplay} from '../../src/app/traceReplay';

const fire=simulate(NIGHT),safe=simulate({...NIGHT,work:'hire',fabric:'treated'});
const moment=traceMoment('foyer-slab',fire,'en')!;
const cue=new TraceReplay('foyer-slab',fire,fire,false,'en',true,moment);
const shot=cue.shot({pos:[-9.7994114198,1.61,-.1961004653],look:[0,0,0],fov:69,roll:0,mask:0});
function compile(m:T.MeshStandardMaterial){
 const s={...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof m.onBeforeCompile>[0];
 m.onBeforeCompile(s,{} as T.WebGLRenderer);
 return s
}
function meshes(root:T.Group){
 const list:T.Mesh<T.BufferGeometry,T.Material>[]=[];
 root.traverse(o=>{if(o instanceof T.Mesh)list.push(o)});
 return list
}
// CPU check of the vertex gate against the actual hinge, including a
// transformed parent. No time, inferred heat or assumed fall tick.
function ratio(m:T.Mesh){
 const column=(o:T.Object3D)=>new T.Vector3().setFromMatrixColumn(o.matrixWorld,0).length();
 return Math.min(1,Math.max(0,(1-column(m)/column(m.parent!))/.088))
}

for(const q of ['low','high'] as const)test('foyer surface '+q+': intact, hot, cold, A/B and rewind',()=>{
 const room=createAnnex('foyer',q),root=room.root;
 const a35=createFoyerRubble(root,q);
 const panel=root.getObjectByName('slab_0') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
 const m=panel.material,fn=m.onBeforeCompile,key=m.customProgramCacheKey;
 const all=meshes(root),chips=all.filter(o=>o.material===m);
 assert.deepEqual(chips.map(o=>o.name).sort(),['lath_edges','rubble','slab_0','slab_1','slab_2','slab_3']);
 const old=all.map(o=>[o,o.geometry,o.material,o.material.onBeforeCompile] as const);
 const plain=compile(m),finish=createSlabSurface(root,false);
 try{
  const shader=compile(m),u=shader.uniforms;
  assert.equal(u.slabHome.value,panel.parent!.matrixWorld);
  assert.equal(u.slabEnabled.value,0);
  assert.equal(u.air,plain.uniforms.air);assert.equal(u.pulse,plain.uniforms.pulse);
  assert.equal(m.map,null);
  assert.notEqual(m.customProgramCacheKey(),key.call(m));
  assert.equal(shader.fragmentShader.split('if(slabEnabled>.5').length,2);
  assert.ok(shader.vertexShader.includes('length(slabHome[0].xyz)'));
  assert.ok(shader.fragmentShader.includes('air.x>0. && (vSlab.x>0. || a.y<H*.5)'));
  assert.equal(shader.fragmentShader.split('#include <normal_fragment_begin>')[1],
               plain.fragmentShader.split('#include <normal_fragment_begin>')[1]);
  const patch=shader.fragmentShader.split('#include <metalnessmap_fragment>')[1].split('#include <normal_fragment_begin>')[0];
  assert.doesNotMatch(patch,/sampler|texture2D|gl_FragCoord|discard|totalEmissiveRadiance/);
  const version=m.version;
  for(const on of [true,false,true]){
   assert.equal(createSlabSurface(root,on),finish);
   assert.equal(u.slabEnabled.value,+on);
   assert.equal(m.version,version);
  }
  assert.equal(meshes(root).length,old.length);
  for(const [o,g,mat,hook] of old){
   assert.equal(o.geometry,g);assert.equal(o.material,mat);
   if(mat!==m)assert.equal(mat.onBeforeCompile,hook)
  }
  const state=(tick:number,run=fire,cold=false)=>{
   const sample=galleryAt(run,'foyer',tick);
   room.apply({...sample,time:tick/FPS,door:.69,day:cold?1:0,
    ...(cold?{heat:0,smoke:0,glow:0}:{})});
   a35.update(cold,sample.collapse,sample.soot);
   return [u.air.value.toArray(),u.pulse.value.toArray(),a35.root.visible,
    chips.map(o=>[o.name,o.visible,ratio(o),o.matrixWorld.toArray()])]
  };
  const exposed=()=>chips.filter(o=>o.visible&&(ratio(o)>0||o.geometry.boundingBox!.max.y<5.95*.5)).map(o=>o.name).sort();
  for(const run of [fire,safe]){
   for(const tick of [0,moment.start,...(run===safe?[moment.tick,LAST_TICK]:[])]){
    state(tick,run,true);assert.deepEqual(exposed(),[]);assert.ok(!a35.root.visible)
   }
  }
  const hit=state(moment.tick);
  assert.deepEqual(exposed(),['slab_0','slab_1','slab_2']);
  assert.ok(!a35.root.visible);
  const cam=new T.PerspectiveCamera(shot.fov,16/9,.02,100);
  cam.position.set(...shot.pos);cam.lookAt(...shot.look);cam.updateMatrixWorld();
  const ray=new T.Raycaster();
  for(const [x,y,colour] of [[640,360,0x665141],[600,435,0x746758]]){
   ray.setFromCamera(new T.Vector2((x+.5)/640-1,1-(y+.5)/360),cam);
   const p=ray.intersectObjects(all.filter(o=>o.visible),false)[0];
   assert.equal(p.object,panel);
   assert.equal(new T.Color().fromBufferAttribute(panel.geometry.getAttribute('color'),p.face!.a).getHex(),colour)
  }
  const done=state(LAST_TICK,fire,true);
  assert.deepEqual(exposed(),['rubble','slab_0','slab_1','slab_2','slab_3']);
  assert.ok(a35.root.visible);
  for(const o of meshes(a35.root))assert.notEqual(o.material,m);
  const rubble=root.getObjectByName('rubble') as T.Mesh;
  const c=rubble.geometry.getAttribute('color');
  for(let i=0;i<c.count;i++){
   const hex=new T.Color().fromBufferAttribute(c,i).getHex();
   assert.equal(c.getX(i)>=.69,hex===0xe6ac4d);
   assert.equal(c.getX(i)>=.30&&c.getX(i)<.69,hex===0xbcb3a2||hex===0xa2947d)
  }
  for(const on of [false,true]){
   finish.apply(on);assert.equal(u.slabEnabled.value,+on);
   assert.deepEqual(state(moment.tick),hit);
   assert.deepEqual(state(LAST_TICK,fire,true),done);
   state(LAST_TICK,safe,true);assert.deepEqual(exposed(),[])
  }
  root.scale.set(1.7,.8,.71);root.rotation.y=.6;
  state(galleryAt(fire,'foyer',LAST_TICK).lost!+1);assert.deepEqual(exposed(),[]);
  const seen=new Set<string>();
  for(let t=moment.tick-17;t<=moment.tick+17;t++){
   state(t);
   for(const o of chips){
    if(o.name.startsWith('slab_')){
     assert.ok(Math.abs(ratio(o)-(1-o.scale.x)/.088)<1e-12);
     if(ratio(o)>0&&ratio(o)<.99)seen.add(o.name)
    }else assert.equal(ratio(o),0)
   }
  }
  assert.equal(seen.size,4);
  assert.equal(m.version,version);
  finish.dispose();finish.dispose();finish.apply(true);
  assert.equal(u.slabEnabled.value,0);
  assert.equal(m.onBeforeCompile,fn);assert.equal(m.customProgramCacheKey,key);
  assert.equal(compile(m).fragmentShader,plain.fragmentShader);
  const next=createSlabSurface(root);
  assert.notEqual(next,finish);finish.dispose();
  const active=compile(m).uniforms.slabEnabled;
  assert.equal(active.value,1);
  a35.dispose();room.dispose();
  assert.equal(active.value,0);
  assert.equal(m.onBeforeCompile,fn);assert.equal(m.customProgramCacheKey,key)
 }finally{finish.dispose();a35.dispose();room.dispose()}
});

test('other roots and empty mounts are untouched',()=>{
 const g=new T.Group(),m=new T.MeshStandardMaterial(),p=new T.Mesh(new T.BoxGeometry(),m);
 p.name='slab_0';m.name='annex_chips';g.add(p);
 const before=m.version;
 const f=createSlabSurface(g);f.apply(true);f.dispose();
 g.clear();g.name='annex_foyer';createSlabSurface(g).dispose();
 assert.equal(m.version,before);p.geometry.dispose();m.dispose()
})
