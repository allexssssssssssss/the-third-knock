import {l,btn} from './print';
import {nightReading,atStreetPump} from '../director/nightClock';
import {eventName,stamp} from './hours';


const face=()=>{
 const hours=['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'];
 const marks=Array.from({length:60},(_,n)=>
  '<path transform="rotate('+n*6+')" d="M0 -41v'+(n%5?2:4)+'" stroke-width="'+(n%5?.74:1.45)+'"/>').join('');
 const numbers=hours.map((roman,i)=>{
  const angle=i*Math.PI/6;
  return '<text text-anchor="middle" x="'+(31.6*Math.sin(angle)).toFixed(1)+'" y="'+(3-31.6*Math.cos(angle)).toFixed(1)+'">'+roman+'</text>'
 }).join('');
 return '<svg viewBox="-51 -59 102 111" aria-hidden="true"><defs>'+
 '<radialGradient id="dial"><stop stop-color="#fff8dd"/><stop offset=".8" stop-color="#f7e5be"/><stop offset="1" stop-color="#d6b988"/></radialGradient>'+
 '<linearGradient id="bezel" x2=".82" y2="1"><stop stop-color="#785033"/><stop offset=".3" stop-color="#ffe3a5"/><stop offset=".57" stop-color="#a57239"/><stop offset=".83" stop-color="#f4c37c"/><stop offset="1" stop-color="#996031"/></linearGradient></defs>'+
 '<g stroke="url(#bezel)" stroke-width="3"><circle cy="-50" r="7" fill="none"/><path d="M-5 -52h10v6H-5z" fill="#c89454"/><circle r="47" fill="#352018"/></g>'+
 '<circle r="43" fill="url(#dial)"/><g stroke="#48291b">'+marks+'</g>'+
 '<g font-family="Georgia,serif" font-weight="bold" font-size="9.5" fill="#3b2115">'+numbers+'</g>'+
 '<path stroke="#926034" fill="none" stroke-width=".72" d="M-8 -16h16M-5 -13h10"/>'+
 ('<path id="short-hand" d="M0 -23L-3 -12 -1.6 -6 -1.4 6H1.4L1.6 -6 3 -12Z" fill="#38221a"/>')+
 '<path id="long-hand" d="M0 -38L-1.72 -18 -1 10H1L1.72 -18Z" fill="#211e1b"/>'+
 '<g class="sunrise" stroke="#8f4c20" fill="none" stroke-width="1.7"><path d="M-19 4H19M-11 3A11 11 0 0 1 11 3M0 -16V-21M14 -9l4 -4M-14 -9l-4 -4M-12 9H12M-6 14H6"/></g>'+
 '<circle class="watch-pin" r="3" fill="#b47436" stroke="#39251c" stroke-width="1.2"/></svg>'
};
/** A witness clock accompanies both views. Experiment seconds belong only to
 * the playback controls. Show the same stamp when the left branch changes. */
export function timepiece(){
 return btn('hours',face()+'<span class="watch-label"><strong id="watch-time"></strong>'+
  '<small id="watch-note"></small></span><span class="watch-event" id="watch-event"></span>',
  'watch','aria-haspopup="dialog"')
}
export function showTimepiece(t:number,study:boolean|'city'|'remnant'|'library'=false,trial=false){
 const untimed=!!study,city=study==='city',remnant=study==='remnant',library=study==='library';
 const hand=document.getElementById('long-hand');
 if(!hand)return;
 const watch=hand.closest<HTMLButtonElement>('.watch')!,q=nightReading(t);
 const pump=city||untimed&&atStreetPump(t);
 const key=(library?'library':remnant?'remnant':city?'model-pump':pump?'pump-study':untimed?'roof-study':q.event)+l('ru','en');
 const mode=trial&&!untimed?'trial':'record';
 if(watch.dataset.cue===key&&watch.dataset.track===mode)return;
 watch.dataset.cue=key;watch.dataset.track=mode;
 const angle=(e:Element,n:number)=>e.setAttribute('transform','rotate('+n.toFixed(3)+')');
 angle(hand,q.minute);angle(document.getElementById('short-hand')!,q.hour);
 watch.classList.toggle('untimed-watch',untimed);
 const title=library?l('Утро','Morning'):remnant?l('Сцена','Stage'):city?l('Пожарные','Fire crew'):pump?l('Помпа','Street pump'):untimed?l('Крыша зала','Hall roof'):stamp(q.hhmm),detail=(remnant||library?29:untimed?'28–29':q.day)+l(' окт. 1873',' Oct 1873');
 const name=library?l('Библиотека','Library'):city?l('Час подачи неизвестен','Time of first jet unknown'):untimed?l('Время неизвестно','Time unknown'):eventName(q.event);
 // A contemporary report is never a verdict on either simulated project.
 // Keep the witness's hands and date. Its event is one press away.
 const source=untimed?l('Реконструкция','Reconstruction'):mode==='trial'?l('Париж · из хроники','Paris · historical time'):l('Париж · хроника','Paris · chronicle');
 const caption=mode==='trial'?l('Что было в это время?','What happened then?'):name;
 document.getElementById('watch-time')!.textContent=title;
 document.getElementById('watch-note')!.textContent=detail;
 document.getElementById('watch-event')!.innerHTML='<b>'+source+' ▾</b><span>'+caption+'</span>';
 watch.setAttribute('aria-label',l('Открыть хронику Парижа','Open Paris chronicle')+' · '+detail+' · '+title+' · '+caption);
 watch.classList.toggle('dawn-watch',library||(!untimed&&q.hhmm===null))
}
