import {LAST_TICK,type View,type Run,type Frame,type StreetPlace} from '../contracts';
import {getRunTelemetry} from '../sim';
import {DOSE_LOST,NORM_VOLUME} from '../sim/constants';
import type {StreetState} from '../street';
import {ease,lerp} from './math';
import {releaseTimes} from './fracture';
import {annexState} from './galleryStage';
import {chronicleSource} from './transport';
import {nightReading,morningLight,houseBreak,overTheHouse,atStreetPump,pumpStudy} from './nightClock';
import {streetHeat} from './streetHeat';
export {cityWater,fadeAtDawn} from './streetHeat';
import {screenTime} from './score';

export type StreetSource={view:View;run?:Run;frame?:Frame};
export type StreetReading=StreetState & {sideSmoke:number;water:number;twilight:number;strain:Record<'stage'|'hall',number>;embers:{stage:number;hall:number};release:{stage:number;hall:number}};
const clear={stage:0,hall:0,roof:0};
/** Exterior only. No new fire, water or construction parameters enter the run.
 * The household pump never drives the city's hoses. */
export function streetAt(source:StreetSource):StreetReading{
 const {view:v,run,frame}=source,t=v.time;
 if(!run&&t<108){
  const sunset=ease(35,39,t),age=ease(40,65,t),closing=t>=105.55;
  return {time:screenTime(t),day:closing?.009:lerp(1,.072,sunset),twilight:closing?0:sunset,build:Math.max(.069*ease(25.06,27.7,t),v.build),
   age,strain:{stage:0,hall:0},embers:{stage:0,hall:0},release:{stage:-1,hall:-1},lamps:closing?.61:ease(36.8,38.61,t),attack:0,heat:clear,smoke:clear,fall:clear,soot:clear,
   foyer:{heat:0,soot:0,fall:0},sideSmoke:0,water:0}
 }
 const history=!run,r=run??chronicleSource(),tick=run?frame?.tick??0:nightReading(t).tick;
 const f=r.at(tick),track=getRunTelemetry(r)!;
 // The staged chronicle expands the break above the house. Experimental
 // timing stays locked to the two independent support failures.
 const failures=releaseTimes(v,run,frame);
 const release=history?{stage:screenTime(t)-screenTime(119.65),hall:screenTime(t)-screenTime(houseBreak.start)}:
  {stage:failures.stage,hall:failures.roof};
 // A slight elastic silhouette in the last part of the dose range. The
 // branch carries no knowledge of a future failure. Framing and magnitude
 // of the warning are conjectural and never enter the thermal solver.
 const strain=history?{stage:ease(-3.2,0,release.stage),hall:ease(-4.1,0,release.hall)}:{
  stage:ease(.78,1,f.zones.stage.dose/DOSE_LOST.stage),
  hall:ease(.78,1,f.zones.roof.dose/DOSE_LOST.roof)
 };
 const gallery=annexState('foyer',source);
 const {time,after,attack,water,heat,embers}=streetHeat(r,f,tick,history?t:undefined);
 const day=history?.83*morningLight(t):.89*ease(.91,1,tick/LAST_TICK);
 const lamps=history?.32*(1-ease(108,111,t)):.32*(1-ease(72,315,tick));
 const decay=1-.93*after;
 const dilution=(mass:number)=>mass/(.75+mass);
 const smoke={
  stage:decay*dilution(track.massStage[tick]/NORM_VOLUME.stage),
  hall:decay*dilution(track.massHall[tick]/NORM_VOLUME.hall),
  roof:decay*dilution(track.massRoof[tick]/NORM_VOLUME.roof)
 };
 return {time,embers,release,strain,build:1,age:1,day,twilight:0,lamps,attack,water,heat,smoke,soot:v.soot,fall:v.fall,
  foyer:{heat:gallery.glow,fall:gallery.collapse,soot:gallery.soot},sideSmoke:gallery.smoke*decay}
}
export const outsideLens=(place:StreetPlace,index:number)=>place==='street'?[0,4,2,12,13,14,15][index]:[3,8,5,1,9,10][index];
/** Insert boundaries avoid every manual gate and all three contact frames.
 * The street and the proscenium share the score, including backward seeks. */
export function streetCut(t:number,steady:boolean){
 const cue=(index:number,from:number,to:number,path:number,mask=0)=>
  ({index,track:steady?0:path*ease(from,to,t),mask});
 if(t>=25.06&&t<27.93)return cue(1,25.06,27.93,1.6);
 if(t>=32.46&&t<36.93)return cue(6,32.46,36.93,3.27);
 if(t>=38.46&&t<41.17)return cue(0,38.46,41.17,.74,1-ease(38.46,38.83,t));
 if(t>=106.81&&t<108)return cue(0,106.81,108,.62);
 if(atStreetPump(t))return cue(12,pumpStudy.start,pumpStudy.end,1);
 if(t>=110.75&&t<pumpStudy.start)return cue(3,110.75,pumpStudy.start,1.04);
 if(t>=119.65&&t<121.34)return cue(5,119.65,121.34,1.15);
 if(t>=122.37&&t<123.18)return cue(7,122.37,123.18,.51);
 if(overTheHouse(t))return cue(10,houseBreak.start,houseBreak.end,1.54);
 if(t>=houseBreak.end&&t<133.8)return cue(11,houseBreak.end,133.8,.55);
 if(t>=138.74&&t<141.07)return cue(0,138.74,141.07,.17);
 return null
}
