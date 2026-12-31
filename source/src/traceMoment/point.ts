import type {Run} from '../contracts';
import * as hall from '../afterTrace';
import * as wing from '../annexTrace';
import {getRunTelemetry} from '../sim/telemetry';

type Point={x:number;y:number;z:number};
const lamp=hall.traces.find(t=>t.id==='lamp')!;
const beam=hall.traces.find(t=>t.id==='beam')!;
const panel=wing.traces.find(t=>t.id==='foyer-slab')!;

/** The same inspection surface, sampled on the rendered tick. No camera
 * easing or state carried between sides. Other traces keep a free view. */
export function traceFocus(id:string,run:Run,tick:number):Point|null {
 if(id==='lamp'||id==='beam')return hall.positionTrace(id==='lamp'?lamp:beam,run,tick);
 if(id!=='foyer-slab'||!run.input.period||!getRunTelemetry(run))return null;
 const {x,y,z}=wing.positionTrace(panel,run,tick);
 return {x,y,z}
}
