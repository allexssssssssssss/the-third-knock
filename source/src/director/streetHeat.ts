import {FPS,LAST_TICK,type Run,type Frame} from '../contracts';
import {getRunTelemetry} from '../sim';
import {clamp,ease} from './math';
import {screenTime} from './score';
import {reading} from './thermal';

// City ladders must be up before any water leaves their nozzles. The
// household pump has no control over these external lines.
export const cityWater=(attack:number,after:number)=>attack*ease(.32,.5,attack)*(1-after);
export const fadeAtDawn=(tick:number)=>ease(.902,1,tick/LAST_TICK);

/** Reach in seconds of free flight, shared by the water and the arrival
 * check. It measures available range and is not the age of a hot impact. */
export function streamReach(power:number):number{
 const p=clamp(power);
 return p<.5?.41*Math.sqrt(2*p):.41+2.38*Math.sin(Math.asin(2*p-1)/3);
}

/** Current exterior signals only. For the chronicle, shot is the score
 * position. No geometry, collapse schedule, street construction or replay. */
export function streetHeat(run:Run,f:Frame,tick:number,shot?:number){
 const time=shot===undefined?tick/FPS:screenTime(shot);
 const thermal=reading({frame:f,run,phase:time,scale:1});
 const after=shot===undefined?fadeAtDawn(tick):ease(133.05,140.2,shot);
 const attack=shot===undefined?getRunTelemetry(run)!.service?.response[tick]??0:ease(110.04,111.67,shot);
 // Ladders and lines remain at the entrance when the streams stop.
 const water=cityWater(attack,after);
 const fresh=ease(.012,.15,thermal.fire)*(1-after);
 const stage=clamp(thermal.fire*1.04)*fresh;
 const hall=thermal.burn*fresh;
 const roof=clamp((.57*hall+.62*thermal.roof)*ease(.31,.62,f.zones.roof.heat))*fresh;
 // A wood surface cools after the open flame dies. Only measured heat and
 // dose feed this lighting cue. An irreversible damage flag cannot glow.
 const ember=(zone:'stage'|'roof')=>{
  const z=f.zones[zone];
  return ease(.256,.59,z.heat)*ease(.12,1.5,z.dose)*(1-after)
 };
 const embers={stage:ember('stage'),hall:ember('roof')};
 return {time,after,attack,water,heat:{stage,hall,roof},embers}
}
