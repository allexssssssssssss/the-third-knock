import type {Game} from '../app/session';
import {COINS} from '../app/experiment';
import type {Work} from '../contracts';
import {computeEstimate} from '../sim';
import {shelf} from '../ui/notes';
import {contest,l,icon} from '../ui/print';
import {plate} from './plates';

const esc=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pct=(n:number)=>Math.round(n*100)+'%';
const works:Work[]=['accept','hire','delay'];

function sketch(g:Game){
  const input=g.pair.input;
  const names=[l('Оставить','As is'),l('Нанять','Hire'),l('Отложить','Delay')];
  const options=works.map((work,k)=>{
    const {builtFit,cost,delayDays}=computeEstimate({...input,work});
    const over=cost>COINS;
    const info=`${pct(builtFit)} · ${cost} ${l('мон.','coins')} · +${delayDays} ${l('дн.','days')}`;
    const action=over?l('Сверх бюджета','Over budget'):l('Принять','Adopt')+' · '+names[k];
    return {work,over,action,description:names[k]+' · '+info+(over?' · '+action:''),
      button:`<button type="button" data-work="${work}" data-over="${over}" data-label="${action}"
        data-summary="${names[k]} · ${info}" aria-pressed="${work===input.work}">
        <b>${names[k]}</b><span>${pct(builtFit)}</span>
        <small>${cost} ${l('мон.','coins')} <em>+${delayDays} ${l('дн.','days')}</em></small></button>`};
  });
  const pos=works.indexOf(input.work), current=options[pos];
  return `<div class="fb-sketch" data-sketch>
    <div class="fb-caption">${l('Гипотеза · стык направляющей','Hypothesis · guide joint')} <b>${l('Бюджет','Budget')} ${COINS}</b></div>
    <p>${input.initialFit===1?l('Стык уже готов. Ни найм, ни отсрочка не улучшат подгонку.','The joint is complete. Extra hands or time cannot improve the fit.'):
      l('Вернёмся в 1821 год. Стык готов на ','Back to 1821. The joint is ')+pct(input.initialFit)+l('. Сдвиньте меловую черту.',' complete. Move the chalk line.')}</p>
    <div class="fb-timber"><input type="range" min="0" max="2" step="1" value="${pos}"
      aria-label="${l('Меловая черта · способ сдачи','Chalk line · work option')}" aria-valuetext="${current.description}"></div>
    <div class="fb-choices">${options.map(o=>o.button).join('')}</div>
    <div class="fb-commit"><span>${l('Подгонка при сдаче · цена с уходом и полотном · задержка','Fit at opening · total with upkeep and cloth · delay')}</span>
    <button type="button" data-commit ${current.over?'disabled':'data-act="adopt:'+current.work+'"'}>${current.action}</button></div>
    <span class="fb-live" role="status">${current.description}</span>
  </div>`;
}

function voice(){
  return `<aside class="fb-voice"><div class="fb-caption">${l('Голос в игре · вымысел','Voice in the game · fiction')}</div>
    ${contest?'':'<p lang="fr">« La main sur la rampe… Attendez le troisième coup. »</p>'}
    ${l('«Руку на поручень… Ждите третьего удара». Реплика придумана для игры.','“Hand on the rail… Wait for the third knock.” A line invented for this work.')}
    <button type="button" data-act="promptVoice">${icon('sound')}${l('Включить звук и услышать суфлёра','Enable audio and hear the prompter')}</button></aside>`;
}

/** Like shelf(), this uses the UI locale selected by Company before rendering. */
export function familyBook(g:Game):string{
  const leaves=shelf().filter(s=>g.unlocked||s.at<=g.story.max);
  const i=g.page, page=Number.isInteger(i)?leaves[i]:undefined;
  const read=leaves.reduce((n,_,k)=>n+Number(g.read.has(k)),0);
  const index=leaves.map((s,k)=>{
    const seen=g.read.has(k);
    return `<button type="button" data-act="leaf:${k}" ${k===i?'aria-current="page"':''}>
      <span>${s.year}</span><b>${esc(s.name)}</b><span aria-label="${seen?l('Прочитано','Read'):l('Не прочитано','Unread')}" role="img">${seen?'✓':'○'}</span></button>`;
  }).join('');
  const heading=l('Семейная тетрадь','Family notebook');
  const category=i===6?l('Аналогия','Analogy'):i===1?l('Мнение современника','Contemporary opinion'):l('Свидетельство','Evidence');
  const lang=i===6?'en':'fr';
  const article=page?`<div class="fb-caption">${category} · ${page.year}</div>
    <h2>${esc(page.short)}</h2>
    <p class="fb-translation">${esc(page.translation)}</p>
    <blockquote lang="${lang}">${esc(page.quote)}</blockquote>
    ${g.unlocked&&i===1?sketch(g):''}
    <a class="fb-source" lang="${lang}" target="_blank" rel="noopener noreferrer" href="${esc(page.href)}">${esc(page.source)} ↗</a>
    <p class="fb-limit">${esc(page.limit)}</p>
    ${i===3?voice():''}`:
    `<p class="fb-translation">${leaves.length?l('Выберите доступный лист.','Choose an available leaf.'):l('Здесь появятся первые записи.','The first notes will appear here.')}</p>`;
  return `<div class="family-book">
    <div class="fb-head">${heading}<span>${page?l('Лист ','Leaf ')+String(i+1).padStart(2,'0'):''}</span></div>
    ${page?'<div class="fb-picture">'+plate(i)+'</div>':''}
    <article class="fb-sheet">${article}
      ${g.unlocked?`<button type="button" class="fb-version" data-act="version">${icon('pen')}${l('Открыть смету','Open estimate')}</button>`:''}
    </article>
    <div class="fb-register">
      <div class="fb-caption">${l('Прочитано','Read')} · ${read}${leaves.length?' / '+leaves.length:''}</div>
      <nav aria-label="${heading}">${index}</nav>
      <p>${l('Семья и её тетрадь придуманы для игры.','The family and its notebook are fictional.')}</p>
    </div>
  </div>`;
}

/** Only the local pencil draft changes. A delegated click on the enabled
 * confirmation is the host's signal to recheck the budget and commit. */
export function mountBook(container:HTMLElement,_g:Game):void{
  const sketch=container.querySelector<HTMLElement>('.family-book [data-sketch]');
  if(!sketch||sketch.dataset.mounted)return;
  const slider=sketch.querySelector<HTMLInputElement>('input')!;
  const choices=Array.from(sketch.querySelectorAll<HTMLButtonElement>('[data-work]'));
  const commit=sketch.querySelector<HTMLButtonElement>('[data-commit]')!;
  const status=sketch.querySelector<HTMLElement>('[role=status]')!;
  function pick(k:number){
    const choice=choices[k];
    if(!choice)return;
    slider.value=String(k);
    choices.forEach(b=>b.setAttribute('aria-pressed',String(b===choice)));
    commit.disabled=choice.dataset.over==='true';
    if(commit.disabled)delete commit.dataset.act;
    else commit.dataset.act='adopt:'+choice.dataset.work;
    commit.textContent=choice.dataset.label!;
    status.textContent=choice.dataset.summary!+(commit.disabled?' · '+commit.textContent:'');
    slider.setAttribute('aria-valuetext',status.textContent);
  }
  slider.addEventListener('input',()=>pick(slider.valueAsNumber));
  choices.forEach((b,k)=>b.addEventListener('click',()=>pick(k)));
  sketch.dataset.mounted='true';
}
