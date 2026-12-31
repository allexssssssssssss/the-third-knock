import {bookmark} from '../app/revisit';
import type {Game} from '../app/session';
import {btn,cap,icon,l} from './print';

export function archiveCode(g:Game){
 const active=bookmark(g);
 const save=active?
  '<label for="currentCode">'+l('Текущий кадр','Current frame')+'</label>'+
  '<input id="currentCode" dir="ltr" spellcheck="false" readonly value="'+active+'">'+
  '<div class="dialog-actions">'+btn('copy',icon('open')+l('Копировать код','Copy code'),'action ink')+
  (/^https?:$/.test(location.protocol)?btn('copy:link',l('Ссылка','Copy link'),'action outline'):'')+'</div>':'';
 return cap(l('Тетрадь · 1873','Notebook · 1873'))+'<h2>'+l('Повторить опыт','Repeat a trial')+'</h2>'+
 '<p class="lead">'+l('В коде записаны решения, прогноз, деление экрана, ракурс и такт. Обе версии будут рассчитаны заново.','The code carries your decisions, forecast, split, camera and tick. Both models will run again.')+'</p>'+
 save+'<div class="code-field"><label for="fromCode">'+l('Другой опыт','Another trial')+'</label>'+
 '<input id="fromCode" maxlength="128" placeholder="ttk4-… / ttk3-… / ttk2-… / ttk1-…" spellcheck="false" dir="ltr" autocapitalize="off" autocomplete="off" aria-describedby="codeNote">'+
 '<div class="dialog-actions">'+btn('import',l('Открыть код','Open code')+icon('arr'),'action outline')+
 (g.lastCode&&g.lastCode!==active?btn('lastTrial',l('Последний опыт','Last trial'),'under'):'')+'</div></div>'+
 '<p role="status" id="codeNote" class="fine">'+l('После третьего удара код открывает сравнение на паузе. При ручном обзоре сохраняется исходная точка выбранной камеры.','After the third knock a code opens a paused comparison. The selected camera returns to its standard framing.')+'</p>'
}
export function reportCode(message:string){
 const note=document.getElementById('codeNote');
 if(note)note.textContent=message
}
export async function copyBookmark(link:boolean){
 const el=document.querySelector<HTMLInputElement>('#currentCode');
 if(!el)return;
 let value=el.value;
 if(link&&/^https?:$/.test(location.protocol)){
  const here=new URL(location.pathname,location.origin);
  here.hash=value;value=here.href
 }
 try{
  await navigator.clipboard.writeText(value);
  reportCode(link?l('Ссылка скопирована.','Link copied.'):l('Код скопирован.','Code copied.'))
 }catch{
  el.focus();el.select();reportCode(l('Код выделен. Скопируйте его вручную.','Code selected. Copy the selection manually.'))
 }
}
