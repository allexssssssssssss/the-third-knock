import {screenTime} from '../director/score';
import type {Game} from '../app/session';
import type {Desk} from './desk';

export type Part='walk'|'story'|'choice'|'plan';
export type Line={id:string;scene:Part;at:number;fromSec:number;duration:number};
export type Pack={lang:'ru'|'en';items:readonly Line[]}&({mp3:string}|{url:string});
export function clipAt(items:readonly Line[],scene:Part,t:number){
 return items.find(line=>line.scene===scene&&line.at<=t&&t<line.at+line.duration)
}

/** The choice and first drawing have no moving camera clock. Give each
 * its own origin on the game clock, which also stops in dialogs. */
export class ReadingClock{
 private choice:number|null=null;
 private paper:number|null=null;
 private left=false;
 reset(){this.choice=this.paper=null;this.left=false}
 point(g:Game){
  if(g.options.quick||!g.story.cinema||g.options.replay)return null;
  if(g.mode==='story'){
   this.left=false;this.paper=null;
   if(g.story.hold==='knock3'){
    this.choice??=g.tickTime;
    return {part:'choice',at:g.tickTime-this.choice} as const
   }
   this.choice=null;
   if(!g.story.playing||g.story.currentDrag)return null;
   return {part:'story',at:screenTime(g.story.t)} as const
  }
  if(g.mode!=='ledger'||g.station!=='overview'||g.experimentCount||!g.story.completed)this.left=true;
  if(this.left)return null;
  this.paper??=g.tickTime;
  return {part:'plan',at:g.tickTime-this.paper} as const
 }
}

// English is a lazy release asset. A private offline audition can supply
// its own edit without including a second recording in the published game.
export function localNarration(desk:Desk,edition:Pack){
 const el=document.getElementById('local-story');
 if(!el)return new Narration(desk,edition);
 try{
  const pack=JSON.parse(el.textContent??'') as Pack;
  if(!Array.isArray(pack.items)||!('mp3' in pack)||!pack.mp3)return;
  el.remove();
  return new Narration(desk,{...pack,lang:pack.lang==='en'?'en':'ru'})
 }catch{return}
}

export class Narration{
 private buffer?:AudioBuffer;
 private loading?:Promise<void>;
 private source?:AudioBufferSourceNode;
 private gain?:GainNode;
 private line?:Line;
 private last=0;
 private readonly clock=new ReadingClock();
 constructor(private desk:Desk,private pack:Pack){}
 get lang(){return this.pack.lang}
 get id(){return this.source?this.line?.id:undefined}
 get ready(){return !!this.buffer}
 /** One user gesture starts the effects desk. Reuse that context so that
  * hiding the tab, pausing or changing audio devices affects both tracks. */
 prepare(){
  const ctx=this.desk.ctx;
  if(!ctx||!this.desk.enabled||this.buffer)return Promise.resolve();
  if(!this.loading)this.loading=(async()=>{
   try{
    let bytes:ArrayBuffer;
    if('url' in this.pack){
     const result=await fetch(this.pack.url);
     if(!result.ok)throw Error('reading');
     bytes=await result.arrayBuffer()
    }else{
     const str=atob(this.pack.mp3),data=new Uint8Array(str.length);
     for(let i=0;i<str.length;i++)data[i]=str.charCodeAt(i);
     bytes=data.buffer
    }
    this.buffer=await ctx.decodeAudioData(bytes);
    if('mp3' in this.pack)this.pack.mp3=''
   }catch{this.buffer=undefined}
  })();
  return this.loading
 }
 stop(){
  const node=this.source,gain=this.gain,ctx=this.desk.ctx;
  this.source=undefined;this.gain=undefined;this.line=undefined;
  if(!node||!gain||!ctx)return;
  gain.gain.cancelScheduledValues(ctx.currentTime);
  gain.gain.setTargetAtTime(0,ctx.currentTime,.004);
  try{node.stop(ctx.currentTime+.022)}catch{}
 }
 walk(g:Game,t:number,forward:boolean){
  if(!t)this.clock.reset();
  if(!forward||g.prefs.lang!==this.lang||!g.prefs.audio){this.stop();return}
  this.play('walk',t)
 }
 update(g:Game,scrub:boolean){
  const point=this.clock.point(g);
  if(g.overlay||scrub||!point||!g.prefs.audio||g.prefs.lang!==this.lang){this.stop();return}
  this.play(point.part,point.at)
 }
 private play(scene:Part,at:number){
  const ctx=this.desk.ctx,buffer=this.buffer;
  if(!ctx||!this.desk.enabled){this.stop();return}
  if(!buffer){void this.prepare();return}
  const line=clipAt(this.pack.items,scene,at);
  // Never repeat a word on a slow frame. A seek or manual return resets
  // the active source and resumes within the correct sentence.
  const same=line===this.line&&at>=this.last&&at-this.last<.45;
  this.last=at;
  if(same)return;
  this.stop();
  if(!line)return;
  const delta=at-line.at;
  const remaining=Math.min(line.duration-delta,buffer.duration-line.fromSec-delta);
  if(remaining<.06)return;
  const node=ctx.createBufferSource(),gain=ctx.createGain();
  node.buffer=buffer;
  node.connect(gain);gain.connect(ctx.destination);
  const now=ctx.currentTime;
  gain.gain.setValueAtTime(0,now);
  gain.gain.linearRampToValueAtTime(.97,now+.009);
  gain.gain.setValueAtTime(.97,now+remaining-.025);
  gain.gain.linearRampToValueAtTime(0,now+remaining);
  node.onended=()=>{
   if(this.source===node){this.source=undefined;this.gain=undefined}
   node.disconnect();gain.disconnect()
  };
  this.source=node;this.gain=gain;this.line=line;
  node.start(now,line.fromSec+delta,remaining)
 }
}
