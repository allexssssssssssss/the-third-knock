import type {Shot} from '../director/camera';
import {clamp,ease,lerp,pulse} from '../director/math';
import {DOOR_CENTER_Z,EYE_Y} from '../boxpassage/collision';

export const THRESHOLD=7.8;
// The last three cuts keep exactly the same camera and the same seat.
export const BOXCUTS=[13.54,14.49,16.94,17.89,20.42] as const;
export const END_VISION=21.31;
export const DOOR_TIME=1.22;
export const startZ=14.62;
export const guestX=10.01, runnerX=11.21;
export const guestZ=12.22,runnerZ=2.63;
export const runnerStart=1.02;
export const party={lady:[11.52,9.15,.73],usher:[11.52,7.64,2.73]} as const;
export type PassageMoment='night'|'warning'|'ashes'|'alarm';
export type VisitPose=ReturnType<typeof visitPose>;

// First tier coordinates, in metres. The door opens OUT into the passage.
// Stop outside its sweep, then walk through before turning at the carved rail.
const walkEnd=7.64;
function travel(t:number,length:number,ramp:number){
 t=clamp(t,0,length);
 const at=t<=ramp?.5*t*t/ramp:t>=length-ramp?length-ramp-.5*(length-t)**2/ramp:t-ramp/2;
 return at/(length-ramp)
}
export function visitPose(seconds:number,stable=false){
 const t=clamp(Number.isFinite(seconds)?seconds:0,0,END_VISION);
 const along=travel(t,walkEnd,.68);
 const inward=travel(t-THRESHOLD-.91,3.27,.58);
 const door=ease(THRESHOLD,THRESHOLD+DOOR_TIME,t);
 const travelM=(startZ-DOOR_CENTER_Z)*along+3.116*inward;
 const turn=ease(5.97,7.72,t);
 const moving=stable?0:pulse(0,.5,6.94,walkEnd,t)+pulse(8.72,9.16,11.52,11.96,t);
 const stride=travelM*Math.PI/.68;
 const x=lerp(10.68,7.564,inward)+.018*moving*Math.sin(stride);
 const y=EYE_Y+.011*moving*Math.sin(2*stride+.35)-.034*turn+.035*inward;
 const z=lerp(startZ,DOOR_CENTER_Z,along)+.014*inward;
 const glance=pulse(2.78,3.54,3.68,4.36,t);
 // From the door the eye lands on the velvet, crosses the occupied
 // stalls to the opposite boxes, then follows a sound up to the hoist.
 // Do not orbit or teleport across the rail on a change of year.
 const forward=ease(8.22,9.95,t);
 const stage=ease(10.70,13.11,t);
 const across=ease(14.32,18.67,t);
 const lift=ease(18.28,20.88,t);
 const dip=pulse(14.23,15.92,16.04,17.71,t);
 const angle=Math.PI/2*turn-.702*stage+.998*across+.288*lift-.13*glance;
 const slope=-.127-.10*glance-.235*turn+.25*forward-.052*stage
  -.19*dip+.237*across+.699*lift;
 // A dimming practical precedes each cut. No white frames or strobe.
 const cuts=[1.87,2.57,3.01,4.29,5.53,6.36,...BOXCUTS];
 const veil=cuts.reduce((v,c)=>Math.max(v,1-ease(0,.174,Math.abs(t-c))),0);
 const [onStage,offStage,onBoxes,offBoxes,above]=BOXCUTS;
 const flash=t>=onStage&&t<offStage||t>=onBoxes&&t<offBoxes;
 const moment:PassageMoment=t>=above||flash?'alarm':t>=1.87&&t<2.57||t>=3.01&&t<4.29?'warning':t>=5.53&&t<6.36?'ashes':'night';
 const shot:Shot={pos:[x,y,z],look:[x-Math.sin(angle),y+slope,z-Math.cos(angle)],
  fov:63+5*glance-9*turn+15*inward-4*stage+6*across-14*lift,roll:stable?0:.003*moving*Math.sin(stride)-.017*glance,
  mask:stable?0:.46*veil};
 const guestTime=Math.min(t,8.58),runnerTime=clamp(t-runnerStart,0,4.05);
 const houseTime=t>=above?0:t>=onBoxes&&t<offBoxes?120.95+(t-onBoxes)*1.29:
  t>=onStage&&t<offStage?114.8+(t-onStage)*1.46:39.27+.087*Math.min(t,10)+.77*Math.max(0,t-10);
 return {t,door,shot,houseTime,guestTime,runnerTime,moment,veil,along,inward,glance,travelM,
  guestVisible:moment==='night'&&t<8.58,runnerVisible:moment==='warning',
  actorLook:pulse(1.88,2.49,3.09,3.84,t)}
}
