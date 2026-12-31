import type {Group,Object3D} from 'three';
import type {Quality,Run,View} from '../contracts';
import {drawSegment} from '../firePost/chalk';
import {createPumpJet,pumpLoad} from './pumpJet';
import {createStageWatch} from '../stageWatch';

/** One local worker. The city brigade outside has its own, later clock.
 * Absolute time matters here: the player can reverse or alternate runs on
 * every frame. Read the actual rocker after the equipment has been posed. */
export class StageAttack {
 private jet?:ReturnType<typeof createPumpJet>;
 private worker?:ReturnType<typeof createStageWatch>;
 constructor(private scene:Object3D,private equipment:Group,private quality:Quality){}
 hide(){
  if(this.worker)this.worker.root.visible=false;
  if(this.jet)this.jet.root.visible=false
 }
 apply(v:View,run:Run,tick:number,history:ArrayLike<number>){
  const shot=drawSegment(run);
  if(!shot||v.era!=='night'||v.fall.stage>.35){this.hide();return}
  const attendance=Math.min(1,1+(tick-shot.full-1)/60,1-(tick-shot.empty)/48);
  if(attendance<=0){this.hide();return}
  if(!this.worker){
   const bar=this.equipment.getObjectByName('water_pump_rocker') as Group;
   this.worker=createStageWatch(bar.parent as Group,bar,this.quality);
   this.jet=createPumpJet(this.scene,bar.parent!,this.quality)
  }
  this.worker.apply(v.time,pumpLoad(history[tick]??0),attendance);
  this.jet!.apply(tick,history)
 }
 dispose(){
  this.jet?.dispose();this.worker?.dispose()
 }
}
