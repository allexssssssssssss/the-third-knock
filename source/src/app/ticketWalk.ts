import {FPS,LAST_TICK,type Run} from '../contracts';
import {traceMoment} from '../traceMoment';

const stops={
 post:{ru:'К насосу',en:'Walk to the pump'},
 beam:{ru:'К брусу занавеса',en:'Walk to the curtain beam'},
 notch:{ru:'К поручню ложи',en:'Walk to the box rail'},
 lamp:{ru:'К люстре',en:'Walk to the chandelier'}
} as const;
export type Stop=keyof typeof stops;
export const stopLabel=(stop:Stop)=>stops[stop];

// Read the two signed trials. Never infer a decision from the cost, the
// current ledger, or a particular seed. A stop suggests a place to look,
// not a causal explanation for a whole set of decisions.
export function firstStop(base:Run,own:Run):Stop|null{
 const a=base.at(LAST_TICK),b=own.at(LAST_TICK);
 if(own.input.water==='pump'&&own.input.water!==base.input.water)return 'post';
 if(a.gapM.toFixed(2)!==b.gapM.toFixed(2)&&traceMoment('beam',own,'en'))return 'beam';
 if(a.zones.hall.damage!==b.zones.hall.damage&&traceMoment('notch',own,'en'))return 'notch';
 if(a.zones.roof.damage!==b.zones.roof.damage)return 'lamp';
 return null
}

export function pairedNote(stop:Stop,base:Run,own:Run,lang:'ru'|'en'){
 const a=base.at(LAST_TICK),b=own.at(LAST_TICK);
 const ru=lang==='ru',n=(v:number)=>v.toFixed(2).replace('.',ru?',':'.');
 const smoke=own.smokeTick;
 if(stop==='notch'&&smoke!==null&&smoke===base.smokeTick&&
    a.zones.hall.damage==='lost'&&b.zones.hall.damage==='repairable'){
  const time=n(smoke/FPS);
  return ru?`Дым пришёл в ложу через ${time} с в обоих проектах. В базовом зал утрачен. Ваш можно отремонтировать.`:
   `In both designs, smoke reached this box after ${time} s. The base hall was lost. Yours can be repaired.`
 }
 if(stop==='beam'&&a.gapM>=.01&&b.gapM>=.01){
  const before=n(a.gapM),after=n(b.gapM);
  const gap=ru?`Самая узкая щель под брусом. В базе ${before} м, у вас ${after} м.`:
   `Minimum gap under the beam. Base ${before} m. Yours ${after} m.`;
  if(smoke===null||smoke>LAST_TICK)return gap;
  return gap+(ru?` Дым в ложе через ${n(smoke/FPS)} с.`:` Smoke reached your box after ${n(smoke/FPS)} s.`)
 }
 return null
}
