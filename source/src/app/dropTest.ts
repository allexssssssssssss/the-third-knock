import {SITE,type Inputs} from '../contracts';
import {clampTick,sanitizePortalWidth} from '../sim/bounds';
import {trackAge,type TrackAge} from '../trackAge';
import {computeEstimate} from '../sim/estimate';
import {DropWitness,EMPTY_READING,type DropReading} from '../dropWitness';
import {dryRun,type Motion} from './gateMotion';
export {dryRun,type Motion} from './gateMotion';

export class DropTest{
 private stamp='';
 private track:Motion[]=[];
 private cursor=0;
 playing=false;
 mist=0;
 private readonly marks=new DropWitness();
 private input?:Readonly<Inputs>;
 private ages?:TrackAge;
 /** Reveal the hypothetical new-guide result only after the actual test
  * has stopped. A changed bill or a partial pull must not inherit it. */
 get comparison(){
  if(!this.done||!this.input||!this.visible.current)return undefined;
  return this.ages??=trackAge(this.input)
 }
 private visible:DropReading=EMPTY_READING;
 // A witness identifies a mechanical stop, so several differently priced
 // plans can share it. Attach a bill only to the plan actually tested.
 private bills=new WeakMap<object,Readonly<Inputs>>();
 get carpenterCost(){
  const {current,previous,deltaM}=this.visible;
  if(!this.done||!current||!previous||!this.input||!deltaM||deltaM<=0)return null;
  const before=this.bills.get(previous),after=this.bills.get(current);
  if(!before||!after||before.work!=='accept'||after.work!=='hire')return null;
  const keys=Object.keys({...before,...after,...this.input}) as (keyof Inputs)[];
  if(keys.some(k=>this.input![k]!==after[k]||k!=='work'&&before[k]!==after[k]))return null;
  return computeEstimate(after).cost-computeEstimate(before).cost
 }
 get previous(){return this.visible.previous?.gapM??null}
 get reading(){return this.visible}
 readingFor(i:Readonly<Inputs>){return this.marks.read(i)}
 private stopped(){
  if(!this.done||!this.input||this.visible.current)return;
  if(this.marks.record(this.input,this.value)){
   this.visible=this.marks.read(this.input);
   if(this.visible.current)this.bills.set(this.visible.current,this.input)
  }
 }
 configure(i:Inputs,clear=false){
  i={...i,portalWidth:sanitizePortalWidth(i.portalWidth)};
  const key=[computeEstimate(i).finalFit,i.portalWidth,i.seed].join('/');
  this.input=i;this.ages=undefined;
  this.marks.select(i,clear);
  this.visible=this.marks.read(i);
  if(clear||this.stamp!==key){
   this.track=dryRun(i);this.stamp=key;this.reset()
  }
 }
 reset(){this.playing=false;this.cursor=0;this.mist=0}
 get last(){return Math.max(0,this.track.length-1)}
 get value(){return this.track[Math.floor(this.cursor)]||{tick:0,gapM:SITE.portalHeight,closure:0,jammed:false}}
 get done(){return this.last>0&&this.cursor>=this.last}
 get phase(){return this.done?'held':this.playing?'running':this.cursor>0?'manual':'ready'}
 get jet(){return this.done&&this.value.gapM>.001}
 go(){
  if(this.done){this.reset();return}
  this.playing=!this.playing
 }
 seek(n:number){
  this.playing=false;this.cursor=Math.min(this.last,clampTick(n));this.mist=0;this.stopped()
 }
 pull(closure:number){
  const last=this.last;
  if(!last||closure<=0){this.seek(0);return}
  if(closure>=this.track[last].closure-.00001){this.seek(last);return}
  let a=0,b=last;
  while(b-a>1){const mid=(b+a)>>1;if(this.track[mid].closure<closure)a=mid;else b=mid}
  this.seek(Math.abs(this.track[b].closure-closure)<Math.abs(this.track[a].closure-closure)?b:a)
 }
 advance(dt:number){
  if(dt<=0||!Number.isFinite(dt))return;
  let after=dt;
  if(this.playing){
   const until=(this.last-this.cursor)/160;
   this.cursor=Math.min(this.last,this.cursor+dt*160);
   after=Math.max(0,dt-until);
   if(this.done){this.playing=false;this.stopped()}
  }
  if(this.jet)this.mist=Math.min(this.mist+after,4.4)
 }
}
