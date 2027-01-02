import * as T from 'three';
import type {StreetPort} from '../street';
import type {Quality} from '../contracts';
import {openingAt} from './roofMotion';
import type {StreetReading} from './streetTime';
import {eaveX,hallEaveY,stageEaveY,eaveRadius,openingRate,eaveEnd,eaveRateAt} from './eavePlume';

/** The room depth texture is allocated and bound by Transport. Use the same
 * inverse lens for the entire viewport. Only the density and depth vary by side. */
export const streetFog=`
 precision highp sampler3D;
 uniform sampler3D eddy;
 uniform sampler2D distanceA,distanceB;
 uniform vec4 outsideA,outsideB,outlets[20];
 uniform vec2 plumeRate[20];
 uniform int plumeCountA,plumeCountB;
 uniform vec2 clockA,clockB;
 uniform mat4 inverseEye;
 uniform vec3 eyePoint;
 uniform int gasSteps;
 vec3 alongRay(vec3 incoming){
  bool alt=splitX>=0.&&uvq.x>=splitX;
  vec4 smoke=alt?outsideB:outsideA;
  if(dot(smoke,vec4(1.))<.009)return incoming;
  int first=alt?10:0;
  int stop=first+(alt?plumeCountB:plumeCountA);
  vec2 clock=alt?clockB:clockA;
  float z=alt?texture2D(distanceB,uvq).r:texture2D(distanceA,uvq).r;
  vec4 hit=inverseEye*vec4(uvq*2.-1.,z*2.-1.,1.);
  vec3 ray=hit.xyz/hit.w-eyePoint;
  float len=length(ray); vec3 dir=ray/max(.001,len);
  vec3 inv=1./(dir+vec3(.000001));
  vec3 e0=(vec3(-45.,12.1,-78.)-eyePoint)*inv;
  vec3 e1=(vec3(32.,72.,14.)-eyePoint)*inv;
  vec3 edge=min(e0,e1),end=max(e0,e1);
  float lo=max(0.,max(edge.x,max(edge.y,edge.z)));
  float hi=min(len,min(end.x,min(end.y,end.z)));
  if(hi<=lo)return incoming;
  float t=clock.x;
  int samples=gasSteps>8?26:11;
  float ds=(hi-lo)/float(samples);
  vec3 p=eyePoint+dir*(lo+ds*(.25+.51*speck(gl_FragCoord.xy)));
  vec3 scatter=vec3(0.);float tr=1.;
  vec3 ash=mix(vec3(.019,.020,.026),vec3(.27,.255,.24),clock.y);
  for(int i=0;i<26;i++){
   if(i>=samples)break;
   vec3 v=p;p+=dir*ds;
   vec3 wind=vec3(1.45,-3.5,-.42)*t;
   vec3 tc=(v+wind)*.0057;
   float a=texture(eddy,tc).r;
   float b=texture(eddy,tc*2.3+vec3(.33-a*.32,t*.017,.43)).r;
   float c=texture(eddy,tc*5.78+b*.14).r;
   float curl=(a-.5)+.5*(b-.5)+.18*(c-.5);
   float density=0.,lit=0.;
   for(int j=first;j<stop;j++){
    vec4 port=outlets[j];
    float h=v.y-port.y;
    if(h<-.8)continue;
    vec2 rates=plumeRate[j];
    float strength=rates.x,heat=rates.y;
    float radius=port.w*(.88+1.04*strength)+h*(.288+.113*strength);
    vec2 offset=v.xz-port.xz+vec2(.427,-.115)*h+radius*vec2(1.32*curl,.99*(b-.5));
    // At 20 squared radii even a full source contributes < 1.1e-14.
    float rr=radius*radius,dd=dot(offset,offset);
    if(dd>20.*rr)continue;
    float radius2=dd/rr;
    float fade=smoothstep(-.78,1.22,h)*(1.-smoothstep(12.+10.*strength,30.+23.*strength,h));
    float signal=strength*fade*exp(-1.61*radius2)/max(.95,.9+.029*h);
    density+=signal;
    lit+=heat*signal*exp(-max(0.,h)*.188);
   }
   if(density<.0001)continue;
   float knot=texture(eddy,tc*11.37+curl*.12).r;
   float mass=density*max(.055,1.07+1.77*curl+.86*(c-.5)+.61*(knot-.5));
   float opacity=1.-exp(-ds*.44*mass);
   // Smoke is lit from below. Its low dense part receives the fire,
   // the fringes catch blue light from the open sky.
   float edgeLight=smoothstep(.16,.76,knot*.34+b*.44+a*.22);
   vec3 pigment=ash*(.5+edgeLight*.94+.31*c)/(.71+mass*2.08);
   float firelight=lit/(density+.124);
   pigment+=mix(vec3(1.11,.246,.048),vec3(1.44,.615,.098),firelight)*firelight*(.37+.64*c+.28*knot);
   scatter+=tr*opacity*pigment;
   tr*=1.-opacity;
   if(tr<.024)break;
  }
  return incoming*tr+scatter;
 }
`;

const skyVertex=`
 varying vec3 lookDir;
 void main(){
  lookDir=position;
  vec4 screen=projectionMatrix*modelViewMatrix*vec4(position,1.);
  gl_Position=screen.xyww;
 }`;
const skyFragment=`
 varying vec3 lookDir;
 precision highp sampler3D;
 uniform sampler3D eddy;
 uniform vec4 weather;
 void main(){
  vec3 d=normalize(lookDir);
  float day=weather.x,evening=weather.y,dawn=weather.z,t=weather.w;
  float k=pow(max(0.,d.y),.52);
  vec3 middle=mix(vec3(.018,.027,.052),vec3(.47,.79,1.28),day);
  vec3 horizon=mix(vec3(.063,.058,.091),vec3(1.37,1.33,1.14),day);
  horizon=mix(horizon,vec3(1.81,.68,.23),evening*.77);
  horizon=mix(horizon,vec3(1.15,1.03,.87),dawn);
  middle=mix(middle,vec3(.147,.154,.24),evening);
  middle=mix(middle,vec3(.435,.518,.645),dawn);
  vec3 u=vec3((d.xz/max(.16,d.y+.084))*.147+.0009*t,.45);
  float a=texture(eddy,u).r;
  float b=texture(eddy,u*2.1+a*.15).r;
  float wisps=texture(eddy,u*5.8-b*.19).r;
  float n=.50*a+.29*b+.13*wisps+.08*texture(eddy,u*15.7+wisps*.16).r;
  float clouds=smoothstep(.29,.76,n);
  float sun=pow(max(0.,dot(d,normalize(vec3(.65,.29,-.729)))),16.);
  vec3 rgb=mix(horizon,middle,k);
  rgb=mix(rgb,horizon*(.43+n*.22+wisps*.42),clouds*.64);
  float underside=smoothstep(.42,.71,n)*smoothstep(-.01,.156,d.y);
  rgb*=1.-underside*vec3(.47,.40,.31);
  rgb+=vec3(.21,.096,.117)*evening*(.5+b)*smoothstep(.37,.68,n)*(1.-smoothstep(.27,.54,d.y));
  rgb+=sun*(vec3(.89,.61,.31)*(day+evening)*.66+vec3(.035,.053,.069));
  gl_FragColor=vec4(rgb,1.);
 }`;

export class WeatherFront{
 readonly uniforms:Record<string,T.IUniform>;
 readonly sky:T.Mesh<T.SphereGeometry,T.ShaderMaterial>;
 constructor(q:Quality,ports:readonly StreetPort[],eddy:T.IUniform){
  const face=()=>({value:new T.Vector4()}),clock=()=>({value:new T.Vector2()});
  this.uniforms={outsideA:face(),outsideB:face(),flareA:face(),flareB:face(),gapsA:face(),gapsB:face(),clockA:clock(),clockB:clock(),
   vents:{value:ports.map(p=>new T.Vector4(...p.pos,p.radius))},
   outlets:{value:new Float32Array(80)},
   plumeRate:{value:new Float32Array(40)},
   plumeCountA:{value:0},plumeCountB:{value:0}};
  this.sky=new T.Mesh(new T.SphereGeometry(150,q==='high'?28:20,16),new T.ShaderMaterial({
   uniforms:{eddy,weather:face()},side:T.BackSide,vertexShader:skyVertex,fragmentShader:skyFragment,
   depthWrite:false,depthFunc:T.LessEqualDepth}));
  this.sky.name='distant_sky';this.sky.frustumCulled=false;
  this.sky.userData={evidence:'invented',basis:'Illustrative light, clouds and dawn'}
 }
 apply(camera:T.Camera,s:StreetReading,key:'A'|'B'){
  const {smoke:m,heat:h,foyer}=s;
  this.sky.position.copy(camera.position);
  this.sky.material.uniforms.weather.value.set(s.day,s.twilight,s.age*s.day,s.time);
  this.uniforms['outside'+key].value.set(m.stage,m.hall,m.roof,s.sideSmoke);
  this.uniforms['flare'+key].value.set(Math.max(h.stage,.11*s.embers.stage),Math.max(h.hall,.091*s.embers.hall),Math.max(h.roof,.07*s.embers.hall),foyer.heat);
  // Build once per side, not at every ray sample. Up to six ordinary
  // plumes and four residual eave flows can coexist. Only live entries
  // reach the inner shader loop. Each xyz origin stays fixed. The fourth
  // component is its port radius. Index the active half once per ray.
  const gaps=this.uniforms['gaps'+key].value as T.Vector4;
  const vents=this.uniforms.vents.value as T.Vector4[];
  const smoke=this.uniforms['outside'+key].value as T.Vector4;
  const fire=this.uniforms['flare'+key].value as T.Vector4;
  const outlets=this.uniforms.outlets.value as Float32Array;
  const rate=this.uniforms.plumeRate.value as Float32Array;
  const f=Math.fround;
  const first=key==='A'?0:10;
  let n=first;
  for(let i=0;i<6;i++){
   const port=vents[i],side=Math.sign(port.x);
   const cover=i<4?'hall':'stage';
   const gap=i<2?1:openingAt(s.release[cover],cover,port.z,side);
   if(i>=2)gaps.setComponent(i-2,gap);
   const channel=i<2?3:i===2?1:i===3?2:0;
   const amount=f(smoke.getComponent(channel));
   if(amount<=0)continue;
   // Match the existing single-precision shader arithmetic outside the
   // transfer. During the overlap retain weak tails down to zero.
   const g=f(gap);
   if(g>0){
    const strength=f(amount*(i<2?f(.57):f(f(openingRate)*g)));
    if(strength>=.001||g<eaveEnd){
     const at=n*4;
     outlets[at]=port.x;outlets[at+1]=port.y;outlets[at+2]=port.z;
     outlets[at+3]=port.w;
     rate[n*2]=strength;
     rate[n*2+1]=f(fire.getComponent(channel))*g;
     n++;
    }
   }
   if(g<eaveEnd){
    const strength=f(amount*f(eaveRateAt(g)));
    if(strength<.001&&g===0)continue;
    const at=n*4;
    outlets[at]=side*eaveX;outlets[at+1]=i<4?hallEaveY:stageEaveY;
    outlets[at+2]=port.z;
    outlets[at+3]=eaveRadius;
    rate[n*2]=strength;rate[n*2+1]=0;
    n++;
   }
  }
  outlets.fill(0,n*4,(first+10)*4);rate.fill(0,n*2,(first+10)*2);
  this.uniforms['plumeCount'+key].value=n-first;
  this.uniforms['clock'+key].value.set(s.time,s.day)
 }
 dispose(){this.sky.geometry.dispose();this.sky.material.dispose()}
}
