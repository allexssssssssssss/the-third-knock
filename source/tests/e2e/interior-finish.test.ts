import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,MeshStandardMaterial,ShaderLib,type WebGLRenderer} from 'three';
import {createTheatre} from '../../src/theatre';
import {Patina} from '../../src/finish/patina';
import {Cast} from '../../src/director/actors';
import {Cinders} from '../../src/director/cinders';
import {InteriorFinish} from '../../src/director/interiorFinish';
import {finishMaps} from '../../src/director/interiorFinishMaps';
import {historyView} from '../../src/director/score';

function compile(material:MeshStandardMaterial){
 const shader={vertexShader:ShaderLib.standard.vertexShader,fragmentShader:ShaderLib.standard.fragmentShader,
  uniforms:{}} as Parameters<MeshStandardMaterial['onBeforeCompile']>[0];
 material.onBeforeCompile(shader,{} as WebGLRenderer);
 return shader
}

for(const quality of ['low','high'] as const){
 test(quality+' / the house keeps its clipping, hand shadow and live embers, including after a seek',()=>{
  const theatre=createTheatre(quality),actors=new Cast(quality);
  const get=(name:string)=>theatre.root.getObjectByName(name) as Mesh;
  const surface=(name:string)=>get(name).material as MeshStandardMaterial;
  const patina=new Patina(theatre.root,actors),cinders=new Cinders(theatre.root);
  const all=new Map<Mesh,MeshStandardMaterial>();
  theatre.root.traverse(o=>{if(o instanceof Mesh)all.set(o,o.material)});
  const previous=surface('hero_box_remnant'),key=previous.customProgramCacheKey();
  const finish=new InteriorFinish(theatre.root,quality);
  try{
   assert.equal(surface('hero_box_remnant').color,previous.color);
   assert.ok(surface('hero_box_remnant').customProgramCacheKey().startsWith(key+'/'));
   assert.notEqual(surface('hero_box_remnant'),previous);
   for(const name of ['hero_notch','hero_notch_thread','hero_dismantled_rail','roof_perimeter_cornice',
    'roof_broken_rafters','lamp_brass_frame','dismantled_trestle_and_drums','device_sheet']){
    assert.equal(surface(name),all.get(get(name)),name+' must keep its original material')
   }
   const rail=compile(surface('hero_box_remnant'));
   for(const include of ['shadowOfHand','loadGlow','benchStock','#include <clipping_planes_fragment>','#include <opaque_fragment>']){
    assert.ok(rail.fragmentShader.includes(include),include)
   }
   assert.ok(rail.fragmentShader.indexOf('float shell=')<rail.fragmentShader.indexOf('#include <lights_physical_fragment>'));
   const stage=compile(surface('stage_floor'));
   const snapshot=(time:number)=>{
    const view=historyView(time);
    theatre.apply(view);cinders.apply(time);finish.apply(view);patina.apply(view);
    const hallState=rail.uniforms.benchState.value.toArray(),stageState=stage.uniforms.benchState.value.toArray();
    assert.equal(hallState[1],view.soot.hall);assert.equal(stageState[1],view.soot.stage);
    assert.equal(hallState[2],view.fall.hall);assert.equal(stageState[2],view.fall.stage);
    assert.equal(surface('hero_box_remnant').roughness,previous.roughness);
    return [hallState,stageState,previous.color.toArray(),previous.roughness,rail.uniforms.charLevel.value]
   };
   const a=snapshot(120);
   assert.notDeepEqual(snapshot(143),a);
   snapshot(42.9);snapshot(8.2);
   assert.deepEqual(snapshot(120),a);
   const textures=[rail.uniforms.benchStock.value,compile(surface('hall_left_ivory')).uniforms.benchStamp.value,
    compile(surface('hero_box_velvet')).uniforms.benchStamp.value];
   let freed=0;
   for(const t of textures)t.addEventListener('dispose',()=>freed++);
   const upper=get('hall_upper_ivory'),g=upper.geometry;
   const copy=g.clone(),rest=copy.getAttribute('benchRest'),position=copy.getAttribute('position');
   try{
    const y=position.getY(0);
    position.setY(0,y-4);
    assert.equal(rest.getY(0),y);
    assert.ok(compile(surface(upper.name)).vertexShader.includes('vBenchPoint=benchRest.xyz'));
    assert.notEqual(surface(upper.name).customProgramCacheKey(),surface('hall_left_ivory').customProgramCacheKey())
   }finally{copy.dispose()}
   finish.dispose();finish.dispose();
   assert.equal(freed,3);
   assert.equal(g.hasAttribute('benchRest'),false);
   for(const [obj,m] of all)assert.equal(obj.material,m,obj.name+' restoration')
  }finally{finish.dispose();theatre.dispose();actors.dispose()}
 });

 test(quality+' / each procedural relief is repeatable, mipmapped, local and bounded',()=>{
  const a=finishMaps(quality),b=finishMaps(quality);
  let bytes=0;
  try{
   for(const key of ['stock','frieze','damask'] as const){
    const t=a[key],d=t.image.data;
    assert.deepEqual(d,b[key].image.data);
    assert.equal(t.generateMipmaps,true);
    assert.ok(d.some(x=>x<25)&&d.some(x=>x>230));
    bytes+=d.byteLength
   }
   assert.ok(bytes<=(quality==='high'?1200000:360000),bytes+' bytes before mipmaps')
  }finally{for(const t of [...Object.values(a),...Object.values(b)])t.dispose()}
 })
}
