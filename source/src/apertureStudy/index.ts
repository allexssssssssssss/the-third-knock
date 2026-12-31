import type {OneChange} from '../app/oneChange';
import {SITE,type Run} from '../contracts';
import {instrument} from '../engineering/instrument';
import {getRunTelemetry} from '../sim';
import {aperture} from '../sim/field';

type Lang='en'|'ru';
const labels={
 en:{under:'Below edge',burn:'Burn-through',other:'Other edge',unit:'m²',
    flow:['No transfer to hall','Smoke under curtain','Smoke through cloth','Smoke below and through cloth','Smoke at seams'],
    note:'Hatching shows the fraction burned through, not the location.'},
 ru:{under:'Под кромкой',burn:'Прогар',other:'Другая кромка',unit:'м²',
    flow:['Нет переноса в зал','Дым под занавесом','Дым сквозь ткань','Дым снизу и сквозь ткань','Дым по краям'],
    note:'Штриховка показывает долю прогара. Положение отверстий неизвестно.'}
};

// No search for events. SmokeField assigns a path only to positive transfers.
export function readOpening(run:Run,tick:number){
  const telemetry=getRunTelemetry(run);
  if(!telemetry)return null;
  const f=run.at(tick),m=instrument(run,tick);
  const incoming=telemetry.stageToHall[tick];
  const routes=aperture(f.gapM,telemetry.portalWidth,m.breach);
  const flow=incoming>0?((routes.edge>0?1:0)+(routes.breach>0?2:0)||4):0;
  return {gap:f.gapM,width:telemetry.portalWidth,lower:f.openM2,burned:m.breach*m.coveredM2,
    breach:m.breach,total:m.effectiveM2,flow};
}
type Reading=NonNullable<ReturnType<typeof readOpening>>;
export function edgeAt(m:number){return 100*(1-m/SITE.portalHeight)}
export function distinguish(a:number,b:number){return Math.abs(edgeAt(a)-edgeAt(b))*.88>=4}
export function eligible(d:OneChange){
  const k=d.selected.key;
  return !d.sheet&&d.view==='detail'&&(k==='work'||k==='care'||k==='fabric');
}

function panel(host:HTMLElement,side:'a'|'b',lang:Lang){
  const l=labels[lang],el=host.ownerDocument.createElement('div');
  el.className='ap-study ap-'+side;
  el.innerHTML=`<div class="ap-card" role="img">
    <div class="ap-portal"><div class="ap-cloth"></div><div class="ap-edge"></div><div class="ap-peer"></div></div>
    <div class="ap-key">
      <div class="ap-lower">${l.under}<b></b></div>
      <div class="ap-loss">${l.burn}<b></b></div>
    </div>
    <div class="ap-flow"></div>
  </div>`;
  el.hidden=true;host.append(el);
  const get=(s:string)=>el.querySelector<HTMLElement>(s)!;
  const card=get('.ap-card'),portal=get('.ap-portal'),peer=get('.ap-peer');
  const lower=get('.ap-lower b'),burn=get('.ap-loss b'),status=get('.ap-flow');
  function area(n:number){
    const value=n===0?'0':n<.05?'<0.1':n.toFixed(1);
    return (lang==='ru'?value.replace('.',','):value)+' '+l.unit;
  }
  function put(node:HTMLElement,text:string){if(node.textContent!==text)node.textContent=text}
  function prop(key:string,value:string){
    if(portal.style.getPropertyValue(key)!==value)portal.style.setProperty(key,value);
  }
  function update(r:Reading,other:Reading){
    if(el.hidden)el.hidden=false;
    prop('--ap-edge',edgeAt(r.gap)+'%');
    prop('--ap-width',88*r.width/SITE.portalHeight+'px');
    // Uniform stripe duty cycle across the ENTIRE lowered portion.
    prop('--ap-ink',8*r.breach+'px');
    const show=distinguish(r.gap,other.gap);
    if(peer.hidden===show)peer.hidden=!show;
    if(show)prop('--ap-peer',edgeAt(other.gap)+'%');
    const a=area(r.lower),b=area(r.burned),msg=l.flow[r.flow];
    put(lower,a);put(burn,b);put(status,msg);
    const alt=[l.under,a,l.burn,b,msg,l.note].join(' · ');
    if(card.getAttribute('aria-label')!==alt)card.setAttribute('aria-label',alt);
  }
  return {update,hide(){if(!el.hidden)el.hidden=true},dispose(){el.remove()}};
}

/** Mount once per .one-change. The host owns --split and all pointer input. */
export function createApertureStudy(root:HTMLElement,lang:Lang){
  const host=root.querySelector<HTMLElement>('.oc-slide');
  if(!host||!root.matches('.one-change'))throw Error('Missing OneChange slider');
  const a=panel(host,'a',lang),b=panel(host,'b',lang);
  let control:Run|undefined,trial:Run|undefined,tick=-1,dead=false;
  return {
    update(study:OneChange){
      if(dead)return;
      if(!eligible(study)){a.hide();b.hide();tick=-1;return}
      if(tick===study.tick&&control===study.selected.control&&trial===study.trial)return;
      tick=study.tick;control=study.selected.control;trial=study.trial;
      const left=readOpening(control,tick),right=readOpening(trial,tick);
      if(!left||!right){a.hide();b.hide();return}
      a.update(left,right);b.update(right,left);
    },
    dispose(){
      if(dead)return;
      dead=true;control=trial=undefined;a.dispose();b.dispose();
    }
  };
}
