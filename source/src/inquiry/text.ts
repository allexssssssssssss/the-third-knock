import {BASELINE,FPS,LAST_TICK,ZONES,type Inputs,type Zone,type Damage} from '../contracts';
import type {DecisionKey} from '../engineering/lab';
import type {PredictionOutcome} from '../engineering/prediction';
import type {Lang} from '../ui/print';
import type {Summary,Check} from './model';

export function language(lang:Lang){
  const ru=lang==='ru';
  const t=(r:string,e:string)=>ru?r:e;
  const n=(v:number,d=2)=>v.toFixed(d).replace('.',ru?',':'.');
  const tick=(value:number|null)=>value===null?t('нет','none'):String(value);
  const sec=(value:number)=>n(value/FPS)+t(' с',' s');
  const zone=(z:Zone)=>({stage:t('Сцена','Stage'),hall:t('Зал','Hall'),roof:t('Крыша','Roof')})[z];
  const damage=(d:Damage)=>({lost:t('Утрата','Lost'),repairable:t('Ремонт','Repair'),intact:t('Цело','Intact')})[d];
  const order=(p:PredictionOutcome)=>({
    'mark-first':t('Сначала мел','Chalk first'),'smoke-first':t('Сначала дым','Smoke first'),
    neither:t('Ни одно','Neither'),tie:t('Одновременно','Same tick')
  })[p];
  const choice=(key:DecisionKey,x:Readonly<Inputs>=BASELINE)=>{
    if(key==='store')return x.store?t('Отдельный склад','Separate store'):t('Запас при сцене','Scenery by the stage');
    if(key==='water')return x.water?t('Ручной насос и бак','Hand pump and tank'):t('Дежурная команда','Fire watch');
    if(key==='attic')return x.attic?t('Каменная стена','Masonry wall'):t('Общий чердак','Shared loft');
    if(key==='seating')return {velvet:t('Бархатные кресла','Velvet seats'),cane:t('Плетёные кресла','Cane seats'),oak:t('Дубовые кресла','Oak seats')}[x.seating??'velvet'];
    if(key==='aisles')return {centre:t('Центральный проход','Centre aisle'),side:t('Боковые проходы','Side aisles'),cross:t('Поперечный проход','Cross aisle')}[x.aisles??'centre'];
    if(key==='drape')return {grand:t('Большой занавес','Grand drape'),short:t('Лёгкий занавес','Light drape'),stored:t('Снять занавес','Store the drape')}[x.drape??'grand'];
    if(key==='fabric')return x.fabric==='treated'?t('Обработанное полотно','Treated cloth'):t('Обычное полотно','Untreated cloth');
    if(key==='care')return {neglect:t('Без ухода','No service'),inspect:t('Осмотр','Inspection'),repair:t('Ремонт механизма','Mechanism repair')}[x.care];
    return {accept:t('Сдать как есть','Open as is'),hire:t('Второй мастер','Second carpenter'),delay:t('Отсрочка','Delay opening')}[x.work];
  };
  function verdict(s:Summary){
    if(s.saved)return t('Театр можно вновь открыть','The theatre can reopen');
    if(!s.lost.length)return s.fire<.012?t('Исход под вопросом','Reopening uncertain'):t('Очаг ещё тлеет','The fire still smoulders');
    if(s.lost.length===3)return t('Театр утрачен','The theatre was lost');
    if(!s.lost.includes('hall'))return t('Зал уцелел','The hall survived');
    return t('Зал утрачен','The hall was lost');
  }
  function conclusion(s:Summary){
    const same=ZONES.every(z=>s.zones[z].damage===s.zones.stage.damage);
    const names=same?({
      lost:t('Сцена, зал и крыша утрачены','The stage, hall and roof were lost'),
      repairable:t('Сцена, зал и крыша требуют ремонта','The stage, hall and roof need repairs'),
      intact:t('Сцена, зал и крыша целы','The stage, hall and roof are intact')
    })[s.zones.stage.damage]:ZONES.map(z=>{
      const d=s.zones[z].damage;
      const state=d==='lost'?t(z==='hall'?'утрачен':'утрачена','was lost'):
        d==='repairable'?t('требует ремонта','needs repair'):t(z==='hall'?'цел':'цела','is intact');
      return t('','the ')+zone(z).toLowerCase()+' '+state;
    }).join(', ');
    const fire=s.since!==null?t('Очаг локализован непрерывно с ','Containment held from ')+sec(s.since)+
      t(' до конца опыта.',' to the end of the trial.'):
      s.containedOnce?t('К концу опыта локализация сорвалась.','Containment lapsed before the end.'):
      s.fire<.012?t('Открытое пламя погасло. Не все условия локализации выполнены.','Open flames died out. The model’s containment criteria were not all met.'):
      t('Очаг не локализован, одного снижения дыма недостаточно.','The fire remains active even if smoke levels fall.');
    return names[0].toUpperCase()+names.slice(1)+'. '+fire;
  }
  function effect(s:Summary,c:Check){
    const {change:d,control:v,preserved,sacrificed}=c;
    if(d.physicallyNull){
      const price=d.costDelta>0?t('Доплата ','Extra cost ')+d.costDelta+t(' мон.',' coins'):
        d.daysDelta>0?t('Отсрочка на ','Delay of ')+d.daysDelta+t(' дн.',' days'):t('Та же цена','Same price');
      return price+t('. Физический эффект нулевой.','. No physical change.')+
        (d.key==='work'&&s.built===1?t(' Стык уже был готов.',' The joint was already complete.'):'');
    }
    // Compare the intervention to its own matched control. Chronology is
    // reported separately and is never used to infer the mechanism.
    const mechanism=d.key==='attic'?t('Стена перекрыла прямой путь жара из-под сценической крыши.','The wall blocks direct heating through the loft.'):
      d.key==='store'?t('Запасные декорации хранятся отдельно. На сцене меньше топлива.','Storing spare sets separately leaves less fuel on stage.'):
      d.key==='water'?t('Насос охлаждает очаг, пока в баке есть вода.','The pump cools the source until the tank runs dry.'):
      d.key==='seating'?t('В партере изменилось количество обивки.','The new seats change the amount of upholstery in the stalls.'):
      d.key==='aisles'?t('Под проходы убрали кресла. Меньше материала осталось в зале.','Making space for aisles left fewer seats and less material in the hall.'):
      d.key==='drape'?t('На сцене осталось меньше тяжёлой ткани.','The stage held less heavy cloth.'):
      d.key==='fabric'?
      (s.breach<v.breach?t('Обработка уменьшила прогар полотна.','Treatment reduced burn-through.'):
        t('Обработка уменьшила теплопередачу через ткань.','Treatment reduced heat transmission through the cloth.')):
      (s.gap<v.gap?t('Благодаря подгонке просвет стал меньше.','A closer fit narrowed the gap.'):
        s.gap>v.gap?t('Износ увеличил просвет.','Wear widened the gap.'):
        t('Изменился ход преграды.','The barrier moved differently.'));
    let result:string;
    if(d.necessary)result=t('Без этой меры ','Without it, ')+
      (v.since===null?t('очаг остался активным.','the fire stayed active.'):t('часть здания потеряна.','part of the building was lost.'));
    else if(!s.saved&&v.saved)result=t('При отмене театр можно открыть после ремонта.','Without it, the house can reopen after repairs.');
    else if(preserved.length||sacrificed.length){
      const list=(zs:Zone[])=>zs.length===3?t('все три части здания','all three zones'):zs.map(z=>ru?{stage:'сцену',hall:'зал',roof:'крышу'}[z]:'the '+zone(z).toLowerCase()).join(t(' и ',' and '));
      result=[preserved.length?t('Удалось сохранить ','This spared ')+list(preserved)+'.':'',
        sacrificed.length?t('Дополнительно теряем ','This also cost us ')+list(sacrificed)+'.':''].filter(Boolean).join(' ');
    }else if(s.saved)result=t('Театр уцелел в обоих опытах.','The house survived both trials.');
    else if(Math.abs(d.deltaStageDose)>.005)result=(d.deltaStageDose<0?t('Доза сцены ниже на ','Stage dose fell by '):
      t('Доза сцены выше на ','Stage dose rose by '))+n(Math.abs(d.deltaStageDose))+t(' усл. ед.',' model units.');
    else result=t('Число утраченных частей не изменилось.','The number of lost zones was unchanged.');
    return mechanism+' '+result;
  }
  const heading=t('Что изменило исход?','What made a difference?');
  const horizon=t('Вымышленная модель','Fictional model')+' · '+LAST_TICK/FPS+t(' с',' s');
  return {lang,t,n,tick,sec,zone,damage,choice,verdict,conclusion,effect,order,heading,horizon};
}
export type Copy=ReturnType<typeof language>;
