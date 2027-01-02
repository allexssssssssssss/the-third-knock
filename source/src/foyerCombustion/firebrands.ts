import * as T from 'three';
import type {Quality,Run} from '../contracts';
import {galleryAt} from '../sim/galleries';
import {roomFirePower,VISIBLE_TONGUE} from '../sim/gallerySignal';
import {exposure,station} from './field';

// An absolute clock per ember. Position, curl and extinction are a
// function of the retained time, not of frame rate or direction of travel.
// Filaments start on a fold actually experiencing heat. Larger flakes
// come out of the door convection column and bend along their long axis.
const vertex=`
 attribute vec4 slip;
 varying vec2 paper;
 varying vec3 heat;
 uniform float clockT,damage,strength;
 void main(){
   vec4 k=slip;
   bool cloth=k.x<.52;
   float curl=6.283185*k.y;
   float period=2.14+1.72*k.z;
   float t=fract(clockT/period+k.w);
   float age=t*period;
   float side=sign(k.w-.48);
   float x=cloth?(-5.2+side*1.19):(-10.4+side*1.04);
   float z=cloth?2.46:-2.79;
   float wait=cloth?mix(${station(-5.2,-1).toFixed(4)},${station(-5.2,1).toFixed(4)},step(.0,side)):0.;
   float lift=damage-wait-.47*age;
   float size=k.x<.19||k.x>.84?.054+.151*k.y*k.y:.014+k.y*.031;
   float enabled=cloth?smoothstep(.01,.6,lift)*(1.-smoothstep(6.75,8.17,lift)):1.;
   float y=cloth?clamp(lift*.698,.25,4.89):.34+1.13*k.y;
   float advance=1.-exp(-1.36*age);
   float gust=.36*sin(3.84*age+curl)*sin(3.14159*t);
   float mass=clamp(5.*size,0.,1.);
   float top=min(5.62,y+(5.51-y)*advance*(.52+.48*k.z)+.34*sin(3.*curl+age));
   float fall=pow(t,3.)*(.45+3.1*mass)*(.42+.58*k.z);
   vec3 centre=vec3(x-(.71+k.z*1.87)*age+gust,top+gust-fall,z*(1.-t*(.92+k.y))+.42*gust);
   float rot=age*(4.1+4.25*k.z)+curl;
   vec3 u=vec3(cos(rot),.19*sin(rot+curl),sin(rot));
   vec3 v=normalize(cross(u,vec3(.56*cos(rot*.67),1.,.33*sin(rot*.77))));
   vec3 f=normalize(cross(u,v));
   paper=uv;
   float fade=smoothstep(.0,.095,t)*(1.-smoothstep(.64,1.,t));
   vec3 w=centre+size*fade*enabled*(position.x*u+.67*position.y*v+
       f*(.46*position.x*position.x+.1*sin(position.y*5.+rot)));
   heat=vec3(t,k.y,(.63+strength*2.16)*fade*enabled);
   gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
 }`;
const fragment=`
 varying vec2 paper;varying vec3 heat;
 void main(){
   float t=heat.x;
   float warp=.085*sin(paper.x*17.+heat.y*13.)+.07*sin(23.*paper.y+paper.x*7.);
   float d=length((paper-.5)*vec2(1.63,1.91))+warp;
   if(d>.834||heat.z<.015)discard;
   float fire=smoothstep(.53,.74,d+.12*paper.x)*heat.z*(1.-.75*t);
   float ember=step(.62,heat.y)*(.23+.48*sin(7.*paper.x+heat.y));
   vec3 col=vec3(.023,.009,.005)+vec3(.55,.088,.005)*max(.0,ember);
   col+=vec3(3.8,.479,.031)*fire+vec3(1.3,1.08,.22)*pow(fire,2.);
   gl_FragColor=vec4(col,1.);
 }`;
export class FlyingCloth{
 private material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
  side:T.DoubleSide,uniforms:{clockT:{value:0},damage:{value:0},strength:{value:0}}});
 private geometry=new T.InstancedBufferGeometry();
 readonly node=new T.Mesh(this.geometry,this.material);
 constructor(q:Quality){
  const square=new T.PlaneGeometry(1.76,1.12,3,2);
  this.geometry.setIndex(square.index);
  this.geometry.setAttribute('position',square.attributes.position);
  this.geometry.setAttribute('uv',square.attributes.uv);
  const n=q==='high'?136:61,a=new Float32Array(n*4);
  let state=18731029;
  for(let i=0;i<a.length;i++){
   state=(Math.imul(1664525,state)+1013904223)>>>0;
   a[i]=(state+.5)/4294967296
  }
  this.geometry.setAttribute('slip',new T.InstancedBufferAttribute(a,4));
  this.geometry.instanceCount=n;
  this.node.visible=false;this.node.frustumCulled=false;
  this.node.name='foyer_windborne_cloth';
  this.node.userData={evidence:'invented',basis:'Wind-driven strips and embers, driven by the gallery signal'};
  this.node.raycast=()=>{};
 }
 update(run:Run|undefined,tick:number,t:number,glow:number,collapse:number){
  const power=roomFirePower(glow,collapse,0);
  this.node.visible=!!run&&power>VISIBLE_TONGUE;
  if(this.node.visible&&run){
   const u=this.material.uniforms;
   u.clockT.value=t;u.strength.value=Math.sqrt(power);
   u.damage.value=exposure(run,galleryAt(run,'foyer',tick));
  }
 }
 dispose(){this.node.removeFromParent();this.geometry.dispose();this.material.dispose()}
}
