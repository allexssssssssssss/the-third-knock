import {Mesh,MeshStandardMaterial,type Group} from 'three';
import type {Quality} from '../contracts';
import {planeGrain} from './grain';

export type LevelFinish={apply(enabled:boolean):void;dispose():void};
const live=new WeakMap<Group,{quality:Quality,handle:LevelFinish}>();

// The three G30 meshes keep their own coordinate systems and share one
// program. All palette decisions refer to G30's flat face colours in linear
// light. No screen coordinates, time, fire signal, or change to the shadows.
const varying='varying vec3 vLevelMM;\n';
const head=varying+`
uniform float uLevelPart;
uniform sampler2D uLevelGrain;
uniform mat3 normalMatrix;
`;
const surface=`
 {
  vec3 p=vLevelMM;
  vec3 c=diffuseColor.rgb;
  if(uLevelPart<.5){
   // Each leg runs from (+/-128,24) to (+/-13,202). A new piece
   // gets a new cut through the board, including its chamfer and edge.
   float side=sign(p.x);
   float leg=step(23.98,p.y)*step(p.y,202.01)*step(4.85,p.z)
             *step(.22,c.r)*step(c.r,.68)*step(c.b,.14);
   vec2 along=mix(vec2(1.,0.),normalize(vec2(-115.*side,178.)),leg);
   vec3 across=mix(vec3(0.,.74,-.67),vec3(along.y,-along.x,.27),leg);
   vec2 st=vec2(dot(p.xy,along)+leg*(47.+33.*side),dot(p,across));
   vec2 grain=texture2D(uLevelGrain,st/vec2(342.,64.)).rg;
   if(c.b>.20){
    // Bone. Keep the line crossing the two planes optically continuous.
    float rim=mix(43.,45.-.29231*(p.y-24.),step(26.,p.y));
    float edge=smoothstep(.15,3.8,rim-abs(p.x));
    diffuseColor.rgb=vec3(.509,.417,.289)*(.86+.14*edge)*(.963+.074*grain.r);
    roughnessFactor=.67;
   }else if(c.r>.73 || (c.r>.30 && c.r<.36)){
    // Turned spindle and the two small fasteners.
    diffuseColor.rgb=c.r>.73?vec3(.563,.333,.132):vec3(.227,.107,.041);
    metalnessFactor=.56;
    roughnessFactor=.425;
   }else if(p.y>210. && p.z<0.){
    diffuseColor.rgb=c.r<.08?vec3(.116,.075,.039):vec3(.192,.138,.082);
    roughnessFactor=.92;
   }else if(c.r<.08){
    diffuseColor.rgb=vec3(.024,.014,.009);
    roughnessFactor=.88;
   }else{
    // Keep distinct boards, peg ends and the thin scratch bead.
    vec3 timber=c.r>.56?vec3(.429,.229,.113):
                c.r>.35?vec3(.295,.144,.069):
                c.r>.21?vec3(.190,.078,.033):vec3(.151,.057,.024);
    float seat=min(p.y-24.,202.-p.y);
    float dowel=length(vec2(abs(p.x)-119.,p.y-39.));
    float contact=leg*(.30*(1.-smoothstep(.0,12.,seat))+
                           .20*(1.-smoothstep(3.9,7.,dowel)));
    // A soft crease on the top of the rail at the actual tenons.
    float edge=min(abs(abs(p.x)-128.)-14.,abs(p.x)-49.);
    contact+=.23*(1.-leg)*(1.-smoothstep(.0,4.,abs(p.y-24.)))
                 *(1.-smoothstep(-.4,6.,edge))*smoothstep(-2.,5.,p.z);
    diffuseColor.rgb=timber*(.70+.59*grain.r)*(1.-contact);
    roughnessFactor=.716-.165*grain.r;
    vec3 axis=normalMatrix*across;
    normal=normalize(normal+(axis-normal*dot(normal,axis))*(grain.g-.5)*.318);
   }
  }else if(uLevelPart<1.5){
   // Natural waxed flax. One darker ply keeps the cord legible across
   // both the dark oak and the bone, even when only two pixels wide.
   float strand=smoothstep(-1.1,.52,p.x);
   diffuseColor.rgb=mix(vec3(.070,.045,.024),vec3(.276,.196,.118),strand)
                    *(.96+.04*cos(p.y*1.07+p.x*2.15));
   roughnessFactor=.92;
  }else{
   // Let the turned faces catch the actual lamp. Leave a dark taper
   // against the pale witness and retain the original collars.
   float lip=smoothstep(-188.,-175.,p.y);
   diffuseColor.rgb=(c.r<.4?vec3(.221,.108,.042):
                     c.r<.73?vec3(.376,.203,.074):vec3(.608,.356,.14))
                    *(.55+.45*lip);
   roughnessFactor=c.r<.4?.53:.392;
   metalnessFactor=.58;
  }
 }
`;

/** Mount once immediately after createBenchLevel. Disable for the exact
 * original references, dispose before the level or let its geometry do it. */
export function createLevelFinish(levelRoot:Group,quality:Quality):LevelFinish{
 const previous=live.get(levelRoot);
 if(previous?.quality===quality)return previous.handle;
 previous?.handle.dispose();
 if(levelRoot.name!=='bench_level')throw Error('Expected bench_level');
 const parts=['level_stock','level_thread','level_bob'].map(name=>{
  const mesh=levelRoot.getObjectByName(name);
  if(!(mesh instanceof Mesh)||!(mesh.material instanceof MeshStandardMaterial)||!mesh.material.vertexColors)
   throw Error('Missing G30 material '+name);
  return {mesh,source:mesh.material as MeshStandardMaterial}
 });
 const tile=planeGrain();
 const copies=parts.map(({source},part)=>{
  const m=source.clone();
  const key=source.customProgramCacheKey()+'/ttk/level-finish-1';
  m.customProgramCacheKey=()=>key;
  m.onBeforeCompile=(shader,renderer)=>{
   source.onBeforeCompile(shader,renderer);
   const v='#include <begin_vertex>',f='#include <normal_fragment_maps>';
   if(!shader.vertexShader.includes(v)||!shader.fragmentShader.includes(f))return;
   shader.uniforms.uLevelGrain={value:tile};
   shader.uniforms.uLevelPart={value:part};
   shader.vertexShader=varying+shader.vertexShader.replace(v,v+'\n vLevelMM=position*1000.;\n');
   shader.fragmentShader=head+shader.fragmentShader.replace(f,f+surface)
  };
  return m
 });
 const stock=parts[0].mesh.geometry;
 let dead=false,enabled=false;
 const handle:LevelFinish={
  apply(on){
   if(dead||enabled===on)return;
   for(let i=0;i<parts.length;i++){
    const {mesh,source}=parts[i];
    if(mesh.material===(on?source:copies[i]))mesh.material=on?copies[i]:source
   }
   enabled=on
  },
  dispose(){
   if(dead)return;
   handle.apply(false);dead=true;
   stock.removeEventListener('dispose',handle.dispose);live.delete(levelRoot);
   for(const m of copies)m.dispose();
   tile.dispose()
  }
 };
 live.set(levelRoot,{quality,handle});stock.addEventListener('dispose',handle.dispose);
 handle.apply(true);
 return handle
}
