import {PASSAGE_COUNT,PASSAGE_MIN_Z,PASSAGE_MAX_Z} from '../passageair';
import {clamp} from '../director/math';

/** The observer reads the same pair of cell centres used by the lens. */
export function passageAt(field:Float32Array,z:number,channel:0|1|2|3){
 const pos=clamp((z-PASSAGE_MIN_Z)*PASSAGE_COUNT/(PASSAGE_MAX_Z-PASSAGE_MIN_Z)-.5,0,PASSAGE_COUNT-1);
 const i=Math.floor(pos),a=field[4*i+channel],b=field[4*Math.min(PASSAGE_COUNT-1,i+1)+channel];
 return a+(b-a)*(pos-i)
}
