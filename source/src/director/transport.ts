import {galleryDust} from '../surfaces/airLight';
import * as T from 'three';
import {skyRay} from './aperture';
import {SITE,type Run,type View,type Frame} from '../contracts';
import {openStageFire} from '../sim';
import {grid,spatialSmoke,VOXELS} from '../sim/field';
import {instrument} from '../engineering/instrument';
import {ease,lerp,ramp,seeded} from './math';
import {nightReading} from './nightClock';
import {fallTime} from './score';
import {boxSight,boxWidths} from './raySpacing';

/** The clock on the historical route is editorial. Use a separate, open
 * proscenium and interpolate between the staged cues. This is not a clock
 * reconstruction of the night of the fire. No screen appears in this run. */
let open:Run|undefined;
export function chronicleSource(){return open??=openStageFire()}
export type Flow={run:Run;frame:Frame;scale:number;phase:number};
export function openFlow(v:View):Flow|undefined{
 if(v.era!=='night'||v.device)return;
 const t=v.time;
 if(t>=4.73&&t<108)return;
 const driver=chronicleSource();
 const opening=t<8,phase=opening?fallTime(t):t;
 const tick=opening?lerp(1303,1495,ramp(0,2.1,phase)):nightReading(t).tick;
 const scale=opening?(1-ease(4.09,4.73,t)):1-ease(133,141,t);
 return {run:driver,frame:driver.at(tick),phase,scale}
}
export function flowAt(v:View,run?:Run,frame?:Frame,plate=false):Flow|undefined{
 if(plate)return;
 if(run&&frame)return {run,frame,phase:v.time,scale:1};
 return openFlow(v)
}

function densityTexture(){
 const tex=new T.Data3DTexture(new Uint8Array(VOXELS),grid.x,grid.y,grid.z);
 tex.format=T.RedFormat;tex.unpackAlignment=1;
 tex.minFilter=tex.magFilter=T.LinearFilter;
 tex.needsUpdate=true;return tex
}
class Bank{
 map=densityTexture();
 data=new T.Vector4();
 hot=new T.Vector4();
 box=0;
 private last?:Uint8Array;
 set(flow:Flow|undefined){
  if(!flow||flow.scale<=0){this.box=0;this.data.set(0,0,0,0);this.hot.set(0,0,0,0);return}
  const f=flow.frame;
  const pixels=spatialSmoke(flow.run).frame(f.tick);
  if(!this.last||this.last.buffer!==pixels.buffer||this.last.byteOffset!==pixels.byteOffset){
   (this.map.image.data as Uint8Array).set(pixels);
   this.map.needsUpdate=true;this.last=pixels
  }
  const m=instrument(flow.run,f.tick);
  this.box=m.box;
  this.data.set(flow.scale*(flow.run===open&&flow.phase<8?.56:1),flow.phase,m.fire,f.gapM);
  this.hot.set(f.zones.stage.heat,f.zones.hall.heat,f.zones.roof.heat,m.breach)
 }
}
/** A single depth-limited integration over the scene. Each pixel samples
 * only the field and depth belonging to its own comparison side. */
export class Transport{
 private one=new Bank();
 private two=new Bank();
 private viewToWorld=new T.Matrix4();
 private observer=new T.Vector3();
 private noise:T.Data3DTexture;
 uniforms:Record<string,T.IUniform>;
 constructor(){
  const r=seeded(1860),N=32,values=new Uint8Array(N*N*N);
  for(let i=0;i<values.length;i++)values[i]=Math.floor(256*r());
  const tex=this.noise=new T.Data3DTexture(values,N,N,N);
  tex.format=T.RedFormat;tex.unpackAlignment=1;tex.wrapS=tex.wrapT=tex.wrapR=T.RepeatWrapping;
  tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
  const pair=(bank:Bank,n:string)=>({
   ['gas'+n]:{value:bank.map},['smoke'+n]:{value:bank.data},['temperature'+n]:{value:bank.hot},['distance'+n]:{value:null}
  });
  this.uniforms={workLight:{value:0},workProjection:{value:new T.Matrix4()},workShadow:{value:null as T.Texture|null},boxSight:{value:new T.Vector4(0,0,0,0)},probeSignal:{value:new T.Vector2()},openingMap:{value:null},skyBreach:{value:new T.Vector2()},...pair(this.one,'A'),...pair(this.two,'B'),inverseEye:{value:this.viewToWorld},
   eyePoint:{value:this.observer},eddy:{value:tex},gasSteps:{value:10},roomBounds:{value:new T.Vector4()},roomOpenings:{value:new T.Vector2()},fallAgeA:{value:-1},fallAgeB:{value:-1},
   foyerPhase:{value:new T.Vector2()},spillA:{value:new T.Vector4()},spillB:{value:new T.Vector4()}}
 }
 set(camera:T.PerspectiveCamera,a:Flow|undefined,b:Flow|undefined,main:T.WebGLRenderTarget,other:T.WebGLRenderTarget,high:boolean){
  this.uniforms.roomBounds.value.x=0;this.uniforms.foyerPhase.value.set(0,0);
  this.uniforms.skyBreach.value.set(0,0);this.uniforms.workLight.value=0;this.uniforms.workShadow.value=null;
  this.one.set(a);this.two.set(b);
  this.uniforms.probeSignal.value.set(this.one.box,this.two.box);
  this.uniforms.distanceA.value=main.depthTexture;
  this.uniforms.distanceB.value=other.depthTexture;
  this.uniforms.gasSteps.value=high?12:6;
  this.viewToWorld.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
  this.observer.copy(camera.position);
  boxSight(this.uniforms.boxSight.value,this.observer)
 }
 dispose(){this.one.map.dispose();this.two.map.dispose();this.noise.dispose()}
}
export function depthMap(){
 const d=new T.DepthTexture(4,4,T.UnsignedIntType);
 d.format=T.DepthFormat;
 d.magFilter=d.minFilter=T.NearestFilter;
 return d
}

export const fogShader=`
 precision highp sampler3D;
 uniform sampler3D gasA, gasB, eddy;
 ${skyRay}
 uniform sampler2D distanceA, distanceB;
 uniform mat4 inverseEye;
 uniform vec3 eyePoint;
 uniform vec2 probeSignal;
 uniform vec4 boxSight;
 const vec3 boxWidths=vec3(${boxWidths.join(',')});
 const vec3 probeOrigin=vec3(${SITE.boxProbe.map(v=>v.toFixed(3)).join(',')});
 uniform vec4 smokeA,smokeB,temperatureA,temperatureB;
 uniform int gasSteps;
 uniform vec4 spillA,spillB,roomBounds;
 uniform vec2 roomOpenings;
 uniform float fallAgeA,fallAgeB;
 ${galleryDust}
 // In adjacent rooms the measured quantity is a passive signal. Distribute
 // it as a layer and hot spill plumes rising from the actual door lintels.
 // The final ray stops at the first opaque surface in this branch.
 vec3 inGallery(vec3 incoming,vec3 ray,vec4 signal,float fallAge){
  float saturation=clamp(signal.x*1.65,0.,1.);
  bool plaster=fallAge>-.035&&fallAge<2.56;
  if(saturation<.002&&!plaster)return incoming;
  float power=signal.y,t=signal.z,broken=signal.w;
  float size=roomBounds.x,side=roomBounds.y,H=roomBounds.z,port=roomBounds.w;
  // Inside the foyer the sampled medium ends at the windows. The depth
  // texture can now contain the distant city: keep all six/twelve steps
  // in the room instead of using the first one up beyond the glass.
  float reach=length(ray),spanM=min(reach,36.);
  float outer=abs(side)+.35;
  if(size>12.&&eyePoint.z<outer&&ray.z>outer-eyePoint.z)
   spanM=min(spanM,reach*((outer-eyePoint.z)/ray.z));
  float travel=spanM/float(gasSteps);
  vec3 dx=ray*(travel/max(.001,reach));
  vec3 p=eyePoint+dx*(.34+.33*speck(gl_FragCoord.xy));
  vec3 scatter=vec3(0.);
  float tr=1.;
  for(int j=0;j<12;j++){
   if(j==gasSteps)break;
   vec3 v=p;p+=dx;
   if(abs(v.x)>size||abs(v.z)>abs(side)+.35||v.y<0.||v.y>H+.14)continue;
   float w=clamp(round(v.x/roomOpenings.x),-roomOpenings.y,roomOpenings.y)*roomOpenings.x;
   float z=abs(v.z-side);
   float lift=clamp((v.y-port+.6)/max(.5,H-port+.6),0.,1.);
   vec3 drift=vec3(.19*sin(t*.31+v.y),-.8*t,sign(side)*t*.42);
   vec3 a=(v*1.2+drift)/32.;
   float ed=texture(eddy,a).r;
   float billow=texture(eddy,a*2.69+vec3(-.033*t,.02*ed,.01*t)).r;
   float curl=ed-.5+(billow-.5)*.53;
   float floorY=mix(.92,.20,saturation)*H;
   float layer=smoothstep(floorY-.52,floorY+.81,v.y+curl*.89);
   float xdist=v.x-w+.28*curl+.26*sin(1.63*v.y+.9*t);
   float plume=exp(-xdist*xdist/(1.2+1.07*lift)-z*z/(.6+4.7*lift));
   plume*=smoothstep(port-1.67,port-.08,v.y+.47*curl);
   float density=(.053+1.21*layer+plume*1.69)*max(.11,1.+1.23*curl);
   float tau=travel*.216*saturation*density*(1.-broken*.26);
   float amount=1.-exp(-tau);
   vec3 smoke=mix(vec3(.058,.065,.084),vec3(.033,.022,.025),saturation*(.68+.25*ed));
   smoke+=power*vec3(.65,.13,.017)*(.076+1.18*plume+.08*layer)*(.69+.51*billow);
   // Rising plaster at the four slab impacts. Keep the depth limit and
   // the extinction of both media, including an otherwise smoke-free ray.
   if(plaster){
    float age=fallAge-.18*clamp((v.x+6.5)/2.6,0.,3.);
    float span=smoothstep(-.04,.15,age)*(1.-smoothstep(.35,2.02,age));
    float a=max(age,0.),r=1.02+1.6*a;
    float x=max(0.,abs(v.x+2.6)-4.73);
    float y=max(0.,v.y-.84*a-.22+curl*.88);
    float dust=span*exp(-x*x/(r*r)-y*y/(.29+.49*a))*(.65+.65*billow);
    float occlusion=1.-exp(-travel*.57*dust);
    scatter+=tr*occlusion*(vec3(.196,.153,.118)+vec3(.32,.09,.02)*power);
    tr*=1.-occlusion;
   }
   scatter+=tr*amount*smoke;
   tr*=1.-amount;
   if(tr<.025)break;
  }
  return incoming*tr+scatter;
 }
 uniform float workLight;
 uniform mat4 workProjection;
 uniform sampler2D workShadow;
 // One sun. March the actual light-space visibility, so the hoist and
 // the boards break its shaft and the same pockets of shade hit the deck.
 vec3 dustySun(vec3 source,vec3 ray){
  float len=min(length(ray),32.);
  ray=normalize(ray);
  vec3 eye=(workProjection*vec4(eyePoint,1.)).xyz;
  vec3 stepLight=(workProjection*vec4(ray,0.)).xyz;
  float scatter=0.,dense=0.;
  float offset=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.0671105,.00583715))));
  int n=gasSteps>7?26:12;
  float ds=len/float(n);
  vec3 sunDir=normalize(vec3(13.14,22.39,-14.02));
  for(int i=0;i<26;i++){
   if(i>=n)break;
   float d=(float(i)+offset)*ds;
   vec3 p=eyePoint+ray*d;
   vec3 at=eye+stepLight*d;
   vec2 uv=at.xy;
   if(uv.x<.001||uv.y<.001||uv.x>.999||uv.y>.999||p.z<-.17||p.y< -1.02)continue;
   vec4 raw=texture2D(workShadow,uv);
   float depth=dot(raw,vec4(.99609375,.0038909912,.000015199,.0000000596));
   float lit=smoothstep(-.001,.001,depth-at.z);
   vec2 win=p.xy+sunDir.xy*(p.z+.19)/(-sunDir.z);
   vec2 aperture=1.-smoothstep(vec2(2.2,1.72),vec2(3.67,3.03),abs(win-vec2(4.12,12.51)));
   float shape=aperture.x*aperture.y;
   scatter+=lit*(.055+.945*shape);
   dense+=shape;
  }
  float phase=.36+.64*pow(max(0.,dot(sunDir,ray)),2.);
  float cloud=texture(eddy,eyePoint*.061+ray*len*.038).r;
  return source*mix(.36,1.,smoothstep(.85,3.3,len))*exp(-len*.013)+vec3(.98,.861,.696)*phase*(scatter+.101*dense)*ds*(.067+.062*cloud)
    +vec3(.018,.019,.021)*(1.-exp(-len*.079));
 }
 vec3 alongRay(vec3 incoming){
  bool alt=splitX>=0. && uvq.x>=splitX;
  vec4 gas=alt?smokeB:smokeA;
  float probe=alt?probeSignal.y:probeSignal.x;
  float skylight=alt?skyBreach.y:skyBreach.x;
  if(gas.x<.001&&roomBounds.x<.01&&skylight<.001&&workLight<.5)return incoming;
  vec4 temp=alt?temperatureB:temperatureA;
  float z=alt?texture2D(distanceB,uvq).r:texture2D(distanceA,uvq).r;
  vec4 last=inverseEye*vec4(2.*uvq-1.,z*2.-1.,1.);
  vec3 ray=last.xyz/last.w-eyePoint;
  if(workLight>.5)return dustySun(incoming,ray);
  if(roomBounds.x>0.){
   vec3 c=inGallery(incoming,ray,alt?spillB:spillA,alt?fallAgeB:fallAgeA);
   return throughGallery(c,ray,alt?foyerPhase.y:foyerPhase.x);
  }
  float d=length(ray);
  vec3 direction=ray/max(.0001,d);
  if(skylight>.001){
   vec3 p=eyePoint+ray;
   if(z>.999996&&direction.y>.09){
    vec3 at=vec3(direction.xz*vec2(.25,.19)/(.24+direction.y),.144);
    float clouds=texture(eddy,at).r*.61+texture(eddy,at*2.55).r*.39;
    incoming=mix(incoming,vec3(.79,1.,1.24)*(.39+clouds),skylight);
   }else if(p.y<16.4&&p.z>.5){
    float light=transom(p)*skylight;
    incoming=incoming*(1.-.24*skylight+1.62*light)+vec3(.029,.031,.034)*light;
   }
  }
  float stepLength=min(d,40.)/float(gasSteps);
  vec3 stepV=stepLength*direction;
  float shift=.5+.53*(speck(gl_FragCoord.xy)-.5);
  vec3 x=eyePoint+stepV*shift;
  // A deep view from the box puts the first wide interval right across
  // the illuminated smoke at the rail. Reserve short intervals only when
  // this layer is important, leaving the full budget for a hot stage.
  float focus=0.;
  float innerCount=gasSteps==6?2.:3.;
  float innerStep=stepLength,outerStep=stepLength;
  if(boxSight.w>0. && stepLength>1.){
   float demand=smoothstep(.15,.85,probe*gas.x)*(1.-smoothstep(.15,.7,gas.z));
   float along=clamp(dot(boxSight.xyz,direction),.5,3.);
   vec3 miss=(boxSight.xyz-direction*along)/boxWidths;
   focus=boxSight.w*demand*(1.-smoothstep(.65,1.8,dot(miss,miss)))*smoothstep(1.,1.4,stepLength);
   float target=gasSteps==6?1.:.85;
   innerStep=mix(stepLength,target,focus);
   outerStep=(min(d,40.)-innerStep*innerCount)/(float(gasSteps)-innerCount);
  }
  float trans=1.;
  vec3 scattered=vec3(0.);
  vec3 shiftTime=vec3(-.09*gas.y,-.72*gas.y,.31*gas.y);
  for(int i=0;i<12;i++){
   if(i>=gasSteps)break;
   vec3 p=x;x+=stepV;
   if(focus>0.){
    float k=float(i);
    bool inner=k<innerCount;
    stepLength=inner?innerStep:outerStep;
    float start=inner?k*innerStep:innerCount*innerStep+(k-innerCount)*outerStep;
    float phase=inner?mix(shift,.5,.81*focus):shift;
    p=eyePoint+direction*(start+stepLength*phase);
   }
   if(p.y<-.85||p.y>19.5||abs(p.x)>8.6||p.z>22.||p.z< -24.)continue;
   // The scene and the auditorium are separate boxes. Never interpolate
   // through the solid part of a lowered screen. Preserve the tracer jet
   // on the downstream side of its edge.
   float front=step(0.,p.z);
   vec3 q=vec3((p.x+8.4)/16.8,p.y/18.5,(p.z+24.)/46.);
   float billow=texture(eddy,(p*.68+shiftTime)/32.).r;
   float small=texture(eddy,(p*1.94+shiftTime*2.24+billow*1.77)/32.).r;
   float swirl=(billow-.5)+.56*(small-.5);
   q+=swirl*vec3(.109,.089,.036);
   q.z=front>.5?max(q.z,12.5/23.):min(q.z,11.5/23.);
   float packedMass=alt?texture(gasB,q).r:texture(gasA,q).r;
   float concentration=.75*packedMass/max(.055,1.-packedMass);
   // Blend a *sample* at the observer back into the coarse layer. At
   // SITE.boxProbe this equals the same continuous delayed reading as
   // the instrument, even during a reversal. Wisps modulate optics only.
   vec3 fromBox=(p-probeOrigin)/boxWidths;
   float eddyWeight=smoothstep(0.,1.,dot(fromBox,fromBox));
   fromBox+=eddyWeight*vec3(swirl,.52*(small-.51),-.46*swirl);
   float boxLight=front*exp(-dot(fromBox,fromBox));
   concentration=mix(concentration,probe,boxLight);
   // At high loading preserve gradients instead of clipping a whole row
   // to one density. A denser plume blocks more of its own source light.
   float thick=concentration/(1.+.133*concentration);
   float wisps=max(.09,.97+1.31*swirl);
   float tau=stepLength*mix(.050,.068,front)*thick*wisps*gas.x;
   // A short sightline across the rail. Light strikes the cloud grazing
   // the woodwork under the same sconce in both versions.
   tau*=1.+boxLight*3.47;
   if(skylight>.001&&p.z>.5&&p.y<16.4){
    // Scattering from ash in the existing light shaft. Do not create
    // smoke mass or heat in a contained branch.
    float rayLight=transom(p)*skylight*(.53+.58*billow)*(.71+.58*small);
    float attenuation=exp(-max(0.,16.4-p.y)*.057);
    vec2 aperturePos=p.xz+vec2(-.445,.22)*(16.4-p.y);
    vec2 fromEast=(aperturePos-vec2(-5.31,12.14))/vec2(1.19,1.81);
    vec2 fromBack=(aperturePos-vec2(-1.13,16.61))/vec2(1.37,1.53);
    float bands=exp(-dot(fromEast,fromEast))+.73*exp(-dot(fromBack,fromBack));
    scattered+=trans*vec3(.0063,.0081,.0107)*attenuation*rayLight*stepLength*(.62+13.85*bands*skylight);
   }
   if(tau<.0001)continue;
   float a=1.-exp(-tau);
   float layer=smoothstep(12.1,14.1,p.y);
   float heat=mix(temp.x,mix(temp.y,temp.z,layer),front);
   vec3 toSource=p-vec3(-2.4,3.85,-3.8);
   float access=mix(1.,clamp(.012+.9*gas.w/13.8+temp.w,0.,1.),front);
   float light=gas.z*access*13./(14.+dot(toSource,toSource));
   light*=1./(1.+.45*thick*(.78+.46*billow));
   float local=heat*heat*heat/(1.+.21*thick);
   vec3 base=mix(vec3(.036,.044,.056),vec3(.052,.041,.039),heat);
   vec3 fire=vec3(1.,.285,.064)*(.31*light+local*(.048+.13*billow));
   vec3 lampDelta=p-vec3(6.61,5.37,5.18);
   float falloff=2.28/(1.83+dot(lampDelta,lampDelta));
   // The wall light dims when the fire is out, including in a branch
   // whose roof survived and therefore has no opening onto the sky.
   float glow=mix(.36,1.,smoothstep(.008,.23,gas.z+.47*temp.y));
   vec3 litDust=mix(vec3(.72,.509,.34)*glow,vec3(.367,.411,.462),max(skylight,1.-glow));
   vec3 sideLight=litDust*boxLight*falloff*(.11+.69*small+.42*billow+.29*swirl);
   scattered+=trans*a*(base*(.71+.38*small)+fire+sideLight);
   trans*=1.-a;
   if(trans<.024)break;
  }
  return trans*incoming+scattered;
 }
`;
