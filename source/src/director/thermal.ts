import type {Flow} from './transport';
import type {Weather} from './air';
import {SITE} from '../contracts';
import {instrument} from '../engineering/instrument';
import {clamp,ease} from './math';

/** Three visible samples of Planck's spectrum, normalized at 620 nm. These are
 * colours for the light rig, not inferred temperatures of the real building.
 * The solver's heat, dose and source are dimensionless and never read back. */
export function incandescent(p:number):[number,number,number]{
 const temperature=850+1480*clamp(p);
 const planck=(nm:number)=>1/(Math.pow(nm/620,5)*Math.expm1(14387769/(nm*temperature)));
 const red=planck(620);
 return [1,planck(542)/red,planck(456)/red]
}
export type Thermal={
 stage:number;hall:number;roof:number;fire:number;escape:number;direct:number;
 spread:number;runout:number;burn:number;char:number;edge:number;box:number;
};
const fourth=(v:number)=>v*v*v*v;
/** Fire is the source term. A surface may still emit while the source is
 * decaying. Dose is irreversible but no longer emits when the surface cools. */
export function reading(flow:Flow):Thermal{
 const {frame:f,run,scale}=flow;
 const m=instrument(run,f.tick),s=f.zones.stage,h=f.zones.hall,r=f.zones.roof;
 const opening=clamp(m.effectiveM2/(run.input.portalWidth*SITE.portalHeight));
 const escape=opening*(1-.42*h.smoke);
 const stage=scale*fourth(s.heat),hall=scale*fourth(h.heat),roof=scale*fourth(r.heat);
 const fire=m.fire*scale;
 const direct=escape*(.91*fire+.49*stage);
 // A hot smoke layer alone cannot set the whole auditorium alight.
 const burn=scale*ease(.24,.72,h.heat)*ease(.28,4.72,h.dose)*ease(.016,.27,m.fire);
 const spread=ease(.04,.81,s.heat)*(.33+.67*ease(.0,2.3,s.dose));
 const runout=ease(.46,12,h.dose)*ease(.21,.7,h.heat);
 const edge=scale*ease(.24,.77,s.heat)*ease(0,.12,m.breach);
 return {stage,hall,roof,fire,escape,direct,spread,runout,burn,
  char:ease(.17,3.1,s.dose),edge,box:clamp(m.box)}
}
export function expose(w:Weather,f:Flow,q:Thermal){
 w.fire=q.fire;w.burn=q.burn;w.t=f.phase;
 w.haze=f.frame.zones.stage.smoke*f.scale;
 w.smoke=f.frame.zones.hall.smoke*f.scale;
 w.glow=clamp(q.roof*2.16+q.hall*.38);
}
