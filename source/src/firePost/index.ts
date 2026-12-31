import {FPS,LAST_TICK,type Run} from '../contracts';
import {RAKE_ANGLE} from '../protection/geom';
import {WATER_ANCHOR} from '../protection/water';
import {localWaterAt} from '../waterRecord';

type Lang='en';
export const postStand={x:9.08,z:-3.60};
export const postSight={x:7.95,y:.94,z:-1.89};
// A short lean around the first return. Both designs have the same route
// between these points, including on the last frame of the fire.
export const lineStand=[9.16,1.55+3.09/24,-3.09] as const;
export const lineSight={x:5.76,y:.74,z:-2.62};
const c=Math.cos(RAKE_ANGLE),s=Math.sin(RAKE_ANGLE);

// Witness points on the outboard faces of the wooden rack and the
// nearest oak stave, between the metal hoops. The skids slide sideways
// across the rake without overturning when the scenery falls.
export function postPoint(pump:boolean,fall:number){
 const f=Math.max(0,Math.min(fall,1)),a=f<=.001?0:f*f*(3-2*f);
 const x=(pump?.72:.18)-(pump?.10:.08)*a;
 const y=pump?.74:.93,z=pump?-.3025:-.665;
 return {x:WATER_ANCHOR.x+x,y:-WATER_ANCHOR.z/24+y*c-z*s,z:WATER_ANCHOR.z+y*s+z*c}
}

const seconds=(tick:number)=>(tick/FPS).toFixed(1);
export function reserveMark(fraction:number){
 if(fraction<=0)return '0%';
 if(fraction>=1)return '100%';
 if(fraction<.01)return '<1%';
 if(fraction>.99)return '>99%';
 return Math.round(100*fraction)+'%'
}

export function postNote(run:Run,language:Lang){
 const state=localWaterAt(run,LAST_TICK);
 if(!state)return 'Water readings are unavailable.';
 if(!state.installed)return 'Buckets and a hook stood here. The stage had no pump.';
 if(!state.activeTicks)return 'The pump was fitted but delivered no water in the first minute.';
 const span=seconds(state.activeTicks);
 const took='Water flowed for '+span+' s. ';
 if(state.depletedTick!==null){
  const at=seconds(state.depletedTick);
  return took+('The tank ran dry '+at+' s into the fire.')
 }
 return took+('Water left · ')+reserveMark(state.remaining)+'.'
}

// The last positive draw can also empty the tank. The next frame is
// the first with the rocker at rest. Exterior response is independent.
export function postLive(run:Run,tick:number,language:Lang){
 const m=localWaterAt(run,tick);
 if(!m)return 'No reading';
 if(!m.installed)return 'Buckets · no pump';
 if(m.depleted)return m.pumping?('Last stroke · tank empty'):
  ('Tank empty · pump stopped');
 const fill=reserveMark(m.remaining);
 if(m.pumping)return ('Pumping · tank ')+fill;
 return ('Pump idle · tank ')+fill
}
