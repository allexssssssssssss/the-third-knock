import {Vector2,type Group,type Mesh,type MeshStandardMaterial} from 'three';
import {DOOR_CENTER_Z,DOOR_WALL_INNER_X,EAST_WALL_INNER_X,SCONCE_POSITIONS_Z} from '../boxpassage/collision';

// The midpoint of the two tulips in boxpassage/architecture. Interpolate
// incident direction as well as strength, so a shoulder can turn through
// the pool of light. At a bracket the adjoining intervals agree to C1.
const fixed=(x:number)=>x.toFixed(4);
const spans=SCONCE_POSITIONS_Z.slice(1).map((z,i)=>{
 const a=fixed(SCONCE_POSITIONS_Z[i]),b=fixed(z);
 return i?`castSpan=mix(castSpan,vec2(${a},${b}),step(${a},castP.z));`:`vec2 castSpan=vec2(${a},${b});`
}).join('\n');
const varying=`
varying vec4 vCastLamp;
varying vec4 vCastFire;
`;
const vertex=`
${varying}
vec4 castIncident(vec3 delta){
 float d2=dot(delta,delta);
 return vec4(delta*inversesqrt(d2+.025),1.)/(1.+.44*d2);
}
`;
const directions=`
{
 vec3 castP=(modelMatrix*vec4(transformed,1.)).xyz;
 ${spans}
 vec2 castWall=vec2(${fixed(EAST_WALL_INNER_X-.20)},4.971)-castP.xy;
 vCastLamp=mix(castIncident(vec3(castWall,castSpan.x-castP.z)),
               castIncident(vec3(castWall,castSpan.y-castP.z)),
               smoothstep(castSpan.x,castSpan.y,castP.z));
 // Broad spill from the same door the airborne cinders emerge from.
 vec3 castDelta=vec3(${fixed(DOOR_WALL_INNER_X)},4.22,${fixed(DOOR_CENTER_Z)})-castP;
 float castR2=dot(castDelta,castDelta);
 vCastFire=vec4(castDelta*inversesqrt(castR2+.1),1.)/(1.+.076*castR2);
}
`;
const response=`
{
 // 'normal' includes the correct winding for two-sided cloth.
 vec3 castN=(vec4(normal,0.)*viewMatrix).xyz;
 float castSide=.5+.5*castN.x;
 float castPlaster=vCastLamp.w*(.066+.10*castSide)*(1.-.54*max(castN.y,0.));
 float castDirect=max(dot(castN,vCastLamp.xyz),0.);
 // A weaker, wider reflection on the plaster of the opposite wall.
 float castWest=max(-castN.x,0.);
 float castRed=max(dot(castN,vCastFire.xyz),0.)+.37*castWest*castWest*vCastFire.w;
 vec3 castReturn=(vec3(.93,.71,.50)*castPlaster+
                  vec3(.42,.252,.123)*castDirect)*uCastLight.x;
 castReturn+=vec3(.96,.156,.032)*castRed*uCastLight.y;
 reflectedLight.indirectDiffuse+=material.diffuseColor*castReturn;
 // A broad grazing reflection still registers on very dark cloth.
 reflectedLight.indirectSpecular+=material.specularColor*(
  vec3(.29,.18,.095)*castDirect*uCastLight.x+vec3(.34,.067,.018)*castRed*uCastLight.y);
}
`;

// Keep an earlier material's customization and restore inherited methods
// as inherited. Multiple meshes of a figure share a single material.
function attach(m:MeshStandardMaterial,power:Vector2){
 const before=m.onBeforeCompile,key=m.customProgramCacheKey;
 const ownedBefore=Object.getOwnPropertyDescriptor(m,'onBeforeCompile');
 const ownedKey=Object.getOwnPropertyDescriptor(m,'customProgramCacheKey');
 const initialKey=key.call(m),defaultKey=!ownedKey&&initialKey===before.toString();
 const hook:typeof before=function(this:MeshStandardMaterial,shader,renderer){
  before.call(this,shader,renderer);
  const vs=shader.vertexShader,fs=shader.fragmentShader;
  const vm=vs.includes('#include <worldpos_vertex>')?'#include <worldpos_vertex>':'#include <project_vertex>';
  const fm='#include <lights_fragment_end>';
  if(!vs.includes(vm)||!fs.includes(fm))return;
  shader.uniforms.uCastLight={value:power};
  shader.vertexShader=vertex+vs.replace(vm,vm+'\n'+directions);
  shader.fragmentShader=varying+'uniform vec2 uCastLight;\n'+fs.replace(fm,fm+'\n'+response)
 };
 const suffix='|cast.passage.1';
 const cache=function(this:MeshStandardMaterial){
  // The Three default inspects this.onBeforeCompile.toString(). Capture
  // its old value, but preserve changing keys on customized materials.
  return (defaultKey?initialKey:key.call(this))+suffix
 };
 m.onBeforeCompile=hook;m.customProgramCacheKey=cache;m.needsUpdate=true;
 return ()=>{
  if(m.onBeforeCompile===hook){
   if(ownedBefore)Object.defineProperty(m,'onBeforeCompile',ownedBefore);
   else Reflect.deleteProperty(m,'onBeforeCompile')
  }
  if(m.customProgramCacheKey===cache){
   if(ownedKey)Object.defineProperty(m,'customProgramCacheKey',ownedKey);
   else Reflect.deleteProperty(m,'customProgramCacheKey')
  }
  m.needsUpdate=true
 }
}

export function createCastLight(actors:readonly Group[]){
 const seen=new Set<MeshStandardMaterial>(),power=new Vector2(1,0);
 for(const root of actors)root.traverse(o=>{
  const mesh=o as Mesh;
  if(!mesh.isMesh)return;
  for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
   if((m as MeshStandardMaterial).isMeshStandardMaterial)seen.add(m as MeshStandardMaterial)
  }
 });
 const undo=Array.from(seen,m=>attach(m,power));
 let live=true;
 function apply(t:number,warning:boolean){
  if(!live)return;
  // The warning switches casts on a cut. No time history or camera
  // input, including while walking back through a cut.
  const s=Number.isFinite(t)?t:0;
  if(warning)power.set(.29,.92+.055*Math.sin(8.3*s)+.025*Math.sin(14.7*s+.5));
  else power.set(1,0)
 }
 function dispose(){
  if(!live)return;
  live=false;power.set(0,0);
  for(const reset of undo)reset();
  undo.length=0;seen.clear()
 }
 return {apply,dispose}
}
