/** Visibility in the local fire pass. A little visible flame can precede
 * the .12 sustained-fire landmark. Neither threshold drives the fire. */
export const VISIBLE_TONGUE=.018;
export const SUSTAINED_FLAME=.12;
export const SMOKE_READING=.08;

export const roomFirePower=(glow:number,fall:number,band=0)=>
 glow*(band===0?1:band===1?.73:.54)*(1-.51*fall);
export const roomFireVisible=(sample:{glow:number;collapse:number})=>
 roomFirePower(sample.glow,sample.collapse)>VISIBLE_TONGUE;
