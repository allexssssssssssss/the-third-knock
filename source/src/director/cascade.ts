import * as T from 'three';
import {SITE,type Quality,type View} from '../contracts';
import {ease,seeded} from './math';
import {fallTime} from './score';
import {CROWN_HEIGHT} from './lampWreck';
import {Suspension} from './suspension';
import {LENGTH} from './suspensionMotion';
import {LooseGlass} from './looseGlass';

const gap=SITE.lampBottom-SITE.lampStopBottom;
const span=Math.sqrt(2*gap/9.81);

/** A theatrical break. The crown carries the loose end of the suspension.
 * All pieces have a launch position and velocity, including the tangential
 * velocity of the falling lamp. The editor may run time in either direction. */
export class Cascade{
 readonly root=new T.Group();
 private suspension:T.Mesh;
 private fallen:Suspension;
 private scattered:T.Object3D;
 private hub:T.Object3D;
 private glass:LooseGlass;
 private flash:T.Points<T.BufferGeometry,T.ShaderMaterial>;
 constructor(theatre:T.Group,quality:Quality){
  this.suspension=theatre.getObjectByName('lamp_chains') as T.Mesh;
  this.fallen=new Suspension(this.suspension,quality);
  this.scattered=theatre.getObjectByName('lamp_scattered_crystals')!;
  this.hub=theatre.getObjectByName('rosette_hub')!;
  this.root.name='cascade_timed_fragments';
  const rand=seeded(1857);
  this.glass=new LooseGlass(quality,rand);
  this.root.add(this.glass.mesh);
  // Tiny hot points are brightest at the fracture, then cool as they descend.
  const buf=new T.BufferGeometry(),num=quality==='high'?340:156;
  const points=new Float32Array(num*3);
  for(let i=0;i<num;i++){
   points[3*i]=rand()*2-1;points[3*i+1]=rand();points[3*i+2]=rand()*2-1
  }
  buf.setAttribute('position',new T.BufferAttribute(points,3));
  const flecks=this.flash=new T.Points(buf,new T.ShaderMaterial({
   uniforms:{time:{value:0},pixel:{value:1}},depthWrite:false,transparent:true,blending:T.AdditiveBlending,
   vertexShader:`
    uniform float time;uniform float pixel;
    varying float light;
    void main(){
     vec3 v=position;
     float t=max(0.,time-.36*v.y);
     vec3 p=vec3(0.,18.08,10.3)+vec3(4.9*v.x,1.2*v.y-1.1,4.4*v.z)*t;
     p.y-=4.905*t*t;
     light=smoothstep(0.,.05,t)*(1.-smoothstep(.4,1.9,t));
     vec4 pt=modelViewMatrix*vec4(p,1.);
     gl_Position=projectionMatrix*pt;
     gl_PointSize=clamp(pixel*(.03+.046*v.y)/max(1.,-pt.z),1.,24.);
    }`,
   fragmentShader:`
    varying float light;
    void main(){
     vec2 q=(gl_PointCoord-.5)*2.;float d=length(q);
     float glint=1.-smoothstep(.01,.99,d);
     gl_FragColor=vec4(4.7,1.69,.24,light*glint*glint);
    }`
  }));
  flecks.frustumCulled=false;flecks.name='cascade_sparks';flecks.renderOrder=8;this.root.add(flecks);
  this.root.traverse(n=>Object.assign(n.userData,{evidence:'invented',basis:'staged-lamp-break'}))
 }
 apply(view:View,story:boolean,height:number,impactSeconds:number|null=null){
  const {time,fall,era}=view,f=fall.lamp;
  const opening=story&&time<8;
  this.suspension.scale.y=LENGTH*(1-ease(.54,.89,fall.roof));
  if(fall.roof>=.89)this.suspension.visible=false;
  this.suspension.position.y=SITE.lampBottom+CROWN_HEIGHT-gap*f+this.suspension.scale.y;
  this.fallen.apply(view,impactSeconds);
  if(fall.roof>.22){
   // The rosette travels with the roof instead of hovering unsupported.
   const k=ease(.22,.71,fall.roof);
   this.hub.visible=k<.86;
   this.hub.position.x=-k*3.7;this.hub.position.y=SITE.rosette[1]-k*k*10.4;this.hub.rotation.z=-k*1.32;
  }
  // Loose glass belongs to the instant of contact, not to the air above the seats.
  if(opening||((impactSeconds??(time-125.7))<0&&era!=='ruin'))this.scattered.visible=false;
  const simulation=impactSeconds!==null;
  const active=simulation?impactSeconds>=-span-.05&&impactSeconds<2.5:era==='night'&&(opening&&time<4.74||time>=122&&time<129.5);
  this.root.visible=active;
  if(!active)return;
  const u=opening?fallTime(time):time;
  const tm=simulation?impactSeconds+span:opening?(Math.min(u,1.8)-.44)*span/1.36:(u-123.25)*span/2.45;
  this.flash.material.uniforms.time.value=tm+.08;
  this.flash.material.uniforms.pixel.value=height;
  this.flash.visible=tm>-.08&&tm<2.25;
  const fade=simulation?1-ease(1.54,2.5,impactSeconds):opening?1:1-ease(127.5,129.5,time);
  // The held preview travels only the distance actually drawn by Stage.
  // Keep the pre-release lead-in and the independent spark clock unchanged.
  const seconds=opening&&!simulation&&tm>=0?Math.sqrt(f)*span:tm;
  this.glass.apply(seconds,fade,opening);
 }
 dispose(){
  this.fallen.dispose();
  this.root.removeFromParent();
  this.glass.dispose();
  this.flash.geometry.dispose();this.flash.material.dispose()
 }
}
