import {Group,Matrix4,Mesh,MeshStandardMaterial,Vector3} from 'three';
import type {Quality} from '../contracts';
import {foldedLinen} from './pad';
import {lashing,stave} from './stave';

export type LinenProbe={
 readonly root:Group;
 pose(tip:Vector3,handle:Vector3,dirt:number,press:number):void;
 dispose():void;
};

// Coordinates follow the returning cloth, in millimetres. Fade the
// individual threads at a distance, keeping the coarser woven selvedge.
const linen=`
 vec2 pL=vProbe.xy;
 vec2 periodL=vec2(2.42,1.83);
 vec2 threadL=(pL+.092*sin(pL.yx*.72)+.037*cos(pL.xy*1.12))/periodL;
 vec2 fadeL=1.-smoothstep(vec2(.26),vec2(.81),fwidth(threadL));
 vec2 weaveL=cos(6.283185*threadL)*fadeL;
 float stitchL=sin(.346*pL.y+.081*pL.x)*sin(1.37*pL.x+.18*pL.y);
 float grainL=.986+.048*weaveL.x+.034*weaveL.y+.071*weaveL.x*weaveL.y
   +.024*stitchL+.023*cos(.97*pL.x+.06*pL.y);
 float seamL=abs(pL.x-36.5-.43*cos(.18*pL.y));
 float aaL=max(.22,.52*fwidth(seamL));
 float stripeL=1.-smoothstep(1.41-aaL,1.41+aaL,seamL);
 float stripeEdgeL=1.-smoothstep(.59-aaL,.59+aaL,abs(seamL-4.34));
 vec3 baseL=mix(vec3(1.),vec3(.62,.42,.29),.72*stripeL+.55*stripeEdgeL);
 float ashL=(.67+.17*sin(.21*pL.x+sin(.46*pL.y))+.09*weaveL.x+.07*stitchL)
  *(1.-smoothstep(29.,53.,abs(pL.x+.21*pL.y+3.)));
 float transferL=probeDirt*3.35*max(0.,ashL)*clamp(vProbe.z,0.,1.);
 diffuseColor.rgb*=baseL*grainL;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.031,.026,.023),transferL);
`;
const ashWood=`
 vec3 pW=vProbe;
 float knotsW=sin(.023*pW.z+.21*pW.x);
 float alongW=1.55*pW.x-1.13*pW.y+.006*pW.z+
   .38*knotsW+.58*sin(.009*pW.z+.14*pW.x+.058*pW.y);
 float fadeW=1.-smoothstep(.91,3.8,fwidth(alongW));
 float fleckW=.5+.5*sin(alongW+.37*sin(2.17*alongW));
 float lateW=pow(fleckW,5.)*fadeW;
 diffuseColor.rgb*=.995+.05*knotsW-.16*lateW+.029*fadeW*cos(alongW*2.7);
`;

function finish(pattern:'linen'|'wood',dirt:{value:number}){
 const fabric=pattern==='linen';
 const material=new MeshStandardMaterial({vertexColors:true,roughness:fabric?.982:.835});
 material.customProgramCacheKey=()=> 'ttk/linen-probe/'+pattern+'/1';
 material.onBeforeCompile=shader=>{
  if(fabric)shader.uniforms.probeDirt=dirt;
  const marker='#include <color_fragment>';
  shader.vertexShader='attribute vec3 probeThread;\nvarying vec3 vProbe;\n'+
   shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vProbe=probeThread;\n');
  shader.fragmentShader='varying vec3 vProbe;\n'+(fabric?'uniform float probeDirt;\n':'')+
   shader.fragmentShader.replace(marker,marker+(fabric?linen:ashWood))
 };
 return material
}

/** Invented sampling tool. Add the group directly to the world scene.
 * The caller alone sets root.visible. Tip is the contact centre in +X.
 * The far end of the wood reaches the handle supplied behind the wall. */
export function createLinenProbe(quality:Quality):LinenProbe{
 const high=quality==='high',root=new Group(),dirt={value:0};
 root.name='linen_probe';root.visible=false;
 root.userData={evidence:'invented',basis:'Conjectural folded linen on a tied wooden strip for the inspection.'};
 const pad=new Mesh(foldedLinen(high),finish('linen',dirt));
 const neck=new Mesh(lashing(high),new MeshStandardMaterial({vertexColors:true,roughness:.976}));
 const pole=new Mesh(stave(high),finish('wood',dirt));
 pad.name='probe_folded_linen';neck.name='probe_flax_lashing';pole.name='probe_ash_strip';
 const parts=[pad,neck,pole];
 for(const part of parts){
  part.userData.evidence='invented';part.geometry.name=part.name;
  part.material.name=part.name;part.material.userData.evidence='invented';
  root.add(part)
 }
 const u=new Vector3(),v=new Vector3(),w=new Vector3(),basis=new Matrix4();
 let disposed=false;
 function pose(tip:Vector3,handle:Vector3,raw:number,press:number){
  if(disposed)return;
  const p=Number.isFinite(press)?Math.min(1,Math.max(0,press)):0;
  dirt.value=Number.isFinite(raw)?Math.min(.2,Math.max(0,raw)):0;
  root.position.copy(tip);
  const thickness=1-.27*p;
  pad.scale.set(thickness,1+.052*p,1+.029*p);
  // A socket embedded in the reverse fold moves forward with compression.
  // Leave the contact face exactly at local X=0 for the entire gesture.
  pole.position.set(-.0228*thickness,-.0012,.001);
  neck.position.copy(pole.position);
  v.subVectors(handle,tip);
  // Outside the usable half-space, retain clearance for the far wooden cap.
  v.x=Math.min(v.x,-.014);
  v.sub(pole.position);
  const length=v.length();
  if(length<.00001)v.set(-1,0,0);else v.multiplyScalar(1/length);
  // Keep the knot on the observer's side even as the arm turns.
  if(Math.abs(v.z)>.985)w.set(0,1,0);else w.set(0,0,1);
  u.crossVectors(v,w).normalize();w.crossVectors(u,v);
  basis.makeBasis(u,v,w);
  pole.quaternion.setFromRotationMatrix(basis);
  neck.quaternion.copy(pole.quaternion);
  pole.scale.y=length;
  neck.scale.y=Math.min(1,length/.066);
  pole.visible=neck.visible=length>=.00001
 }
 function dispose(){
  if(disposed)return;
  disposed=true;
  root.visible=false;root.removeFromParent();root.clear();
  for(const part of parts){part.geometry.dispose();part.material.dispose()}
 }
 return {root,pose,dispose}
}
