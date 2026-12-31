import {FPS,LAST_TICK,type View} from '../contracts';
import {ease} from './math';

/** A trial has one clock for both sides of the comparison. The instant
 * when a verdict is recorded has no bearing on sunrise. Inspection lights
 * on a printed plate and the score of the historical film are separate. */
export const liveNight=(v:Readonly<View>)=>!!v.device&&(v.era==='night'||v.era==='ruin');
export const sunriseAt=(tick:number)=>ease(.91,1,tick/LAST_TICK);
export const modelMorning=(v:Readonly<View>)=>sunriseAt(v.time*FPS);
const damage=(v:Readonly<View>)=>ease(.28,.90,Math.min(v.fall.hall,v.fall.roof));

/** The loss of practical lighting follows a physical opening. The cold
 * tint of the burnt walls needs both the damage and the common dawn. */
export const exposureLoss=(v:Readonly<View>)=>liveNight(v)?
 damage(v):Number(v.era==='ruin');
export const ashWash=(v:Readonly<View>)=>liveNight(v)?
 exposureLoss(v)*modelMorning(v):Number(v.era==='ruin');

// Panels and their timber backing belong to the same destroyed bay. The
// night route runs the same visual loss over its own, longer collapse.
// An isolated broken stage or the reversed cold open cannot strip the room.
export function stripLoss(v:Readonly<View>){
 if(v.era==='ruin')return 1;
 if(v.era!=='night'||(!v.device&&v.time<8))return 0;
 return damage(v)
}
