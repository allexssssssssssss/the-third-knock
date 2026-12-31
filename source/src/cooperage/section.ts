import type {Quality} from '../contracts';

// Dimensions in the pump group, shared by its oak, water and the chalk mark.
// The two meshes have the same apothem. Only their angular sampling changes.
export const tank=Object.freeze({x:.72,z:.26,outer:.5625,inner:.5075,cap:.008});
export const stavesPerTank=(q:Quality)=>q==='high'?20:12;
export const waterCentre=(reserve:number)=>.20+1.02*reserve;

// Near silhouette at a lateral offset from the middle of the tank. The
// active face is the innermost of the half spaces bounding the barrel.
export function staveZ(offset:number,q:Quality){
 const n=stavesPerTank(q);
 let near=-tank.outer;
 for(let i=1;i<n/4;i++){
  const a=i*2*Math.PI/n;
  near=Math.max(near,(Math.abs(offset)*Math.sin(a)-tank.outer)/Math.cos(a))
 }
 return tank.z+near
}
