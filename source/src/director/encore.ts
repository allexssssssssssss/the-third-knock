import type {Shot} from './camera';
import {returnToRail} from './camera';
import {ease,clamp} from './math';
import {knockTimes} from '../app/encore';

export type BoxTake={time:number,shift:number,close:boolean,dimmer:number,lift:number,beat:number};
export function boxTake(time:number,shift:number,stable=false):BoxTake{
 const close=time>=6&&time<14.5||time>=22.35;
 let beat=0;
 for(const when of knockTimes){
  const dt=time-when;
  if(dt>=0&&dt<.52)beat=(1-ease(.03,.52,dt))*Math.sin(dt*24)
 }
 const dimmer=.27*ease(3.2,5.75,time)+.50*ease(12.35,15.78,time)+.23*ease(18.64,19.08,time);
 return {time,shift:clamp(shift),close,dimmer,lift:ease(19.2,21.3,time),beat:stable?0:beat}
}
export function boxShot(v:BoxTake,aspect:number,stable=false):Shot{
 const {time:t,beat}=v,narrow=1-ease(.52,1.3,aspect);
 // Both visits to the rail use the same eye. First velvet behind the
 // two hands, then the open stage and its little figure between them.
 if(v.close)return {...returnToRail(3.8),pos:[7.6,4.319,5.712],look:[7.211,4.104,5.28],fov:37};
 if(t<2.6){
  const lean=stable?0:ease(.1,2.7,t);
  return {pos:[7.71,4.49,6.20],look:[0,4.16-.46*narrow+.29*lean,2.18+.8*narrow-.67*lean],
   fov:58-3.1*lean,roll:.0016*beat,mask:0}
 }
 if(t>=19.24){
  const lean=stable?1:ease(19.35,22.2,t);
  return {pos:[7.37,4.47,5.56],look:[-.03-.03*lean,2.05-.39*lean,-3.04-.07*lean],fov:33-6*lean,roll:.0016*beat,mask:0}
 }
 if(t<16.96){
  const lean=stable?0:t<6?ease(2.6,6,t):ease(14.5,17,t);
  return {pos:[7.33,4.86,5.57],look:[-.4+.5*lean,1.14-.29*lean,6.85+.36*lean],
   fov:56-4.1*lean,roll:.0014*beat,mask:0}
 }
 // A long lens from the same box. The glowing screen of seat 41 is tiny
 // in the wide shot. Hold still for a breath after it goes dark.
 return {pos:[7.44,4.8,5.48],look:[1.60,.19,6.51],fov:17.2+narrow*9,frameHeight:1,roll:0,mask:0}
}
