export type Lang='ru'|'en';
// The competition export is English, including a visit with a saved
// review preference or a copied review URL. Normal builds stay bilingual.
declare const __TTK_CONTEST__:boolean;
export const contest=typeof __TTK_CONTEST__!=='undefined'&&__TTK_CONTEST__;
let lang:Lang=contest?'en':'ru';
export function setLang(l:Lang){lang=contest?'en':l;document.documentElement.lang=lang}
export const l=(ru:string,en:string)=>!contest&&lang==='ru'?ru:en;
const paths={
 sound:'M4 9h4l5-4v14l-5-4H4Z M16 8q4 4 0 8 M19 5q7 7 0 14',
 mute:'M3 9h4l5-4v14l-5-4H3Z M16 9l6 6 M22 9l-6 6',
 book:'M3 5q4-2 9 1 5-3 9-1v14q-4-2-9 1-5-3-9-1z M12 6v14 M6 8.5l3 .5 M6 12l3 .5 M15 9l3-.5',
 play:'M7 4v16l13-8z',pause:'M8 5v14 M16 5v14',next:'M4 6v12l10-6z M18 5v14',
 compass:'M12 1v3 M23 12h-3 M12 23v-3 M1 12h3 M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M16 8l-3 5-5 3 3-5Z',
 close:'M6 6l12 12 M18 6 6 18',arr:'M3 12h17 M14 5l7 7-7 7',back:'M21 12H4 M10 5l-7 7 7 7',
 open:'M6 7V4h14v14h-3 M3 7h14v14H3Z M3 7l7 7 7-7',
 replay:'M4 9A9 9 0 1 1 4 16 M4 3v6h6',
 first:'M5 4v16 M9 12h12 M16 6l-7 6 7 6',
 slip:'M2 12h20 M6 8l-4 4 4 4 M18 8l4 4-4 4 M12 3v18',
 camera:'M3 8h4l2-3h6l2 3h4v11H3Z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 rule:'M2 5h20v14H2z M6 5v5 M10 5v3 M14 5v5 M18 5v3',
 pen:'M4 20l1-6L17 2l5 5-12 12Z M14 5l5 5 M5 14l5 5',
 note:'M3 9h9 M3 13h12 M3 17h7 M5 4h14q2 0 2 2v15H5 M5 21q-2 0-2-2V6q0-2 2-2',
 wave:'M2 12h3l2-6 3 13 3-16 3 14 2-7 1 2h3',
 more:'M3 6h18 M3 12h18 M3 18h18',
 step:'M6 14c-2-3-3-7-1-9 2-2 4 0 4 3l1 5zM6 17l4-1 .5 3q-1 2-3 .8zM14 9c0-3 1-7 3-7s3 3 1 8zM14 12l4 1-1 2q-2 1-3-1z',
 hand:'M7 13V6a1.5 1.5 0 0 1 3 0V3.5a1.5 1.5 0 0 1 3 0V5a1.5 1.5 0 0 1 3 0v2a1.5 1.5 0 0 1 3 0v8q0 7-7 7-4 0-7-5l-3-5q1.5-2 5 1 M10 6v5 M13 5v6 M16 7v5',
 download:'M12 3v12 M6 10l6 6 6-6 M4 16v4h16v-4',
 expand:'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6',
 help:'M4 12a8 8 0 1 1 16 0 8 8 0 1 1-16 0 M9 9a3 3 0 0 1 6 0c0 2-3 2-3 5 M12 16v1'
};
export type Icon=keyof typeof paths;
export const icon=(k:Icon)=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';
export const btn=(id:string,text:string,cls='',other='')=>'<button type="button" data-act="'+id+'" class="'+cls+'" '+other+'>'+text+'</button>';
export const mini=(id:string,k:Icon,title:string,cls='')=>btn(id,icon(k),'mini '+cls,'title="'+title+'" aria-label="'+title+'"');
export const tab=(a:string,t:string,yes:boolean)=>btn(a,t,'tab'+(yes?' selected':''),'aria-pressed="'+yes+'"');
export const cap=(text:string)=>'<div class="cap">'+text+'</div>';
export const row=(name:string,text:string)=>'<div class="datum"><span>'+name+'</span><b>'+text+'</b></div>';
export const master=()=>l('Третий удар','The Third Knock');
export const identity=()=>'<svg class="seal" viewBox="0 0 44 44" aria-hidden="true" stroke="currentColor" stroke-width="1.2" fill="none"><circle cx="22" cy="22" r="20"/><path d="M6 23Q22 1 38 23M7 26Q22 43 37 26M15 18v10M22 13v17M29 18v10M13 28h4m3 2h4m3-2h4"/><path d="M22 4l2 3-2 3-2-3z" fill="currentColor"/></svg>';
