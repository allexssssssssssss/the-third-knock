import {roomLines} from '../ui/roomLabels';
import type { Game } from '../app/session';
import { dateOf } from '../app/experiment';
import { LAST_TICK, ZONES, type Damage } from '../contracts';
import { encodeReceipt } from '../engineering/receipt';
import { evaluatePrediction } from '../engineering/prediction';
import { instrument } from '../engineering/instrument';

const percent = (n:number) => Math.round(n*100)+'%';
const signed = (n:number) => (n>0?'+':'')+n;

// Keep the print preview in sync with the game.
export function recordFor(g:Game) {

  const common = {
    stamp:'ALTERNATIVE HISTORY',
    series:'THE THIRD KNOCK',
    history:'The house was lost in October 1873. The library was saved. The cause of the fire remains uncertain.',
    sources:['Lanet · L’Illustration, № 1602, 08.11.1873','Revue et Gazette musicale de Paris · Incendie de l’Opéra, 02.11.1873']
  };
  // A previous experiment can still be in memory here. Never read it.
  if(g.mode==='salvage') return {
    ...common, kind:'salvage' as const,
    title:'Timbers in place of a theatre',
    detail:'I took the temporary theatre apart before the fire.',
    kept:'The beams are numbered. The notch remains on the rail.',
    lost:'The company has lost its stage. No one will perform here again.',
    limit:'Dismantling is fictional. No fire simulation applies to this choice.'
  };

  const {base,choice,stats,guess,split,angle} = g.pair;
  const {input:i,estimate:e,markTick,smokeTick} = choice;
  const a=base.at(LAST_TICK), b=choice.at(LAST_TICK);
  const lost=ZONES.filter(z=>b.zones[z].damage==='lost');
  const title = choice.saved ? 'The company will return'
    : !lost.length && !b.contained ? (i.period?'Reopening uncertain':'The stage still smoulders')
    : lost.includes('stage') && !lost.includes('hall') ? 'The boxes survived'
    : lost.length===3 ? 'A theatre in ruins'
    : lost.includes('hall') ? 'The hall was lost'
    : 'The hall survived';
  const job = {hire:'Second carpenter',delay:'Delay opening',accept:'Open as is'}[i.work];
  const care = {inspect:'Inspection',repair:'Repair',neglect:'No service'}[i.care];
  const cloth = i.fabric==='treated'?'Treated':'Untreated';
  const condition = (v:Damage) => ({lost:'Lost',repairable:'Needs repair',intact:'Intact'})[v];
  const zones = ZONES.map((z,k)=>[['Stage','Hall','Roof'][k],condition(a.zones[z].damage),condition(b.zones[z].damage)]);
  const outcome=evaluatePrediction(choice).outcome;
  const first={
    'smoke-first':'Smoke in the box',
    'mark-first':'Edge at chalk',
    tie:'Same tick',neither:'Neither event'
  };
  const diff=stats.firstPhysicalDivergence;
  const metric:Record<string,string>={
    closure:'barrier travel',gapM:'gap',
    openM2:'open area',jammed:'jam',
    contained:'containment',
    heat:'heat',dose:'heat dose',
    smoke:'smoke',damage:'damage'
  };
  const [,zone,field]=diff?.metric.split('.')??[];
  const where=zone?zones[ZONES.findIndex(z=>z===zone)]?.[0]:'';
  const delta=stats.estimateDelta;
  const change = diff?.delta==null?'':diff.delta>0?' higher':' lower';
  const measure = diff?.metric==='closure'
    ? (diff.delta!>0?'barrier descended further':'barrier lagged behind')
    : (where?where+' / ':'')+(metric[field??diff?.metric]??diff?.metric)+change;
  const divergence = diff
    ? 'Tick '+diff.tick+' · '+measure
    : '0 · identical fire progression'+(delta.cost?' · '+signed(delta.cost)+' coins':'');
  const ticks=(n:number|null)=>n===null?'none':String(n);
  const decimal=(n:number)=>n.toFixed(2);
  const gate=b.jammed?'Barrier jammed':'Barrier';
  const detail = gate+' · gap '+decimal(b.gapM)+' m · breach '+percent(instrument(choice,LAST_TICK).breach)
    +' · '+(b.contained?'fire contained':'fire not contained');
  let code:string|null=null;
  if(guess) {
    try { code=encodeReceipt({input:i,tick:LAST_TICK,guess,split,angle}); }
    catch(error) { if(!(error instanceof RangeError)) throw error; }
  }
  return {
    ...common, kind:'run' as const, title,detail,zones,code,
    terms:[
      ['Work',job],
      ['Upkeep over 52 years',care],
      ['Fire curtain',cloth],
      ['Fit before / opening / fire',[i.initialFit,e.builtFit,e.finalFit].map(percent).join(' / ')],
      ['Cost and delay',e.cost+' coins'+' · '+signed(e.delayDays)+' days'],
      ['Opening',dateOf(e.delayDays,g.prefs.lang)],
      ...roomLines(i)
    ],
    events:[
      ['My prediction',guess?first[guess]:'—'],
      ['First in the trial',first[outcome]],
      ['Chalk / smoke, ticks',ticks(markTick)+' / '+ticks(smokeTick)]
    ],
    divergence,
    limit:'The barrier and outcome are fictional. Do not use this game model for safety decisions.'
  };
}
export type RecordData=ReturnType<typeof recordFor>;
