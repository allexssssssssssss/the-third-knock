import * as T from 'three';
import type {Quality} from '../contracts';
import type {Flow} from './transport';
import {clamp,ease} from './math';

/** Points on the gathered returns and the top valance, stage side of the
 * trial screen. Intervals are stage exposure, not positions on the edit.
 * These are visual contact cues, never a source for the fire solver. */
export const foldSeats=[
 //     x      y      z    dose low/high   width  height depth rise
 [-4.96, .28,-1.26, .8, 2.75,   1.16, 2.68,.91, .87],
 [-5.43,3.20,-1.14,1.35,3.80,   1.57, 3.21,.95, .76],
 [ 4.96, .55,-1.08,1.80,4.75,   1.24, 2.91,.87,1.18],
 [-3.45,8.71,-1.02,2.90,6.00,   2.19, 1.86,.78, .38]
] as const;

// Only an actively heated strip has a plume. A large accumulated dose,
// a roof failure or the clock changing on its own cannot light one.
export function foldPower(i:number,dose:number,heat:number,source:number){
 const [, , ,a,b]=foldSeats[i];
 const p=(dose-a)/(b-a);
 return ease(0,.19,p)*(1-ease(.49,1,p))*ease(.23,.51,heat)*clamp(source*1.27)
}

const vertex=`
 attribute float foldSalt;
 varying vec3 vHit,vMid,vSize;
 varying vec2 vFuel;
 void main(){
  vMid=instanceMatrix[3].xyz;
  vSize=vec3(instanceMatrix[0].x,instanceMatrix[1].y,instanceMatrix[2].z);
  vHit=vMid+position*vSize;
  vFuel=vec2(instanceColor.r,foldSalt);
  gl_Position=projectionMatrix*viewMatrix*vec4(vHit,1.);
 }`;
const fragment=`
 precision highp sampler3D;
 uniform sampler3D grain;
 uniform float sec;
 varying vec3 vHit,vMid,vSize;
 varying vec2 vFuel;
 float n(vec3 p){return texture(grain,p/48.).r;}
 float hash(vec2 p){
  vec3 q=fract(p.xyx*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
 }
 void main(){
  vec3 hlf=vSize*.5;
  vec3 ray=normalize(vHit-cameraPosition);
  vec3 origin=cameraPosition-vMid;
  vec3 a=(-hlf-origin)/(ray+.000001),b=(hlf-origin)/(ray+.000001);
  vec3 enter=min(a,b),leave=max(a,b);
  float front=max(max(enter.x,enter.y),enter.z);
  if((front>0.)!=gl_FrontFacing)discard;
  float lo=max(0.,front),hi=min(min(leave.x,leave.y),leave.z);
  if(hi<=lo)discard;
  float fuel=vFuel.x,salt=vFuel.y;
  float dx=(hi-lo)/float(SAMPLES);
  float shift=hash(floor(gl_FragCoord.xy)+salt);
  float clock=sec*(.88+.33*fract(salt*2.7));
  float opacity=0.;
  vec3 radiance=vec3(0.);
  for(int i=0;i<SAMPLES;i++){
   vec3 w=origin+ray*(lo+(float(i)+shift)*dx);
   vec3 q=w/vSize+vec3(0.,.5,0.);
   float y=q.y/(.30+.70*sqrt(fuel));
   if(y>=1.)continue;
   vec3 drift=w*vec3(2.4,1.63,2.1)+vec3(salt, -clock*3.9,salt*.71);
   float gust=n(drift);
   float lick=n(drift*vec3(2.21,1.51,1.84)+vec3(gust,clock*.72,salt));
   float curl=n(drift*vec3(4.1,2.2,4.21)+vec3(.8*lick+salt,clock*.52,2.*gust));
   // Hot gases entrain upwards. The weak diagonal draw is towards
   // the stage axis. The upper rim rolls away from the velvet.
   float x=q.x+y*sign(vMid.x)*.094+(.16+.23*y)*(gust-.5)+.115*(lick-.5);
   float z=q.z-.037-.103*y+.13*(lick-.5);
   float f=mix(.56,.32,y);
   float seat=max(0.,1.-length(vec2(x/f,z*2.42)));
   float fork=.54+.46*sin(17.*x+salt+2.55*lick+3.1*y);
   float shape=seat*1.03+.57*(gust-.5)+.70*(lick-.5)+.32*(curl-.5)+.26*fork-.76*y-.16;
   float margin=1.-smoothstep(.355,.50,max(abs(q.x),abs(q.z)));
   float edge=smoothstep(.0,.047,q.y)*(1.-smoothstep(.68,1.,y))*margin;
   float gas=smoothstep(.025,.35,shape)*edge;
   float alpha=(1.-exp(-gas*(1.7+3.7*fuel)*dx))*min(1.,fuel*1.43);
   vec3 fire=mix(vec3(.77,.035,.001),vec3(3.2,.53,.019),smoothstep(.03,.44,shape));
   fire=mix(fire,vec3(6.4,3.07,.52),smoothstep(.47,.96,shape)*fuel);
   radiance+=fire*(1.-opacity)*alpha;
   opacity+=alpha*(1.-opacity);
   if(opacity>.987)break;
  }
  if(opacity<.005)discard;
  gl_FragColor=vec4(radiance/opacity,opacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;

/** A small instanced volume per active patch. One shared 3D noise map,
 * one draw at most. The solid screen can occlude the whole group. */
export class FoldFire{
 readonly mesh:T.InstancedMesh<T.BoxGeometry,T.ShaderMaterial>;
 private readonly pose=new T.Matrix4();
 private readonly colour=new T.Color();
 private readonly salt=new T.InstancedBufferAttribute(new Float32Array(foldSeats.length),1);
 constructor(q:Quality,grain:T.Data3DTexture){
  const geometry=new T.BoxGeometry();
  geometry.setAttribute('foldSalt',this.salt);
  const mat=new T.ShaderMaterial({uniforms:{grain:{value:grain},sec:{value:0}},
   vertexShader:vertex,fragmentShader:fragment,defines:{SAMPLES:q==='low'?7:14},
   transparent:true,side:T.DoubleSide,depthWrite:false});
  mat.forceSinglePass=true;
  const mesh=this.mesh=new T.InstancedMesh(geometry,mat,foldSeats.length);
  mesh.name='light_on_burning_folds';
  mesh.userData={evidence:'invented',basis:'Illustrative local flames on the dress curtain. Driven by stage exposure.'};
  mesh.setColorAt(0,this.colour.setRGB(0,0,0));
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.instanceColor!.setUsage(T.DynamicDrawUsage);
  this.salt.setUsage(T.DynamicDrawUsage);
  mesh.renderOrder=7;mesh.frustumCulled=false;mesh.visible=false;mesh.count=0
 }
 apply(flow:Flow|undefined,source:number,visible:boolean){
  const m=this.mesh;
  m.count=0;m.visible=false;
  if(!flow||!visible||source<=.005||flow.scale<=0)return;
  const {dose,heat}=flow.frame.zones.stage;
  for(let i=0;i<foldSeats.length;i++){
   const [x,y,z,start,end,w,h,d,lift]=foldSeats[i];
   const active=foldPower(i,dose,heat,source);
   if(active<.008)continue;
   const up=ease(start,end,dose),s=h*(.76+.24*active);
   this.pose.makeScale(w,s,d).setPosition(x,y+s*.5+up*lift-.073,z);
   const j=m.count++;
   m.setMatrixAt(j,this.pose);m.setColorAt(j,this.colour.setRGB(active,0,0));
   this.salt.setX(j,3.41+i*8.93)
  }
  if(!m.count)return;
  m.visible=true;m.material.uniforms.sec.value=flow.phase;
  m.instanceMatrix.needsUpdate=true;m.instanceColor!.needsUpdate=true;this.salt.needsUpdate=true
 }
 dispose(){
  this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose();this.mesh.dispose()
 }
}
