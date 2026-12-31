import type {Company} from '../app/company';
import {contest,icon,l,setLang} from '../ui/print';
import {clamp} from '../director/math';
import {END_VISION,THRESHOLD,visitPose} from './path';
import {Glance,knob,pull} from './gesture';
import {audition,crossing,handle} from './foley';
import {dressPassage} from './scene';

// A self-contained path before the first historical shot. The main clock,
// saves, input map and the trial remain untouched until the threshold ends.
export function approach(c:Company,capture:boolean){
 const {stage,ui,g,desk,canvas}=c;
 const glance=new Glance();
 const play=dressPassage(stage,g.pair.base);
 const controls=new AbortController(),{signal}=controls;
 const pane=document.createElement('section');
 pane.className='vision';
 ui.replaceChildren(pane);
 document.getElementById('opening-plate')?.remove();
 const meta=document.createElement('header'),actions=document.createElement('div'),prompt=document.createElement('div');
 actions.className='vision-actions';prompt.className='vision-prompt';
 const when=document.createElement('small'),where=document.createElement('h1'),inner=document.createElement('div');
 inner.setAttribute('aria-live','polite');inner.append(when,where);
 const button=(name:string,parent:HTMLElement,style:string)=>{
  const b=document.createElement('button');b.className=style;b.dataset.vision=name;b.type='button';parent.append(b);return b
 };
 meta.append(inner,actions);
 const lang=contest?null:button('lang',actions,'mini'),sound=button('sound',actions,'mini');
 const pause=button('pause',actions,'mini'),skip=button('skip',actions,'tool');
 const go=button('go',prompt,'action'),door=button('door',pane,'vision-lock');
 const other=document.createElement('div');other.className='vision-other';prompt.append(other);
 const quiet=c.reader?button('quiet',other,'tool quiet-walk'):undefined;
 const tour=button('explore',other,'tool free-visit');
 const hint=document.createElement('span');
 hint.className='vision-keys';hint.id='vision-keys';
 go.setAttribute('aria-describedby',hint.id);prompt.append(hint);
 pane.append(meta,prompt);
 let t=0,playing=false,ended=false,frame=0,previous=0,label='',intent=0,dirty=true;
 type Contact={id:number,x:number,y:number,latch:boolean,moved:boolean,commit:boolean};
 let contact:Contact|undefined,eatClick=false,opening=0;
 let firstChoice:boolean|undefined,pendingKey=false;
 const held=new Map<string,number>();
 function soundIcon(){
  sound.innerHTML=icon(g.prefs.audio?'sound':'mute');
  sound.setAttribute('aria-pressed',String(g.prefs.audio));
  sound.setAttribute('aria-label',l('Звук','Sound'))
 }
 // The first words belong on the ticket. Let decoding finish before the
 // first step. Walking manually or leaving the passage cancels this wait.
 function releaseStart(){
  if(opening){dirty=true;label=''}
  opening=0;pendingKey=false;
  go.disabled=false;
  go.removeAttribute('aria-busy')
 }
 let done:()=>void;
 const result=new Promise<void>(r=>{done=r});
 function finish(){
  if(ended)return;
  ended=true;controls.abort();cancelAnimationFrame(frame);
  if(contact)release(contact);contact=undefined;
  c.reader?.stop();play.dispose();pane.remove();
  if(t<END_VISION)desk.stop();
  desk.pause(false);
  if(capture)Reflect.deleteProperty(window,'approach');
  done()
 }
 function paint(){
  if(ended||!dirty)return;
  dirty=false;
  const p=visitPose(t,g.prefs.stable);
  const pulling=!!(contact?.latch&&contact.moved);
  const at=t===THRESHOLD,first=t===0;
  glance.apply(stage.lens,t);
  stage.resize(innerWidth,innerHeight);
  play.frame(p);
  // Keep the time cue readable across the three short flashes, including
  // the glimpse of the intact corridor between them.
  const glimpse=t>=1.87&&t<6.72;
  const state=[g.prefs.lang,first,at,playing,g.prefs.audio,p.moment,pulling,glimpse].join('/');
  if(label!==state){
   label=state;
   pane.dataset.moment=p.moment;pane.classList.toggle('waiting',first||at);
   when.textContent=glimpse?l('Предчувствие  ·  1873','A glimpse of 1873'):p.moment==='alarm'?
    l('Париж  ·  Ночь пожара  ·  1873','Paris  ·  The night of the fire  ·  1873'):
    l('Париж  ·  Премьера  ·  1821','Paris  ·  Opening night  ·  1821');
   where.textContent=first?l('Представьте, вы владелец театра. Первый билет вы оставили себе.','Imagine you own this theatre. You kept the first ticket.'):
    glimpse?l('Тот же коридор через 52 года.','The same corridor, 52 years later.'):
    at?l('Ложа владельца','The owner’s box'):'';
   const resume=l('Продолжить','Resume');
   if(lang){
    lang.textContent=g.prefs.lang==='ru'?'EN':'RU';
    lang.setAttribute('aria-label',l('English','Русский'))
   }
   soundIcon();
   pause.hidden=first||at||pulling;
   pause.innerHTML=icon(playing?'pause':'play');
   pause.setAttribute('aria-label',playing?l('Пауза','Pause'):resume);
   skip.textContent=l('Пропустить проход','Skip walk');
   prompt.hidden=playing||at||pulling;
   hint.hidden=other.hidden=!first;
   tour.innerHTML=icon('compass')+l('Осмотреть театр','Explore the theatre');
   tour.title=l('Свободная прогулка до и после пожара','Walk freely before and after the fire');
   const narrate=first&&c.reader?.lang===g.prefs.lang;
   hint.textContent=matchMedia('(pointer: coarse)').matches?
    l('Ведите пальцем, чтобы осмотреться','Drag to look around'):
    narrate&&firstChoice!==false?l('W · с голосом   S · назад   Мышь · осмотр','W · narrated walk   S · back   Drag · look'):
    l('W / S · шаги   ·   Мышь · осмотр','W / S to walk   ·   Drag to look around');
   if(!opening)go.innerHTML=narrate?icon('sound')+l('К ложе с рассказчиком','Walk to my box · Narrated'):first?icon('step')+l('Пройти к своей ложе','Walk to my box'):icon('play')+resume;
   if(quiet){quiet.hidden=!narrate;quiet.textContent=l('Пройти без звука','Walk in silence')}
   door.hidden=!at&&!pulling;
   door.classList.toggle('pulling',pulling);
   door.innerHTML='<i></i><span>'+l('Открыть дверь','Open the door')+'</span>';
  }
  c.reader?.walk(g,t,playing&&intent>=0&&!pulling);
  if(at||pulling){
   const mark=stage.lens.project(knob(p.door));
   door.style.opacity=pulling&&!mark.on?'0':'';
   door.style.left=clamp(mark.x*innerWidth,26,innerWidth-26)+'px';
   door.style.top=clamp(mark.y*innerHeight,60,innerHeight-33)+'px';
   door.classList.toggle('reverse',innerWidth*(1-mark.x)<187)
  }
 }
 function set(time:number,run=false){
  const pre=t;
  if(!Number.isFinite(time)||ended)return;
  if(opening&&time>0)releaseStart();
  t=clamp(time,0,END_VISION);playing=run;dirty=true;
  if(t===0||t===THRESHOLD)glance.reset();
  if(t>=END_VISION){finish();return}
  if(run&&pre<t){
   if(pre===THRESHOLD)desk.excerpt(handle);
   crossing(pre,t,s=>desk.excerpt(s))
  }
  paint()
 }
 function advance(dt:number){
  if(!playing||ended||!Number.isFinite(dt)||dt<=0)return;
  const next=t+dt*(intent<0?-1:1);
  if(t<THRESHOLD&&next>=THRESHOLD){
   intent=0;set(THRESHOLD);desk.pause(true);
   if(document.activeElement===pause||document.activeElement===go)door.focus({preventScroll:true});
  }else if(next<=0){intent=0;set(0);desk.pause(true)}
  else set(next,true)
 }
 function run(value=true,direction=0){
  if(!direction)held.clear();
  intent=value?direction:0;playing=value;dirty=true;previous=performance.now();
  desk.pause(!value);advance(value?.001:0);paint()
 }
 function loop(now:number){
  if(ended)return;
  if(!document.hidden)advance(clamp((now-previous)/1000,0,.12));
  previous=now;
  if(!ended)frame=requestAnimationFrame(loop)
 }
 let take=0;
 const enter=(withVoice=true,manual=false)=>{
  const reader=c.reader;
  const move=()=>run(true,manual?1:0);
  if(!reader||t!==0||g.prefs.lang!==reader.lang){move();return}
  releaseStart();
  firstChoice=withVoice;
  g.prefs.audio=withVoice;
  soundIcon();
  void desk.enable(withVoice).then(()=>{
   if(!ended&&g.prefs.audio===withVoice&&!desk.enabled){g.prefs.audio=false;dirty=true;paint()}
  });
  if(!withVoice||reader.ready){move();return}
  pendingKey=manual;
  const n=opening=++take;
  go.disabled=true;go.setAttribute('aria-busy','true');
  go.textContent=l('Готовим рассказ…','Loading narration…');
  // An unavailable decoder or a slow transfer never traps the visitor.
  const begin=()=>{
   if(ended||opening!==n)return;
   releaseStart();
   if(!reader.ready)c.flash(l('Рассказ доступен в титрах','Follow the story in the captions'));
   move()
  };
  const timer=window.setTimeout(begin,5500);
  void reader.prepare().then(()=>{clearTimeout(timer);begin()})
 };
 const toggle=()=>!t&&!playing?enter(firstChoice??true):run(!playing);
 go.onclick=()=>enter();
 if(quiet)quiet.onclick=()=>enter(false);
 tour.onclick=()=>{if(ended||t!==0)return;finish();c.explore('before')};
 door.onclick=e=>{if(!e.detail||!eatClick)run();eatClick=false};
 skip.onclick=finish;pause.onclick=toggle;
 if(lang)lang.onclick=()=>{releaseStart();setLang(g.prefs.lang=g.prefs.lang==='en'?'ru':'en');dirty=true;paint()};
 sound.onclick=()=>{
  releaseStart();
  const enabled=!g.prefs.audio;
  firstChoice=enabled;
  g.prefs.audio=enabled;dirty=true;paint();
  void desk.enable(enabled).then(()=>{
   if(ended||g.prefs.audio!==enabled)return;
   g.prefs.audio=desk.enabled;
   if(desk.enabled)desk.excerpt(audition);
   dirty=true;paint()
  })
 };
 window.addEventListener('keydown',e=>{
  if(ended||e.altKey||e.metaKey||e.ctrlKey)return;
  if(e.key==='Escape'){e.preventDefault();finish();return}
  if(contact?.latch)return;
  if((e.code==='Space'||e.key==='Enter')&&!(e.target instanceof HTMLButtonElement)){
   e.preventDefault();if(!e.repeat)toggle();return
  }
  const direction=e.code==='KeyW'||e.key==='ArrowUp'?1:e.code==='KeyS'||e.key==='ArrowDown'?-1:0;
  if(!direction)return;
  e.preventDefault();if(e.repeat||t===0&&direction<0)return;
  // Holding W at the ticket has the same explicit narrated start as
  // the main button. Rewinding to zero retains a deliberate silent walk.
  held.set(e.code,direction);
  if(t===0&&direction>0){if(!opening)enter(firstChoice??true,true);return}
  if(direction<0)desk.stop();
  intent=direction;playing=true;previous=performance.now();desk.pause(false);advance(.001)
 },{signal});
 window.addEventListener('keyup',e=>{
  if(!held.delete(e.code))return;
  const next=Array.from(held.values()).pop();
  if(next!==undefined){
   if(intent&&next!==intent){if(next<0)desk.stop();run(true,next)}
   return
  }
  if(pendingKey){releaseStart();desk.pause(true);paint();return}
  if(intent)run(false)
 },{signal});
 window.addEventListener('blur',()=>{
  held.clear();
  endPull(true);
  if(pendingKey){releaseStart();desk.pause(true);paint()}
  if(intent)run(false)
 },{signal});
 window.addEventListener('resize',()=>{endPull(true);dirty=true;paint()},{signal});
 document.addEventListener('visibilitychange',()=>{previous=performance.now();desk.pause(document.hidden||!playing)},{signal});
 // A tap starts or pauses. A drag changes the gaze without affecting
 // travel. A cancelled pull always leaves the closed door in place.
 function press(e:PointerEvent){
  if(!e.isPrimary||e.button!==0||contact||ended)return;
  const latch=e.currentTarget===door;
  eatClick=false;
  if(t===THRESHOLD&&!latch)return;
  contact={id:e.pointerId,x:e.clientX,y:e.clientY,latch,moved:false,commit:false};
  (latch?door:canvas).setPointerCapture(e.pointerId);
  glance.start()
 }
 function release(p:Contact){
  const node=p.latch?door:canvas;
  if(node.hasPointerCapture(p.id))node.releasePointerCapture(p.id)
 }
 function endPull(cancel:boolean){
  const p=contact;if(!p)return;
  contact=undefined;release(p);eatClick=p.moved;
  if(p.latch&&p.moved){
   if(cancel||!p.commit){desk.stop();set(THRESHOLD);desk.pause(true)}
   else run()
  }
 }
 canvas.addEventListener('pointerdown',press,{signal});
 door.addEventListener('pointerdown',press,{signal});
 window.addEventListener('pointermove',e=>{
  const p=contact;
  if(!p||p.id!==e.pointerId)return;
  const dx=e.clientX-p.x,dy=e.clientY-p.y;
  if(!p.moved&&dx*dx+dy*dy<36)return;
  if(!p.moved&&p.latch){desk.pause(false);desk.excerpt(handle)}
  p.moved=true;
  if(p.latch){
   const state=pull(dx,dy,innerHeight);p.commit=state.commit;set(state.t)
  }else{
   glance.move(dx,dy,innerWidth,innerHeight);dirty=true;paint()
  }
 },{signal});
 for(const type of ['pointerup','pointercancel','lostpointercapture'] as const){
  window.addEventListener(type,e=>{if(contact?.id===e.pointerId)endPull(type!=='pointerup')},{signal})
 }
 canvas.addEventListener('click',()=>{
  if(!eatClick&&t!==THRESHOLD)toggle();
  eatClick=false
 },{signal});
 paint();
 if(capture) Object.assign(window,{approach:{get t(){return t},get playing(){return playing},set,advance,finish},theatre:c});
 else{previous=performance.now();frame=requestAnimationFrame(loop)}
 return result
}
