import {PLACES,roomOf,type Room} from '../contracts/room';

/** Dimensionless stage dressing and furnishing terms. The reference trajectory
 * already contains both full loads. Never apply a discount to the ignition,
 * the shutter or to the tracer itself. These relative weights are invented. */
export function contents(i:Readonly<Partial<Room>>){
 const {drape,seating,aisles}=roomOf(i);
 const upholstery={velvet:1,cane:.54,oak:.73}[seating];
 const stalls=upholstery*PLACES[aisles]/PLACES.centre;
 const cloth={grand:1,short:.58,stored:0}[drape];
 return {stalls,cloth}
}
export type Contents=ReturnType<typeof contents>;

// In the reference room local furnishings sustain part of the accumulated heat.
// Missing material removes that contribution only after local heating begins.
export function secondary(heat:number,fraction:number){
 return (1-fraction)*Math.max(0,heat-.105)*.102
}
export function dressing(heat:number,fraction:number){
 return 1-(1-fraction)*.32*Math.min(1,Math.max(0,(heat-.145)/.18))
}
