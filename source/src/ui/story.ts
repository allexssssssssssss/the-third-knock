import {btn,mini,icon,identity,master,type Icon} from './print';
import {GATES,openingWatch,chapter,END,DAWN_END,daybreakCue,daybreakAt,libraryAt,DRAGS,screenTime,toShort,type Gate} from '../director/score';
import {overTheHouse,houseBreak,atStreetPump} from '../director/nightClock';
import {clockString} from '../director/math';
import type {Game} from '../app/session';
import {timepiece,showTimepiece} from './watch';
import {noteAt,shelf} from './notes';
import {openingLine,openingQuestion} from './premiere';

function labels():Record<Gate,string>{
 return {step:'Rewind time',scar:'Trace the notch',
  line:'Pull the chalk line',knock1:'The first knock',
  grow:'Follow the drawing',pass:'Pass the staff',
  knock2:'The second knock',balcony:'Look out from the balcony',
  match:'Align the section',air:'Where might the smoke enter?',
  release:'Let time run',knock3:'The third knock'}
}
function text(t:number,guess:Game['story']['hypothesis'],keep:boolean){
 const lines:[number,number,string][]=[
 [.2,1.12,'Fifty-two years later…'],
 [1.12,2.8,'Fire will take this whole hall in a single night.'],
 [2.9,4.8,'Wait. Let’s go back to the day they started building it.'],
 [5.08,8.01,'See that notch? My great-grandfather made it.'],
 [8.1,10.52,'My great-grandfather is seventeen. A carpenter’s apprentice.'],
 [10.6,13.96,'Three knocks tell the audience the play is about to begin.'],
 [14.28,17.18,'That chalk line marks the edge of the stage to come.'],
 [17.28,19.02,'This rail is for the first box.'],
 [19.14,21.44,'The master runs his palm along it. Not a splinter.'],
 [23.42,26.1,'The first knock. The empty house answers.'],
 [26.13,28.63,'That evening he took a knife to the smooth rail himself.'],
 [33.02,34.94,'The theatre was only temporary.'],
 [35.08,38.34,'“When they take it down, I’ll know which board was mine.”'],
 [38.83,43.94,'The owner watched from his box. My great-grandfather sat in the stalls.'],
 [44.14,49.55,'He reached for his own ticket. Out came a wood shaving.'],
 [49.76,54.91,'A thread from a lady’s glove caught on his notch.'],
 [55.02,58.89,'They never took it down. My grandfather grew up here.'],
 [59.17,64.78,'His father handed him the staff. “Now listen.”'],
 [65.3,68.99,'Grandfather became a stagehand. The second knock.'],
 [70.3,75.13,'His hand is in the air. The hall is still ringing.'],
 [75.15,77.87,'He and his father mended this floor together.'],
 [78.08,81.93,'From here he could see the stage and the first box.'],
 [82.13,85.47,'Their “temporary” theatre is now 52 years old.'],
 [86.05,89.6,'Even the prompter’s whisper reached him here.'],
 [89.7,91.89,'“Hand on the rail…”'],
 [91.9,94.75,'“Wait for the third knock.”'],
 [97.31,99.65,'The sound reached us in an instant.'],
 [99.72,102.97,'If the stage catches fire, how will smoke reach the box?'],
 [103.11,105.29,(guess==='roof'?'Dome marked. ':guess==='portal'?'Opening marked. ':'')+'Sound can’t predict the path of smoke.'],
 [105.68,106.79,'Two singers came to rehearse Jeanne d’Arc.'],
 [106.83,107.97,'Rehearsal ended around ten. There was no audience.'],
 [108.06,109.94,'Passers-by saw smoke on rue Rossini.'],
 [110,110.74,'The crew tried to contain the fire by the scenery.'],
 [110.77,113.02,'A fire sergeant ran down from the stage shouting “Fire!”'],
 [113.08,115.8,'Lanet made it through the smoke to the orchestra pit.'],
 [115.86,118.98,'See it on the right? Our box.'],
 [119,119.34,'An hour later the hall was burning.'],
 [119.35,119.64,'On rue Drouot, they were saving the theatre’s papers.'],
 [119.66,121.33,'Part of the roof fell into rue Rossini.'],
 [121.38,123.19,'Around the same time, the foyer caught fire.'],
 [127.02,houseBreak.start,'The foyer ceiling came down too.'],
 [houseBreak.end,133.39,'Stone comes loose above the street.'],
 [133.39,135.29,'On rue Drouot, the mansion walls held back the fire.'],
 [135.32,138.64,'The fire was contained. It still burned in the rubble.'],
 [141.11,daybreakCue.begin,'On rue Drouot, the library survived.'],
 [daybreakCue.begin,DAWN_END,'The next day, part of the stage gave way.'],
 [144.24,148.56,'Grandfather left me a piece of the rail.'],
 [148.71,153.91,'I searched for the notch with my eyes. My fingers found it.'],
 [155.5,159.24,'I knock. No answer.'],
 [160.1,165.98,keep?'I’ll take the rail home.':
  'I’ll hang a fire curtain along his chalk line.']];
 return lines.find(s=>s[0]<=t&&t<s[1])?.[2]||''
}
export const header=(g:Game,a:string,b:string,arch=true,watch?:'chronicle'|'trial')=>
 '<header><div class="imprint">'+(watch?timepiece():identity()+'<div><strong>'+a+'</strong><small>'+b+'</small></div>')+'</div><nav>'+
 (arch?mini('book','book','Family notebook'):'')+
 mini('sound',g.prefs.audio?'sound':'mute',g.prefs.audio?'Mute':'Enable sound')+
 mini('options','more','Menu')+'</nav></header>';
export function rail(max:number,value:number,marks:number[],story=false){
 return '<div class="scrub"><div class="tracks">'+marks.map(m=>'<i style="left:'+100*m/max+'%"></i>').join('')+
 '</div><input id="time" type="range" aria-label="'+(story?'Story time':'Model tick')+'" min="0" max="'+max+'" value="'+value+'" step="'+(story?.01:1)+'"></div>'
}
export function playButton(playing:boolean,end=false){return mini('play',end?'replay':playing?'pause':'play',end?'Replay':playing?'Pause':'Play','play')}
// The source is the morning report. Do not attach it to the great-grandson
// when we cut from the historical account to his imagined family scene.
const storyNote=(t:number)=>t>=daybreakCue.begin||t>=119&&t<141.07?-1:noteAt(t);
export function renderStory(g:Game){
 const c=g.story,t=c.t,n=chapter(t),hold=c.hold,quick=c.options.quick;
 const year=['','1821',t<55?'16 · VIII · 1821':'1855','1873','28–29 · X · 1873','Years later'][n];
 const role=['','The apprentice',t<55?'The carpenter':'Father and son','His son · stagehand','The fire','Great-grandson'][n];
 const visible=t>=8||c.pause;
 const note=visible&&!quick&&t>=10?storyNote(t):-1;
 const id=note>=0?shelf()[note]:null;
 const cue=(hold:Gate)=>{
  if(hold==='knock3')return openingQuestion(g.premiere);
  const dragging=hold in DRAGS;
  const glyph:Icon=dragging?'slip':hold==='release'?'play':hold==='step'?'step':'hand';
  return '<div class="beat '+(hold==='air'?'air':'')+'">'+
   (hold==='air'?'<div class="ask">'+labels()[hold]+'</div><div class="answers">'+btn('air:portal','Stage opening','prompt')+
    btn('air:roof','Dome above','prompt')+'</div>':
   btn('act',icon(glyph)+'<span>'+labels()[hold]+'</span>','prompt '+(dragging?'gesture':'')))+'</div>'
 };
 const prelude=openingWatch(t,quick);
 const toChoice=c.awaitingVerdict&&(g.premiere||c.cinema)&&!c.currentDrag?
  btn(g.premiere?'next':'decision','Skip to choice'+icon('arr'),'story-skip'):'';
 const review=hold==='knock3'?'<footer class="story-foot at-choice">'+
  btn('returnStory',icon('replay')+(c.skipped?'Back to the story':'Watch the full story'),'review-story')+'</footer>':'';
 const soundButton=btn('sound',icon(g.prefs.audio?'sound':'mute')+(g.prefs.audio?'Sound':'Enable sound'),'listen-early','aria-pressed="'+g.prefs.audio+'"');
 const intro=visible?header(g,year+' &nbsp;·&nbsp; '+role,'Paris &nbsp; / &nbsp; Salle Le Peletier',g.story.max>=10||g.unlocked,n===4||prelude?'chronicle':undefined):
 (prelude?'<div class="imprint first-watch">'+timepiece()+'</div>':'')+
 (g.premiere||t>=2.8&&!quick?'<nav class="early">'+toChoice+
 soundButton+mini('options','more','Menu')+'</nav>':
 c.cinema?'<nav class="early">'+(g.prefs.audio?mini('sound','sound','Mute'):soundButton)+'</nav>':'');
 return '<div class="shade '+(visible?'':'silent')+'"></div>'+intro+
 (id&&hold!=='knock3'?btn('leaf:'+note,'<b>'+id.year+'</b> '+id.short+icon('book'),'bookmark'):'')+
 (hold&&!(c.cinema&&hold==='step')?cue(hold):'')+
 ((quick&&!g.options.replay||visible&&!quick||c.cinema)&&(!hold||c.freeze)?
   '<div id="caption" role="status"'+(!quick&&t<8?' class="return-caption"':'')+'></div>':'')+
 (review||(visible?'<footer class="story-foot">'+playButton(c.playing)+
 '<output id="clock">'+clockString(quick?toShort(t,true):screenTime(t))+'</output>'+rail(END,t,GATES.map(a=>a.at),true)+
 '<div class="knocks" aria-label="'+master()+'"><i></i><i></i><i></i></div>'+
 (toChoice||mini('next','next','Next action'))+'</footer>':''))+
 (g.options.replay?'<span class="replay">↻ &nbsp; '+'Replay'+'</span>':'')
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
 return '<div class="memory-smoke"></div>'+header(g,'Paris · Le Peletier','1821 — 1873')+
 '<div class="memory-last"><div class="memory-tally">I &nbsp; II &nbsp; III</div><h1>'+'The mark remains.'+'</h1>'+
 '<p>'+'For fifty-two years we called it temporary.'+'</p>'+
 '<small>'+'The theatre burned on the night of 28–29 October 1873. The library was saved. The cause remains uncertain.'+'</small>'+
 '<div>'+btn('survey',icon('step')+'Walk through the ruins','tool survey-start')+btn('leaf:4',icon('book')+'Eyewitness account','tool')+btn('city',icon('compass')+'Paris today','tool')+btn('ledger','Try to save it'+icon('arr'),'tool')+'</div></div>'
}
export function updateStory(g:Game){
 const t=g.story.t;const study=!g.options.quick&&overTheHouse(t),pump=!g.options.quick&&atStreetPump(t);
 if(chapter(t)===4)showTimepiece(t,!g.options.quick&&daybreakAt(t)!==null?'remnant':!g.options.quick&&libraryAt(t)!==null?'library':study||pump);else if(openingWatch(t,!!g.options.quick))showTimepiece(123.25);
 const s=document.getElementById('caption');if(s){
  // One great-grandson tells the story. Identify the relative on screen
  // at each handover, including for viewers following only the captions.
  const name=g.options.quick?'':
   t>=8.1&&t<10.52?'My great-grandfather  ·  1821':
   t>=55.02&&t<58.89?'The carpenter’s son  ·  1855':
   t>=65.3&&t<68.87?'My grandfather  ·  1873':
   t>=144.24&&t<148.36?'His great-grandson':'';
  if(name!==s.dataset.voice)s.dataset.voice=name;
  const caption=pump?
  'Outside, two men threw their weight behind the pump.':
  study?
  'This is how the roof over the auditorium may have fallen.':
  g.options.quick?openingLine(t):g.story.cinema&&!g.keepHistory&&g.story.completed?'Back to the plans of 1821.':text(t,g.story.hypothesis,g.keepHistory);if(s.textContent!==caption)s.textContent=caption}
 const out=document.getElementById('clock');if(out)out.textContent=clockString(g.options.quick?toShort(t,true):screenTime(t));
 document.querySelectorAll('.knocks i').forEach((el,i)=>el.classList.toggle('lit',[22.53,69.53,154.53][i]<=t))
}
export function storyKey(g:Game){
 const c=g.story,t=c.t;
 return ['story',chapter(t),c.hold,c.skipped,c.pause,t>=2.8,openingWatch(t,!!c.options.quick),t>=55,!!c.options.quick,!!c.options.replay,t>=8,t>=10,t>=119&&t<DAWN_END,storyNote(t),g.unlocked].join('/')
}
