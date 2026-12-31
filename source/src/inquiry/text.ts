import {BASELINE,FPS,LAST_TICK,ZONES,type Inputs,type Zone,type Damage} from '../contracts';
import type {DecisionKey} from '../engineering/lab';
import type {PredictionOutcome} from '../engineering/prediction';
import type {Lang} from '../ui/print';
import type {Summary,Check} from './model';

export function language(lang:Lang){

  const n=(v:number,d=2)=>v.toFixed(d);
  const tick=(value:number|null)=>value===null?'none':String(value);
  const sec=(value:number)=>n(value/FPS)+' s';
  const zone=(z:Zone)=>({stage:'Stage',hall:'Hall',roof:'Roof'})[z];
  const damage=(d:Damage)=>({lost:'Lost',repairable:'Repair',intact:'Intact'})[d];
  const order=(p:PredictionOutcome)=>({
    'mark-first':'Chalk first','smoke-first':'Smoke first',
    neither:'Neither',tie:'Same tick'
  })[p];
  const choice=(key:DecisionKey,x:Readonly<Inputs>=BASELINE)=>{
    if(key==='store')return x.store?'Separate store':'Scenery by the stage';
    if(key==='water')return x.water?'Hand pump and tank':'Fire watch';
    if(key==='attic')return x.attic?'Masonry wall':'Shared loft';
    if(key==='seating')return {velvet:'Velvet seats',cane:'Cane seats',oak:'Oak seats'}[x.seating??'velvet'];
    if(key==='aisles')return {centre:'Centre aisle',side:'Side aisles',cross:'Cross aisle'}[x.aisles??'centre'];
    if(key==='drape')return {grand:'Grand drape',short:'Light drape',stored:'Store the drape'}[x.drape??'grand'];
    if(key==='fabric')return x.fabric==='treated'?'Treated cloth':'Untreated cloth';
    if(key==='care')return {neglect:'No service',inspect:'Inspection',repair:'Mechanism repair'}[x.care];
    return {accept:'Open as is',hire:'Second carpenter',delay:'Delay opening'}[x.work];
  };
  function verdict(s:Summary){
    if(s.saved)return 'The theatre can reopen';
    if(!s.lost.length)return s.fire<.012?'Reopening uncertain':'The fire still smoulders';
    if(s.lost.length===3)return 'The theatre was lost';
    if(!s.lost.includes('hall'))return 'The hall survived';
    return 'The hall was lost';
  }
  function conclusion(s:Summary){
    const same=ZONES.every(z=>s.zones[z].damage===s.zones.stage.damage);
    const names=same?({
      lost:'The stage, hall and roof were lost',
      repairable:'The stage, hall and roof need repairs',
      intact:'The stage, hall and roof are intact'
    })[s.zones.stage.damage]:ZONES.map(z=>{
      const d=s.zones[z].damage;
      const state=d==='lost'?'was lost':
        d==='repairable'?'needs repair':'is intact';
      return 'the '+zone(z).toLowerCase()+' '+state;
    }).join(', ');
    const fire=s.since!==null?'Containment held from '+sec(s.since)+
      ' to the end of the trial.':
      s.containedOnce?'Containment lapsed before the end.':
      s.fire<.012?'Open flames died out. The model’s containment criteria were not all met.':
      'The fire remains active even if smoke levels fall.';
    return names[0].toUpperCase()+names.slice(1)+'. '+fire;
  }
  function effect(s:Summary,c:Check){
    const {change:d,control:v,preserved,sacrificed}=c;
    if(d.physicallyNull){
      const price=d.costDelta>0?'Extra cost '+d.costDelta+' coins':
        d.daysDelta>0?'Delay of '+d.daysDelta+' days':'Same price';
      return price+'. No physical change.'+
        (d.key==='work'&&s.built===1?' The joint was already complete.':'');
    }
    // Compare the intervention to its own matched control. Chronology is
    // reported separately and is never used to infer the mechanism.
    const mechanism=d.key==='attic'?'The wall blocks direct heating through the loft.':
      d.key==='store'?'Storing spare sets separately leaves less fuel on stage.':
      d.key==='water'?'The pump cools the source until the tank runs dry.':
      d.key==='seating'?'The new seats change the amount of upholstery in the stalls.':
      d.key==='aisles'?'Making space for aisles left fewer seats and less material in the hall.':
      d.key==='drape'?'The stage held less heavy cloth.':
      d.key==='fabric'?
      (s.breach<v.breach?'Treatment reduced burn-through.':
        'Treatment reduced heat transmission through the cloth.'):
      (s.gap<v.gap?'A closer fit narrowed the gap.':
        s.gap>v.gap?'Wear widened the gap.':
        'The barrier moved differently.');
    let result:string;
    if(d.necessary)result='Without it, '+
      (v.since===null?'the fire stayed active.':'part of the building was lost.');
    else if(!s.saved&&v.saved)result='Without it, the house can reopen after repairs.';
    else if(preserved.length||sacrificed.length){
      const list=(zs:Zone[])=>zs.length===3?'all three zones':zs.map(z=>('the '+zone(z).toLowerCase())).join(' and ');
      result=[preserved.length?'This spared '+list(preserved)+'.':'',
        sacrificed.length?'This also cost us '+list(sacrificed)+'.':''].filter(Boolean).join(' ');
    }else if(s.saved)result='The house survived both trials.';
    else if(Math.abs(d.deltaStageDose)>.005)result=(d.deltaStageDose<0?'Stage dose fell by ':
      'Stage dose rose by ')+n(Math.abs(d.deltaStageDose))+' model units.';
    else result='The number of lost zones was unchanged.';
    return mechanism+' '+result;
  }
  const heading='What made a difference?';
  const horizon='Fictional model'+' · '+LAST_TICK/FPS+' s';
  return {lang,n,tick,sec,zone,damage,choice,verdict,conclusion,effect,order,heading,horizon};
}
export type Copy=ReturnType<typeof language>;
