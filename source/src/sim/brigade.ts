import {FPS,type Measures} from '../contracts';
import type {ThermalState} from './thermal';

/** Illustrative relative rates. No real discharge, ignition temperature,
 * material certification or building safety time can be read from this.
 * The pump is extra equipment, never a claim that no one fought the fire. */
export type Attack={
 available:number;reserve:number;water:number;outside:number;wall:number;clock:number;
};
const sat=(a:number)=>Math.max(0,Math.min(1,a));
export function brigade(i:Measures):Attack{
 return {available:i.store?.59:1,reserve:i.water?1:0,water:0,outside:0,wall:i.attic?1:0,clock:0}
}
const dt=1/FPS;
export function release(s:ThermalState,r:Attack,tick:number,air:number,jitter:number){
 // Same ignition and draft until there is an actual difference in available
 // fuel, early water on the source or attic transmission.
 const prev=s.qFire;
 const t=tick*dt;
 r.clock=t;
 // The local line has a finite cistern. A spent line cannot keep a
 // partially suppressed source down if the opening still feeds it.
 const draw=Math.min(r.reserve,sat((t-8.4)/2.2)*dt*(.035+.019*prev));
 r.reserve=Math.max(0,r.reserve-draw);r.water=draw/dt;
 // All branches share a late, sustained exterior response. This represents
 // a final fire attack in the compressed night, not a scripted win or loss.
 r.outside=sat((t-46)/7.7);
 const fuel=s.fuel;
 const limiting=sat(fuel/.084);
 const drive=air*(1-r.outside);
 const target=(.08+.92*air)*limiting;
 const growth=.24*drive*Math.max(0,target-prev)*jitter;
 const decay=(1-air)*.18+3.72*r.water+.76*r.outside;
 const burnout=.64*(1-limiting);
 const demand=sat(prev+dt*(growth-(decay+burnout)*prev));
 const dq=Math.min(fuel,demand*dt*.0218);
 s.fuel=Math.max(0,fuel-dq);
 s.qFire=s.fuel<=1e-9?0:demand
}
/** A well-supplied attack cools the source, not every room in the theatre. */
export const wetCooling=(a:Attack)=>1.32*a.water+.17*a.outside;
