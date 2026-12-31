import {bookmark} from '../app/revisit';
import type {Game} from '../app/session';
import {btn,cap,icon} from './print';

export function archiveCode(g:Game){
 const active=bookmark(g);
 const save=active?
  '<label for="currentCode">'+'Current frame'+'</label>'+
  '<input id="currentCode" dir="ltr" spellcheck="false" readonly value="'+active+'">'+
  '<div class="dialog-actions">'+btn('copy',icon('open')+'Copy code','action ink')+
  (/^https?:$/.test(location.protocol)?btn('copy:link','Copy link','action outline'):'')+'</div>':'';
 return cap('Notebook · 1873')+'<h2>'+'Repeat a trial'+'</h2>'+
 '<p class="lead">'+'The code carries your decisions, forecast, split, camera and tick. Both models will run again.'+'</p>'+
 save+'<div class="code-field"><label for="fromCode">'+'Another trial'+'</label>'+
 '<input id="fromCode" maxlength="128" placeholder="ttk4-… / ttk3-… / ttk2-… / ttk1-…" spellcheck="false" dir="ltr" autocapitalize="off" autocomplete="off" aria-describedby="codeNote">'+
 '<div class="dialog-actions">'+btn('import','Open code'+icon('arr'),'action outline')+
 (g.lastCode&&g.lastCode!==active?btn('lastTrial','Last trial','under'):'')+'</div></div>'+
 '<p role="status" id="codeNote" class="fine">'+'After the third knock a code opens a paused comparison. The selected camera returns to its standard framing.'+'</p>'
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
  reportCode(link?'Link copied.':'Code copied.')
 }catch{
  el.focus();el.select();reportCode('Code selected. Copy the selection manually.')
 }
}
