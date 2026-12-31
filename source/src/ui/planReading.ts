import {reserveMark} from '../firePost';
import {viewpoints,type PlaceKey,type Run,type Viewpoint} from '../contracts';
import {BOX_SMOKE_THRESHOLD} from '../sim/constants';
import {steadyAtlas,findReading,type SignalKind,type PlaceSignal} from '../atlasSignals';
import {l} from './print';

export type PlanReading={
 key:PlaceKey;where:Viewpoint;reason:SignalKind|'partition'|'fit'|'treatment'|'service';
 title:string;a:string;b:string;
};
export type ComparisonPlan={tick:number;lead:PlanReading|null;notes:Partial<Record<PlaceKey,PlanReading>>};

const pct=(v:number)=>Math.round(v*100)+'%';
const decimal=(v:number,n=1)=>v.toFixed(n).replace('.',l(',','.'));
const damage=(v:number)=>v===2?l('Утрата','Lost'):v===1?l('Ремонт','Repairable'):l('Цело','Intact');
const flames=(v:number)=>v===3?l('Пламя','Flames'):v===2?l('Всполохи','Flickers'):
 v===1?l('Огонь погас','Died out'):l('Нет огня','No flames');
const signal=(kind:SignalKind,key:PlaceKey):[string,(v:number,run:Run)=>string]=>{
 const yes=(v:number)=>v?l('Да','Yes'):l('Нет','No');
 const none=l('Нет помпы','No pump');
 switch(kind){
  case 'stage_fire':return [l('Огонь на сцене','Stage fire'),pct];
  case 'stage_heat':return [l('Нагрев сцены','Stage heat'),pct];
  case 'stage_smoke':return [l('Дым на сцене','Stage smoke'),pct];
  case 'stage_roof_damage':return [l('Крыша сцены','Stage roof'),damage];
  case 'hall_heat':return [l('Нагрев зала','Hall heat'),pct];
  case 'hall_smoke':return [l('Дым в зале','Hall smoke'),pct];
  case 'hall_burn':return [l('Огонь в зале','Hall fire'),pct];
  case 'hall_damage':return [l('Состояние зала','Auditorium'),damage];
  case 'roof_heat':return [l('Нагрев крыши зала','Hall roof heat'),pct];
  case 'roof_smoke':return [l('Дым под крышей','Roof smoke'),pct];
  case 'hall_roof_damage':return [l('Крыша зала','Hall roof'),damage];
  case 'roof_opening':return [l('Проём над залом','Hall roof opening'),pct];
  case 'curtain_gap':return [l('Зазор под полотном','Gap below curtain'),v=>decimal(v)+l(' м',' m')];
  case 'curtain_jammed':return [l('Занавес заело','Curtain jammed'),yes];
  case 'chalk_mark':return [l('У меловой черты','Reached chalk'),yes];
  case 'fabric_char':return [l('Обугливание','Charring'),pct];
  case 'fabric_breach':return [l('Прогар','Burn-through'),pct];
  case 'box_probe':return [l('Дым к порогу','Smoke vs threshold'),v=>decimal(v/BOX_SMOKE_THRESHOLD,2)+'×'];
  case 'box_smoke_alert':return [l('Дым достиг ложи','Smoke reached box'),yes];
  case 'fuel_remaining':return [l('Остаток топлива','Fuel remaining'),pct];
  case 'pump_delivery':return [l('Подача воды','Water delivery'),(v,r)=>!r.input.water?none:v>0?l('Качают','Pumping'):l('Нет подачи','At rest')];
  case 'water_reserve':return [l('Вода в баке','Water left'),(v,r)=>r.input.water?reserveMark(v):none];
  case 'room_damage':return key==='dance'?[l('Зеркало треснуло','Mirror cracked'),yes]:
   key==='vestibule'?[l('Сколы штукатурки','Plaster damaged'),yes]:
   [l('Обвал в фойе','Foyer ceiling fell'),yes];
  case 'room_flame':return [key==='street'?l('Огонь в фойе','Foyer fire'):l('Огонь','Fire'),flames];
  case 'room_glow':return [l('Зарево','Glow'),pct];
  case 'room_smoke_alert':return [key==='street'?l('Дым достиг фойе','Smoke reached foyer'):l('Дым дошёл','Smoke arrived'),yes];
  case 'room_smoke':return [l('Дым','Smoke'),pct];
  case 'room_heat':return [key==='street'?l('Нагрев фойе','Foyer heat'):l('Нагрев','Heat'),pct];
  case 'room_soot':return [key==='street'?l('Копоть в фойе','Foyer soot'):l('Копоть','Soot'),pct];
  case 'city_water':return [l('Городская помпа','City pump'),pct];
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
 if(a.input.attic!==b.input.attic)return spec('attic','partition',l('Под крышей','Under the roof'),
  r=>r.input.attic?l('Стена','Masonry wall'):l('Общий чердак','Shared loft'));
 if(a.input.work!==b.input.work&&pct(a.estimate.builtFit)!==pct(b.estimate.builtFit))
  return spec('guide','fit',l('Подгонка стыка','Guide fit'),r=>pct(r.estimate.builtFit));
 if(a.input.fabric!==b.input.fabric)return spec('guide','treatment',l('Полотно','Curtain cloth'),
  r=>r.input.fabric==='treated'?l('Пропитано','Treated'):l('Обычное','Untreated'));
 if(a.input.care!==b.input.care)return spec('guide','service',l('Уход за занавесом','Curtain care'),
  r=>r.input.care==='inspect'?l('Осмотр','Inspection'):r.input.care==='repair'?l('Ремонт','Repair'):l('Нет','None'));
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
