import {FPS,SITE,ZONES,type Run,type Zone} from '../contracts';
import type {OneChange} from '../app/oneChange';
import {structureAt,type Moment} from '../app/roofReading';
import {btn,icon,l} from './print';

const fmt=(n:number)=>n.toFixed(2).replace('.',l(',','.'));
const moment=(m:Moment)=>m.kind==='loss'?l('Потеря опоры','Failure'):l('Пик нагрева','Peak heat');
export const markLabel=(m:Moment)=>moment(m)+' · '+fmt(m.tick/FPS)+l(' с',' s');
const partName=(z:Zone)=>z==='roof'?l('Крыша','Roof'):z==='stage'?l('Сцена','Stage'):l('Зал','Hall');
const times=(n:number,fn:(i:number)=>string)=>Array.from({length:n},(_,i)=>fn(i)).join('');

/** A small copperplate section. It is a key to the model, not a surveyed
 * elevation. The whole drawing lives in DOM once per visit. Only moving
 * members and the two scalar gauges are updated on each scrub. */
function engraving(id:string){
 const hatch='url(#'+id+'-hatch)',wash='url(#'+id+'-wash)';
 const truss=(x:number)=>'<path d="M'+x+' 72l108 -36v37l-54 -18v17l27 -27v27l-27 -17 -26 17v-9m-29 9h109m-107 3h108M'+(x+105)+' 37v35m-50 -20v23"/>';
 const box=(k:number)=>'<g transform="translate('+(367+k*4)+' '+(86+18*k)+')">'+
  '<path d="M0 0H'+(67-k*4)+'v14H3Z" fill="#12242c"/><path d="M1 3h24v10M12 3v10M27 0v14M34 2h17M4 5Q11 12 21 5M18 6V3M0 14h'+(67-k*4)+'M0 16h'+(67-k*4)+'"/>'+
  '<path d="M4 0v3M22 0v3M10 14l4 -2 5 2" stroke="#dcac65"/></g>';
 const tails=times(3,i=>'<path d="M'+(268+i*39)+' '+(64+i%2*3)+'q-4 -10 0 -24t0 -27m-4 6 4 -7 5 6"/>');
 return `<svg class="tp-house" viewBox="0 0 460 207" role="img" focusable="false" fill="none" stroke="#a4c2c8" stroke-linejoin="round" stroke-linecap="round">
 <defs>
 <pattern id="${id}-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0v5" stroke="#80a7af" stroke-width="1.32"/></pattern>
 <radialGradient id="${id}-wash"><stop stop-color="#ffd270" stop-opacity=".97"/><stop offset=".42" stop-color="#eb7733" stop-opacity=".79"/><stop offset="1" stop-color="#ac411f" stop-opacity="0"/></radialGradient>
 </defs>
 <g stroke="none" fill="${wash}"><ellipse class="tp-heat-stage" cx="117" cy="144" rx="128" ry="75"/><ellipse class="tp-heat-hall" cx="316" cy="121" rx="124" ry="73"/><ellipse class="tp-heat-roof" cx="321" cy="63" rx="126" ry="44"/></g>
 <g stroke-width=".65" opacity=".62" stroke-dasharray="8 4 2 4">
 <path d="M4 78H453M4 186H453M219 12V200M320 16V200M117 12V200"/>
 <path d="M12 31V185M9 31h6M9 185h6M448 78v107m-3 -107h6m-6 107h6"/>
 </g>
 <g stroke-width="1.1">
 <path d="M18 188H443M18 192H443M26 191v5h-6v4h26v-4h-6v-5M203 191v9h30v-9M421 190v6h-5v4h26v-4h-5v-5" fill="${hatch}"/>
 <path d="M24 60H34V185H24ZM423 78H435V185H423ZM204 73H218V97H204ZM204 179H218V186H204Z" fill="${hatch}"/>
 <path d="M22 60h184M23 66H203M36 180L212 185M37 176l165 5M34 159h11v18M212 185L354 183l5 -5h10v-5h10v-5h10v-5h34"/>
 <path d="M35 179l18 6 18 -5 18 5 18 -4 18 4 18 -3 18 4 17 -3 18 3M36 72h160M36 80h160M38 85h160M43 72V85M163 72V85M170 72V85M177 72V85"/>
 <g class="tp-stage-frame">
 <path d="M17 60L116 27L215 60M24 60l92 -30 90 30M33 59L65 47l51 13 48 -13 39 13M64 47v12l27 -20v21l25 -30v30l28 -21v20l20 -12v12"/>
 <path d="M52 86v79M58 86v62M99 86v63M107 86v63M145 86v70M148 86v70M187 86v89M53 111h42v40H53ZM112 108h28v42h-28Z" opacity=".66"/>
 <path d="M111 85h40v12h-40ZM67 85H47v9h20zM82 107q3 -4 7 0q0 7 -7 8Q75 109 82 107"/>
 </g>
 <path d="M195 69h11v108h-7M218 96h5v85h-5M190 94H232v4H190ZM188 103h10v72h-10M190 173v-69m4 69v-69"/>
 <path class="tp-curtain" d="M210 98v0" stroke-width="4" stroke="#e4c388"/>
 <g class="tp-fire" stroke="#ffc375" fill="#bf572b"><path d="M102 178c-26 -12 -6 -34 -12 -46 13 9 10 15 15 16 8 -26 -2 -34 5 -49 21 23 1 40 19 51 0 -9 9 -12 12 -22 15 37 4 50 -13 51z"/><path d="M110 178q-11 -6 -2 -24l5 7 4 -26 10 23 6 -6q3 19 -6 26" fill="#f7ba66"/></g>
 <g class="tp-roof-shell"><g class="tp-left">${truss(211)}</g><g class="tp-right"><g transform="translate(640 0) scale(-1 1)">${truss(211)}</g></g></g>
 <path class="tp-attic" d="M210 73h9V36h-9zM210 48h7m-7 7h7m-7 7h7" fill="${hatch}" stroke="#e1b66e"/>
 <g class="tp-vapour" stroke="#a6e5ce" stroke-width="2">${tails}</g>
 <g class="tp-vault"><path d="M219 89Q309 56 425 86M219 93Q309 61 425 90M243 81l-1 5m23 -10 -1 5m24 -9v5m66 -5v4"/></g>
 <g class="tp-boxes">${times(4,box)}</g>
 <g class="tp-light">
 <path d="M320 74v22M317 90h6l5 8 -8 6 -8 -6zM308 98q12 8 24 0M313 98l-4 -4m17 4 4 -5M316 100l4 10 5 -10M310 99v4m20 -4v4" stroke="#f2c484" stroke-width="1.4"/>
 </g>
 <path d="${times(10,i=>'M'+(242+11*i)+' 184v-6h5l1 -4h1v10')}"/>
 <path d="M224 184l2 -8h6l1 8m-3 -8v-6m-3 -1h6M344 184l-1 -7h5l3 -9h6M421 162v-9h-15v9m-5 2v10M438 186h-32m-40 0h-11"/>
 <g class="tp-fall" fill="${hatch}"><path d="M235 181l27 -12 16 7 17 -10 26 14 26 -14 15 11 -7 5zM256 165l41 14m-12 3 27 -22m-9 16 37 -20m-19 20 38 -18m-3 11 17 -19"/></g>
 </g>
 <g stroke-width="2" stroke="#f9c779" class="tp-bracket"><path d="M0 15V0H17M83 0H100V15M100 85V100H83M17 100H0V85" vector-effect="non-scaling-stroke"/></g></svg>`
}

function panel(id:'a'|'b'){
 const meter=(key:string,title:string)=>'<div class="tp-meter tp-'+key+'"><span>'+title+'</span><b></b><i></i></div>';
 return '<div class="tp-side tp-'+id+'">'+engraving('tp-'+id)+
  '<div class="tp-stats">'+meter('now',l('Нагрев','Heat'))+meter('dose',l('Доза','Dose'))+'</div>'+
  btn('proofLocate:'+id,'','tp-see')+'</div>'
}
export function sheetHTML(){
 return '<div class="tp-choose" role="group" aria-label="'+l('Часть здания','Part of theatre')+'">'+
  ZONES.map(k=>btn('proofPart:'+k,partName(k),'','data-part="'+k+'"')).join('')+
  '</div><div class="tp-pair">'+panel('a')+panel('b')+'</div>'
}
type Position=ReturnType<typeof structureAt>;
const extent={stage:[19,55,190,136],hall:[215,82,220,109],roof:[211,27,228,54]};
function draw(el:HTMLElement,s:Position){
 const paint=(k:string,a:string,v:string|number)=>{
  const t=el.querySelector('.tp-'+k)!;
  if(t.getAttribute(a)!==String(v))t.setAttribute(a,String(v))
 };
 const opacity=(k:string,n:number)=>paint(k,'opacity',n.toFixed(3));
 const {fall:f,frame:r}=s;
 const [x,y,w,h]=extent[s.zone];
 paint('bracket','transform','translate('+x+' '+y+') scale('+w/100+' '+h/100+')');
 for(const z of ZONES)opacity('heat-'+z,Math.sqrt(r.zones[z].heat));
 opacity('fire',Math.min(1,3*s.fire));
 paint('fire','transform','translate(111 179) scale('+Math.sqrt(Math.max(0,s.fire))+') translate(-111 -179)');
 paint('curtain','d','M210 98v'+(84*r.closure).toFixed(2));opacity('curtain',1-.84*s.cloth);
 paint('left','transform','rotate('+(68*f.roof)+' 211 74)');
 paint('right','transform','rotate('+(-68*f.roof)+' 429 74)');
 paint('stage-frame','transform','translate(0 '+(f.stage*29)+') skewX('+(-3*f.stage)+')');
 opacity('stage-frame',1-.86*f.stage);
 opacity('boxes',1-.75*f.hall);
 opacity('attic',el.dataset.wall==='1'?1:0);
 opacity('vapour',s.ex.extraPerSec>0?Math.min(1,.21+3*s.ex.opening):0);
 opacity('vault',1-f.roof);opacity('fall',Math.max(f.roof,f.hall*.65));
 paint('light','transform','translate(0 '+((SITE.lampBottom-SITE.lampStopBottom)*6.78*f.lamp)+') rotate('+(-12*f.lamp)+' 320 105)');
 const value=(k:string,v:number,cap:number)=>{
  const item=el.querySelector<HTMLElement>('.tp-'+k)!;
  const b=item.querySelector('b')!,str=fmt(v)+' / '+fmt(cap);
  if(b.textContent!==str)b.textContent=str;
  item.style.setProperty('--level',Math.min(100,v/cap*100)+'%')
 };
 value('now',s.heat,1);value('dose',s.dose,s.limit);
 el.dataset.condition=s.damage;
 const see=el.querySelector('button')!,btnText=markLabel(s.moment)+' · 3D';
 if(see.dataset.text!==btnText){
  see.dataset.text=btnText;see.innerHTML='<span>'+btnText+'</span>'+icon('arr');
  see.setAttribute('aria-label',el.dataset.side+' · '+partName(s.zone)+' · '+btnText)
 }
 const vent=s.ex.extraPerSec>0?l('Дым выходит через пролом.','Smoke escapes through the breach.'):'';
 paint('house','aria-label',el.dataset.side+' · '+partName(s.zone)+' · '+fmt(s.tick/FPS)+l(' с. ',' s. ')+vent)
}

export function updateSheet(el:HTMLElement,d:OneChange){
 if(!el.childElementCount)el.innerHTML=sheetHTML();
 for(const b of el.querySelectorAll<HTMLElement>('[data-part]'))b.setAttribute('aria-pressed',String(b.dataset.part===d.part));
 function side(id:string,r:Run,name:string){
  const item=el.querySelector<HTMLElement>('.tp-'+id)!;
  item.dataset.wall=r.input.attic==='partition'?'1':'0';item.dataset.side=name;
  const s=structureAt(r,d.tick,d.part);draw(item,s);return s
 }
 const a=side('a',d.selected.control,l('Другой вариант','One change')),b=side('b',d.trial,l('Ваш проект','Your design'));
 if(d.part==='roof'&&a.ex.extraPerSec+b.ex.extraPerSec>0)
  return l('Дым уходит через пролом. Кровля остывает, накопленная доза остаётся.','Smoke escapes through the opening. The roof cools, but the accumulated dose remains.');
 if(a.damage==='lost'||b.damage==='lost')
  return l('Опора отказала. Выберите время под чертежом, чтобы увидеть обрушение в 3D.','The support failed. Choose its time below the drawing to see the collapse in 3D.');
 return l('Нагрев может спадать. Доза накапливается до порога потери опоры.','Heat can fall. The accumulated dose counts toward structural failure.')
}
