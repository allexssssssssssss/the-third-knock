import {ShaderMaterial,Vector3} from 'three';
import {FPS,LAST_TICK,type Run} from '../contracts';
import {sampleStack,stackLevels} from '../stackflow';
import {clamp,ease} from './math';

/** RGB holds the staircase sample. Alpha holds signed flux divided by
 * the solver scale, so it can be interpolated before the tanh response.
 * Unlike a per-branch maximum, this scale is shared by both designs. */
export const stairField=()=>new Float32Array(stackLevels.length*4);
export function stairLevel(a:Float32Array,y:number,channel:0|1|2|3){
 const h=clamp((y-stackLevels[0])/(stackLevels[1]-stackLevels[0]),0,stackLevels.length-1);
 const i=Math.floor(h),j=Math.min(i+1,stackLevels.length-1);
 const value=a[4*i+channel]+(a[4*j+channel]-a[4*i+channel])*(h-i);
 return channel===3?Math.tanh(value):value
}

/** Extinction in relative game units. At zero segment length a nearby
 * banister still occludes everything behind it. Tint and noise are art
 * direction. The smoke, heat, deposited soot and signed drift are P11. */
export class StairAir{
 readonly field=stairField();
 private clock=new Vector3();
 get daylight(){return this.clock.y}
 readonly post:ShaderMaterial;
 constructor(shared:ShaderMaterial,compose:(fog:string)=>string){
  this.post=new ShaderMaterial({
   vertexShader:shared.vertexShader,fragmentShader:compose(flightFog),
   uniforms:{...shared.uniforms,stairField:{value:this.field},stairClock:{value:this.clock}},
   depthTest:false,depthWrite:false
  })
 }
 apply(run:Run|undefined,tick:number,cold=false){
  if(!run){this.field.fill(0);this.clock.set(0,0,0);return}
  sampleStack(run,tick,this.field);
  let active=0;
  for(let i=0;i<this.field.length;i+=4){
   // Vent only our sampled visual buffer. The trial's soot strip and the
   // original stack remain untouched for the observer and for rewinding.
   if(cold)this.field[i]=this.field[i+1]=this.field[i+3]=0;
   active=Math.max(active,this.field[i],this.field[i+2]);
   // stackAt interpolates the exchange, then bounds the visual velocity.
   // Undo the packing once per layer instead of once per fragment.
   this.field[i+3]=Math.atanh(clamp(this.field[i+3],-.99999994,.99999994))
  }
  this.clock.set(tick/FPS,ease(.91,1,tick/LAST_TICK),active)
 }
 dispose(){this.post.dispose()}
}

// The staircase is a separate local set. Both doorways face +Z. A pair
// of cross-faded noise fields keeps the stream moving with the local flux
// without t * velocity stretching a plume when the direction reverses.
const flightFog=`
 precision highp sampler3D;
 uniform sampler2D distanceA;
 uniform sampler3D eddy;
 uniform vec3 eyePoint,stairClock;
 uniform mat4 inverseEye;
 uniform int gasSteps;
 uniform vec4 stairField[8];
 vec4 profileAt(float y){
  float u=clamp((y-.75)/1.5,0.,7.);
  int k=int(floor(u));
  vec4 f=mix(stairField[k],stairField[min(k+1,7)],u-float(k));
  f.w=tanh(f.w);
  return f;
 }
 float densityMotif(vec3 p,vec3 through,float sec){
  float a=fract(sec*.25),b=fract(a+.5);
  float blend=1.-abs(2.*a-1.);
  vec3 flow=through*4.;
  vec3 u=p+flow*(.5-a),v=p+flow*(.5-b);
  float belt=mix(texture(eddy,v*.124).r,texture(eddy,u*.124).r,blend);
  float lace=mix(texture(eddy,vec3(v.yz,v.x)*.33).r,texture(eddy,vec3(u.yz,u.x)*.33).r,blend);
  return clamp(.02+1.37*belt+.59*lace,.21,1.86);
 }
 vec3 alongRay(vec3 light){
  if(stairClock.z<.00001)return light;
  float z=texture2D(distanceA,uvq).x;
  vec4 hit=inverseEye*vec4(uvq*2.-1.,z*2.-1.,1.);
  vec3 surface=hit.xyz/hit.w,ray=surface-eyePoint;
  float reach=length(ray),t=stairClock.x,dawn=stairClock.y;
  if(reach<.001)return light;
  vec4 wall=profileAt(surface.y);
  // Settled soot is evaluated on the actual wall after the air clears.
  if(z<.99999){
   float scar=texture(eddy,surface*.075).r;
   float pore=texture(eddy,surface*.475).r;
   float soot=wall.z*(1.1+1.65*scar+.65*pore);
   light*=exp(-soot*vec3(.84,1.01,1.16));
   light+=vec3(.035,.046,.064)*dawn*clamp(.52+surface.y*.042,0.,1.)*exp(-.92*soot);
  }
  int count=gasSteps+(gasSteps>>1);
  float ds=min(reach,16.)/float(count);
  vec3 stepV=ray/reach*ds;
  vec3 p=eyePoint+stepV*(.32+.36*speck(gl_FragCoord.xy));
  float trans=1.;
  vec3 glow=vec3(0.);
  for(int j=0;j<18;j++){
   if(j>=count||trans<.014)break;
   vec3 here=p;p+=stepV;
   if(abs(here.x)>3.11||abs(here.z)>5.9||here.y<0.||here.y>12.15)continue;
   vec4 f=profileAt(here.y);
   if(f.x<.0002)continue;
   float upper=length((here-vec3(1.65,9.38,5.26))*vec3(.93,1.18,.52));
   float lower=length((here-vec3(-1.65,2.64,5.26))*vec3(.93,1.18,.52));
   float entry=exp(-.74*min(upper,lower));
   vec3 drift=vec3(.05*sin(here.y*.7),1.26*f.w,-.06-.65*entry);
   float local=densityMotif(here,drift,t);
   float amount=1.-exp(-.47*ds*f.x*local*(1.+.65*entry));
   float warm=smoothstep(.028,.55,f.y);
   float skylight=exp(-.34*length(here-vec3(0.,6.5,-5.27)));
   vec3 smoke=mix(vec3(.061,.056,.055),vec3(.138,.074,.042),warm);
   smoke+=vec3(.088,.127,.179)*skylight*(.55+.75*dawn);
   smoke+=vec3(.38,.093,.018)*entry*warm*(.95+.05*sin(t*16.));
   glow+=trans*amount*smoke;
   trans*=1.-amount;
  }
  return light*trans+glow;
 }
`;
