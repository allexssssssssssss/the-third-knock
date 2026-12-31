import type {Game} from '../app/session';
import {hintGoal,findClue,type Clue} from '../app/nextAttempt';
import {btn,icon,l} from './print';

export function hintLine(g:Game){
 const goal=hintGoal(g);
 if(!goal)return '';
 const run=g.pair.choice;
 const title=goal==='return'?l('Подсказка для следующей попытки','Hint for your next attempt'):
  run.saved?l('Подсказка для премьеры в срок','Hint for opening on time'):
  run.estimate.delayDays?l('Подсказка для обеих целей','Hint for meeting both goals'):
  l('Подсказка для возвращения труппы','Hint for bringing the company back');
 return '<details class="retry-hint"><summary>'+icon('slip')+title+
  '</summary><div role="status" aria-live="polite"></div></details>'
}
export function clueText(c:Clue){
 const n=c.count;
 const changes=l(n===1?'Хватит одной правки.':'Минимум '+n+(n<=4?' правки.':' правок.'),
  n===1?'One change is enough.':'You need at least '+n+' changes.');
 const subject=({
  work:l('Направляющая','Curtain guide'),care:l('Уход за механизмом','Mechanism upkeep'),
  fabric:l('Ткань занавеса','Fire curtain cloth'),attic:l('Чердак','Loft'),
  store:l('Запасные декорации','Spare scenery'),water:l('Вода','Water supply')
 })[c.group];
 const why=c.goal==='return'&&c.group==='work'?
  (c.reason==='budget'?l('Можно ли сэкономить, изменив срок работ?','Could a later opening free up coins?'):
   l('Сравните цену и срок подгонки стыка.','Compare the cost and timing of fitting the guide.')):
  c.reason==='date'?l('Как закончить работу к 16 августа?','How could you finish by 16 August?'):
  c.reason==='budget'?l('Здесь можно высвободить деньги.','You can free up coins here.'):
  ({
   work:l('Успеет ли мастер выровнять стык?','Can the carpenter smooth the joint in time?'),
   care:l('Проверьте, что станет со стыком за 52 года.','Check what happens to the joint over 52 years.'),
   fabric:l('Может ли полотно дольше сдерживать жар?','Could the cloth hold back heat for longer?'),
   attic:l('Как задержать жар у кровли сцены?','What could slow the heat above the stage?'),
   store:l('Сколько холста останется у огня?','How much canvas will be within reach of the fire?'),
   water:l('Что охладит очаг, пока занавес опускается?','What can cool the fire as the curtain drops?')
  })[c.group];
 return '<p><b>'+changes+'</b> '+why+'</p>'+btn('hintStation',subject+icon('arr'),'hint-link')
}

export type HintControl={read():Clue|null;stop():void};
export function mountHint(dialog:HTMLElement,g:Game):HintControl|undefined{
 const el=dialog.querySelector<HTMLDetailsElement>('details.retry-hint');
 const goal=hintGoal(g),run=g.pair.choice;
 if(!goal||!el)return;
 const output=el.querySelector<HTMLElement>('[role=status]')!;
 let current:Clue|null=null,abort:(()=>void)|undefined;
 const live=()=>el.open&&el.isConnected&&g.pair.choice===run&&hintGoal(g)===goal;
 const toggle=()=>{
  abort?.();current=null;
  if(!live())return;
  output.textContent=l('Сверяем сметы…','Checking estimates…');
  abort=findClue(run,goal,answer=>{
   if(!live())return;
   current=answer;
   output.innerHTML=answer?clueText(answer):
    l('При этих условиях подходящего варианта не нашлось.','No revision met these conditions.');
   el!.scrollIntoView({block:'nearest'})
  })
 }
 // A rotation can shrink a formerly unscrolled outcome page to half its
 // height. Keep the active hint in reach without firing a second search.
 const align=()=>{
  if(live()&&el.contains(document.activeElement))el.scrollIntoView({block:'nearest'})
 };
 el.addEventListener('toggle',toggle);
 window.addEventListener('resize',align);
 return {
  read:()=>live()?current:null,
  stop:()=>{abort?.();current=null;el.removeEventListener('toggle',toggle);window.removeEventListener('resize',align)}
 }
}
