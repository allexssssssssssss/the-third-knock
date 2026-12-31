import {SITE} from '../contracts';
import {HALL_PLAN as plan} from '../theatre/geometry';
import {clamp,ease,lerp} from './math';

/** A first-tier working plan, in metres. Only the paper is rotated relative to
 * the lens. The carpenter describes the back arc and comes down the same
 * straight flank that carries the permanent cut, without a second animation. */
export const arcEnd=.81*Math.PI;
const slant=.135,cos=Math.cos(slant),sin=Math.sin(slant);
export function paperPoint(x:number,z:number,aspect:number){
 const k=Math.min(.0243,.0339*aspect),d=z-9.38;
 return {x:.5+(cos*x+sin*d)*k/aspect,y:.45+(cos*d-sin*x)*k}
}
export const lastStroke=(t:number)=>ease(28,29.52,t);
export function railPoint(progress:number){
 const angle=arcEnd*(1-clamp(progress/.815));
 if(progress>=.815)
  return {x:plan.baseHalfWidth,z:lerp(plan.centerZ,SITE.notch[2],clamp((progress-.815)/.185))};
 return {x:Math.cos(angle)*plan.baseHalfWidth,z:plan.centerZ+Math.sin(angle)*plan.rearRadiusZ}
}
export function penOnPlan(t:number,aspect:number){
 const u=railPoint(lastStroke(t));
 return paperPoint(u.x,u.z,aspect)
}

/** The black camera cut is covered by the same drawing. By the time the
 * scaffold is exposed each line belongs to the actual camera, even on a seek. */
export const unfold=(t:number)=>ease(29.82,30.57,t);
export const setOutVisible=(t:number)=>t>=27.93&&t<32.46;

// In a narrow portrait projection the first box otherwise falls off the
// right edge of the frame. Protect it only on the shot facing the portal.
export const workingCentre=(aspect:number)=>Math.max(.21,Math.min(.5,.749-.230/Math.max(.1,aspect)));
