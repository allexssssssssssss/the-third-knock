import {LAST_TICK,type Run,type Zone} from '../contracts';
import {DOSE_LOST,DOSE_REPAIRABLE,roofExchange} from '../sim';
import {instrument} from '../engineering/instrument';
import {fractureAt} from '../kinetics';

export interface Moment{tick:number;kind:'loss'|'peak'}
const landmarks=new WeakMap<Run,Map<Zone,Moment>>();

/** A lost member has a logged release. Otherwise the landmark is the
 * earliest peak temperature in the finite experiment. Never extrapolate. */
export function landmark(r:Run,z:Zone){
 let book=landmarks.get(r);
 if(!book){book=new Map();landmarks.set(r,book)}
 const found=book.get(z);if(found)return found;
 const loss=r.events.find(e=>e.kind==='lost'&&e.zone===z);
 let t=loss?.tick??0;
 if(!loss){
  let peak=r.at(0).zones[z].heat;
  for(let i=1;i<=LAST_TICK;i++){
   const h=r.at(i).zones[z].heat;
   if(h>peak){peak=h;t=i}
  }
 }
 const m:Moment={tick:t,kind:loss?'loss':'peak'};
 book.set(z,m);return m
}

export function structureAt(r:Run,t:number,z:Zone){
 const f=r.at(t),v=f.zones[z],ex=roofExchange(r,f.tick);
 const meter=instrument(r,f.tick);
 return {tick:f.tick,zone:z,frame:f,fire:meter.fire,cloth:meter.breach,
  fall:fractureAt(r,f.tick).fall,ex,heat:v.heat,dose:v.dose,
  limit:DOSE_LOST[z],warning:DOSE_REPAIRABLE[z],damage:v.damage,moment:landmark(r,z)}
}
