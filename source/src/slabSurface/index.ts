import {Mesh, MeshStandardMaterial, type Group} from 'three';

type Finish = {apply(enabled:boolean):void; dispose():void};
const live = new WeakMap<MeshStandardMaterial,Finish>();

// The first column is unaffected by a panel's X rotation. Relative to
// its parent it shortens by .088 * p in annex/foyer.ts. Read this pose
// directly. Stationary pieces sharing the material retain a ratio of 1.
const vertex = `
 uniform mat4 slabHome;
 varying vec3 vSlab;
`;
const pose = `
 float slabRatio=length(modelMatrix[0].xyz)/max(.00001,length(slabHome[0].xyz));
 vSlab=vec3(clamp((1.-slabRatio)/.088,0.,1.),abs(normal.y),uv.y);
`;

// n, stains, pulse and panel are the existing object-space soot field.
// No extra screen-space noise, lighting, cutouts or change to emission.
const surface = `
 if(slabEnabled>.5 && air.x>0. && (vSlab.x>0. || a.y<H*.5)){
   vec2 local=vec2(a.x+.37*a.z+.51*a.y,a.z-.13*a.x-1.08*a.y);
   // Broad deposits across the backing. Reserve the finer, torn rhythm
   // for the small fragments and the actual cut through the thickness.
   vec2 rate=a.y<H*.5 ? vec2(4.1,5.2) : mix(vec2(10.4,13.8),vec2(1.38,1.67),vSlab.y);
   float patchiness=.74*grainA(local*rate)+.26*n;
   float flecks=(hashA(floor(local*211.))-.5)*(1.-smoothstep(2.,6.,length(vViewPosition)));
   vec3 gypsum=vec3(.562,.535,.491)*(.86+.20*patchiness+.034*flecks);
   float dirt=(.12+.70*(1.-patchiness)+.13*stains)*pulse.z;
   if(a.y<H*.5){
     // The low batch contains only the settled fragments. Gold leaf
     // survives in islands on the mouldings, never on a slab's back.
     float gilt=step(.69,vColor.r);
     float lime=step(.30,vColor.r)-gilt;
     float wear=smoothstep(.39,.71,patchiness);
     vec3 dust=gypsum*(.73-.45*dirt);
     vec3 timber=diffuseColor.rgb*(.66+.36*patchiness);
     vec3 wood=mix(timber,dust,.017+.11*wear);
     vec3 chip=mix(wood,dust,lime);
     // A narrow red ground borders missing leaf. Soot veils the intact
     // finish independently of that break, damping both hue and glint.
     vec3 bole=mix(dust,vec3(.235,.058,.031),smoothstep(.25,.33,patchiness));
     float intact=smoothstep(.35,.43,patchiness);
     float shine=gilt*intact*(1.-.71*dirt);
     vec3 leaf=mix(bole,diffuseColor.rgb,intact)*(.98-.31*dirt);
     diffuseColor.rgb=mix(chip,leaf,gilt)*(.50+.50*smoothstep(0.,.29,a.y));
     roughnessFactor=.94-.36*shine;
     metalnessFactor=.24*shine;
   }else{
     // A shared UV chart runs across the depth of each irregular bay.
     // The two broad faces have opposite elevations but matching normals.
     float t=clamp((a.y-H)/.127,0.,1.);
     float x=fract(a.x/2.6);
     float rim=min(min(x,1.-x),min(vSlab.z,1.-vSlab.z));
     float spall=(1.-smoothstep(.002,.029,rim+.045-.071*patchiness))*smoothstep(.37,.72,patchiness);
     float crust=smoothstep(.06,.32,t+.37*(patchiness-.5))*
                 (1.-smoothstep(.63,.99,t+.34*(patchiness-.5)));
     float split=clamp(.27+.66*crust+.31*(patchiness-.5)-.21*dirt,.12,.92);
     vec3 edge=mix(diffuseColor.rgb,gypsum,split)*(.52+.48*smoothstep(0.,.18,t));
     vec3 under=mix(diffuseColor.rgb,gypsum,.48*spall);
     // The exposed back was sheltered from the room. Keep a soiled
     // brown ground with dusty patches and broken pale shoulders.
     vec3 ground=vec3(.085,.061,.041)+.56*diffuseColor.rgb;
     float film=.022+.097*smoothstep(.18,.88,patchiness)+.013*flecks;
     vec3 back=mix(ground,gypsum,film+.43*spall);
     vec3 skin=mix(under,back,t);
     float open=vSlab.x*(2.-vSlab.x);
     diffuseColor.rgb=mix(diffuseColor.rgb,mix(edge,skin,vSlab.y),open);
     roughnessFactor=mix(roughnessFactor,.96-.046*patchiness,open);
   }
 }
`;

/** Install once on the foyer model, before its first draw. The shared
 * material is owned by createAnnex. apply switches A/B without a compile. */
export function createSlabSurface(root:Group, enabled=true):Finish {
 const panel=root.getObjectByName('slab_0');
 const material=panel instanceof Mesh?panel.material:undefined;
 if(root.name!=='annex_foyer'||!panel?.parent||
    !(material instanceof MeshStandardMaterial)||material.name!=='annex_chips'||!material.vertexColors)
  return {apply(){},dispose(){}};
 const prior=live.get(material);
 if(prior){prior.apply(enabled);return prior}

 const home={value:panel.parent.matrixWorld},active={value:enabled?1:0};
 const original=material.onBeforeCompile,cache=material.customProgramCacheKey;
 const base=cache.call(material);
 const hook:typeof original=function(shader,renderer){
  original.call(material,shader,renderer);
  const vs='#include <begin_vertex>',fs='#include <metalnessmap_fragment>';
  if(!shader.uniforms.air||!shader.uniforms.pulse||!shader.vertexShader.includes(vs)||
     !shader.fragmentShader.includes(fs)||!shader.fragmentShader.includes('float stains=grainA'))return;
  shader.uniforms.slabHome=home;
  shader.uniforms.slabEnabled=active;
  shader.vertexShader=vertex+shader.vertexShader.replace(vs,vs+pose);
  shader.fragmentShader='uniform float slabEnabled;\nvarying vec3 vSlab;\n'+
   shader.fragmentShader.replace(fs,fs+surface);
 };
 const key=()=>base+'/ttk/foyer-finish-2';
 const finish:Finish={
  apply(on){if(live.get(material)===finish)active.value=on?1:0},
  dispose(){
   if(live.get(material)!==finish)return;
   live.delete(material);
   material.removeEventListener('dispose',finish.dispose);
   active.value=0;
   if(material.onBeforeCompile===hook)material.onBeforeCompile=original;
   if(material.customProgramCacheKey===key)material.customProgramCacheKey=cache;
   material.needsUpdate=true
  }
 };
 live.set(material,finish);
 material.addEventListener('dispose',finish.dispose);
 material.onBeforeCompile=hook;
 material.customProgramCacheKey=key;
 material.needsUpdate=true;
 return finish
}
