import {type Vector4} from 'three';
import type {Take} from '../director/stage';
import type {Shot} from '../director/camera';
import {SITE} from '../contracts';
import {pulse} from '../director/math';

// Distance and far field circle of confusion, contrast, warm/cold bias.
// The field closes before the player takes control. No temporal history or
// sampling between the two versions of the experiment.
export function setLens(out:Vector4,shot:Shot,a:Take,high:boolean,compare:boolean,room:string){
 const {time:t,era}=a.view,c=shot.pos;
 const ruin=era==='ruin'||!!a.plate;
 const woodworking=room==='workshop',cut=room==='mark';
 const foyer=room==='foyer';
 const opening=!!a.vision&&a.vision!=='alarm';
 const history=a.story&&!room;
 const rail=history?Math.max(pulse(20.9,21.42,24.2,26.1,t),pulse(49.94,50.37,55,55.07,t),
  pulse(63.8,67.17,70.28,72.35,t),pulse(148.62,150.22,157.7,161.4,t)):0;
 const onWood=Math.max(rail,a.present||a.encore?.close?1:0);
 let distance=0,r=0;
 if(high&&!compare){
  if(cut||woodworking){
   distance=Math.hypot(shot.look[0]-c[0],shot.look[1]-c[1],shot.look[2]-c[2]);
   r=cut?8.7:distance>1.69?4.3:5.76
  }else if(onWood>.001){
   distance=Math.hypot(SITE.notch[0]-c[0],SITE.notch[1]-c[1],SITE.notch[2]-c[2]);
   r=(t>=53.2&&t<55?8.3:a.encore?4.55:5.27)*onWood
  }
 }
 const picture=a.story||a.vision||a.encore||a.present;
 const cold=ruin||a.vision==='ashes';
 const heat=era==='night'&&!a.plate&&!opening;
 const contrast=cold?(onWood?.89:.58):heat?.54:foyer?.56:picture?.37:.124;
 const warm=cold?-.77:opening?.29:woodworking||cut?-.106:heat?.14:0;
 out.set(distance,r,compare?.144:contrast,compare?0:warm);
}

export const depthOfField=`
 float depthAt(vec2 coord) {
   float sampleDepth=textureLod(distanceA,coord,0.).r;
   vec4 p4=inverseEye*vec4(2.*coord-1.,sampleDepth*2.-1.,1.);
   return length(p4.xyz/p4.w-eyePoint);
 }
 vec3 photographicFocus(vec3 original){
  if(artLens.y<=.01||splitX>=0.||timeWipe>0.)return original;
  float plane=artLens.x,depth=depthAt(uvq);
  // Keep camera-side geometry (hands, tool and thread) in focus. Only
  // the rear circle grows. Reject occluders rather than smearing them.
  float defocus=1.-smoothstep(.17,.79,plane/max(depth,.001));
  float radius=defocus*artLens.y*clamp(.00119/stepPx.y,.48,1.9);
  if(radius<.61)return original;
  vec3 integrated=original*.58;
  float weights=.58;
  vec2 spin=vec2(.41,.913);
  for(int i=0;i<16;i++){
    float extent=radius*sqrt((float(i)+.71)/16.);
    vec2 q=clamp(uvq+stepPx*spin*extent,stepPx,1.-stepPx);
    float behind=smoothstep(.0,.27,depthAt(q)/max(.053,plane)-1.);
    vec3 light=textureLod(sourceMap,q,0.).rgb;
    float gain=behind*(1.+.36*smoothstep(.68,2.,dot(light,vec3(.28,.58,.14))));
    weights+=gain;integrated+=min(light,vec3(9.))*gain;
    spin=mat2(-.73737,.67549,-.67549,-.73737)*spin;
  }
  return mix(original,integrated/weights,smoothstep(.6,1.65,radius));
 }
`;

// A film response with a smooth shoulder in the hottest parts of the gas
// lamps, and a toe that can still separate ironwork from carbonised wood.
export const stock=`
 vec3 plateResponse(vec3 radiance){
  vec3 c=max(vec3(0.),radiance);
  float luma=dot(c,vec3(.242,.656,.102));
  float cold=max(0.,-artLens.w),warm=max(.0,artLens.w);
  float shade=1.-smoothstep(.045,.36,luma);
  c=mix(vec3(luma),c,1.-.29*cold-.054*artLens.z);
  c*=1.+cold*vec3(-.056,-.002,.062)+warm*vec3(.04,.018,-.024);
  c*=max(.42,1.+artLens.z*(.27-.79*shade));
  float peak=max(max(c.r,c.g),c.b);
  c=mix(c,vec3(dot(c,vec3(.26,.61,.13))),.071*smoothstep(.95,6.5,peak));
  vec3 pos=max(vec3(0.),c-.0034);
  c=(pos*(2.16*pos+.058))/(pos*(1.98*pos+.48)+.19);
  c=clamp(c,0.,1.);
  float l=dot(c,vec3(.2126,.7152,.0722));
  c+=vec3(.0024,.0039,.0062)*pow(1.-l,3.);
  return c;
 }
`;