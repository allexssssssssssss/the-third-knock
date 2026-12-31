import {FPS,LAST_TICK,type Run} from '../contracts';
import {clamp} from '../director/math';
import type {Shot} from '../director/camera';
import {beamShot} from './beamWatch';
import {traceMoment,type TraceMoment} from '../traceMoment';
import {lineSight,lineStand,postSight} from '../firePost';
import {traceFocus} from '../traceMoment/point';

type Locale='ru'|'en';
type Point={x:number;y:number;z:number};
const wrap=(v:number)=>Math.atan2(Math.sin(v),Math.cos(v));

/** A local replay has its own cursor. Looking through the other design keeps
 * the lens on the original track, so the geometry can really be compared.
 * Replaying the other event explicitly selects a new window and track. */
export class TraceReplay{
 private position:number;
 private until:number;
 private anchor:Run;
 private empty=false;
 private follow=false;
 get canFollow(){return this.trace==='post'&&this.own.input.water==='pump'}
 get alongLine(){return this.follow}
 // Change vantage only. The same instant and vantage survive a B switch
 // even on the side where nothing but the buckets is present.
 turnToLine(){
  if(!this.canFollow)return;
  this.follow=!this.follow;
  this.yaw=this.pitch=this.zoom=0;this.change++
 }
 private yaw=0;
 private pitch=0;
 private zoom=0;
 private change=0;
 playing:boolean;
 constructor(readonly trace:string,private readonly own:Run,private readonly baseline:Run,
  public base:boolean,readonly language:Locale,readonly stable:boolean,public cue:TraceMoment){
  this.anchor=this.run;
  this.position=stable?cue.tick:cue.start;
  this.until=cue.end;
  this.playing=!stable
 }
 get run(){return this.base?this.baseline:this.own}
 get counterpart(){return this.base?this.own:this.baseline}
 get tick(){return clamp(Math.floor(this.position+1e-7),0,LAST_TICK)}
 get id(){return [this.base,this.tick,this.playing,this.change].join(':')}
 private get lastStroke(){
  return this.trace==='post'&&this.run.input.water?traceMoment('post-empty',this.run,this.language):null
 }
 get localCue(){
  if(this.empty&&this.lastStroke)return this.lastStroke;
  return traceMoment(this.trace,this.run,this.language)
 }
 // The central button jumps between the first and last stroke. Changing
 // sides alone is a comparison at the same tick, never a jump in time.
 get jumpCue(){
  const last=this.lastStroke;
  if(!last||this.isOther)return this.localCue;
  return this.empty?traceMoment(this.trace,this.run,this.language):last
 }
 get pumpDestination(){
  const last=this.lastStroke;
  if(!last)return null;
  return this.jumpCue===last?'empty':'start'
 }
 jump(){
  const next=this.jumpCue;
  if(!next)return;
  this.empty=next===this.lastStroke;
  this.centre(false)
 }
 get isOther(){return this.anchor!==this.run}
 // The time bar also changes which eight seconds are on offer. Scrubbing
 // backwards out of the last stroke must restore the first event and vice
 // versa, including while looking at the same instant in the other design.
 private followStroke(){
  if(this.trace!=='post'||!this.anchor.input.water)return;
  const end=traceMoment('post-empty',this.anchor,this.language);
  if(!end||this.empty===(this.tick>=end.start))return;
  const cue=this.empty?traceMoment('post',this.anchor,this.language):end;
  if(cue){this.empty=cue===end;this.cue=cue}
 }
 advance(seconds:number){
  if(!this.playing||!Number.isFinite(seconds)||seconds<=0)return;
  // Do not skip the impact while compiling a new room or after tab sleep.
  const next=Math.min(this.until,this.position+Math.min(seconds,.16)*FPS);
  this.position=this.position<this.cue.tick&&next>this.cue.tick?this.cue.tick:next;
  this.followStroke();
  if(this.position>=this.until)this.playing=false
 }
 seek(t:number){
  if(!Number.isFinite(t))return;
  this.position=clamp(Math.round(t),0,LAST_TICK);
  this.followStroke();
  this.until=this.position<this.cue.end?this.cue.end:LAST_TICK;
  this.playing=false
 }
 toggle(){
  if(!this.playing&&this.tick>=this.until){
   this.position=this.cue.start;this.until=this.cue.end
  }
  this.playing=!this.playing
 }
 compare(base:boolean){
  if(base===this.base)return;
  this.base=base;this.playing=false
 }
 centre(replay:boolean){
  const cue=this.localCue;if(!cue)return;
  this.empty=cue===this.lastStroke;
  this.anchor=this.run;this.cue=cue;this.position=replay?cue.start:cue.tick;
  this.until=cue.end;this.playing=replay;
  this.yaw=this.pitch=this.zoom=0;this.change++
 }
 pan(dx:number,dy:number){
  if(!Number.isFinite(dx+dy))return;
  this.yaw=wrap(this.yaw+dx);this.pitch=clamp(this.pitch+dy,-2.35,2.35);this.change++
 }
 scale(step:number){
  if(Number.isFinite(step)){this.zoom=clamp(this.zoom+step,-42,15);this.change++}
 }
 private target(eye:Shot['pos']):Point|null{
  const id=this.trace;
  if(id==='post')return this.follow?lineSight:postSight;
  if(id==='rail')return {x:2.1,y:7.8,z:13.6};
  if(id==='notch')return {x:0,y:4.15,z:6.62};
  if(id!=='lamp'&&id!=='foyer-slab')return null;
  // Aim slightly ahead of a moving object. The falling panel crosses
  // eye level in its last two ticks. Keep the impact above the time bar.
  // Time offsets are fixed, including after a backward seek.
  const instant=this.stable?this.cue.tick:this.tick;
  const t=Math.min(LAST_TICK,instant+(id==='foyer-slab'?3:id==='lamp'?1:0));
  const central=traceFocus(id,this.anchor,instant);
  if(!central)return null;
  let y=(traceFocus(id,this.anchor,t)??central).y*6;
  for(const delta of [-6,-3,3,6]){
   const sample=traceFocus(id,this.anchor,clamp(t+delta,0,LAST_TICK));
   y+=(sample??central).y*(Math.abs(delta)===3?4:1)
  }
  y/=16;
  const span=Math.hypot(central.x-eye[0],central.z-eye[2]);
  if(id==='lamp')y+=.16;
  if(id==='foyer-slab')y-=.16;
  return {x:central.x,y:eye[1]+(y-eye[1])*(span<1.6?.79:.93),z:central.z}
 }
 shot(rest:Shot,width=1280,height=720):Shot{
  if(this.trace==='beam')return beamShot(rest,this.yaw,this.pitch,this.zoom,width,height);
  const pos=this.follow?lineStand:rest.pos,look=rest.look,goal=this.target(pos);
  const x=(goal?.x??look[0])-pos[0],z=(goal?.z??look[2])-pos[2];
  const y=(goal?.y??look[1])-pos[1];
  const yaw=this.yaw+Math.atan2(x,-z);
  const up=this.trace==='bench'?.32:0;
  const pitch=clamp(Math.atan2(y,Math.hypot(x,z))+this.pitch+up,-1.23,1.43);
  const d=Math.cos(pitch);
  return {...rest,pos,look:[pos[0]+Math.sin(yaw)*d,pos[1]+Math.sin(pitch),pos[2]-Math.cos(yaw)*d],
   fov:clamp((this.follow?58:Math.max(66,rest.fov+5))+this.zoom,36,86)}
 }
}
