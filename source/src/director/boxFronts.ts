import {DataTexture,FloatType,NearestFilter,RGBAFormat} from 'three';
import {LAST_TICK,type Frame,type Run,type View} from '../contracts';
import {LINE_CELLS,LINE_FAR,LINE_NEAR,lineCellZ,sampleFireline} from '../fireline';
import {TIER_COUNT,TIER_HEIGHTS as caps,sampleTierHeat} from '../tierheat';
import {clamp,ease} from './math';
import {chronicleSource,type Flow} from './transport';

const stride=LINE_CELLS*4;
/** A shared 16 × 10 data texture. The lower five rows represent the
 * negative-X bank. Its physical heating and that of the other bank are
 * always expressed on the same scale, including across a split. */
export class BoxFronts{
 readonly values=new Float32Array(2*stride);
 readonly sides=[this.values.subarray(0,stride),this.values.subarray(stride)] as const;
 readonly field=new Float32Array(2*TIER_COUNT*stride);
 readonly peaks=[0,0];
 readonly heat=[0,0];
 readonly live=[0,0];
 readonly focus=[0,0];
 readonly height=[0,0];
 readonly scale={value:0};
 ashScale=0;
 readonly upper={value:1};
 readonly uniform={value:new DataTexture(this.field,LINE_CELLS,2*TIER_COUNT,RGBAFormat,FloatType)};
 private last?:Run;
 private tick=-1;
 private cold=false;
 constructor(){
  const tex=this.uniform.value;
  tex.name='loge_heat';
  tex.generateMipmaps=false;
  tex.magFilter=tex.minFilter=NearestFilter;
  tex.needsUpdate=true;
 }
 private update(run?:Run,tick=-1,cold=false){
  if(this.last===run&&tick===this.tick&&cold===this.cold)return;
  this.last=run;this.tick=tick;this.cold=cold;
  const f=this.field;
  if(!run){
   this.values.fill(0);f.fill(0)
  }else if(cold){
   // The B channel is already absolute at each rail height. A plate can
   // be inspected mid-fire, so discard even the current thermal response.
   this.values.fill(0);
   sampleTierHeat(run,tick,f);
   for(let i=0;i<f.length;i+=4)f[i]=f[i+1]=f[i+3]=0
  }else{
   sampleFireline(run,tick,this.values);
   sampleTierHeat(run,tick,f);
   // Combine at cell centres. Multiplying two interpolated masks instead
   // would square the transition to the cold neighbouring box. B and A
   // are absolute, so a cooled surface keeps its original burn stain.
   for(let b=0;b<2;b++)for(let h=0;h<TIER_COUNT;h++){
    const offset=(b*TIER_COUNT+h)*stride;
    for(let k=0;k<stride;k+=4){
     f[offset+k]*=this.sides[b][k];
     f[offset+k+1]*=this.sides[b][k+1]
    }
   }
  }
  this.uniform.value.needsUpdate=true
 }
 apply(flow?:Flow,fall=0){
  // A cached cold texture carries no energy. Leave it unbound optically
  // until retainAsh chooses this pass's source, including on a split.
  this.ashScale=flow?1:0;
  if(flow||!this.cold)this.update(flow?.run,flow?.frame.tick);
  // Light cannot remain at an empty balcony. This mask also drives
  // shader visibility, never the underlying irreversible stain.
  const standing=this.upper.value=1-ease(.06,.66,fall);
  const intensity=this.scale.value=flow?clamp(flow.scale):0;
  const field=this.field;
  for(let b=0;b<2;b++){
   let weight=0,z=0,y=0,flame=0,embers=0;
   for(let h=0;h<TIER_COUNT;h++)for(let j=0;j<LINE_CELLS;j++){
    const k=(b*TIER_COUNT+h)*stride+4*j;
    const occupied=h>2?standing:1;
    const p=field[k]*occupied,e=field[k+1]*occupied;
    const w=p*p+.26*e*e;
    weight+=w;z+=lineCellZ(j)*w;y+=caps[h]*w;
    flame=Math.max(flame,p);embers=Math.max(embers,e)
   }
   this.focus[b]=weight>0?z/weight:lineCellZ(0);
   this.height[b]=weight>0?y/weight:caps[1];
   this.peaks[b]=flame*intensity;
   this.heat[b]=embers*intensity;
   this.live[b]=clamp(1.56*flame+.16*embers)*intensity
  }
 }
 /** Called between Fire.apply and Cinders.apply. The opening runs back
  * to the clean hall. At dawn and on a plate only the light goes away. */
 retainAsh(v:View,flow?:Flow,run?:Run,frame?:Frame,plate=false){
  if(flow){
   if(!v.device&&v.time<8)this.ashScale=this.scale.value;
   return
  }
  if(plate&&run&&frame)this.update(run,frame.tick,true);
  else if(!plate&&!run&&!v.device&&v.era==='ruin')this.update(chronicleSource(),LAST_TICK,true);
  else{
   if(this.cold)this.update();
   return
  }
  this.ashScale=1
 }
 dispose(){this.last=undefined;this.uniform.value.dispose()}
}

/** WebGL2 texelFetch keeps the banks and tiers isolated at their edges.
 * No float filtering extension is needed. Interpolate only in Z. */
export const volumeSampler=`
 uniform highp sampler2D houseTiers;
 uniform float houseScale;
 float bayTier(float y){return clamp(floor((y-.05)/3.11),0.,${(TIER_COUNT-1).toFixed(1)});}
 vec4 localSource(float z,float tier,float side){
  float u=clamp((z-${LINE_NEAR.toFixed(4)})*${(LINE_CELLS/(LINE_FAR-LINE_NEAR)).toFixed(9)}-.5,0.,${(LINE_CELLS-1).toFixed(1)});
  int k=int(floor(u)),row=int(tier)+int(side)*${TIER_COUNT};
  vec4 a=texelFetch(houseTiers,ivec2(k,row),0);
  vec4 b=texelFetch(houseTiers,ivec2(min(k+1,${LINE_CELLS-1}),row),0);
  return mix(a,b,fract(u));
 }
`;
export const surfaceSampler=volumeSampler+`
 vec4 baySurface(vec3 p){
  return localSource(p.z,bayTier(p.y),step(0.,p.x));
 }
`;
