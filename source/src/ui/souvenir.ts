import type {Game} from '../app/session';
import {recordFor} from '../printshop/record';
import {btn,cap,icon,l,row} from './print';
import {resultLabel} from './pair';

/** A reflowable transcript keeps the verso legible without zooming or saving an image. */
function transcript(data:ReturnType<typeof recordFor>){
 const lines=(rows:string[][])=>rows.map(([a,b])=>row(a,b)).join('');
 const facts=data.kind==='salvage'?lines([[l('Сохранено','Kept'),data.kept],[l('Утрачено','Lost'),data.lost]]):
  lines([...data.terms,...data.events])+
  '<h3>'+l('От базы к моей версии','From base to my version')+'</h3>'+
  lines(data.zones.map(([zone,a,b])=>[zone,a+' → '+b]))+
  '<p>'+data.divergence+'</p>'+(data.code?'<code>'+data.code+'</code>':'');
 return '<details class="card-words" hidden><summary>'+l('Прочитать оборот','Read the transcript')+'</summary>'+
  '<h3>'+data.title+'</h3>'+facts+'<p>'+data.detail+'</p><p>'+data.limit+'</p><p>'+data.history+'</p>'+
  '<small>'+data.sources.join('<br>')+'</small></details>'
}
export function printDialog(g:Game){
 const data=recordFor(g);
 const method=g.mode==='salvage'?l('Разборка','Dismantling'):g.pair.choice.saved?l('После ремонта','After repairs'):
  l('Повреждения без дыма и пламени','Damage shown without smoke or flame');
 return cap(l('Моя версия','My revision')+' &nbsp; · &nbsp; '+method)+'<h2>'+resultLabel(g)+'</h2>'+
  '<div class="card-window" tabindex="0" role="region" aria-label="'+data.title+'"><canvas id="card" role="img" aria-label="'+data.stamp+' · '+data.title+'"></canvas></div>'+
  '<div class="dialog-actions">'+btn('flip',icon('replay')+l('Перевернуть','Turn over'),'action outline')+
  '<button class="action outline" type="button" aria-controls="card" aria-pressed="false" data-magnify>'+icon('expand')+'<span>'+l('Крупнее','Enlarge')+'</span></button>'+
  btn('download',icon('download')+l('Обе стороны · PNG','Both sides · PNG'),'action ink')+'</div>'+transcript(data)
}

/** Scale the local print. These handlers belong to this dialog only. */
export function viewCard(card:HTMLCanvasElement,pic:HTMLCanvasElement,back:boolean){
 card.width=pic.width;card.height=pic.height;card.getContext('2d')!.drawImage(pic,0,0);
 const win=card.parentElement!,pages=win.parentElement!;
 const fit=pages.querySelector<HTMLButtonElement>('[data-magnify]')!;
 const detail=pages.querySelector<HTMLDetailsElement>('.card-words')!;
 detail.hidden=!back;detail.open=false;
 const pressed=(expanded:boolean)=>{
  fit.setAttribute('aria-pressed',String(expanded));
  fit.querySelector('span')!.textContent=expanded?l('Уместить','Fit'):l('Крупнее','Enlarge')
 };
 const zoom=(z:number,x=0,y=0)=>{
  const rect=card.getBoundingClientRect(),frame=win.getBoundingClientRect();
  const px=(x-rect.left)/rect.width,py=(y-rect.top)/rect.height;
  const active=z>1.025;
  win.classList.toggle('magnified',active);pressed(active);
  if(active){
   card.style.width=Math.round(Math.min(2350,Math.max(win.clientWidth*z,win.clientWidth+1)))+'px';
   win.scrollTo(x?card.clientWidth*px-(x-frame.left):0,y?card.clientHeight*py-(y-frame.top):0)
  }else{
   card.style.removeProperty('width');win.scrollTo(0,0)
  }
 };
 zoom(1);
 const toggle=(x=0,y=0)=>{
  zoom(win.classList.contains('magnified')?1:Math.max(1.85,1050/win.clientWidth),x,y);
  if(win.classList.contains('magnified'))win.focus({preventScroll:true})
 };
 fit.onclick=()=>toggle();
 win.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle()}};
 const points=new Map<number,{x:number,y:number}>();let moved=false;
 const span=()=>{const [a,b]=[...points.values()];return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
 win.onpointerdown=e=>{
  if(e.button!==0||points.size>=2)return;
  if(!points.size)moved=false;
  points.set(e.pointerId,{x:e.clientX,y:e.clientY});win.setPointerCapture(e.pointerId);
  if(points.size===2)moved=true
 };
 win.onpointermove=e=>{
  const old=points.get(e.pointerId);if(!old)return;
  const dx=old.x-e.clientX,dy=old.y-e.clientY;
  if(!moved&&Math.hypot(dx,dy)<5)return;
  moved=true;
  if(points.size===2){
   const before=span();points.set(e.pointerId,{x:e.clientX,y:e.clientY});
   const [a,b]=[...points.values()];
   zoom(card.clientWidth/win.clientWidth*span()/before,(a.x+b.x)/2,(a.y+b.y)/2)
  }else{
   points.set(e.pointerId,{x:e.clientX,y:e.clientY});
   if(win.classList.contains('magnified'))win.scrollBy(dx,dy);
   else pages.scrollBy(0,dy)
  }
 };
 win.onpointerup=e=>{if(points.delete(e.pointerId)&&!moved)toggle(e.clientX,e.clientY)};
 win.onpointercancel=win.onlostpointercapture=e=>{points.delete(e.pointerId)}
}
