import {DataTexture,LinearFilter,Mesh,MeshStandardMaterial,RedFormat,type Group} from 'three';
import type {Quality} from '../contracts';
import {bake,left,near,span,depth} from './mask';

export interface ChipShade {
 apply(enabled:boolean):void;
 update(onGround:boolean):void;
 dispose():void;
}
const live=new WeakMap<Mesh,{handle:ChipShade;quality:Quality;geometry:Mesh['geometry']}>();
const inert:ChipShade={apply(){},update(){},dispose(){}};

// C52 supplies slabHome (interior.matrixWorld) and the landed pose.
// Only the back quad has both this elevation and a vertical normal.
// Its winding points down, so a signed normal test would miss the back.
const vertex=`
 vChipShade=vec3(0.);
 if(vSlab.x>.9999 && abs(normal.y)>.999 && abs(position.y-6.077)<.0005){
   vec3 chipLocal=(inverse(slabHome)*modelMatrix*vec4(position,1.)).xyz;
   vChipShade=vec3((chipLocal.xz-vec2(${left.toFixed(2)},${near}))/vec2(${span},${depth}),1.);
 }
`;
const fragment=`
 if(chipGround>.5 && vChipShade.z>.999 && air.x>=.92){
   float chipContact=texture2D(chipAtlas,vChipShade.xy).r;
   reflectedLight.directDiffuse*=1.-.55*chipContact;
   reflectedLight.indirectDiffuse*=1.-.73*chipContact;
   reflectedLight.indirectSpecular*=1.-.36*chipContact;
 }
`;

/** Install after A36 and C52. Call update after model.apply on EACH side.
 * Changes to the A36 geometry require reinstallation, never a per-frame bake. */
export function createChipShade(root:Group,quality:Quality):ChipShade{
 const mesh=root.getObjectByName('rubble'),panel=root.getObjectByName('slab_0');
 if(root.name!=='annex_foyer'||!(mesh instanceof Mesh)||!(panel instanceof Mesh)||
    !mesh.parent||mesh.parent!==panel.parent||mesh.material!==panel.material||
    !(mesh.material instanceof MeshStandardMaterial)||mesh.material.name!=='annex_chips')return inert;
 const geometry=mesh.geometry,material=mesh.material;
 const old=live.get(mesh);
 if(old?.geometry===geometry&&old?.quality===quality)return old.handle;
 old?.handle.dispose();
 const {data,width,height}=bake(geometry,quality);
 const map=new DataTexture(data,width,height,RedFormat);
 map.name='foyer_chip_contact';map.minFilter=map.magFilter=LinearFilter;
 map.generateMipmaps=false;map.flipY=false;map.needsUpdate=true;
 const ground={value:0};
 let enabled=true,landed=false,dead=false;
 const prior=material.onBeforeCompile,priorKey=material.customProgramCacheKey;
 const base=priorKey.call(material);
 const key=()=>base+'/ttk/chip-shade-1';
 const hook:typeof prior=function(shader,renderer){
  prior.call(material,shader,renderer);
  const vs='#include <project_vertex>',fs='#include <lights_fragment_end>';
  if(!shader.uniforms.slabHome||!shader.uniforms.air||!shader.vertexShader.includes(vs)||
     !shader.fragmentShader.includes(fs)||!shader.vertexShader.includes('vSlab=vec3'))return;
  shader.uniforms.chipAtlas={value:map};
  shader.uniforms.chipGround=ground;
  shader.vertexShader='varying vec3 vChipShade;\n'+shader.vertexShader.replace(vs,vertex+vs);
  shader.fragmentShader='varying vec3 vChipShade;\nuniform sampler2D chipAtlas;\nuniform float chipGround;\n'+
    shader.fragmentShader.replace(fs,fs+fragment)
 };
 const sync=()=>{
  ground.value=enabled&&landed&&mesh.visible&&mesh.geometry===geometry?1:0
 }
 const handle:ChipShade={
  apply(on){if(!dead){enabled=on;sync()}},
  update(onGround){if(!dead){landed=onGround;sync()}},
  dispose(){
   if(dead)return;
   dead=true;ground.value=0;live.delete(mesh);
   material.removeEventListener('dispose',handle.dispose);
   geometry.removeEventListener('dispose',handle.dispose);
   if(material.onBeforeCompile===hook)material.onBeforeCompile=prior;
   if(material.customProgramCacheKey===key)material.customProgramCacheKey=priorKey;
   map.dispose();material.needsUpdate=true
  }
 };
 live.set(mesh,{quality,geometry,handle});
 material.addEventListener('dispose',handle.dispose);
 geometry.addEventListener('dispose',handle.dispose);
 material.onBeforeCompile=hook;material.customProgramCacheKey=key;material.needsUpdate=true;
 return handle
}
