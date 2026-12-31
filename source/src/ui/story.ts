import {contest,btn,mini,icon,l,identity,master,type Icon} from './print';
import {GATES,openingWatch,chapter,END,DAWN_END,daybreakCue,daybreakAt,libraryAt,DRAGS,screenTime,toShort,type Gate} from '../director/score';
import {overTheHouse,houseBreak,atStreetPump} from '../director/nightClock';
import {clockString} from '../director/math';
import type {Game} from '../app/session';
import {timepiece,showTimepiece} from './watch';
import {noteAt,shelf} from './notes';
import {openingLine,openingQuestion} from './premiere';

function labels():Record<Gate,string>{
 return {step:l('Вернуть время','Rewind time'),scar:l('Проведите по зарубке','Trace the notch'),
  line:l('Натяните меловой шнур','Pull the chalk line'),knock1:l('Первый удар','The first knock'),
  grow:l('Ведите рукой по чертежу','Follow the drawing'),pass:l('Передайте жезл','Pass the staff'),
  knock2:l('Второй удар','The second knock'),balcony:l('Посмотрите с балкона','Look out from the balcony'),
  match:l('Совместите разрез с залом','Align the section'),air:l('Откуда может прийти дым?','Where might the smoke enter?'),
  release:l('Отпустите время','Let time run'),knock3:l('Третий удар','The third knock')}
}
function text(t:number,guess:Game['story']['hypothesis'],keep:boolean){
 const lines:[number,number,string][]=[
 [.2,1.12,l('Пятьдесят два года спустя…','Fifty-two years later…')],
 [1.12,2.8,l('За одну ночь огонь уничтожит весь зал.','Fire will take this whole hall in a single night.')],
 [2.9,4.8,l('Давай вернёмся туда, где всё началось.','Wait. Let’s go back to the day they started building it.')],
 [5.08,8.01,l('Видишь зарубку? Её оставил мой прадед.','See that notch? My great-grandfather made it.')],
 [8.1,10.52,l('Прадеду семнадцать. Он ученик плотника.','My great-grandfather is seventeen. A carpenter’s apprentice.')],
 [10.6,13.96,l('Перед спектаклем в театре дают три удара.','Three knocks tell the audience the play is about to begin.')],
 [14.28,17.18,l('Белая черта отмечает край будущей сцены.','That chalk line marks the edge of the stage to come.')],
 [17.28,19.02,l('А это поручень первой ложи.','This rail is for the first box.')],
 [19.14,21.44,l('Мастер ведёт ладонью по дереву. Ни одной щепки.','The master runs his palm along it. Not a splinter.')],
 [23.42,26.1,l('Первый удар. Пустой зал отвечает.','The first knock. The empty house answers.')],
 [26.13,28.63,l('Вечером прадед сам надрезал гладкое дерево.','That evening he took a knife to the smooth rail himself.')],
 [33.02,34.94,l('Театр построили на время.','The theatre was only temporary.')],
 [35.08,38.34,l('«Когда разберут, я свою доску узнаю».','“When they take it down, I’ll know which board was mine.”')],
 [38.83,43.94,l('На премьере хозяин театра был в ложе. Прадед сидел в партере.','The owner watched from his box. My great-grandfather sat in the stalls.')],
 [44.14,49.55,l('Полез за своим билетом. Вытащил стружку.','He reached for his own ticket. Out came a wood shaving.')],
 [49.76,54.91,l('За его зарубку зацепилась ниточка дамской перчатки.','A thread from a lady’s glove caught on his notch.')],
 [55.02,58.89,l('Театр так и не разобрали. Тут вырос мой дед.','They never took it down. My grandfather grew up here.')],
 [59.17,64.78,l('Отец вложил ему в руки жезл. «А теперь послушай».','His father handed him the staff. “Now listen.”')],
 [65.3,68.99,l('Дед стал машинистом сцены. Второй удар.','Grandfather became a stagehand. The second knock.')],
 [70.3,75.13,l('Его рука уже в воздухе. Зал всё ещё звучит.','His hand is in the air. The hall is still ringing.')],
 [75.15,77.87,l('Этот пол они чинили вдвоём.','He and his father mended this floor together.')],
 [78.08,81.93,l('С балкона дед видел и сцену, и первую ложу.','From here he could see the stage and the first box.')],
 [82.13,85.47,l('«Временному» театру уже 52 года.','Their “temporary” theatre is now 52 years old.')],
 [86.05,89.6,l('Сюда долетал даже шёпот суфлёра.','Even the prompter’s whisper reached him here.')],
 [89.7,91.89,l('«Руку на поручень…»','“Hand on the rail…”')],
 [91.9,94.75,l('«Ждите третьего удара».','“Wait for the third knock.”')],
 [97.31,99.65,l('Звук дошёл за миг.','The sound reached us in an instant.')],
 [99.72,102.97,l('Если на сцене вспыхнет огонь, откуда в ложу придёт дым?','If the stage catches fire, how will smoke reach the box?')],
 [103.11,105.29,(guess==='roof'?l('Выбран купол. ','Dome marked. '):guess==='portal'?l('Выбран проём. ','Opening marked. '):'')+l('Звук не покажет путь дыма.','Sound can’t predict the path of smoke.')],
 [105.68,106.79,l('Двое артистов пришли на репетицию «Жанны д’Арк».','Two singers came to rehearse Jeanne d’Arc.')],
 [106.83,107.97,l('К десяти репетиция окончена. Зрителей нет.','Rehearsal ended around ten. There was no audience.')],
 [108.06,109.94,l('На улице Россини прохожие заметили дым.','Passers-by saw smoke on rue Rossini.')],
 [110,110.74,l('Пожарные пытались удержать огонь у декораций.','The crew tried to contain the fire by the scenery.')],
 [110.77,113.02,l('Со сцены сбежал сержант с криком «Пожар!»','A fire sergeant ran down from the stage shouting “Fire!”')],
 [113.08,115.8,l('Сквозь дым Лане дошёл до оркестра.','Lanet made it through the smoke to the orchestra pit.')],
 [115.86,118.98,l('Видишь справа? Наша ложа.','See it on the right? Our box.')],
 [119,119.34,l('Через час горел зал.','An hour later the hall was burning.')],
 [119.35,119.64,l('На улице Друо спасали бумаги театра.','On rue Drouot, they were saving the theatre’s papers.')],
 [119.66,121.33,l('Часть крыши рухнула на улицу Россини.','Part of the roof fell into rue Rossini.')],
 [121.38,123.19,l('Примерно тогда же вспыхнуло фойе.','Around the same time, the foyer caught fire.')],
 [127.02,houseBreak.start,l('Рухнул и потолок фойе.','The foyer ceiling came down too.')],
 [houseBreak.end,133.39,l('С фасада осыпается камень.','Stone comes loose above the street.')],
 [133.39,135.29,l('На улице Друо огонь остановили стены особняка.','On rue Drouot, the mansion walls held back the fire.')],
 [135.32,138.64,l('Пожар удалось сдержать. Под завалами всё ещё горело.','The fire was contained. It still burned in the rubble.')],
 [141.11,daybreakCue.begin,l('На улице Друо библиотеку спасли.','On rue Drouot, the library survived.')],
 [daybreakCue.begin,DAWN_END,l('На следующий день часть сцены рухнула.','The next day, part of the stage gave way.')],
 [144.24,148.56,l('Мне от деда достался обломок поручня.','Grandfather left me a piece of the rail.')],
 [148.71,153.91,l('Я искал зарубку глазами. А узнал её на ощупь.','I searched for the notch with my eyes. My fingers found it.')],
 [155.5,159.24,l('Я стучу. Зал молчит.','I knock. No answer.')],
 [160.1,165.98,keep?l('Я заберу поручень домой.','I’ll take the rail home.'):
  l('По меловой черте прадеда я опущу защитный занавес.','I’ll hang a fire curtain along his chalk line.')]];
 return lines.find(s=>s[0]<=t&&t<s[1])?.[2]||''
}
const languageSwitch=()=>contest?'':btn('language:'+l('en','ru'),l('EN','RU'),'mini lang-swap','aria-label="'+l('English','Русский')+'"');
export const header=(g:Game,a:string,b:string,arch=true,watch?:'chronicle'|'trial')=>
 '<header><div class="imprint">'+(watch?timepiece():identity()+'<div><strong>'+a+'</strong><small>'+b+'</small></div>')+'</div><nav>'+
 (g.mode==='story'||g.mode==='ledger'?languageSwitch():'')+
 (arch?mini('book','book',l('Семейная тетрадь','Family notebook')):'')+
 mini('sound',g.prefs.audio?'sound':'mute',g.prefs.audio?l('Выключить звук','Mute'):l('Включить звук','Enable sound'))+
 mini('options','more',l('Меню','Menu'))+'</nav></header>';
export function rail(max:number,value:number,marks:number[],story=false){
 return '<div class="scrub"><div class="tracks">'+marks.map(m=>'<i style="left:'+100*m/max+'%"></i>').join('')+
 '</div><input id="time" type="range" aria-label="'+(story?l('Время рассказа','Story time'):l('Такт модели','Model tick'))+'" min="0" max="'+max+'" value="'+value+'" step="'+(story?.01:1)+'"></div>'
}
export function playButton(playing:boolean,end=false){return mini('play',end?'replay':playing?'pause':'play',end?l('Заново','Replay'):playing?l('Пауза','Pause'):l('Продолжить','Play'),'play')}
// The source is the morning report. Do not attach it to the great-grandson
// when we cut from the historical account to his imagined family scene.
const storyNote=(t:number)=>t>=daybreakCue.begin||t>=119&&t<141.07?-1:noteAt(t);
export function renderStory(g:Game){
 const c=g.story,t=c.t,n=chapter(t),hold=c.hold,quick=c.options.quick;
 const year=['','1821',t<55?'16 · VIII · 1821':'1855','1873','28–29 · X · 1873',l('Спустя годы','Years later')][n];
 const role=['',l('Ученик плотника','The apprentice'),t<55?l('Плотник','The carpenter'):l('Отец и сын','Father and son'),l('Сын · машинист','His son · stagehand'),l('Ночь пожара','The fire'),l('Правнук','Great-grandson')][n];
 const visible=t>=8||c.pause;
 const note=visible&&!quick&&t>=10?storyNote(t):-1;
 const id=note>=0?shelf()[note]:null;
 const cue=(hold:Gate)=>{
  if(hold==='knock3')return openingQuestion(g.premiere);
  const dragging=hold in DRAGS;
  const glyph:Icon=dragging?'slip':hold==='release'?'play':hold==='step'?'step':'hand';
  return '<div class="beat '+(hold==='air'?'air':'')+'">'+
   (hold==='air'?'<div class="ask">'+labels()[hold]+'</div><div class="answers">'+btn('air:portal',l('Проём сцены','Stage opening'),'prompt')+
    btn('air:roof',l('Из-под купола','Dome above'),'prompt')+'</div>':
   btn('act',icon(glyph)+'<span>'+labels()[hold]+'</span>','prompt '+(dragging?'gesture':'')))+'</div>'
 };
 const prelude=openingWatch(t,quick);
 const toChoice=c.awaitingVerdict&&(g.premiere||c.cinema)&&!c.currentDrag?
  btn(g.premiere?'next':'decision',l('К выбору','Skip to choice')+icon('arr'),'story-skip'):'';
 const review=hold==='knock3'?'<footer class="story-foot at-choice">'+
  btn('returnStory',icon('replay')+(c.skipped?l('Назад к рассказу','Back to the story'):l('Смотреть всю историю','Watch the full story')),'review-story')+'</footer>':'';
 const soundButton=btn('sound',icon(g.prefs.audio?'sound':'mute')+l(g.prefs.audio?'Звук':'Включить звук',g.prefs.audio?'Sound':'Enable sound'),'listen-early','aria-pressed="'+g.prefs.audio+'"');
 const intro=visible?header(g,year+' &nbsp;·&nbsp; '+role,'Paris &nbsp; / &nbsp; Salle Le Peletier',g.story.max>=10||g.unlocked,n===4||prelude?'chronicle':undefined):
 (prelude?'<div class="imprint first-watch">'+timepiece()+'</div>':'')+
 (g.premiere||t>=2.8&&!quick?'<nav class="early">'+toChoice+languageSwitch()+
 soundButton+mini('options','more',l('Меню','Menu'))+'</nav>':
 c.cinema?'<nav class="early">'+(g.prefs.audio?mini('sound','sound',l('Выключить звук','Mute')):soundButton)+'</nav>':'');
 return '<div class="shade '+(visible?'':'silent')+'"></div>'+intro+
 (id&&hold!=='knock3'?btn('leaf:'+note,'<b>'+id.year+'</b> '+id.short+icon('book'),'bookmark'):'')+
 (hold&&!(c.cinema&&hold==='step')?cue(hold):'')+
 ((quick&&!g.options.replay||visible&&!quick||c.cinema)&&(!hold||c.freeze)?
   '<div id="caption" role="status"'+(!quick&&t<8?' class="return-caption"':'')+'></div>':'')+
 (review||(visible?'<footer class="story-foot">'+playButton(c.playing)+
 '<output id="clock">'+clockString(quick?toShort(t,true):screenTime(t))+'</output>'+rail(END,t,GATES.map(a=>a.at),true)+
 '<div class="knocks" aria-label="'+master()+'"><i></i><i></i><i></i></div>'+
 (toChoice||mini('next','next',l('К следующему действию','Next action')))+'</footer>':''))+
 (g.options.replay?'<span class="replay">↻ &nbsp; '+l('Повтор','Replay')+'</span>':'')
}
/** Update the era, source and narrator while the thumb is still held.
 * The live footer must not be moved, even temporarily. Replacing its
 * input would terminate the browser's native range gesture. */
export function previewStory(ui:HTMLElement,g:Game){
 const foot=ui.querySelector('footer.story-foot');
 if(!foot)return;
 const next=document.createElement('template');
 next.innerHTML=renderStory(g);
 next.content.querySelector('footer')?.remove();
 for(const node of Array.from(ui.children))if(node!==foot)node.remove();
 foot.before(next.content)
}
export function memoryEnding(g:Game){
 return '<div class="memory-smoke"></div>'+header(g,l('Париж · Ле-Пелетье','Paris · Le Peletier'),'1821 — 1873')+
 '<div class="memory-last"><div class="memory-tally">I &nbsp; II &nbsp; III</div><h1>'+l('Зарубка осталась.','The mark remains.')+'</h1>'+
 '<p>'+l('Пятьдесят два года мы называли его временным.','For fifty-two years we called it temporary.')+'</p>'+
 '<small>'+l('В ночь на 29 октября 1873 года театр сгорел. Библиотеку спасли. Причина пожара точно не установлена.','The theatre burned on the night of 28–29 October 1873. The library was saved. The cause remains uncertain.')+'</small>'+
 '<div>'+btn('survey',icon('step')+l('Пройти по руинам','Walk through the ruins'),'tool survey-start')+btn('leaf:4',icon('book')+l('Свидетельство','Eyewitness account'),'tool')+btn('city',icon('compass')+l('Париж сегодня','Paris today'),'tool')+btn('ledger',l('Всё-таки попробовать','Try to save it')+icon('arr'),'tool')+'</div></div>'
}
export function updateStory(g:Game){
 const t=g.story.t;const study=!g.options.quick&&overTheHouse(t),pump=!g.options.quick&&atStreetPump(t);
 if(chapter(t)===4)showTimepiece(t,!g.options.quick&&daybreakAt(t)!==null?'remnant':!g.options.quick&&libraryAt(t)!==null?'library':study||pump);else if(openingWatch(t,!!g.options.quick))showTimepiece(123.25);
 const s=document.getElementById('caption');if(s){
  // One great-grandson tells the story. Identify the relative on screen
  // at each handover, including for viewers following only the captions.
  const name=g.options.quick?'':
   t>=8.1&&t<10.52?l('Мой прадед  ·  1821','My great-grandfather  ·  1821'):
   t>=55.02&&t<58.89?l('Сын плотника  ·  1855','The carpenter’s son  ·  1855'):
   t>=65.3&&t<68.87?l('Мой дед  ·  1873','My grandfather  ·  1873'):
   t>=144.24&&t<148.36?l('Правнук плотника','His great-grandson'):'';
  if(name!==s.dataset.voice)s.dataset.voice=name;
  const caption=pump?
  l('На улице двое налегли на рычаг помпы.','Outside, two men threw their weight behind the pump.'):
  study?
  l('Так могла обрушиться крыша над залом.','This is how the roof over the auditorium may have fallen.'):
  g.options.quick?openingLine(t):g.story.cinema&&!g.keepHistory&&g.story.completed?l('Вернёмся к чертежам 1821 года.','Back to the plans of 1821.'):text(t,g.story.hypothesis,g.keepHistory);if(s.textContent!==caption)s.textContent=caption}
 const out=document.getElementById('clock');if(out)out.textContent=clockString(g.options.quick?toShort(t,true):screenTime(t));
 document.querySelectorAll('.knocks i').forEach((el,i)=>el.classList.toggle('lit',[22.53,69.53,154.53][i]<=t))
}
export function storyKey(g:Game){
 const c=g.story,t=c.t;
 return ['story',chapter(t),c.hold,c.skipped,c.pause,t>=2.8,openingWatch(t,!!c.options.quick),t>=55,!!c.options.quick,!!c.options.replay,t>=8,t>=10,t>=119&&t<DAWN_END,storyNote(t),g.unlocked].join('/')
}
