import {roomLines} from '../ui/roomLabels';
import type { Game } from '../app/session';
import { dateOf } from '../app/experiment';
import { LAST_TICK, ZONES, type Damage } from '../contracts';
import { encodeReceipt } from '../engineering/receipt';
import { evaluatePrediction } from '../engineering/prediction';
import { instrument } from '../engineering/instrument';

const percent = (n:number) => Math.round(n*100)+'%';
const signed = (n:number) => (n>0?'+':'')+n;

// All copy follows this game's locale, even in a preview with a different UI language.
export function recordFor(g:Game) {
  const ru = g.prefs.lang==='ru';
  const tr = (r:string,e:string) => ru?r:e;
  const common = {
    tr,
    stamp:tr('АЛЬТЕРНАТИВНАЯ ИСТОРИЯ','ALTERNATIVE HISTORY'),
    series:tr('ТРЕТИЙ УДАР','THE THIRD KNOCK'),
    history:tr('В октябре 1873 года зал погиб. Библиотеку спасли. Причина пожара точно не установлена.',
      'The house was lost in October 1873. The library was saved. The cause of the fire remains uncertain.'),
    sources:['Lanet · L’Illustration, № 1602, 08.11.1873','Revue et Gazette musicale de Paris · Incendie de l’Opéra, 02.11.1873']
  };
  // A previous experiment can still be in memory here. Never read it.
  if(g.mode==='salvage') return {
    ...common, kind:'salvage' as const,
    title:tr('Вместо зала — балки','Timbers in place of a theatre'),
    detail:tr('Я разобрал временный театр до пожара.','I took the temporary theatre apart before the fire.'),
    kept:tr('Балки пронумерованы. На поручне осталась зарубка.',
      'The beams are numbered. The notch remains on the rail.'),
    lost:tr('Труппа лишилась сцены. Спектаклей в этом зале больше не будет.',
      'The company has lost its stage. No one will perform here again.'),
    limit:tr('Разборка придумана для игры. Для неё нет расчёта пожара.',
      'Dismantling is fictional. No fire simulation applies to this choice.')
  };

  const {base,choice,stats,guess,split,angle} = g.pair;
  const {input:i,estimate:e,markTick,smokeTick} = choice;
  const a=base.at(LAST_TICK), b=choice.at(LAST_TICK);
  const lost=ZONES.filter(z=>b.zones[z].damage==='lost');
  const title = choice.saved ? tr('Труппа вернётся','The company will return')
    : !lost.length && !b.contained ? (i.period?tr('Исход под вопросом','Reopening uncertain'):tr('Сцена ещё тлеет','The stage still smoulders'))
    : lost.includes('stage') && !lost.includes('hall') ? tr('Ложи уцелели','The boxes survived')
    : lost.length===3 ? tr('Театр в руинах','A theatre in ruins')
    : lost.includes('hall') ? tr('Зал утрачен','The hall was lost')
    : tr('Зал уцелел','The hall survived');
  const job = {hire:tr('Второй мастер','Second carpenter'),delay:tr('Отложить открытие','Delay opening'),accept:tr('Сдать как есть','Open as is')}[i.work];
  const care = {inspect:tr('Осмотр','Inspection'),repair:tr('Ремонт','Repair'),neglect:tr('Без ухода','No service')}[i.care];
  const cloth = i.fabric==='treated'?tr('Обработанное','Treated'):tr('Обычное','Untreated');
  const condition = (v:Damage) => ({lost:tr('Утрачено','Lost'),repairable:tr('Нужен ремонт','Needs repair'),intact:tr('Цело','Intact')})[v];
  const zones = ZONES.map((z,k)=>[tr(['Сцена','Зал','Кровля'][k],['Stage','Hall','Roof'][k]),condition(a.zones[z].damage),condition(b.zones[z].damage)]);
  const outcome=evaluatePrediction(choice).outcome;
  const first={
    'smoke-first':tr('Дым в ложе','Smoke in the box'),
    'mark-first':tr('Край у мела','Edge at chalk'),
    tie:tr('Одновременно','Same tick'),neither:tr('Ни одно событие','Neither event')
  };
  const diff=stats.firstPhysicalDivergence;
  const metric:Record<string,string>={
    closure:tr('ход преграды','barrier travel'),gapM:tr('просвет','gap'),
    openM2:tr('площадь проёма','open area'),jammed:tr('заедание','jam'),
    contained:tr('локализация','containment'),
    heat:tr('нагрев','heat'),dose:tr('тепловая доза','heat dose'),
    smoke:tr('дым','smoke'),damage:tr('повреждение','damage')
  };
  const [,zone,field]=diff?.metric.split('.')??[];
  const where=zone?zones[ZONES.findIndex(z=>z===zone)]?.[0]:'';
  const delta=stats.estimateDelta;
  const change = diff?.delta==null?'':diff.delta>0?tr(' выше',' higher'):tr(' ниже',' lower');
  const measure = diff?.metric==='closure'
    ? (diff.delta!>0?tr('преграда опустилась дальше','barrier descended further'):tr('преграда отстала','barrier lagged behind'))
    : (where?where+' / ':'')+(metric[field??diff?.metric]??diff?.metric)+change;
  const divergence = diff
    ? tr('Такт ','Tick ')+diff.tick+' · '+measure
    : tr('0 · ход пожара совпал','0 · identical fire progression')+(delta.cost?' · '+signed(delta.cost)+tr(' мон.',' coins'):'');
  const ticks=(n:number|null)=>n===null?tr('нет','none'):String(n);
  const decimal=(n:number)=>n.toFixed(2).replace('.',ru?',':'.');
  const gate=b.jammed?tr('Преграду заело','Barrier jammed'):tr('Преграда','Barrier');
  const detail = gate+tr(' · просвет ',' · gap ')+decimal(b.gapM)+tr(' м · прогар ',' m · breach ')+percent(instrument(choice,LAST_TICK).breach)
    +' · '+(b.contained?tr('очаг локализован','fire contained'):tr('очаг не локализован','fire not contained'));
  let code:string|null=null;
  if(guess) {
    try { code=encodeReceipt({input:i,tick:LAST_TICK,guess,split,angle}); }
    catch(error) { if(!(error instanceof RangeError)) throw error; }
  }
  return {
    ...common, kind:'run' as const, title,detail,zones,code,
    terms:[
      [tr('Работа','Work'),job],
      [tr('Уход за 52 года','Upkeep over 52 years'),care],
      [tr('Ткань преграды','Fire curtain'),cloth],
      [tr('Стык до работ / сдача / пожар','Fit before / opening / fire'),[i.initialFit,e.builtFit,e.finalFit].map(percent).join(' / ')],
      [tr('Цена и задержка','Cost and delay'),e.cost+tr(' монет',' coins')+' · '+signed(e.delayDays)+tr(' дн.',' days')],
      [tr('Открытие','Opening'),dateOf(e.delayDays,g.prefs.lang)],
      ...roomLines(i,tr)
    ],
    events:[
      [tr('Мой прогноз','My prediction'),guess?first[guess]:'—'],
      [tr('Что было раньше','First in the trial'),first[outcome]],
      [tr('Мел / дым, такты','Chalk / smoke, ticks'),ticks(markTick)+' / '+ticks(smokeTick)]
    ],
    divergence,
    limit:tr('Преграда и исход вымышлены. Игровой расчёт непригоден для оценки безопасности.',
      'The barrier and outcome are fictional. Do not use this game model for safety decisions.')
  };
}
export type RecordData=ReturnType<typeof recordFor>;
