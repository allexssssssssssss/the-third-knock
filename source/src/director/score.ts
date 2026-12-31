import {clamp, ease, lerp, ramp, pulse} from './math';
import {chronicleTime,NIGHT_START,pumpStudy,nightCues} from './nightClock';
import type {View} from '../contracts';

/** All takes use this score. Seconds are positions in the production, not historical estimates. */
export const GATES = [
  {at:2.8,kind:'step'}, {at:5.6,kind:'scar'}, {at:14,kind:'line'},
  {at:22,kind:'knock1'}, {at:28,kind:'grow'}, {at:59,kind:'pass'},
  {at:69,kind:'knock2'}, {at:78,kind:'balcony'}, {at:95,kind:'match'},
  {at:103,kind:'air'}, {at:114,kind:'release'}, {at:154,kind:'knock3'}
] as const;
export type Gate = typeof GATES[number]['kind'];
export const DRAGS: Partial<Record<Gate,number>> = {step:4.8,scar:8,line:15.8,grow:39,balcony:92,match:98};
export const BLOWS=[22.53,69.53,154.53] as const;
export const END=166;
/** Release the dated watch before the first rolling year of the rewind.
 * Only the long cut uses the clock and the Paris date in this sequence. */
const YEAR_REWIND=3.35;
export const openingWatch=(t:number,short:boolean)=>!short&&t>=GATES[0].at&&t<YEAR_REWIND;
export const openingYear=(t:number)=>1873-Math.round(52*ease(YEAR_REWIND,6.72,t));
/** Score positions stay fixed for the notebook and shared seek points.
 * The audience gets eight seconds before contact and a full return shot. */
export const joineryCue={begin:17.2,end:20.95} as const;
// In Quick the knife insert is omitted. Let the new mark appear at the
// covered cut to the rising structure, never mid-shot under the finger.
export const knifeCue={begin:26.13,end:27.93,quickCut:29.82} as const;
export type StoryView=View & {blankRail?:true};
/** Untimed illustration between the rescued library and the family story.
 * The clock and bookmark positions do not move when the cut is extended. */
export const daybreakCue={begin:143.65,end:144.13,duration:4.6} as const;
/** One rehearsal in real screen seconds. It ends before the first alarm. */
export const rehearsalCue={begin:NIGHT_START,end:106.81} as const;
export const libraryCue={begin:141.07,end:daybreakCue.begin} as const;
const projection=[
 [0,0],[2.8,8],[4.8,13.7],[5.6,15.7],
 [joineryCue.begin,27.3],[joineryCue.end,35.3],[25,39.35],[28,43.35],
 [29.82,45.17],[38.46,58.61],[41.17,62.32],[50,71.15],
  // Borrow time from the approach for a legible pull and break. Keep
  // the handover and all subsequent bookmarks on the same clock.
  [53.2,73.45],[54.8,75.95],[55,76.15],[NIGHT_START,126.7],
 [106.81,130.71],[108,134.31],[110,137.85],[110.75,140.16],
 [pumpStudy.start,141.86],[pumpStudy.end,146.66],[113.06,146.78],[114,148.7],
 [115.86,151.45],[119,155.54],[119.35,158.02],[119.65,160.99],
 [121.34,165.24],[123.25,170.98],[126.71,175.57],[130.06,180.17],
 [132.5,184.75],[133.8,187.6],[135.3,189.32],[138.74,193.28],
 [libraryCue.begin,196.73],[daybreakCue.begin,199.79],[daybreakCue.end,204.39],
 [148.6,208.86],[166,226.26]
] as const;
// Both columns are monotone. Keep the position of a gate exact at the
// endpoints, even when a shot has more screen time than score time.
function project(x:number,i:0|1){
 const j=1-i;
 if(x<=0)return 0;
 for(let k=1;k<projection.length;k++){
  const a=projection[k-1],b=projection[k];
  // A run split across seeks can arrive a few ulps short of the cut.
  // Snap only numerical residue, including accumulated frame steps.
  if(Math.abs(x-b[i])<=1e-9)return b[j];
  if(x<b[i])return lerp(a[j],b[j],ramp(a[i],b[i],x))
 }
 const end=projection[projection.length-1];
 return end[j]+(x-end[i])
}
export const screenTime=(t:number)=>project(t,0);
export const scoreTime=(s:number)=>project(s,1);
/** The score remains the bookmark axis, including backwards scrubbing. */
export function joineryAt(t:number){
 if(t<joineryCue.begin||t>=joineryCue.end)return null;
 return screenTime(t)-screenTime(joineryCue.begin)
}
export function rehearsalAt(t:number){
 if(!(t>=rehearsalCue.begin&&t<rehearsalCue.end))return null;
 const elapsed=screenTime(t)-screenTime(rehearsalCue.begin);
 // A bookmark projected through both axes can land 3e-14 s before the edit.
 return Math.abs(elapsed-1.52)<=1e-9?1.52:elapsed
}
export function libraryAt(t:number){
 return t>=libraryCue.begin&&t<libraryCue.end?screenTime(t)-screenTime(libraryCue.begin):null
}
export function daybreakAt(t:number){
 if(!(t>=daybreakCue.begin&&t<daybreakCue.end))return null;
 return Math.min(daybreakCue.duration,screenTime(t)-screenTime(daybreakCue.begin))
}
export const daybreakPosition=(seconds:number)=>scoreTime(screenTime(daybreakCue.begin)+Math.min(daybreakCue.duration,Math.max(0,seconds)));
/** Rewind the same spatial event down to the last shard. */
export function fallTime(t:number){
 if(t<=2.8)return t;
 return 2.8*(1-ease(2.8,4.8,t))
}
// The camera continues moving after the chandelier stops. All matter
// in this first shot shares its last moving instant, in either direction.
export const LAMP_HOLD=1.8;
export const heldFall=(t:number)=>Math.min(LAMP_HOLD,fallTime(t));
export const dropAt=(t:number)=>Math.pow(ramp(.44,LAMP_HOLD,heldFall(t)),2);
export const QUICK_MAP:readonly [number,number][]=[
  [0,0],[2.8,2.8],[5,5.6],[7,8],[8,14],[9.3,22],[9.9,24.2],
  [10.36,28.4],[12,37.5],[12.15,39],
  // Give the carpenter one evening in the stalls. Both cuts skip the
  // approach, leaving the full exchange of the staff and its rhythm intact.
  [12.151,43.8],[13.65,45.97],[13.651,53.32],[13.78,53.48],[14.22,53.94],[14.448,54.66],[14.45,55],
  // Let the son's grip close before the father opens his hand. Give
  // the change of grip 1.08 seconds, preserving the three strike rates.
  [14.80,57.29],[15.35,58.67],[16.43,60.51],[17.16,62.7],
  [17.70,69],[18.50,71],[20.00,110],[21.00,118],[22.10,128],
  [23.30,142],[24.65,154],[25.50,155.7],[27.00,166]
];
export function toShort(t:number,back=false){
  const i=back?1:0,j=1-i;
  if(t<=0)return 0;
  for(let k=1;k<QUICK_MAP.length;k++){
    const a=QUICK_MAP[k-1],b=QUICK_MAP[k];
    if(Math.abs(t-b[i])<=1e-9)return b[j];
    if(t<b[i]) return lerp(a[j],b[j],ramp(a[i],b[i],t))
  }
  return QUICK_MAP[QUICK_MAP.length-1][j]
}
export const DAWN_END=daybreakCue.end;
export function chapter(t:number){
  return t<8?0:t<39?1:t<65?2:t<NIGHT_START?3:t<DAWN_END?4:5;
}
export type SoundEvent = 'chalk'|'wood'|'opera'|'relic'|'fall'|'tear'|'crash'|'rustle'|'page'|'plane'|'seats'|'rush'|'wind'|'yard';
export const CUES:readonly [number,SoundEvent][]=[
  [8.3,'plane'],[15.75,'chalk'],[17.37,'plane'],[18.25,'plane'],[19.02,'plane'],[BLOWS[0],'wood'],[27.6,'page'],[39.1,'seats'],[44.66,'rustle'],[58.6,'page'],[BLOWS[1],'opera'],
  [114.17,'rush'],[116,'tear'],[123.3,'fall'],[125.64,'crash'],[127.61,'tear'],[131.2,'tear'],[141.2,'wind'],
  [daybreakPosition(.72),'tear'],[daybreakPosition(2.4541),'crash'],[BLOWS[2],'relic']
];
// Repeatedly converting a render step to score time can leave a trigger
// a few ulps ahead. Snap only during playback, never during free seeks.
const beats=[...GATES.map(g=>g.at),...CUES.map(([at])=>at),...nightCues.map(c=>c.shot)];
function exactBeat(t:number){
 for(const at of beats)if(Math.abs(at-t)<=1e-9)return at;
 return t
}
export interface StoryOptions{ quick:boolean; replay:boolean; cinema?:boolean; premiere?:boolean }
/** Only unbroken playback or a completed drag can fire cues. Random access is silent. */
export class StoryClock {
  t=0;
  max=0;
  hold:Gate|null=null;
  private stopped=false;
  private residual=0;
  get pause(){return this.stopped}
  set pause(value:boolean){this.stopped=value;if(value)this.residual=0}
  speed=1;
  canReturn=false;
  hypothesis:'portal'|'roof'|null=null;
  private still=0;
  private bookmark?:{t:number;max:number;answered:Set<Gate>;hold:Gate|null;pause:boolean};
  get skipped(){return this.bookmark!==undefined}
  // Visiting the question is reversible. It must never make a choice,
  // play skipped cue sounds, or give the player an unlocked workshop.
  toChoice(){
    if(!(this.cinema||this.options.premiere)||this.hold==='knock3'||this.currentDrag||
      this.answered.has('knock3')||this.options.replay)return false;
    this.bookmark={t:this.t,max:this.max,answered:new Set(this.answered),hold:this.hold,pause:this.pause};
    for(const g of GATES){
      if(g.kind==='knock3')break;
      this.answered.add(g.kind)
    }
    this.hold=null;this.still=0;this.jump();return true
  }
  backToStory(){
    const b=this.bookmark;
    if(!b||this.hold!=='knock3')return false;
    this.t=b.t;this.max=b.max;this.hold=b.hold;this.pause=b.pause;this.answered=b.answered;
    this.dragging=null;this.still=0;this.bookmark=undefined;
    return true
  }
  get awaitingVerdict(){return this.hold!=='knock3'&&!this.answered.has('knock3')}
  private answered=new Set<Gate>();
  private dragging:Gate|null=null;
  constructor(public options: StoryOptions, public cue:(id:SoundEvent)=>void=()=>{}) {}
  get gate(){return GATES.find(g=>g.kind===this.hold)}
  get currentDrag(){return this.dragging}
  get finished(){return this.t>=END}
  get playing(){return !this.hold&&!this.pause&&!this.finished}
  get completed(){return this.t>=BLOWS[2]&&this.answered.has('knock3')}
  get cinema(){return this.options.cinema===true&&!this.options.quick&&!this.options.replay}
  get freeze(){return this.cinema&&this.hold==='step'&&!this.pause&&!this.currentDrag}
  secondsTo(position:number){
    return this.options.quick?toShort(position,true)-this.quickTime:screenTime(position)-screenTime(this.t)
  }
  get quickTime(){return toShort(this.t,true)}
  next(){
    // A seek must not create an interaction that ordinary playback skips.
    // Keep the first arrest in Night, the decision in both cuts, and
    // every physical gesture when explicitly playing the hands version.
    const montage=this.options.quick&&this.options.premiere;
    return GATES.find(g=>!this.answered.has(g.kind)&&
      (g.kind==='knock3'||!montage&&(!this.cinema||g.kind==='step')))
  }
  private move(to:number,play=true){
    if(!play)this.residual=0;
    const last=this.t;
    this.t=clamp(to,0,END);
    this.max=Math.max(this.t,this.max);
    if(play)for(const [time,cue] of CUES){
      if(last>=time||time>this.t)continue;
      // Keep the short passage's opening silent and its three impacts distinct.
      if(this.options.quick&&cue!=='wood'&&cue!=='opera'&&cue!=='relic'&&time!==116)continue;
      this.cue(cue)
    }
    if(this.completed)this.canReturn=true;
  }
  advance(dt:number){
    if(dt<=0)return;
    if(this.freeze){
      this.still+=dt;
      if(this.still<2.65)return;
      dt=Math.max(0,this.still-2.65);this.act()
    }
    if(!this.playing)return;
    const step=dt*this.speed+this.residual;
    this.residual=0;
    let proposed=exactBeat(this.options.quick?toShort(this.quickTime+step):scoreTime(screenTime(this.t)+step));
    // Give the heel, its debris and the sound exactly one common frame.
    // Repay the fractional frame on the next tick, in playback seconds
    // (the short cut and the full cut use different score slopes).
    // Larger explicit advances are seeks through time in the test player.
    let debt=0;
    if(dt<=.15+1e-9)for(const hit of BLOWS){
      if(this.t<hit&&proposed>hit){
        debt=Math.max(0,step-this.secondsTo(hit));proposed=hit;break
      }
    }
    for(const {at,kind} of GATES){
      if(at>proposed)break;
      if(this.answered.has(kind))continue;
      if(this.options.replay || this.options.quick&&kind!=='knock3'||this.cinema&&kind!=='step'&&kind!=='knock3'){
        this.answered.add(kind);
      }else{
        this.move(at);this.hold=kind;this.still=0;return
      }
    }
    this.residual=debt;
    this.move(proposed)
  }
  /** Keyboard-accessible alternative to gestures. Input releases a specific beat, never a future one. */
  act(choice?:'portal'|'roof'){
    if(!this.hold)return false;
    if(this.hold==='air'){
      if(!choice)return false;
      this.hypothesis=choice;
    }
    if(this.hold==='knock3')this.bookmark=undefined;
    this.answered.add(this.hold);this.hold=null;this.pause=false;this.dragging=null;return true
  }
  drag(fraction:number,finish=false){
    if(!this.gate)return;
    const {at,kind}=this.gate;
    const end=DRAGS[kind];
    if(!end)return;
    this.dragging=kind;this.still=0;
    const p=clamp(fraction);
    this.move(lerp(at,end,p),false);
    if(finish||p>=1){
      if(p>=0.86){
        this.move(end,false);
        if(kind==='line')this.cue('chalk');
        this.act()
      }else{
        this.move(at,false);this.dragging=null
      }
    }
  }
  seek(t:number){
    const g=this.next();
    this.dragging=null;this.still=0;
    this.move(clamp(t,0,g?.at??END),false);
    this.hold=g&&this.t===g.at?g.kind:null;
    this.pause=!this.hold;
  }
  /** Advance to the next interaction. A rewind alone cannot bypass an unanswered beat. */
  jump(){
    if(this.hold)return;
    this.residual=0;
    const g=this.next();
    if(g){this.move(g.at,false);this.hold=g.kind;this.pause=false}
    else if(this.canReturn)this.move(END,false);
    else {this.move(BLOWS[2]+0.01);this.pause=false}
  }
}
/** The stage curtain follows the performance. The experimental fire curtain
 * is a different leaf on separate guides, driven by the simulation. */
export function grandLift(t:number,slot:'story'|'present'|'experiment'){
 if(slot==='present')return ease(.65,4.21,t);
 if(slot==='story'&&t>8&&t<51)return ease(43.92,47.88,t);
 return 1
}
export function historyView(t:number,quick=false):StoryView{
  const opening=t<8, collapse=t>=107;
  const u=fallTime(t);
  const impact=opening?dropAt(t):Math.pow(ramp(123.25,125.7,t),2);
  const reveal=opening?(1-ease(5.6,7.9,t))*(1-pulse(4.08,4.72,5.05,5.11,t)):0;
  const era=t>=4.73&&t<5.057?'opera':t<6.85?'night':t<35?'timber':t<108?'opera':t<141?'night':'ruin';
  const view:StoryView={
    era, build:opening&&t<6.85?1:ease(28.4,37.5,t),age:opening?reveal:ease(38,65,t),
    fall:{
      lamp:opening?(t<6.85?impact:0):impact,stage:opening?.79*ease(.12,2.06,u):ease(116,126.1,t),
      hall:opening?.315*ease(.56,2.08,u):ease(128.3,136.8,t),roof:opening?.66*ease(.25,2.12,u):ease(123.7,133.8,t)
    },
    device:null,
    soot:{
      stage:opening?reveal:collapse?ease(108,125,t):0,
      hall:opening?reveal*0.72:collapse?ease(114,138,t):0,
      roof:opening?reveal*0.8:collapse?ease(111,132,t):0
    },time:t
  };
  if(era==='timber'&&t<(quick===true?knifeCue.quickCut:knifeCue.end))view.blankRail=true;
  return view
}
export function historicalAt(fraction:number){return historyView(chronicleTime(fraction))}
