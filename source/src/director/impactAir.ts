import * as T from 'three';
import type {Quality} from '../contracts';
import {clamp} from './math';

const vertex=`
 attribute vec4 centre;
 attribute vec4 load;
 varying vec3 face;
 varying vec4 volume;
 varying vec4 mixIn;
 void main(){
  volume=centre;mixIn=load;
  face=centre.xyz+position*2.*centre.w*vec3(1.,.84,1.);
  gl_Position=projectionMatrix*viewMatrix*vec4(face,1.);
 }`;
const fragment=`
 precision highp sampler3D;
 uniform sampler3D eddy;
 varying vec3 face;
 varying vec4 volume;
 varying vec4 mixIn;
 void main(){
  vec3 inv=vec3(1.,1.190476,1.)/volume.w;
  vec3 eye=(cameraPosition-volume.xyz)*inv;
  vec3 ray=normalize((face-cameraPosition)*inv);
  float centre=-dot(eye,ray);
  vec3 p=eye+centre*ray;
  float r2=dot(p,p);
  if(r2>=1.||centre<=0.)discard;
  float depth=sqrt(1.-r2);
  float age=mixIn.y,lit=mixIn.z,day=mixIn.w;
  vec3 seed=volume.xyz*vec3(.021,.009,.021)+vec3(.012,-.036,.004)*age;
  float sum=0.,edge=0.;
  for(int i=0;i<PUFF_STEPS;i++){
   vec3 local=p+depth*ray*(2.*(float(i)+.5)/float(PUFF_STEPS)-1.);
   vec3 q=local*.084+seed;
   float b=texture(eddy,q).r;
   float v=texture(eddy,q*2.7+vec3(.19*b,.3-.06*age,b*.34)).r;
   float signal=.69*b+.31*v;
   float radius=dot(local,local);
   float mass=(1.-smoothstep(.09,.98,radius))*smoothstep(.25,.79,signal);
   sum+=mass;
   edge+=mass*(.34+.66*signal-.42*local.y);
  }
  float cover=1.-exp(-depth*sum*(3.1/float(PUFF_STEPS))*mixIn.x);
  if(cover<.001)discard;
  vec3 ash=mix(vec3(.149,.139,.134),vec3(.43,.388,.334),day);
  vec3 hot=vec3(1.33,.38,.086)*lit;
  vec3 c=ash*(.46+edge/max(.005,sum))+hot*(.31+.69*edge/max(.005,sum));
  gl_FragColor=vec4(c,cover);
 }`;

const moteVertex=`
 attribute vec2 coal;
 varying float power;
 void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*p;
  power=coal.y;gl_PointSize=clamp(coal.x/max(1.,-p.z),1.,9.);
 }`;
const moteFragment=`
 varying float power;
 void main(){
  vec2 q=gl_PointCoord*2.-1.;
  float r=dot(q,q);
  if(r>=1.)discard;
  gl_FragColor=vec4(vec3(3.7,1.25,.13)*power,(1.-r)*power);
 }`;

/** A pulse of mortar dust is not combustion smoke. Emit at the broken
 * connection and the point of impact. Turbulence is sampled in 3D and
 * honours scene depth. All inputs are local to the current render pass. */
export class ImpactAir{
 readonly root=new T.Group();
 private geometry=new T.InstancedBufferGeometry();
 private field:T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>;
 private grit:T.Points<T.BufferGeometry,T.ShaderMaterial>;
 private centre:T.InstancedBufferAttribute;
 private data:T.InstancedBufferAttribute;
 private pos:T.BufferAttribute;
 private coal:T.BufferAttribute;
 private n=0;
 private m=0;
 constructor(q:Quality,eddy:T.IUniform,name:string,private count=128,private motes=1024){
  const g=this.geometry,box=new T.BoxGeometry();
  g.setIndex(box.index);g.setAttribute('position',box.getAttribute('position'));
  this.centre=new T.InstancedBufferAttribute(new Float32Array(count*4),4);
  this.data=new T.InstancedBufferAttribute(new Float32Array(count*4),4);
  g.setAttribute('centre',this.centre);g.setAttribute('load',this.data);
  this.field=new T.Mesh(g,new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
   defines:{PUFF_STEPS:q==='high'?5:3},uniforms:{eddy},transparent:true,depthWrite:false}));
  box.dispose();
  const grit=new T.BufferGeometry();
  this.pos=new T.BufferAttribute(new Float32Array(motes*3),3);
  this.coal=new T.BufferAttribute(new Float32Array(motes*2),2);
  grit.setAttribute('position',this.pos);grit.setAttribute('coal',this.coal);
  this.grit=new T.Points(grit,new T.ShaderMaterial({vertexShader:moteVertex,fragmentShader:moteFragment,
   blending:T.AdditiveBlending,transparent:true,depthWrite:false}));
  for(const b of [this.pos,this.coal,this.centre,this.data])b.setUsage(T.DynamicDrawUsage);
  this.field.name=name+'_mortar';this.grit.name=name+'_embers';
  this.field.renderOrder=8;this.grit.renderOrder=9;this.root.name=name+'_air';
  this.root.add(this.field,this.grit);
  this.root.traverse(o=>{
   o.frustumCulled=false;
   o.userData={evidence:'invented',basis:'Transient particles at structural breaks and landings'}
  });
  this.end()
 }
 begin(){this.n=this.m=0}
 cloud(x:number,y:number,z:number,r:number,age:number,opacity:number,heat:number,day:number){
  if(r<=.01||opacity<=.002||this.n>=this.count)return;
  this.centre.setXYZW(this.n,x,y,z,r);
  this.data.setXYZW(this.n++,opacity,age,clamp(heat),day)
 }
 coalAt(x:number,y:number,z:number,size:number,glow:number){
  if(glow<.015||this.m>=this.motes)return;
  this.pos.setXYZ(this.m,x,y,z);this.coal.setXY(this.m++,size,glow)
 }
 end(){
  this.field.visible=this.n>0;this.grit.visible=this.m>0;
  this.geometry.instanceCount=this.n;this.grit.geometry.setDrawRange(0,this.m);
  if(this.n)this.centre.needsUpdate=this.data.needsUpdate=true;
  if(this.m)this.pos.needsUpdate=this.coal.needsUpdate=true
 }
 dispose(){
  this.geometry.dispose();this.grit.geometry.dispose();
  this.field.material.dispose();this.grit.material.dispose();this.root.clear()
 }
}
