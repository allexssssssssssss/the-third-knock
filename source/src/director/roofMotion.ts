import {clamp,ease,lerp} from './math';
import {variation} from '../street/kit';

export type Cover='stage'|'hall';
export const roofs={
 stage:{start:-33,span:24.6,masonry:21.96,rise:6.5},
 hall:{start:-6.6,span:26.4,masonry:20.29,rise:7.2}
} as const;
export const half=14.46;
export type Strip={
 cover:Cover;side:number;bay:number;z:number;length:number;depth:number;originX:number;originY:number;
 angle:number;delay:number;seed:number;anchor:boolean;ridge:boolean;bearing:number;
 edge:number;bell:number;drag:number;stopped:boolean;
};
const g=9.81;
// Times relative to the *local* loss tick. Two separate, asymmetric tears.
// The rear block opens towards the stage door, the house towards the street.
// Bearings, failure pattern and restraints are staged, never inputs to the run.
const breaks={
 hall:[[1.99,1.52,.88,.21,.48,.83,1.21,1.69,2.12],[2.16,1.62,1.09,.55,.34,.59,1.33,1.56,1.97]],
 stage:[[1.94,1.39,1.01,.61,.43,.33,.88,1.31,1.72],[2.08,1.75,1.22,.84,.36,.17,.58,1.14,1.67]]
};
export function frameTime(z:number,cover:Cover,side:number){
 const r=roofs[cover],u=clamp((r.start-z-.54)/(r.span-1.08))*8;
 const path=breaks[cover][side>0?1:0],i=Math.min(7,Math.floor(u));
 return lerp(path[i],path[i+1],u-i)
}
export function strip(cover:Cover,side:number,i:number,j:number,n:number):Strip{
 const {start,span,rise,masonry}=roofs[cover],x=j/4,depth=span/n;
 const z=start-(i+.5)*depth,bay=Math.floor(i*8/n);
 // Sample the same macro texture at either quality. Neighbouring sheets
 // share a batten, but can peel away separately when the nails let go.
 const row=Math.floor((i+.5)*16/n),key=side*127+(cover==='stage'?17:47);
 const seed=variation(i*91+j*15+key),bell=variation(row*37+key),drag=variation(row*47+key+94);
 const edge=Math.min(start-z,z-start+span);
 const delay=frameTime(z,cover,side)+.045+.48*(1-x)+.24*bell+.135*seed;
 const stopped=edge<=.54+depth*.5&&j<=Math.min(3,Math.floor(4*variation(key+(i<n/2?2:11))))&&j>0;
 return {cover,side,z,bay,seed,delay,angle:Math.atan2(rise,half),anchor:j===0,ridge:j===3,depth,edge,bell,drag,stopped,
  length:Math.hypot(half,rise)*.25,originX:half*(1-x),originY:masonry+.326+rise*x,bearing:x}
}
export type Motion={x:number;y:number;z:number;angle:number;twist:number;fracture:number;drop:number};
export const pose=():Motion=>({x:0,y:0,z:0,angle:0,twist:0,fracture:0,drop:0});

/** Evaluate at absolute time, including the reverse pass. Each free patch
 * inherits linear and angular velocity from its short hinge. Contact is
 * with the standing wall plate, a gable frame or the pile on the floor. */
export function placeStrip(p:Strip,t:number,out:Motion,strain=0){
 const {originX,originY,side,z,length,delay,bearing,seed,bell,edge,drag}=p;
 const d=Math.max(0,t-delay),l=length*.5;
 const hingeLoad=ease(Math.max(0,delay-.98),delay,t);
 const flex=lerp(.32*strain,1,hingeLoad)*ease(.6,3.6,edge);
 const bend=(.51+.55*bell)*flex;
 const pitch=p.angle-.115*bearing*flex;
 const y0=originY-bend*bearing*bearing;
 const alpha=3*g*Math.cos(pitch)/(2*length);
 out.fracture=ease(0,.45,d);
 if(p.anchor||p.stopped){
  // The end frames carry a few remnants, and the curled eaves are still
  // fixed to their wall plate. Do not leave a uniform fringe at the apex.
  const torn=p.stopped?.033+.082*seed:edge<1.1?.055*seed:
    (.18+.85*ease(.06,.8,drag)+.66*bell+.24*seed)*ease(.64,2.62,edge);
  const limit=Math.sqrt(2*torn/alpha);
  const age=Math.max(0,d-limit);
  const recoil=Math.min(.114,.18*torn)*Math.sin(age*10.68)*Math.exp(-age*3.42)*(1-ease(.9,1.32,age));
  out.angle=pitch-alpha*.5*Math.min(d,limit)**2+recoil;
  out.twist=out.fracture*(seed-.5)*.27;
  out.x=side*(originX-l*Math.cos(out.angle));out.y=y0+l*Math.sin(out.angle);
  out.z=z;out.drop=0;return out
 }
 const hinge=.212+.213*bell+.076*seed;
 const h=Math.min(d,hinge),a=pitch-.5*alpha*h*h;
 const x0=originX-l*Math.cos(a),centerY=y0+l*Math.sin(a);
 const velocity=l*Math.cos(a)*alpha*h;
 const ground=.92+.23*seed+.153*bearing;
 const touch=(Math.sqrt(velocity*velocity+2*g*(centerY-ground))-velocity)/g;
 const free=clamp(d-hinge,0,touch);
 const impact=Math.max(0,d-hinge-touch);
 const rest=ease(touch-.49,touch,free);
 // The horizontal component is the derivative of the hinged centre
 // on the release frame. The normal impulse acts across the batten.
 const drift=l*Math.sin(a)*alpha*h*free;
 const kick=impact>=.62?0:Math.sin(impact*17.9)*Math.exp(-impact*4.8)*(1-ease(.45,.62,impact));
 out.x=side*(x0-drift);out.y=centerY-velocity*free-.5*g*free*free+Math.abs(kick)*.23;
 const delta=(.76*seed+.48*drag-.62)*Math.min(1,edge*.51);
 out.z=z+delta*free;
 out.angle=(a-alpha*h*free-.28*drag*free*free)*(1-rest)+.109*kick;
 out.twist=(seed-.5)*1.5*free*(1-rest)+.13*kick;
 out.drop=free;
 return out
}
export function openingAt(t:number,cover:Cover,z:number,side:number){
 return ease(.43,1.25,t-frameTime(z,cover,side))
}
