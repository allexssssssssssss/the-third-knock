import {citySvg,stops,type CityLang} from './map';
type Text={title:string,past:string,today:string};
function facts(lang:CityLang):Text[]{
 return [
  {title:'Under the chandelier',
   past:'The chandelier hung above the auditorium. Its position is estimated from the centre line and tiers of boxes.',
   today:'Today this part of the site lies inside the office complex at 6–8 boulevard Haussmann. Its parcel, AU 106, covers 4,638 m². We cannot identify the precise room beneath the old lamp.'},
  {title:'A street across the stage',
   past:'The stage extended from the footlights to the rear wall. Donnet’s plan shows a row of wings on either side.',
   today:'In our reconstruction, rue Chauchat crosses the middle of the stage. The gap between the parcels spans about 12 metres along the stage axis, including the pavements.'},
  {title:'Behind the last wing',
   past:'A passage ran behind the stage. Beyond it, the drawing identifies rooms for singing and dancing and a workshop for upholsterers.',
   today:'The rear wall appears beyond the street, near parcel AU 104. Rooms and walls may have changed over the theatre’s half-century of use.'},
  {title:'The court on rue Drouot',
   past:'The courtyard of the Hôtel de Choiseul opened to the east. The audience entered the theatre on the opposite side of the block.',
   today:'The estate was divided. The city’s heritage commission places 3 rue Drouot and 4 rue Chauchat on former Opera land. They were built separately in 1876 and 1878.'},
 ]
}
const cite=(url:string,label:string)=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+label+' ↗</a>';
function sources(lang:CityLang){
 return '<details class="at-notes"><summary>'+'How we checked the plan'+'</summary>'+
 '<p>'+'This is an interpretation. We aligned the 1821 drawing with the 1 September 2026 parcels using the street corners on rue Rossini. The engraving combines two different floors. This diagram simplifies them into one plan.'+'</p>'+
 '<p>'+'We tested three alignments. All put the hall west of the street and the stage across it. The dotted circle marks an approximate position. The survey cannot resolve individual metres.'+'</p>'+
 '<ul><li>'+cite('https://commons.wikimedia.org/wiki/File:Salle_Le_Peletier_-_Donnet_1821_plate20_GB-Ghent_composite.jpg','Donnet, 1821, plate 20')+'</li>'+
 '<li>'+cite('https://cadastre.data.gouv.fr/datasets/cadastre-etalab','DGFiP / Etalab · 75109 · 01.09.2026')+' · Licence Ouverte 2.0</li>'+
 '<li>'+cite('https://www.data.gouv.fr/datasets/vasserot-parcelles-1810-1836','ALPAGE · A.-L. Bethe · Vasserot PA22947')+' · ODbL 1.0</li>'+
 '<li>'+cite('https://www.parismuseescollections.paris.fr/es/node/174570','Musée Carnavalet · D.8021(1350)(2)')+'</li>'+
 '<li>'+cite('https://vergue.com/post/593/Passage-Opera.html','Marville · Passage de l’Opéra')+'</li>'+
 '<li>'+cite('https://cdn.paris.fr/paris/2019/07/24/d7247a0a0096cc91a9c8be0ae7d293ea.pdf#page=13','Commission du Vieux Paris · p. 13')+'</li>'+
 '<li>'+cite('https://www.bercail.com/paris/75009/boulevard-haussmann/6','6–8, boulevard Haussmann')+'</li></ul></details>'
}
export function atlasPage(lang:CityLang,embedded=true){
 const controls=['1821 plan','Overlay','Paris 2026'];
 return '<section class="ttk-atlas" aria-label="'+'The site'+'"><div class="at-wrap">'+
  '<div class="at-mast"><span><em>III</em> THE THIRD KNOCK</span><span>PARIS &nbsp; IX &nbsp; / &nbsp; 1821 — 2026</span>'+
  (embedded?'<button data-act="cityExit">← Return</button>':'')+'</div>'+
  '<div class="at-body"><div class="at-left"><div class="at-tools">'+controls.map((txt,i)=>'<button data-site-year="'+i+'">'+txt+'</button>').join('')+'</div>'+
  '<div class="at-drawing">'+citySvg(lang)+'</div>'+
  '<div class="at-scale"><span>1821</span><input id="at-opacity" aria-label="'+'Blend the past and present'+'" type="range" min="0" max="100" step="1" value="50"><span>2026</span></div>'+
  '<div class="at-key"><i></i>'+'Theatre · estimated'+'<i></i>'+'Cadastre · 2026'+'<i></i>'+'Rue Chauchat'+'</div></div>'+
  '<div class="at-right"><div class="at-label">'+'AFTER THE FIRE'+' &nbsp; / &nbsp; '+'MAP'+'</div>'+
  '<h1>'+'Where was the theatre?'+'</h1>'+
  '<div class="at-choices">'+stops.map((s,j)=>'<button data-site-select="'+j+'"><span>0'+(j+1)+'</span>'+s.label+'</button>').join('')+'</div>'+
  '<div class="at-fact" aria-live="polite" aria-atomic="true"></div>'+
  '<div class="at-fork"><strong>1875</strong><span>'+'The ruins came down in March. In August the extension of rue Chauchat across the old Opera estate was authorised.'+'</span></div>'+
  '<div class="at-what"><b>'+'What if…'+'</b> '+'Suppose the theatre survived. Could you keep it standing when the city wants a new street?'+'</div>'+
  sources(lang)+'</div></div></div></section>'
}
export function mountAtlas(root:HTMLElement,language:CityLang,embedded=true){
 const el=root.querySelector<HTMLElement>('.ttk-atlas')!;
 const q=<T extends Element=HTMLElement>(s:string)=>el.querySelector<T>(s)!;
 const list=el.querySelectorAll<HTMLElement>('[data-site-select]'),pins=el.querySelectorAll<SVGGElement>('[data-site-point]');
 const slide=q<HTMLInputElement>('#at-opacity'),drawing=q('.at-drawing'),copy=facts(language);
 const choose=(i:number)=>{
  const s=stops[i];if(!s)return;
  const notes=copy[i];
  list.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
  pins.forEach((pin,j)=>pin.classList.toggle('selected',i===j));
  const ring=q('.at-halo');
  ring.setAttribute('transform','translate('+s.x+' '+s.y+')');ring.querySelector('circle')!.setAttribute('r',String(s.spread));
  q('.at-fact').innerHTML='<h2>'+notes.title+'</h2><p><b>1821</b>'+notes.past+'</p><p><b>2026</b>'+notes.today+'</p>';
  el.dataset.index=String(i)
 };
 const apply=(v:number)=>{
  slide.value=String(v);slide.style.setProperty('--p',v+'%');
  drawing.style.setProperty('--old',String(Math.min(1,(100-v)/50)));
  drawing.style.setProperty('--new',String(Math.min(1,v/50)));
  drawing.style.setProperty('--cross',String(Math.min(v/45,(100-v)/45,1)));
  drawing.style.setProperty('--pinon',String(Math.max(0,1-v/30)));
  drawing.style.setProperty('--rossini',String(Math.min(1,v/30)));
  slide.setAttribute('aria-valuetext',v===0?'1821 plan':v===100?'Paris in 2026':'Overlay'+' · '+v+'%');
  el.querySelectorAll<HTMLElement>('[data-site-year]').forEach((b,i)=>b.setAttribute('aria-pressed',String((v<21?0:v>79?2:1)===i)))
 };
 list.forEach((b,i)=>b.onclick=()=>choose(i));
 pins.forEach((p,i)=>p.onclick=()=>choose(i));
 el.querySelectorAll<HTMLElement>('[data-site-year]').forEach((b,i)=>b.onclick=()=>apply(i*50));
 slide.oninput=()=>apply(Number(slide.value));choose(1);apply(50);
}
