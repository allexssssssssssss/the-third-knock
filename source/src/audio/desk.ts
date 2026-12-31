import {impulse,SAMPLE_RATE,type Listener,type Lining,type Room} from './impulse';
import type {SoundEvent} from '../director/score';
import {footfall,type Surface} from '../walkFoley';
const bank=import.meta.glob('../../assets/story/*.mp3',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
/** Never auto-start audio. One mono playback path, no duplicate cues on scrub. */
export class Desk{
 ctx?:AudioContext;bus?:GainNode;
 enabled=false;
 get ready(){return [...this.clips.keys()].filter(k=>this.waiting.has(k)||Object.keys(bank).some(url=>url.endsWith('/'+k+'.mp3'))).sort()}
 private playing=new Set<AudioBufferSourceNode>();
 private clips=new Map<string,AudioBuffer>();
 private traces=new WeakMap<Float32Array,AudioBuffer>();
 private waiting=new Map<string,Promise<AudioBuffer|null>>();
 async enable(on:boolean){
  this.enabled=on;
  if(!on){this.stop();return}
  try{
   if(!this.ctx){
    this.ctx=new AudioContext({latencyHint:'interactive'});this.bus=this.ctx.createGain();
    this.bus.channelCount=1;this.bus.channelCountMode='explicit';
    this.bus.gain.value=.83;this.bus.connect(this.ctx.destination);
   }
   await this.ctx.resume();
   for(const [n,url] of Object.entries(bank)){
    // A second gesture may retry a clip whose original request was interrupted.
    const key=n.split('/').at(-1)!.split('.')[0];
    if(!this.clips.has(key)&&!this.waiting.has(key)){
     this.waiting.set(key,fetch(url).then(r=>{if(!r.ok)throw Error('clip');return r.arrayBuffer()}).then(b=>this.ctx!.decodeAudioData(b)).then(b=>{this.clips.set(key,b);return b}).catch(()=>null).finally(()=>this.waiting.delete(key)))
    }
   }
   await Promise.all(this.waiting.values());
   for(const key of this.waiting.keys())if(!this.clips.has(key))this.waiting.delete(key)
  }catch{this.enabled=false}
 }
 excerpt(s:{key:string;offset:number;length:number;gain:number;fade:number}){
  const b=this.clips.get(s.key);
  if(b)this.play(b,s.gain,s)
 }
 private play(b:AudioBuffer,level:number,cut?:{offset:number;length:number;fade:number}){
  if(!this.enabled||!this.ctx||!this.bus)return;
  const a=this.ctx.createBufferSource(),gain=this.ctx.createGain();
  a.buffer=b;gain.gain.value=level;a.connect(gain);gain.connect(this.bus);
  this.playing.add(a);
  a.onended=()=>{a.disconnect();gain.disconnect();this.playing.delete(a)};
  if(!cut){a.start();return}
  const at=this.ctx.currentTime,span=Math.min(cut.length,b.duration-cut.offset);
  if(span<=0){this.playing.delete(a);a.disconnect();gain.disconnect();return}
  const tail=Math.min(span*.6,cut.fade);
  gain.gain.setValueAtTime(0,at);
  gain.gain.linearRampToValueAtTime(level,at+Math.min(.033,span*.28));
  gain.gain.setValueAtTime(level,at+span-tail);
  gain.gain.linearRampToValueAtTime(0,at+span);
  a.start(at,cut.offset,span)
 }
 /** The stylus and speaker must get the same unnormalised mono take. */
 playTrace(samples:Float32Array){
  if(!this.enabled||!this.ctx)return;
  let b=this.traces.get(samples);
  if(!b){
   b=this.ctx.createBuffer(1,samples.length,SAMPLE_RATE);
   b.getChannelData(0).set(samples);this.traces.set(samples,b)
  }
  this.play(b,1)
 }
 step(surface:Surface,variation:number){
  if(!this.enabled||!this.ctx||this.ctx.state!=='running')return;
  const key='shoe/'+surface+'/'+(variation&3);
  let b=this.clips.get(key);
  if(!b){
   const data=footfall(surface,variation);
   b=this.ctx.createBuffer(1,data.length,48000);
   b.getChannelData(0).set(data);
   this.clips.set(key,b)
  }
  this.play(b,.38)
 }
 strike(room:Room,listener:Listener='box',lining:Lining='velvet'){
  if(!this.enabled||!this.ctx)return;
  const key=room+listener+lining;
  if(!this.clips.has(key)){
   const arr=impulse(room,listener,lining);
   const b=this.ctx.createBuffer(1,arr.length,SAMPLE_RATE);b.getChannelData(0).set(arr);this.clips.set(key,b)
  }
  this.play(this.clips.get(key)!,1)
 }
 cue(k:SoundEvent|'voice'|'leaf'){
  if(k==='opera'||k==='wood'||k==='relic'){this.stop();this.strike(k);return}
  if(k==='plane'||k==='seats'||k==='rush'||k==='wind'||k==='yard'){
   const clip=this.clips.get(k);
   if(clip)this.play(clip,{plane:.43,seats:.31,rush:.34,wind:.48,yard:.54}[k]);
   return
  }
  const key={chalk:'chalk',leaf:'leaf',page:'page',rustle:'rope',tear:'creak',fall:'crystal',crash:'crash',voice:'voice'}[k];
  const b=this.clips.get(key);
  if(b)this.play(b,k==='voice'?1:k==='crash'?.72:k==='fall'?.68:k==='chalk'?.41:.56)
 }
 pause(value:boolean){if(!this.ctx||!this.enabled)return; if(value)this.ctx.suspend().catch(()=>{});else this.ctx.resume().catch(()=>{})}
 stop(){for(const a of this.playing){try{a.stop()}catch{}}this.playing.clear()}
}
