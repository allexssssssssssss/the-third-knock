import type {BufferGeometry,Group,Matrix4,Mesh,MeshStandardMaterial,Object3D} from 'three';
import type {Quality} from '../contracts';
import {pressure,pressureFields,stitch} from './surface';

type Panel = Mesh<BufferGeometry,MeshStandardMaterial>;
type Frame = {value:Matrix4};
type Force = {value:number};
type Layer = ReturnType<typeof layer>;

function find(parent:Object3D,name:string){
  const node=parent.getObjectByName(name);
  if(!node)throw Error('Missing family performer surface '+name);
  return node
}

function layer(hand:Object3D,axis:Frame,load:Force,linen=false){
  const names=linen?['performer_cuff_linen']:
    ['performer_forearm','performer_palm','finger_thumb_skin','finger_index_skin',
     'finger_middle_skin','finger_ring_skin','finger_little_skin'];
  const pieces=names.map(name=>find(hand,name) as Panel);
  const original=pieces[0].material;
  if(!original?.isMeshStandardMaterial||pieces.some(o=>o.material!==original))
    throw Error('Expected the single shared '+names[0]+' material on '+hand.name);
  const film=original.clone();
  film.name=linen?'legacy_mended_linen':'legacy_gripping_skin';
  film.userData.evidence='invented';
  film.customProgramCacheKey=()=>original.customProgramCacheKey()+'/legacy/2';
  film.onBeforeCompile=(shader,renderer)=>{
    // Keep each performer's live pigment, swatch, clipping policy and relief.
    // The source material and its hooks are untouched.
    original.onBeforeCompile(shader,renderer);
    const at='#include <normal_fragment_begin>';
    if(!shader.fragmentShader.includes('float actorHeight')||!shader.fragmentShader.includes(at))
      throw Error('Missing performer relief pass');
    if(linen){
      shader.fragmentShader=shader.fragmentShader.replace(at,stitch+'\n'+at);
      return;
    }
    shader.uniforms.legacyInverse=axis;
    shader.uniforms.legacyLoad=load;
    shader.vertexShader='uniform mat4 legacyInverse; varying vec3 vLegacyStaff;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vLegacyStaff=(legacyInverse*(modelMatrix*vec4(position,1.))).xyz*1000.;
      `);
    shader.fragmentShader=pressureFields+shader.fragmentShader
      // Retain age colour but give the thenar creases priority over mottling.
      .replace('float age=aged*','float age=.64*aged*')
      .replace(at,pressure+'\n'+at)
      .replace('#include <opaque_fragment>',`
        outgoingLight*=1.-legacyOcclusion;
        #include <opaque_fragment>
      `);
  };
  return {
    surface:pieces[0],material:film,
    show(){
      // Cast.apply updates the original bank even when the mesh is using film.
      film.color.copy(original.color);
      film.roughness=original.roughness;
      for(const piece of pieces)if(piece.material===original)piece.material=film
    },
    hide(){for(const piece of pieces)if(piece.material===film)piece.material=original},
    dispose(){this.hide();film.dispose()}
  }
}

function ease(a:number,b:number,x:number){
  const s=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return s*s*(3-2*s)
}

/** Optional appearance during the 1855 transfer only. Apply after Cast,
 * gripContact and heirloom with score time. Dispose before releasing Cast.
 * No new actor geometry, textures, material groups or shadow draws. */
export function createBatonLegacy(cast:Group,_quality:Quality){
  const elder=find(cast,'performer_root_left'),younger=find(cast,'performer_root_right');
  const staff=find(cast,'father_to_son'),axis={value:staff.matrixWorld.clone()};
  const left={value:0},right={value:0};
  let layers:Layer[]|undefined;
  let active=false,disposed=false;
  function off(){
    if(active&&layers)for(const item of layers)item.hide();
    active=false
  }
  function getLayers(){
    return layers??=[layer(elder,axis,left),layer(younger,axis,right),layer(elder,axis,left,true)]
  }
  // Detached samples borrow the original attributes and the two actual
  // programs. Family pigment and pressure differ only by their uniforms.
  // Never attach this group or dispose the borrowed materials and geometry.
  function preload():Group{
    const group=cast.clone(false);
    group.name='baton_legacy_preload';
    group.visible=true;
    if(disposed)return group;
    const keys=new Set<string>();
    for(const {surface,material} of getLayers()){
      const key=material.customProgramCacheKey();
      if(keys.has(key))continue;
      keys.add(key);
      const proxy=surface.clone(false);
      proxy.visible=true;
      proxy.material=material;
      group.add(proxy)
    }
    return group
  }
  function apply(t:number){
    if(disposed)return;
    if(!(t>=55.36&&t<62.66&&cast.visible&&staff.visible&&elder.visible&&younger.visible)){
      off();return
    }
    const panels=getLayers();
    staff.updateWorldMatrix(true,false);
    axis.value.copy(staff.matrixWorld).invert();
    left.value=1-ease(59.68,60.51,t);
    right.value=ease(58.67,59.49,t);
    for(const item of panels)item.show();
    active=true
  }
  function dispose(){
    if(disposed)return;
    disposed=true;off();
    if(layers)for(const item of layers)item.dispose();
    layers=undefined
  }
  return {apply,preload,dispose}
}
