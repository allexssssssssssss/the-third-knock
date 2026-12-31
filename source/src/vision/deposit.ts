import {Mesh, MeshStandardMaterial, type Group} from 'three';
import type {PassageMoment} from './path';

// Material study for the *imagined* burnt passage. Keep the witness
// sample in a trial, the wall wipe and the measured strip independent.
// Coordinates are in the original building, so a backwards step exactly
// follows the same stains. High relief shelters strips of pale plaster.
const layer=`
if(ttkRemnant>.001){
 vec3 q=vPassPos;
 vec3 normalAbs=abs(vPassNrm);
 vec2 wall=vec2(q.x+q.z,q.y);
 vec2 tile=mix(wall,q.xz,smoothstep(.5,.95,normalAbs.y));
 float cloud=a14Noise(tile*2.19+vec2(3.85,17.74));
 float curl=a14Noise(tile*5.29+cloud*1.32);
 float chip=a14Noise(tile*25.4+curl*2.1);
 float grit=a14Noise(tile*89.7+chip*1.9);
 float gritMix=(cloud-.5)*.43+(curl-.5)*.31+(chip-.5)*.19+(grit-.5)*.12;
 float hatch=min(abs(q.z-5.25),min(abs(q.z-8.45),abs(q.z-11.55)));
 float seam=abs(hatch-.405);
 float sheet=(1.-smoothstep(.14,1.05,hatch))*(1.-smoothstep(9.52,10.61,q.x));
 float smoke=smoothstep(4.18,5.79,q.y+gritMix*1.8+sheet*.42);
 float bank=smoothstep(5.12,5.86,q.y+gritMix*.62);
 float wick=(1.-smoothstep(.015,.132,seam+gritMix*.19))*(1.-smoothstep(9.57,9.98,q.x));
 float rain=smoothstep(.42,.84,a14Noise(wall*vec2(21.5,1.1)+curl*.6));
 float streak=rain*smoothstep(3.42,5.41,q.y+gritMix)*(1.-normalAbs.y);
 float lip=1.-.16*max(vPassNrm.y,0.);
 float soot=clamp(.074+.56*smoke+.35*bank+.52*wick+.17*streak+.13*sheet+gritMix*.81,.025,.985)*lip;
 if (uIsFloor>.5) {
  // A draft leaves a narrow bare centre on the old runner. Pale,
  // granular fallout stays against the dado and at the jambs.
  float side=smoothstep(.26,1.07,abs(q.x-10.74)+.65*gritMix);
  float ash=smoothstep(.16,.83,.34+side*.35+gritMix+.23*sheet);
  float dust=smoothstep(.67,.92,grit+gritMix)*(.006+.02*side);
  vec3 gray=vec3(.105,.1,.095)*(.79+.53*chip)+dust;
  diffuseColor.rgb=mix(diffuseColor.rgb,gray,ttkRemnant*(.26+.66*ash));
  soot=.036+.27*side+.47*sheet*curl;
 }else{
  float scale=smoothstep(.38,.58,cloud+.25*(chip-.5)+.29*(grit-.5));
  float breakUp=smoothstep(.61,.71,chip*.38+grit*.29+scale*.33);
  soot*=1.-.26*breakUp*uIsPlaster*smoke;
  soot=mix(soot,clamp(.38+.48*smoke+.19*rain+.40*gritMix+.16*wick,.12,.96),uIsWood);
  soot*=1.-.26*uIsBrass;
 }
 float coverage=ttkRemnant*soot;
 vec3 black=vec3(.0038,.0033,.0031)*(.53+.84*chip);
 diffuseColor.rgb=mix(diffuseColor.rgb,black,coverage);
 a14Film+=(1.-a14Film)*coverage;
}`;

const seam='#include <roughnessmap_fragment>';
const light='#include <opaque_fragment>';
export function mountRemnant(root:Group){
 const value={value:0};
 const restore=new Map<MeshStandardMaterial,()=>void>();
 root.traverse(obj=>{
  if(!(obj instanceof Mesh))return;
  const mat=obj.material;
  if(!(mat instanceof MeshStandardMaterial)||restore.has(mat))return;
  if(!mat.name.startsWith('mat_passage_')||mat.name.includes('globe'))return;
  const prev=mat.onBeforeCompile,key=mat.customProgramCacheKey;
  const hook:typeof prev=function(shader,renderer){
   prev.call(mat,shader,renderer);
   const src=shader.fragmentShader;
   if(!shader.uniforms.uSootStrip||!src.includes('float a14Film')||!src.includes(seam))return;
   shader.uniforms.ttkRemnant=value;
   shader.fragmentShader='uniform float ttkRemnant;\n'+src
    .replace(seam,layer+'\n'+seam)
    .replace(light,'outgoingLight*=1.-ttkRemnant*(.11+.57*a14Film);\n'+light)
  };
  // WebGLRenderer caches several programs but a single uniform table per
  // material. An ordinary box visit between link and use can replace that
  // table. Bind this visit's scalar on the first draw as well as on a
  // fresh compile. Do not keep a hook in the steady-state render loop.
  const before=mat.onBeforeRender;
  const bind:typeof before=function(renderer,...args){
   if(mat.onBeforeRender===bind)mat.onBeforeRender=before;
   before.call(mat,renderer,...args);
   const state=renderer.properties.get(mat) as {uniforms?:Record<string,unknown>};
   if(state?.uniforms?.uSootStrip)state.uniforms.ttkRemnant=value
  };
  mat.onBeforeRender=bind;
  const version=()=>key.call(mat)+'/ttk/premonition-1';
  mat.onBeforeCompile=hook;mat.customProgramCacheKey=version;mat.needsUpdate=true;
  restore.set(mat,()=>{
   if(mat.onBeforeRender===bind)mat.onBeforeRender=before;
   if(mat.onBeforeCompile===hook)mat.onBeforeCompile=prev;
   if(mat.customProgramCacheKey===version)mat.customProgramCacheKey=key;
   mat.needsUpdate=true
  })
 });
 return {
  apply(scene:PassageMoment){value.value=scene==='ashes'?1:scene==='warning'?.32:0},
  dispose(){value.value=0;for(const release of restore.values())release();restore.clear()}
 }
}
