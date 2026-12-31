import type {Game} from './session';
import {ease} from '../director/math';
import type {SoundEvent} from '../director/score';

export const knockTimes=[3.20,12.35,19.15] as const;
// The second hand has settled on the rail by 10.65. Let the player
// choose before the second knock, even after a long or delayed frame.
export const gestureHold=11,encoreLength=24;
export function canVisit(g:Game){
 const p=g.pair;
 return g.mode==='pair'&&p.finished&&!!p.result&&p.choice.saved&&g.watched
}
/** The trial has already ended. A courtesy in the box cannot change its receipt. */
export class Encore{
 private now=0;
 private moved:number|null=null;
 private skipped=false;
 paused=false;
 get time(){return this.now}
 private get undecided(){return this.moved===null&&!this.skipped}
 get waiting(){return this.undecided&&this.now===gestureHold}
 get finished(){return this.now===encoreLength}
 get canMove(){return !this.paused&&this.undecided&&this.now>=10}
 get movedAt(){return this.moved}
 get shift(){return this.moved===null?0:ease(this.moved,this.moved+.68,this.now)}
 get pose(){return this.now+'/'+this.shift}
 makeRoom(){
  if(!this.canMove)return false;
  this.moved=this.now;return true
 }
 skipGesture(){
  if(!this.canMove)return false;
  this.skipped=true;return true
 }
 restart(){
  if(!this.finished)return false;
  this.now=0;this.moved=null;this.skipped=false;this.paused=false;
  return true
 }
 toggle(){if(!this.finished)this.paused=!this.paused}
 advance(dt:number,cue:(id:SoundEvent)=>void){
  if(this.paused||this.waiting||this.finished||!Number.isFinite(dt)||dt<=0)return;
  const before=this.now;
  // Discard any time beyond the choice. Only explicit input starts the
  // next shot, and the final tableau stays until exit or replay.
  this.now=Math.min(this.undecided?gestureHold:encoreLength,this.now+dt);
  for(const [index,at] of knockTimes.entries())if(before<at&&at<=this.now)cue(index===2?'opera':'wood')
 }
}
