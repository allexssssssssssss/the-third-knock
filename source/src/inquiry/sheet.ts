import type {Game} from '../app/session';
import {COINS,dateOf} from '../app/experiment';
import {FPS,ZONES,type Zone,type Run} from '../contracts';
import {DOSE_LOST,DOSE_REPAIRABLE,CONTAIN_MIN_TICK,CONTAIN_SUSTAIN_SECONDS,
  CONTAIN_FIRE_THRESHOLD,CONTAIN_MAX_HALL_HEAT,CONTAIN_MAX_ROOF_HEAT} from '../sim';
import {matrixReadout} from '../engineering/matrix';
import type {DecisionKey} from '../engineering/lab';
import {inspect,assumption,type Summary} from './model';
import {language,type Copy} from './text';

export function transfer(key:DecisionKey,cost:number,c:Copy){
  const allowed=cost<=COINS;
  return `<button class="iq-transfer" type="button" ${allowed?'data-act="reconsider:'+key+'"':'disabled'}>
    ${c.t('Перенести в смету','Use in estimate')} · ${c.choice(key)}${allowed?'':' · '+c.t('Сверх бюджета','Over budget')}</button>`;
}

function table(items:Summary[],titles:string[],c:Copy,details=false){
  const {t,n,tick,zone,damage,order}=c;
  const row=(name:string,fmt:(s:Summary)=>string)=>`<tr><th scope="row">${name}</th>${items.map(s=>'<td>'+fmt(s)+'</td>').join('')}</tr>`;
  const zoneRow=(z:Zone)=>{
    const limit=DOSE_LOST[z],scale=Math.max(limit,...items.map(r=>r.zones[z].dose))*1.06;
    return row(zone(z),s=>{
      const {dose,damage:d}=s.zones[z];
      return `<span class="iq-dose ${d}"><span>${damage(d)}</span><b>${n(dose)}</b>
        <i aria-hidden="true" style="--dose:${100*dose/scale}%;--lost:${100*limit/scale}%"></i></span>`;
    });
  };
  const top=`<thead><tr><th scope="col">${details?t('Измерения','Measures'):t('Доза, усл. ед.','Dose, model units')}</th>${titles.map(s=>'<th scope="col">'+s+'</th>').join('')}</tr></thead>`;
  const body=details?[
    row(t('Подгонка к пожару','Fit at fire'),s=>n(100*s.fit,1)+'%'),
    row(t('Просвет, м','Gap, m'),s=>n(s.gap)),
    row(t('Прогар, %','Burn-through, %'),s=>n(100*s.breach,1)),
    row(t('Открыто, м²','Open, m²'),s=>n(s.open)),
    row(t('Мел, такт','Chalk tick'),s=>tick(s.mark)),
    row(t('Дым в ложе, такт','Box smoke tick'),s=>tick(s.smoke)),
    row(t('Очаг, шкала 0–1','Fire, scale 0–1'),s=>n(s.fire,4)),
    row(t('Локализация с такта','Contained from tick'),s=>tick(s.since)),
    row(t('Открытие','Opening'),s=>dateOf(s.days,c.lang))
  ]:[
    ...ZONES.map(zoneRow),
    row(t('Очаг','Source'),s=>s.since===null?t('Активен','Active'):t('Локализован','Contained')),
    row(t('У мела и в ложе','Chalk vs smoke'),s=>order(s.first)),
    row(t('Цена / остаток','Cost / left'),s=>s.cost+' / '+s.remaining+t(' мон.',' coins')),
    row(t('Задержка','Delay'),s=>'+'+s.days+t(' дн.',' days'))
  ];
  return `<table class="iq-table">${top}<tbody>${body.join('')}</tbody></table>`;
}

export function comparison(g:Game,key:DecisionKey|undefined,c:Copy){
  const {t,n,choice}=c,run=g.pair.choice;
  const {mine,checks,report}=inspect(run);
  const item=checks.find(x=>x.change.key===key);
  const items=item?[mine,item.control]:[mine];
  const titles=[t('Как у меня','My trial')];
  if(item)titles.push(t('Без меры','Without it')+'<small>'+choice(item.change.key)+'</small>');
  const first=item?.change.firstTick;
  const diff=first==null?t('Нет физического расхождения','No physical change'):
    t('Первое отличие на такте ','First difference at tick ')+first+' · '+c.sec(first);
  const minimal=mine.saved&&report.minimal.length?
    '<p>'+t('Достаточно в этом опыте — ','Sufficient in this trial — ')+
    report.minimal.map(set=>set.map(k=>choice(k,run.input)).join(' + ')||t('база','base')).join(t(' или ',' or '))+'.</p>':'';
  const caption=item?c.effect(mine,item):t('Вы повторили базовый расчёт. Отменять нечего.','You repeated the base model. There is no change to undo.');
  const explanation=t('Локализацию проверяем с ','Containment checks begin at ')+CONTAIN_MIN_TICK/FPS+
    t(' с. Не менее ',' s. For at least ')+CONTAIN_SUSTAIN_SECONDS+t(' с подряд очаг ≤ ',' consecutive seconds the source must be ≤ ')+
    n(CONTAIN_FIRE_THRESHOLD)+t(', нагрев зала ≤ ', ', hall heat ≤ ')+n(CONTAIN_MAX_HALL_HEAT)+
    t(', крыши ≤ ', ', roof heat ≤ ')+n(CONTAIN_MAX_ROOF_HEAT)+
    t(', прогара нет. Условия должны сохраняться до конца. Меньше дыма ещё не значит, что очаг локализован.',
      ', with no burn-through. These conditions must hold to the end. Less smoke alone cannot establish containment.');
  return `<p class="iq-effect" role="status">${caption}</p>
    ${table(items,titles,c)}
    <div class="iq-note">${t('Риска — порог утраты.','Tick mark = loss threshold.')} ${diff}</div>
    ${item?transfer(item.change.key,item.control.cost,c):''}
    <details><summary>${t('Такты, проём и условия локализации','Ticks, opening and containment')}</summary>
      ${table(items,titles,c,true)}
      <p>${g.pair.guess?t('Мой прогноз — ','My prediction — ')+c.order(g.pair.guess).toLowerCase()+'. ':''}${FPS} ${t('тактов в секунду. Порядок событий сам по себе не доказывает причину.','ticks per second. Event order alone cannot establish cause.')}</p>
      <p>${explanation}</p>
      <p>${t('Пороги ремонта / утраты, усл. ед.','Repair / loss thresholds in model units')} · ${ZONES.map(z=>c.zone(z)+' '+n(DOSE_REPAIRABLE[z],1)+' / '+n(DOSE_LOST[z],1)).join(' · ')}</p>
      <p>${t('Меньше всего запаса','Lowest margin')} · ${c.zone(report.weakest)} · ${n(report.reserve*100,1)}% ${t('от порога утраты. Минус означает превышение.','of loss threshold. Negative means exceeded.')}</p>
      ${minimal}
    </details>`;
}

export function cellInfo(run:Run,k:number,c:Copy){
  const {t,n,tick}=c,row=inspect(run).cells[k],s=assumption(run,k);
  return `<p class="iq-scenario"><b>${n(row.width,1)} ${t('м','m')} · ${n(row.fit*100)}%</b> ${c.verdict(s)}</p>
    <p>${t('Такты','Ticks')} · ${t('мел','chalk')} ${tick(row.markTick)} · ${t('дым в ложе','box smoke')} ${tick(row.smokeTick)}</p>
    <p>${t('Прогар полотна','Cloth breach')} ${n(100*row.breach,2)}% · ${t('проём','open area')} ${n(s.open)}&nbsp;${t('м²','m²')}</p>
    <div class="iq-zones">${ZONES.map(z=>`<div><b>${c.zone(z)}</b><span>${c.damage(s.zones[z].damage)}</span>${n(s.zones[z].dose)}</div>`).join('')}</div>`;
}

export function inquiry(g:Game):string{
  const run=g.pair.choice,c=language(g.prefs.lang);
  const {t,n}=c,{mine,cells,nominal,checks,wins,columns}=inspect(run);
  const tabs=checks.map(({change:{key}},i)=>`<button type="button" data-undo="${key}" aria-pressed="${i===0}">${c.choice(key,run.input)}</button>`).join('');
  const rows=Array.from({length:cells.length/columns},(_,j)=>
    '<div role="row">'+cells.slice(j*columns,j*columns+columns).map((cell,k)=>{
      const index=j*columns+k;
      return `<span id="iq-cell-${index}" role="gridcell" aria-selected="${index===nominal}">${n(cell.width,1)} ${t('м','m')} · ${n(cell.fit*100)}%</span>`;
    }).join('')+'</div>').join('');
  return `<div class="inquiry" lang="${c.lang}">
    <div class="iq-heading"><h2>${c.heading}</h2><span>${c.horizon}</span></div>
    <div class="iq-outcome"><strong>${c.verdict(mine)}</strong><p>${c.conclusion(mine)}</p></div>
    <div class="iq-spread">
      <article class="iq-left">
        <h3>${checks.length?t('Что будет без одной меры?','What if we drop one measure?'):t('Базовый расчёт','Base model')}</h3>
        ${tabs?`<div class="iq-measures" role="group" aria-label="${t('Проверить отмену','Test a reversal')}">${tabs}</div>`:''}
        <div class="iq-contrast">${comparison(g,checks[0]?.change.key,c)}</div>
      </article>
      <article class="iq-right">
        <h3>${t('А если размеры другие?','What if the dimensions differ?')}</h3>
        <p>${t('Решения прежние. Выберите ширину и начальную подгонку (±8 п. п.) касанием или стрелками.',
          'Your decisions stay fixed. Tap or use arrows to test portal width and initial fit (±8 percentage points).')}</p>
        <div class="iq-grid" role="grid" tabindex="0" aria-label="${matrixReadout(run,c.lang)}" aria-activedescendant="iq-cell-${nominal}">
          <canvas id="matrix" aria-hidden="true"></canvas><div class="iq-hidden" role="rowgroup">${rows}</div>
        </div>
        <div class="iq-cell" aria-live="polite" aria-atomic="true">${cellInfo(run,nominal,c)}</div>
        <p class="iq-note">${t('Дозы в усл. ед. Успешных проб ','Doses in model units. Successful trials ')}${wins} ${t('из','of')} ${cells.length}${t('. Это не вероятность. Пробы не меняют смету.','. This is not a probability. Tests leave the estimate unchanged.')}</p>
      </article>
    </div>
    <div class="iq-end"><p>${t('В 1873 году зал погиб. Здесь обе версии с преградой вымышлены. Модель непригодна для оценки безопасности.',
      'The hall was lost in 1873. Both barrier scenarios are fictional. This model cannot assess safety.')}</p>
      <div><button type="button" data-act="ledger">${t('К смете','Estimate')}</button><button type="button" data-act="analysis">${t('К разрезу','Section')}</button><button type="button" data-act="finish">${t('К итогу','Outcome')}</button></div>
    </div>
  </div>`;
}
