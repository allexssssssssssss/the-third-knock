import {Mesh,MeshStandardMaterial,Vector3,type Object3D} from 'three';
import type {Quality,View} from '../contracts';
import {cutReturns} from './returns';

export type StageThreshold={update(v:View):void;apply(enabled:boolean):void;dispose():void};
const live=new WeakMap<Mesh,{q:Quality,handle:StageThreshold}>();
const tag={evidence:'invented',basis:'Short service recesses at the two existing fly-tower reveals. Their destination is unknown.'};
const varying='varying vec4 vLanding;\n';
const helpers=`
uniform vec3 uLandingWear;
float stFleck(vec2 p){
 vec3 a=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
 a+=dot(a,a.yzx+19.19);
 return fract((a.x+a.y)*a.z);
}
float stLime(vec2 p){
 vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
 return mix(mix(stFleck(a),stFleck(a+vec2(1.,0.)),b.x),
            mix(stFleck(a+vec2(0.,1.)),stFleck(a+vec2(1.)),b.x),b.y);
}
`;
const finish=`
 {
  vec3 p=vLanding.xyz;
  float stock=vLanding.w;
  float x=abs(p.x)-10.55;
  float run=smoothstep(-.30,1.67,p.z);
  vec2 chart=vec2(p.x+.73*p.z,p.y+.51*p.z);
  float chip=stLime(chart*4.3);
  float grit=stLime(chart*43.);
  // Soot belongs to the stage-side reveal. Deeper inside it is less
  // exposed to that compartment. Neither wing borrows the other's UVs.
  float load=mix(uLandingWear.x,uLandingWear.y,.35*run);
  float ash=clamp(load*(.78+.49*(chip-.5)+.28*(grit-.5)
                          +.16*smoothstep(.22,2.1,p.y)-.31*run),0.,1.);
  float dirt=.97+.18*(grit-.5)+.17*(chip-.5)-.08*uLandingWear.z;
  if(stock>.5 && stock<2.5){
   vec2 along=stock<1.5?chart:chart.yx;
   float ring=stLime(vec2(along.x*74.+chip*1.7,along.y*3.2));
   dirt*=.82+.37*ring;
   roughnessFactor=.71+.13*ash;
  }else if(stock>2.5){
   metalnessFactor=.43;
   roughnessFactor=.49+.22*ash;
  }
  // Diffuse falloff from the opening. The sill receives the existing
  // stage light. No self illumination, floor overlay or added lights.
  float jamb=1.-smoothstep(.38,.45,abs(x));
  float pool=(1.-smoothstep(.0,.54,abs(x+.08*p.z)))*
             (1.-smoothstep(.03,.79,p.z))*(1.-smoothstep(.01,.43,p.y));
  float corner=(1.-jamb)*(1.-smoothstep(.02,.18,p.y));
  float bounce=(1.-.41*run)*(1.-.42*corner)*(.93+.41*pool);
  bounce*=1.-.18*smoothstep(1.96,2.22,p.y)*(1.-smoothstep(2.22,2.34,p.y));
  diffuseColor.rgb*=dirt*mix(vec3(1.),vec3(.19,.21,.24),ash);
  stBounce=bounce;
 }
`;

// One standard material keeps the house light rig, shadows, fog and global
// clipping planes. Adjust albedo before lighting and recess attenuation after.
function surface(wear:Vector3){
 const m=new MeshStandardMaterial({roughness:.89,vertexColors:true});
 m.name='service_return_lime_and_oak';
 m.customProgramCacheKey=()=>'/ttk/stage-threshold/1';
 m.onBeforeCompile=shader=>{
  shader.uniforms.uLandingWear={value:wear};
  const vertex='#include <begin_vertex>',shade='#include <normal_fragment_maps>',end='#include <opaque_fragment>';
  shader.vertexShader='attribute float stockKind;\n'+varying+
   shader.vertexShader.replace(vertex,vertex+'\n vLanding=vec4(position,stockKind);\n');
  shader.fragmentShader=varying+helpers+shader.fragmentShader
   .replace(shade,shade+'\n float stBounce=1.;'+finish)
   .replace(end,'outgoingLight*=stBounce;\n'+end)
 };
 return m
}

/** Install after RoomSet cuts the public doors. The shell's own transforms,
 * visibility and teardown also govern the two private returns. */
export function createStageThreshold(theatreRoot:Object3D,quality:Quality):StageThreshold{
 const shell=theatreRoot.getObjectByName('auditorium_outer_shell');
 if(!(shell instanceof Mesh))throw Error('Missing auditorium_outer_shell');
 const prior=live.get(shell);
 if(prior?.q===quality)return prior.handle;
 prior?.handle.dispose();
 const {geometry,shellCount,fullCount}=cutReturns(quality);
 const wear=new Vector3(),material=surface(wear);
 const pair=new Mesh(geometry,material);
 pair.name='stage_service_returns';
 pair.userData={...tag};geometry.userData={...tag};
 shell.add(pair);
 const source=shell.geometry;
 let dead=false,enabled=true,visible=shell.visible;
 const handle:StageThreshold={
  update(v){
   if(dead)return;
   visible=v.era!=='dismantled'&&shell.visible;
   pair.visible=enabled&&visible;
   const early=v.era==='timber'&&v.build<.75;
   geometry.setDrawRange(0,early?shellCount:fullCount);
   const clean=v.era==='timber'||v.era==='repaired';
   wear.set(clean?0:v.soot.stage,clean?0:v.soot.hall,clean?.12*v.age:v.age)
  },
  apply(on){if(!dead){enabled=on;pair.visible=enabled&&visible}},
  dispose(){
   if(dead)return;
   dead=true;source.removeEventListener('dispose',handle.dispose);live.delete(shell);
   pair.removeFromParent();geometry.dispose();material.dispose()
  }
 };
 pair.visible=visible;
 source.addEventListener('dispose',handle.dispose);
 live.set(shell,{q:quality,handle});return handle
}
