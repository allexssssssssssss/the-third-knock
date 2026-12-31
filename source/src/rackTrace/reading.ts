import {FPS,LAST_TICK,type Run} from '../contracts';
import {getRunTelemetry} from '../sim/telemetry';

type Lang='en';
const moments=new WeakMap<Run,number|null>();
// One fixed reference for both sides on the model's normalized qFire
// scale. A temporary dip under water can be followed by a second flare.
export function dyingTick(run:Run):number|null{
 if(moments.has(run))return moments.get(run)!;
 const series=getRunTelemetry(run)?.fire;
 let tick:number|null=null;
 if(series?.length===LAST_TICK+1&&series[LAST_TICK]<.5){
  for(let t=LAST_TICK-1;t>=0;t--){
   if(!Number.isFinite(series[t]))break;
   if(series[t]>=.5){tick=t+1;break}
  }
 }
 moments.set(run,tick);return tick
}

export function rackPercent(v:number){
 if(v>0&&v<.005)return '<1%';
 // Preserve the side of the threshold even if 49.98 rounds to 50.
 if(v>=.495&&v<.5)return '<50%';
 return Math.round(v*100)+'%'
}
const seconds=(tick:number,lang:Lang)=>(tick/FPS).toFixed(2);
export function rackNote(run:Run,lang:Lang){
 const r=getRunTelemetry(run),fuel=r?.service?.fuel[0],tick=dyingTick(run);
 if(fuel==null||tick===null)return run.input.store?
  ('The slots are empty. The crew moved the spares before the fire.'):
  ('The crew left the spares by the stage before the fire.');
 const time=seconds(tick,lang);
 return 'Stage fuel started at '+rackPercent(fuel)+'. After '+time+' s the fire stayed below 50%.'
}
export function liveRack(run:Run,tick:number,lang:Lang){
 const t=getRunTelemetry(run);
 if(!t||!Number.isInteger(tick)||tick<0||tick>LAST_TICK)return '';
 const fire=('Fire ')+rackPercent(t.fire[tick]);
 const f=t.service?.fuel[tick];
 return f==null?fire:fire+(' · Fuel ')+rackPercent(f)
}
