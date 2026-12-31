import {citySvg,msg,stops,type CityLang} from './map';
type Text={title:string,past:string,today:string};
function facts(lang:CityLang):Text[]{
 const t=msg(lang);
 return [
  {title:t('Под люстрой','Under the chandelier'),
   past:t('Люстра висела над залом. Её положение на плане оценено по оси зала и рядам лож.','The chandelier hung above the auditorium. Its position is estimated from the centre line and tiers of boxes.'),
   today:t('Здесь находится офисный комплекс по адресу 6–8, boulevard Haussmann. Кадастровая площадь участка AU 106 составляет 4 638 м². Назвать конкретную комнату под люстрой мы не можем.','Today this part of the site lies inside the office complex at 6–8 boulevard Haussmann. Its parcel, AU 106, covers 4,638 m². We cannot identify the precise room beneath the old lamp.')},
  {title:t('Улица поперёк сцены','A street across the stage'),
   past:t('От рампы до задней стены тянулся сценический планшет. По бокам на плане Донне видны ряды кулис.','The stage extended from the footlights to the rear wall. Donnet’s plan shows a row of wings on either side.'),
   today:t('В нашей привязке улица Шоша пересекает середину сцены. От одной границы застройки до другой по оси сцены около 12 метров. В эту полосу входят и тротуары.','In our reconstruction, rue Chauchat crosses the middle of the stage. The gap between the parcels spans about 12 metres along the stage axis, including the pavements.')},
  {title:t('За последней кулисой','Behind the last wing'),
   past:t('По ту сторону задней стены был проход. Дальше на чертеже подписаны комнаты для пения и танца и помещение обойщиков.','A passage ran behind the stage. Beyond it, the drawing identifies rooms for singing and dancing and a workshop for upholsterers.'),
   today:t('По чертежу задняя стена оказывается по другую сторону улицы, близ участка AU 104. Функции комнат и контуры построек за полвека работы театра могли меняться.','The rear wall appears beyond the street, near parcel AU 104. Rooms and walls may have changed over the theatre’s half-century of use.')},
  {title:t('Двор на улице Друо','The court on rue Drouot'),
   past:t('Парадный двор особняка Шуазёль открывался на восток. Посетители входили в театр с противоположной стороны квартала.','The courtyard of the Hôtel de Choiseul opened to the east. The audience entered the theatre on the opposite side of the block.'),
   today:t('Бывшее владение разделили. Городская комиссия относит дома 3, rue Drouot и 4, rue Chauchat к застройке земель Оперы. Их строили отдельно, в 1876 и 1878 годах.','The estate was divided. The city’s heritage commission places 3 rue Drouot and 4 rue Chauchat on former Opera land. They were built separately in 1876 and 1878.')},
 ]
}
const cite=(url:string,label:string)=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+label+' ↗</a>';
function sources(lang:CityLang){
 const t=msg(lang);
 return '<details class="at-notes"><summary>'+t('Как мы проверили план','How we checked the plan')+'</summary>'+
 '<p>'+t('Это реконструкция. Здание 1821 года совмещено с участками на 1 сентября 2026 года по углам квартала у улицы Россини. На исходной гравюре показаны два этажа. Здесь их контуры сведены для чтения. Цвета и детали условны.','This is an interpretation. We aligned the 1821 drawing with the 1 September 2026 parcels using the street corners on rue Rossini. The engraving combines two different floors. This diagram simplifies them into one plan.')+'</p>'+
 '<p>'+t('Проверили три способа привязки. Во всех трёх зал остаётся к западу от улицы, а сцена пересекает её. Пунктир у выбранной точки обозначает приблизительное положение. Точность до метра не установлена.','We tested three alignments. All put the hall west of the street and the stage across it. The dotted circle marks an approximate position. The survey cannot resolve individual metres.')+'</p>'+
 '<ul><li>'+cite('https://commons.wikimedia.org/wiki/File:Salle_Le_Peletier_-_Donnet_1821_plate20_GB-Ghent_composite.jpg',t('Донне, 1821, лист 20','Donnet, 1821, plate 20'))+'</li>'+
 '<li>'+cite('https://cadastre.data.gouv.fr/datasets/cadastre-etalab','DGFiP / Etalab · 75109 · 01.09.2026')+' · Licence Ouverte 2.0</li>'+
 '<li>'+cite('https://www.data.gouv.fr/datasets/vasserot-parcelles-1810-1836','ALPAGE · A.-L. Bethe · Vasserot PA22947')+' · ODbL 1.0</li>'+
 '<li>'+cite('https://www.parismuseescollections.paris.fr/es/node/174570','Musée Carnavalet · D.8021(1350)(2)')+'</li>'+
 '<li>'+cite('https://vergue.com/post/593/Passage-Opera.html','Marville · Passage de l’Opéra')+'</li>'+
 '<li>'+cite('https://cdn.paris.fr/paris/2019/07/24/d7247a0a0096cc91a9c8be0ae7d293ea.pdf#page=13','Commission du Vieux Paris · p. 13')+'</li>'+
 '<li>'+cite('https://www.bercail.com/paris/75009/boulevard-haussmann/6','6–8, boulevard Haussmann')+'</li></ul></details>'
}
export function atlasPage(lang:CityLang,embedded=true){
 const t=msg(lang);
 const controls=[t('План 1821','1821 plan'),t('Вместе','Overlay'),t('Париж 2026','Paris 2026')];
 return '<section class="ttk-atlas" aria-label="'+t('Участок театра','The site')+'"><div class="at-wrap">'+
  '<div class="at-mast"><span><em>III</em> THE THIRD KNOCK</span><span>PARIS &nbsp; IX &nbsp; / &nbsp; 1821 — 2026</span>'+
  (embedded?'<button data-act="cityExit">← '+t('Вернуться','Return')+'</button>':'<button data-site-lang>'+t('English','Русский')+'</button>')+'</div>'+
  '<div class="at-body"><div class="at-left"><div class="at-tools">'+controls.map((txt,i)=>'<button data-site-year="'+i+'">'+txt+'</button>').join('')+'</div>'+
  '<div class="at-drawing">'+citySvg(lang)+'</div>'+
  '<div class="at-scale"><span>1821</span><input id="at-opacity" aria-label="'+t('Совместить прошлое и настоящее','Blend the past and present')+'" type="range" min="0" max="100" step="1" value="50"><span>2026</span></div>'+
  '<div class="at-key"><i></i>'+t('Театр · реконструкция','Theatre · estimated')+'<i></i>'+t('Кадастр · 2026','Cadastre · 2026')+'<i></i>'+t('Улица Шоша','Rue Chauchat')+'</div></div>'+
  '<div class="at-right"><div class="at-label">'+t('ПОСЛЕ ПОЖАРА','AFTER THE FIRE')+' &nbsp; / &nbsp; '+t('КАРТА','MAP')+'</div>'+
  '<h1>'+t('Где был театр?','Where was the theatre?')+'</h1>'+
  '<div class="at-choices">'+stops.map((s,j)=>'<button data-site-select="'+j+'"><span>0'+(j+1)+'</span>'+t(s.label[0],s.label[1])+'</button>').join('')+'</div>'+
  '<div class="at-fact" aria-live="polite" aria-atomic="true"></div>'+
  '<div class="at-fork"><strong>1875</strong><span>'+t('В марте разобрали руины. В августе разрешили продлить rue Chauchat через бывшее владение Оперы.','The ruins came down in March. In August the extension of rue Chauchat across the old Opera estate was authorised.')+'</span></div>'+
  '<div class="at-what"><b>'+t('Что, если…','What if…')+'</b> '+t('Представьте, что театр уцелел. Как отстоять его, когда городу понадобится новая улица?','Suppose the theatre survived. Could you keep it standing when the city wants a new street?')+'</div>'+
  sources(lang)+'</div></div></div></section>'
}
export function mountAtlas(root:HTMLElement,language:CityLang,embedded=true){
 const el=root.querySelector<HTMLElement>('.ttk-atlas')!;
 const q=<T extends Element=HTMLElement>(s:string)=>el.querySelector<T>(s)!;
 const list=el.querySelectorAll<HTMLElement>('[data-site-select]'),pins=el.querySelectorAll<SVGGElement>('[data-site-point]');
 const slide=q<HTMLInputElement>('#at-opacity'),drawing=q('.at-drawing'),copy=facts(language),t=msg(language);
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
  slide.setAttribute('aria-valuetext',v===0?t('План 1821 года','1821 plan'):v===100?t('Париж 2026 года','Paris in 2026'):t('Совмещение','Overlay')+' · '+v+'%');
  el.querySelectorAll<HTMLElement>('[data-site-year]').forEach((b,i)=>b.setAttribute('aria-pressed',String((v<21?0:v>79?2:1)===i)))
 };
 list.forEach((b,i)=>b.onclick=()=>choose(i));
 pins.forEach((p,i)=>p.onclick=()=>choose(i));
 el.querySelectorAll<HTMLElement>('[data-site-year]').forEach((b,i)=>b.onclick=()=>apply(i*50));
 slide.oninput=()=>apply(Number(slide.value));choose(1);apply(50);
 if(!embedded)q('[data-site-lang]').onclick=()=>{
  const other=language==='en'?'ru':'en',x=Number(el.dataset.index),v=slide.value;
  const open=q<HTMLDetailsElement>('.at-notes').open;
  document.documentElement.lang=other;root.innerHTML=atlasPage(other,false);mountAtlas(root,other,false);
  root.querySelector<HTMLElement>('[data-site-select="'+x+'"]')?.click();
  const range=root.querySelector<HTMLInputElement>('#at-opacity')!;range.value=v;range.dispatchEvent(new Event('input'));
  root.querySelector<HTMLDetailsElement>('.at-notes')!.open=open;
  root.querySelector<HTMLElement>('[data-site-lang]')!.focus({preventScroll:true})
 }
}
