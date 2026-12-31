import {LAST_TICK,type Run,type Frame,type View} from '../contracts';
import {sampleBenchHeat,primeBenchHeat} from '../benchheat';
import {chronicleSource,type Flow} from '../director/transport';

/** Buffer belongs to one stage. Copy into the two sets of instance
 * attributes before rendering the next side. No feedback into the run. */
export function benchReading(out:Float32Array,v:View,live?:Flow,run?:Run,frame?:Frame){
 const atRest=!live&&v.era==='ruin'&&!v.device;
 const driver=live?.run??run??(atRest?chronicleSource():undefined);
 const tick=live?.frame.tick??frame?.tick??(atRest?LAST_TICK:undefined);
 if(!driver||tick===undefined)return;
 sampleBenchHeat(driver,tick,out);
 // A still for the report keeps the material damage but no light.
 // The opening rewinds the whole room. Dawn only takes the last glow.
 const scale=live?.scale??0,reverse=!!live&&!v.device&&v.time<8;
 if(scale<1)for(let k=0;k<out.length;k+=4){
  out[k]*=scale;out[k+1]*=scale;out[k+3]*=scale;
  if(reverse)out[k+2]*=scale
 }
 return out
}

/** Use the interval while opening programs link. The bounded, disposable
 * preparation is optional. A later random seek gives the same result. */
export async function prepareBenches(live?:Flow){
 if(!live||document.hidden)return;
 for(let slice=0;slice<8;slice++){
  if(primeBenchHeat(live.run,live.frame.tick,16)||document.hidden)return;
  if(slice<7)await new Promise<void>(resolve=>setTimeout(resolve,0))
 }
}
