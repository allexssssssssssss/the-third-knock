import {reserveMark} from '../firePost';
import {viewpoints,type PlaceKey,type Run,type Viewpoint} from '../contracts';
import {BOX_SMOKE_THRESHOLD} from '../sim/constants';
import {steadyAtlas,findReading,type SignalKind,type PlaceSignal} from '../atlasSignals';

export type PlanReading={
 key:PlaceKey;where:Viewpoint;reason:SignalKind|'partition'|'fit'|'treatment'|'service';
 title:string;a:string;b:string;
};
export type ComparisonPlan={tick:number;lead:PlanReading|null;notes:Partial<Record<PlaceKey,PlanReading>>};

const pct=(v:number)=>Math.round(v*100)+'%';
const decimal=(v:number,n=1)=>v.toFixed(n);
const damage=(v:number)=>v===2?'Lost':v===1?'Repairable':'Intact';
const flames=(v:number)=>v===3?'Flames':v===2?'Flickers':
 v===1?'Died out':'No flames';
const signal=(kind:SignalKind,key:PlaceKey):[string,(v:number,run:Run)=>string]=>{
 const yes=(v:number)=>v?'Yes':'No';
 const none='No pump';
 switch(kind){
  case 'stage_fire':return ['Stage fire',pct];
  case 'stage_heat':return ['Stage heat',pct];
  case 'stage_smoke':return ['Stage smoke',pct];
  case 'stage_roof_damage':return ['Stage roof',damage];
  case 'hall_heat':return ['Hall heat',pct];
  case 'hall_smoke':return ['Hall smoke',pct];
  case 'hall_burn':return ['Hall fire',pct];
  case 'hall_damage':return ['Auditorium',damage];
  case 'roof_heat':return ['Hall roof heat',pct];
  case 'roof_smoke':return ['Roof smoke',pct];
  case 'hall_roof_damage':return ['Hall roof',damage];
  case 'roof_opening':return ['Hall roof opening',pct];
  case 'curtain_gap':return ['Gap below curtain',v=>decimal(v)+' m'];
  case 'curtain_jammed':return ['Curtain jammed',yes];
  case 'chalk_mark':return ['Reached chalk',yes];
  case 'fabric_char':return ['Charring',pct];
  case 'fabric_breach':return ['Burn-through',pct];
  case 'box_probe':return ['Smoke vs threshold',v=>decimal(v/BOX_SMOKE_THRESHOLD,2)+'×'];
  case 'box_smoke_alert':return ['Smoke reached box',yes];
  case 'fuel_remaining':return ['Fuel remaining',pct];
  case 'pump_delivery':return ['Water delivery',(v,r)=>!r.input.water?none:v>0?'Pumping':'At rest'];
  case 'water_reserve':return ['Water left',(v,r)=>r.input.water?reserveMark(v):none];
  case 'room_damage':return key==='dance'?['Mirror cracked',yes]:
   key==='vestibule'?['Plaster damaged',yes]:
   ['Foyer ceiling fell',yes];
  case 'room_flame':return [key==='street'?'Foyer fire':'Fire',flames];
  case 'room_glow':return ['Glow',pct];
  case 'room_smoke_alert':return [key==='street'?'Smoke reached foyer':'Smoke arrived',yes];
  case 'room_smoke':return ['Smoke',pct];
  case 'room_heat':return [key==='street'?'Foyer heat':'Heat',pct];
  case 'room_soot':return [key==='street'?'Foyer soot':'Soot',pct];
  case 'city_water':return ['City pump',pct];
 }
};

function measurement(key:PlaceKey,s:PlaceSignal,a:Run,b:Run):PlanReading|null{
 const reason=s.reason;
 if(!reason||!s.a.available||!s.b.available)return null;
 const x=findReading(s.a,reason),y=findReading(s.b,reason);
 if(!x||!y)return null;
 const [title,format]=signal(reason,key);
 const left=format(x.value,a),right=format(y.value,b);
 if(left===right)return null;
 return {key,where:s.where,reason,title,a:left,b:right}
}

// A difference in the construction can be visible before the fire responds.
// Use the actual specification. No outcome or event later than the playhead.
function construction(a:Run,b:Run):PlanReading|null{
 const spec=(key:PlaceKey,reason:PlanReading['reason'],title:string,read:(r:Run)=>string):PlanReading=>
  ({key,where:key,reason,title,a:read(a),b:read(b)});
 if(a.input.attic!==b.input.attic)return spec('attic','partition','Under the roof',
  r=>r.input.attic?'Masonry wall':'Shared loft');
 if(a.input.work!==b.input.work&&pct(a.estimate.builtFit)!==pct(b.estimate.builtFit))
  return spec('guide','fit','Guide fit',r=>pct(r.estimate.builtFit));
 if(a.input.fabric!==b.input.fabric)return spec('guide','treatment','Curtain cloth',
  r=>r.input.fabric==='treated'?'Treated':'Untreated');
 if(a.input.care!==b.input.care)return spec('guide','service','Curtain care',
  r=>r.input.care==='inspect'?'Inspection':r.input.care==='repair'?'Repair':'None');
 return null
}

export function readPlan(base:Run,choice:Run,tick:number,history:boolean):ComparisonPlan|null{
 // A historic reconstruction does not have a model sensor on its side.
 if(history)return null;
 const frame=steadyAtlas(base,choice,tick);
 if(!frame)return null;
 const notes:ComparisonPlan['notes']={};
 for(const k of viewpoints){
  const n=measurement(k,frame.places[k],base,choice);
  if(n)notes[k]=n
 }
 let lead=frame.focus?notes[frame.focus]??null:null;
 if(!lead){
  lead=construction(base,choice);
  if(lead)notes[lead.key]=lead
 }
 return {tick:frame.tick,lead,notes}
}
