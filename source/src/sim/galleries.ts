import {FPS,LAST_TICK,galleryViews,type Run,type GalleryPlace} from '../contracts';
import {getRunTelemetry,type RunTelemetry} from './telemetry';
import {NORM_VOLUME} from './constants';
import {roomFirePower,SUSTAINED_FLAME,VISIBLE_TONGUE,SMOKE_READING} from './gallerySignal';

/**
 * Three one-way observation paths, outside the original compartment solver.
 * A path samples a dilute trace of the air upstream. It represents no physical
 * volume, removes no smoke from the main ledger and never drives its outcome.
 * The joint signal at the vestibule goes through one extra stage of mixing.
 * All coefficients, clearances and thresholds are dimensionless inventions.
 */
export const rooms=galleryViews;
export type Gallery=GalleryPlace;
type Parameters={lag:number;exchange:number;vent:number;thermal:number;cool:number;onset:number;flameStart:number;loss:number};
const parameters:Record<Gallery,Parameters>={
 foyer:    {lag:2.13,exchange:.49,vent:.12,thermal:.26,cool:.052,onset:.22,flameStart:5.1,loss:10.23},
 vestibule:{lag:1.34,exchange:.32,vent:.25,thermal:.21,cool:.091,onset:.16,flameStart:2.56,loss:5.1},
 dance:    {lag:1.26,exchange:.46,vent:.16,thermal:.32,cool:.07,onset:.25,flameStart:2.15,loss:11.4}
};
const dt=1/FPS;
const sat=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(lo:number,hi:number,n:number)=>{const x=sat((n-lo)/(hi-lo));return x*x*(3-2*x)};
const reduce=(x:number)=>x/(.75+x);
const series=()=>new Float64Array(LAST_TICK+1);
const create=()=>({smoke:series(),heat:series(),dose:series(),soot:series(),glow:series(),
 collapse:series(),inlet:series(),removed:series(),brightest:new Uint16Array(LAST_TICK+1),lost:-1,first:-1,flame:-1});
type Trace=ReturnType<typeof create>;

export type GalleryReading={
 tick:number;smoke:number;heat:number;dose:number;soot:number;glow:number;collapse:number;
 arrived:number|null;ignited:number|null;lost:number|null;
 /** Earliest strongest visible flame so far. Distinct from ignition. */
 brightest:number|null;
 /** Cumulative input and removal in units of the sampled signal only. */
 inlet:number;removed:number;
};
const known=(event:number,tick:number)=>event>=0&&event<=tick?event:null;
const traces=new WeakMap<Run,GalleryTraces>();

/** Every update advances by exactly one simulation tick. Reads of an earlier
 * time never expose later event times, even after jumping directly to dawn. */
class GalleryTraces{
 private latest=0;
 private readonly trace:Record<Gallery,Trace>={foyer:create(),vestibule:create(),dance:create()};
 private readonly data:RunTelemetry;
 constructor(private readonly run:Run){
  const data=getRunTelemetry(run);
  if(!data)throw new Error('A gallery requires a simulated fire');
  this.data=data
 }
 private step(place:Gallery,n:number){
  const conf=parameters[place],p=this.trace[place],b=n-1;
  const u=Math.max(0,n-Math.round(conf.lag*FPS)),src=this.run.at(u).zones,d=this.data;
  const clearing=d.service?.response[n]??0;
  const broken=p.collapse[b];
  const fromStage=place==='dance',lower=place==='vestibule';
  const hall=reduce(d.massHall[u]/NORM_VOLUME.hall);
  const upper=reduce(d.massRoof[u]/NORM_VOLUME.roof);
  // The intermediate gallery and the low return both feed the entrance.
  // Fixed paths let the two runs differ solely through their upstream state.
  const incoming=fromStage?reduce(d.massStage[u]/NORM_VOLUME.stage):
   lower?.67*this.trace.foyer.smoke[u]+.24*hall:.76*hall+.24*upper;
  const heat=fromStage?.84*src.stage.heat+.16*src.roof.heat:
   lower?.76*this.trace.foyer.heat[u]+.12*src.hall.heat:.71*src.hall.heat+.29*src.roof.heat;
  const feed=conf.exchange*(1-.69*clearing);
  const out=conf.vent+.54*clearing+.18*broken;
  const add=dt*feed*incoming,remove=dt*(feed+out)*p.smoke[b];
  p.inlet[n]=p.inlet[b]+add;p.removed[n]=p.removed[b]+remove;
  p.smoke[n]=p.smoke[b]+add-remove;
  const cooling=conf.cool+.28*clearing+.046*broken;
  p.heat[n]=p.heat[b]+dt*(conf.thermal*(heat-p.heat[b])-cooling*p.heat[b]);
  p.dose[n]=p.dose[b]+dt*Math.max(0,p.heat[n]-conf.onset);
  // Stain and accumulated injury persist when heat and open flames subside.
  p.soot[n]=sat(p.soot[b]+dt*(.019*p.smoke[n]+.087*Math.max(0,p.heat[n]-.18)));
  if(p.first<0&&p.smoke[n]>=SMOKE_READING)p.first=n;
  if(p.lost<0&&p.dose[n]>=conf.loss)p.lost=n;
  if(p.lost>=0)p.collapse[n]=smooth(0,lower?1.24:1.71,(n-p.lost)*dt);
  p.glow[n]=smooth(.24,.57,p.heat[n])*smooth(conf.flameStart,conf.flameStart+2.6,p.dose[n])*
   smooth(.012,.33,d.fire[n])*(1-.8*clearing);
  if(p.flame<0&&p.glow[n]>SUSTAINED_FLAME)p.flame=n;
  // A paused comparison may visit any tick. Keep a prefix maximum,
  // never the maximum for the whole run. Tick zero has no live flame.
  const peak=p.brightest[b],now=roomFirePower(p.glow[n],p.collapse[n]);
  p.brightest[n]=now>(peak?roomFirePower(p.glow[peak],p.collapse[peak]):VISIBLE_TONGUE)?n:peak
 }
 read(place:Gallery,tick:number):GalleryReading{
  const t=this.run.at(tick).tick;
  for(let i=this.latest+1;i<=t;i++)for(const room of rooms)this.step(room,i);
  if(t>this.latest)this.latest=t;
  const p=this.trace[place];
  return {tick:t,smoke:p.smoke[t],heat:p.heat[t],dose:p.dose[t],soot:p.soot[t],glow:p.glow[t],
   collapse:p.collapse[t],arrived:known(p.first,t),ignited:known(p.flame,t),lost:known(p.lost,t),
   brightest:p.brightest[t]||null,inlet:p.inlet[t],removed:p.removed[t]}
 }
}
export function galleryAt(run:Run,place:Gallery,tick:number):GalleryReading{
 let t=traces.get(run);if(!t){t=new GalleryTraces(run);traces.set(run,t)}
 return t.read(place,tick)
}
