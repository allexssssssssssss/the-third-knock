import type {Group,Scene} from 'three';
import type {Quality} from '../contracts';
import {STRIKE_DURATION,createStrike,type StrikeHit,type StrikeSystem} from '../strike';
import {BLOWS} from './score';
import {BackgroundAsset,type CreateWorker} from './backgroundAsset';
import {validStrikeData,type StrikeData} from './strikeData';

type Bind=(quality:Quality,tracks?:StrikeData['tracks'])=>StrikeSystem;

/** The baton, notch and chips all use the same score, even on a short cut.
 * No integrations run on seek. An absent cue explicitly clears the previous take. */
export class StrikeStage{
 private readonly data=new BackgroundAsset<StrikeData>();
 private system?:StrikeSystem;
 worker?:CreateWorker;
 constructor(private scene:Scene,private bind:Bind=createStrike){}
 plan(q:Quality,compile:(root:Group)=>void){
  if(!this.worker||this.system||this.data.state!=='idle')return;
  this.data.start(q,this.worker,validStrikeData,()=>compile(this.get(q).root))
 }
 private get(q:Quality){
  if(this.system)return this.system;
  const data=this.data.take();
  const system=this.system=this.bind(q,data?.tracks);
  this.scene.add(system.root);
  performance.mark(data?'ttk-strike-worker':'ttk-strike-serial');
  return system
 }
 apply(q:Quality,score?:number){
  if(score!==undefined){
   for(let i=0;i<3;i++){
    const age=score-BLOWS[i];
    if(age>=-1e-9&&age<=STRIKE_DURATION+1e-9){
     this.get(q).apply(i as StrikeHit,Math.max(0,Math.min(STRIKE_DURATION,age)));
     return
    }
   }
  }
  if(this.system)this.system.root.visible=false
 }
 reset(){
  this.data.reset();
  this.system?.root.removeFromParent();this.system?.dispose();this.system=undefined
 }
}
