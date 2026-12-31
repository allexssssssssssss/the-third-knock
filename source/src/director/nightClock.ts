import {clamp,lerp,ramp,ease} from './math';
import {LAST_TICK,type Viewpoint} from '../contracts';

/** Paris time in the accounts. Even a specific time is a reported observation.
 * The editorial timeline holds each observation until the next cut. No clock
 * interpolation, no 60-second conversion to historical hours, no feedback. */
export const nightCues=[
 {shot:105.55,minute:1230,event:'rehearsal',source:'laloy',view:'backstage'},
 {shot:106.81,minute:1320,event:'exit',source:'employee',view:'street'},
 {shot:108,minute:1380,event:'neighbours',source:'illustration',view:'court'},
 {shot:110,minute:1395,event:'brigade',source:'lanet',view:'backstage2'},
 {shot:110.75,minute:1405,event:'alarm',source:'laloy',view:'court'},
 {shot:113.06,minute:1470,event:'orchestra',source:'lanet',view:'house'},
 {shot:115.86,minute:1485,event:'warning',source:'laloy',view:'house'},
 {shot:119,minute:1530,event:'house',source:'relative',view:'house'},
 {shot:119.35,minute:1560,event:'rescue',source:'illustration',view:'house'},
 {shot:119.65,minute:1590,event:'streetRoof',source:'laloy',view:'court3'},
 {shot:121.33,minute:1590,event:'foyer',source:'relative',view:'foyer'},
 {shot:123.25,minute:1620,event:'lamp',source:'lasalle',view:'house'},
 {shot:126.74,minute:1620,event:'ceiling',source:'lasalle',view:'foyer'},
 {shot:132,minute:1680,event:'walls',source:'illustration',view:'street'},
 {shot:135.3,minute:1710,event:'contained',source:'gazette',view:'court2'},
 {shot:138.74,minute:null,event:'dawn',source:'morning',view:'street'}
] as const satisfies readonly {shot:number;minute:number|null;event:string;source:string;view:Viewpoint}[];
export type Landmark=typeof nightCues[number];
export const NIGHT_START=nightCues[0].shot;
// This shot illustrates a possible structural sequence. There is no
// separate eyewitness hour for the specific auditorium trusses in it.
export const pumpStudy={start:111.92,end:112.98} as const;
export const atStreetPump=(t:number)=>t>=pumpStudy.start&&t<pumpStudy.end;
export const houseBreak={start:130.06,end:132.5} as const;
export const overTheHouse=(t:number)=>t>=houseBreak.start&&t<houseBreak.end;
export const DAWN=nightCues[nightCues.length-1].shot;
// Cut from night to the first daylight shot. This is a lighting cue only.
// The last timed report still belongs to the night, including on a seek.
export const morningLight=(score:number)=>score<DAWN?0:.13+.87*ease(DAWN,141.05,score);
/** The two 02:30 shots share the burning foyer and a single roof break.
 * These editorial samples drive only the view of the old fire. The table is
 * deliberately independent of the clock evidence and the trial physics. */
const fireTrack=[
 [108,0],[110,84],[114,265],[119,815],[119.65,1102],[121.33,1226],
 [123.25,1396],[125.7,1475],[132,1600],[139.9,1786],[141,1800]
] as const;
function fireTick(t:number){
 for(let i=1;i<fireTrack.length;i++){
  const a=fireTrack[i-1],b=fireTrack[i];
  if(t<=b[0])return Math.round(lerp(a[1],b[1],ramp(a[0],b[0],t)))
 }
 return LAST_TICK
}
export function nightReading(t:number){
 let index=0;
 while(index+1<nightCues.length&&t>=nightCues[index+1].shot)index++;
 const cue=nightCues[index];
 // At daybreak two sources disagree about the time of a later collapse.
 // Park the hands at the last timed report and hide them on the dial.
 const minutes=cue.minute??nightCues[index-1].minute!;
 const day=minutes<1440?28:29;
 const digits=(n:number)=>String(n).padStart(2,'0');
 const hhmm=cue.minute===null?null:digits(Math.floor(minutes/60)%24)+':'+digits(minutes%60);
 return {...cue,index,minutes,day,hhmm,hour:minutes%720*.5,minute:minutes%60*6,
  staged:t>=123.25&&t<=129.33,tick:fireTick(t)}
}
/** The split is an editorial alignment. Its left-hand chronicle begins with
 * reports of smoke. The two pre-fire observations are available in the story. */
export const chronicleTime=(fraction:number)=>108+clamp(fraction)*38;
export const recordTick=(shot:number)=>Math.ceil(clamp((shot-108)/38)*LAST_TICK);
