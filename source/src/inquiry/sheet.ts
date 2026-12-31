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
    ${'Use in estimate'} · ${c.choice(key)}${allowed?'':' · '+'Over budget'}</button>`;
}

function table(items:Summary[],titles:string[],c:Copy,details=false){
  const {n,tick,zone,damage,order}=c;
  const row=(name:string,fmt:(s:Summary)=>string)=>`<tr><th scope="row">${name}</th>${items.map(s=>'<td>'+fmt(s)+'</td>').join('')}</tr>`;
  const zoneRow=(z:Zone)=>{
    const limit=DOSE_LOST[z],scale=Math.max(limit,...items.map(r=>r.zones[z].dose))*1.06;
    return row(zone(z),s=>{
      const {dose,damage:d}=s.zones[z];
      return `<span class="iq-dose ${d}"><span>${damage(d)}</span><b>${n(dose)}</b>
        <i aria-hidden="true" style="--dose:${100*dose/scale}%;--lost:${100*limit/scale}%"></i></span>`;
    });
  };
  const top=`<thead><tr><th scope="col">${details?'Measures':'Dose, model units'}</th>${titles.map(s=>'<th scope="col">'+s+'</th>').join('')}</tr></thead>`;
  const body=details?[
    row('Fit at fire',s=>n(100*s.fit,1)+'%'),
    row('Gap, m',s=>n(s.gap)),
    row('Burn-through, %',s=>n(100*s.breach,1)),
    row('Open, m²',s=>n(s.open)),
    row('Chalk tick',s=>tick(s.mark)),
    row('Box smoke tick',s=>tick(s.smoke)),
    row('Fire, scale 0–1',s=>n(s.fire,4)),
    row('Contained from tick',s=>tick(s.since)),
    row('Opening',s=>dateOf(s.days,c.lang))
  ]:[
    ...ZONES.map(zoneRow),
    row('Source',s=>s.since===null?'Active':'Contained'),
    row('Chalk vs smoke',s=>order(s.first)),
    row('Cost / left',s=>s.cost+' / '+s.remaining+' coins'),
    row('Delay',s=>'+'+s.days+' days')
  ];
  return `<table class="iq-table">${top}<tbody>${body.join('')}</tbody></table>`;
}

export function comparison(g:Game,key:DecisionKey|undefined,c:Copy){
  const {n,choice}=c,run=g.pair.choice;
  const {mine,checks,report}=inspect(run);
  const item=checks.find(x=>x.change.key===key);
  const items=item?[mine,item.control]:[mine];
  const titles=['My trial'];
  if(item)titles.push('Without it'+'<small>'+choice(item.change.key)+'</small>');
  const first=item?.change.firstTick;
  const diff=first==null?'No physical change':
    'First difference at tick '+first+' · '+c.sec(first);
  const minimal=mine.saved&&report.minimal.length?
    '<p>'+'Sufficient in this trial — '+
    report.minimal.map(set=>set.map(k=>choice(k,run.input)).join(' + ')||'base').join(' or ')+'.</p>':'';
  const caption=item?c.effect(mine,item):'You repeated the base model. There is no change to undo.';
  const explanation='Containment checks begin at '+CONTAIN_MIN_TICK/FPS+
    ' s. For at least '+CONTAIN_SUSTAIN_SECONDS+' consecutive seconds the source must be ≤ '+
    n(CONTAIN_FIRE_THRESHOLD)+', hall heat ≤ '+n(CONTAIN_MAX_HALL_HEAT)+
    ', roof heat ≤ '+n(CONTAIN_MAX_ROOF_HEAT)+
    ', with no burn-through. These conditions must hold to the end. Less smoke alone cannot establish containment.';
  return `<p class="iq-effect" role="status">${caption}</p>
    ${table(items,titles,c)}
    <div class="iq-note">${'Tick mark = loss threshold.'} ${diff}</div>
    ${item?transfer(item.change.key,item.control.cost,c):''}
    <details><summary>${'Ticks, opening and containment'}</summary>
      ${table(items,titles,c,true)}
      <p>${g.pair.guess?'My prediction — '+c.order(g.pair.guess).toLowerCase()+'. ':''}${FPS} ${'ticks per second. Event order alone cannot establish cause.'}</p>
      <p>${explanation}</p>
      <p>${'Repair / loss thresholds in model units'} · ${ZONES.map(z=>c.zone(z)+' '+n(DOSE_REPAIRABLE[z],1)+' / '+n(DOSE_LOST[z],1)).join(' · ')}</p>
      <p>${'Lowest margin'} · ${c.zone(report.weakest)} · ${n(report.reserve*100,1)}% ${'of loss threshold. Negative means exceeded.'}</p>
      ${minimal}
    </details>`;
}

export function cellInfo(run:Run,k:number,c:Copy){
  const {n,tick}=c,row=inspect(run).cells[k],s=assumption(run,k);
  return `<p class="iq-scenario"><b>${n(row.width,1)} ${'m'} · ${n(row.fit*100)}%</b> ${c.verdict(s)}</p>
    <p>${'Ticks'} · ${'chalk'} ${tick(row.markTick)} · ${'box smoke'} ${tick(row.smokeTick)}</p>
    <p>${'Cloth breach'} ${n(100*row.breach,2)}% · ${'open area'} ${n(s.open)}&nbsp;${'m²'}</p>
    <div class="iq-zones">${ZONES.map(z=>`<div><b>${c.zone(z)}</b><span>${c.damage(s.zones[z].damage)}</span>${n(s.zones[z].dose)}</div>`).join('')}</div>`;
}

export function inquiry(g:Game):string{
  const run=g.pair.choice,c=language(g.prefs.lang);
  const {n}=c,{mine,cells,nominal,checks,wins,columns}=inspect(run);
  const tabs=checks.map(({change:{key}},i)=>`<button type="button" data-undo="${key}" aria-pressed="${i===0}">${c.choice(key,run.input)}</button>`).join('');
  const rows=Array.from({length:cells.length/columns},(_,j)=>
    '<div role="row">'+cells.slice(j*columns,j*columns+columns).map((cell,k)=>{
      const index=j*columns+k;
      return `<span id="iq-cell-${index}" role="gridcell" aria-selected="${index===nominal}">${n(cell.width,1)} ${'m'} · ${n(cell.fit*100)}%</span>`;
    }).join('')+'</div>').join('');
  return `<div class="inquiry" lang="${c.lang}">
    <div class="iq-heading"><h2>${c.heading}</h2><span>${c.horizon}</span></div>
    <div class="iq-outcome"><strong>${c.verdict(mine)}</strong><p>${c.conclusion(mine)}</p></div>
    <div class="iq-spread">
      <article class="iq-left">
        <h3>${checks.length?'What if we drop one measure?':'Base model'}</h3>
        ${tabs?`<div class="iq-measures" role="group" aria-label="${'Test a reversal'}">${tabs}</div>`:''}
        <div class="iq-contrast">${comparison(g,checks[0]?.change.key,c)}</div>
      </article>
      <article class="iq-right">
        <h3>${'What if the dimensions differ?'}</h3>
        <p>${'Your decisions stay fixed. Tap or use arrows to test portal width and initial fit (±8 percentage points).'}</p>
        <div class="iq-grid" role="grid" tabindex="0" aria-label="${matrixReadout(run,c.lang)}" aria-activedescendant="iq-cell-${nominal}">
          <canvas id="matrix" aria-hidden="true"></canvas><div class="iq-hidden" role="rowgroup">${rows}</div>
        </div>
        <div class="iq-cell" aria-live="polite" aria-atomic="true">${cellInfo(run,nominal,c)}</div>
        <p class="iq-note">${'Doses in model units. Successful trials '}${wins} ${'of'} ${cells.length}${'. This is not a probability. Tests leave the estimate unchanged.'}</p>
      </article>
    </div>
    <div class="iq-end"><p>${'The hall was lost in 1873. Both barrier scenarios are fictional. This model cannot assess safety.'}</p>
      <div><button type="button" data-act="ledger">${'Estimate'}</button><button type="button" data-act="analysis">${'Section'}</button><button type="button" data-act="finish">${'Outcome'}</button></div>
    </div>
  </div>`;
}
