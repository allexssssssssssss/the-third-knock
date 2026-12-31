import {clamp,ease} from '../director/math';

/** A short wipe of one of two patches of plaster. Keep marks for this
 * inspection only. They are never written back into either fire. */
export type Patch=0|1;
export class ClothMotion {
 private done:[boolean,boolean]=[false,false];
 private time=0;
 private held=false;
 side:Patch|null=null;
 get moving(){return this.side!==null}
 get dragging(){return this.held}
 has(p:Patch){return this.done[p]}
 // Clear the ends of the stroke before lifting the cloth.
 amount(p:Patch){return this.side===p?clamp((this.time-.37)/.54):Number(this.done[p])}
 get reach(){return this.moving?ease(0,.35,this.time)*(1-ease(.93,1.30,this.time)):0}
 get press(){return this.moving?ease(.30,.39,this.time)*(1-ease(.90,.99,this.time)):0}
 take(p:Patch,still:boolean){
  if(this.done[p])return;
  if(this.held&&p===this.side){
   this.held=false;
   if(still)this.finish();
   return
  }
  this.finish();
  if(still){this.done[p]=true;return}
  this.side=p;this.time=p===0?-.18:0
 }
 /** Only the second patch accepts a drag. A cancelled gesture leaves
  * the strip and the plaster as they were before the initial press. */
 preview(value:number){
  if(!Number.isFinite(value)||this.done[1]||!this.held&&this.moving)return false;
  this.side=1;this.held=true;this.time=.37+.54*clamp(value);return true
 }
 cancel(){
  if(!this.held)return false;
  this.held=false;this.side=null;this.time=0;return true
 }
 finish(){
  if(this.cancel()||this.side===null)return;
  this.done[this.side]=true;this.side=null;this.time=0
 }
 advance(dt:number){
  if(this.held||!this.moving||dt<=0||!Number.isFinite(dt))return false;
  this.time+=dt;
  if(this.time>=1.30)this.finish();
  return true
 }
}
