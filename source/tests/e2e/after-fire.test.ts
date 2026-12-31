import test from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../../src/app/session';
import {FPS,LAST_TICK} from '../../src/contracts';
import {daybreakDuration,daybreakShot} from '../../src/director/daybreak';
import {storyCamera,type Shot} from '../../src/director/camera';
import {atmosphere} from '../../src/director/air';
import {annexState,galleryCut} from '../../src/director/galleryStage';
import {streetAt,streetCut} from '../../src/director/streetTime';
import {nightCues,nightReading,morningLight,chronicleTime,recordTick,DAWN} from '../../src/director/nightClock';
import {BLOWS,CUES,chapter,daybreakAt,libraryAt,daybreakCue,daybreakPosition,END,GATES,historyView,
 scoreTime,screenTime,StoryClock,toShort,type SoundEvent,type StoryOptions} from '../../src/director/score';
import {Stage,type Take} from '../../src/director/stage';
import {stageTake} from '../../src/ui/show';
import {renderStory,storyKey} from '../../src/ui/story';
import {hours,landing,reachable,stamp,stampIndex} from '../../src/ui/hours';
import {shelf} from '../../src/ui/notes';
import {openingLine} from '../../src/ui/premiere';

const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,`${a} ≈ ${b}`);
const full={quick:false,replay:false,cinema:true};
const premiere={quick:true,replay:false,cinema:true,premiere:true};
const fixture=(options:StoryOptions=full,heard:SoundEvent[]=[])=>new Game(
 {...options},{lang:'ru',quality:'low',stable:false,audio:false},id=>heard.push(id)
);
const dawn=nightCues[nightCues.length-1];
const epsilon=1e-6;

// The full cut borrows 0.48 score seconds from the end of the lobby.
// The preceding lobby keeps its original 3.06 screen seconds. Everything
// after the cut retains the original score coordinate and gains 4.60 s.
test('morning cuts invert at both boundaries, including split frame advances',()=>{
 assert.deepEqual(daybreakCue,{begin:143.65,end:144.13,duration:4.6});
 assert.equal(daybreakDuration,daybreakCue.duration);
 assert.equal(END,166);assert.deepEqual(BLOWS,[22.53,69.53,154.53]);
 for(const [t,s] of [[114,148.7],[123.25,170.98],[135.3,189.32],[138.74,193.28],
    [141.07,196.73],[143.65,199.79],[144.13,204.39],[154,214.26],[154.53,214.79],[166,226.26]]){
  close(screenTime(t),s);close(scoreTime(s),t)
 }
 for(const t of [144.13,144.24,148.6,151.23,154,154.53,160.1,166]){
  close(screenTime(t)-(196.73+t-141.07),4.6)
 }
 close(screenTime(END)-221.66,4.6);
 assert.equal(daybreakAt(143.65-epsilon),null);
 assert.equal(daybreakAt(143.65),0);
 assert.equal(daybreakAt(144.13),null);
 assert.equal(daybreakPosition(-1),143.65);
 assert.equal(daybreakPosition(4.6),144.13);
 assert.equal(daybreakPosition(500),144.13);
 for(let i=0;i<552;i++){
  const elapsed=i/120,t=daybreakPosition(elapsed);
  close(t,143.65+.48*elapsed/4.6);close(daybreakAt(t)!,elapsed);
  close(scoreTime(screenTime(t)),t)
 }
 for(const fps of [24,25,30,60,120,144,240]){
  const c=new StoryClock({...full,cinema:false,replay:true});
  c.advance(196.73);
  for(const [duration,t] of [[3.06,143.65],[4.60,144.13],[9.87,154],[.53,154.53]]){
   const rest=stepToLast(c,duration,fps);
   assert.ok(c.t<t);c.advance(rest);
   assert.equal(c.t,t);assert.equal(c.hold,null)
  }
 }
});

function stepToLast(c:StoryClock,duration:number,fps:number){
 const frames=Math.floor(duration*fps)-1;
 for(let i=0;i<frames;i++)c.advance(1/fps);
 return duration-frames/fps
}

test('a split advance lands on every timed beat, but a manual seek retains its exact input',()=>{
 const marks=[...new Set([...GATES.map(g=>g.at),...CUES.map(([t])=>t),...nightCues.map(n=>n.shot)])];
 for(const fps of [24,30,60,120]){
  const hits:SoundEvent[]=[],c=new StoryClock({quick:false,replay:true},id=>hits.push(id));
  for(const t of marks.sort((a,b)=>a-b)){
   const rest=stepToLast(c,c.secondsTo(t),fps);
   assert.ok(c.t<t);
   c.advance(rest);assert.equal(c.t,t,`beat ${t} at ${fps} fps`)
  }
  assert.deepEqual(hits,CUES.map(([,id])=>id));
  hits.length=0;
  for(const t of marks.reverse()){
   const before=t-1e-10;
   c.seek(before);assert.equal(c.t,before)
  }
  assert.deepEqual(hits,[])
 }
});

test('normal play crosses both morning sounds once and stops at the existing third choice',()=>{
 for(const fps of [24,30,60,120]){
  const heard:SoundEvent[]=[],c=new StoryClock(full,id=>heard.push(id));
  c.advance(8);c.advance(2.65);
  c.advance(199.79-8);
  assert.equal(c.t,143.65);assert.equal(c.next()?.kind,'knock3');
  heard.length=0;
  for(const [duration,count] of [[.72,1],[2.4541-.72,2]]){
   const rest=stepToLast(c,duration,fps);
   assert.equal(heard.length,count-1);
   c.advance(rest);assert.equal(heard.length,count,`sound at ${fps} fps`)
  }
  c.advance(4.6-2.4541);
  assert.equal(c.t,144.13);assert.ok(c.playing);assert.deepEqual(heard,['tear','crash']);
  const last=stepToLast(c,9.87,fps);
  assert.ok(c.playing);c.advance(last);
  assert.equal(c.hold,'knock3');assert.equal(c.t,154);assert.equal(c.canReturn,false);
  c.act();
  const contact=stepToLast(c,.53,fps);
  assert.equal(c.canReturn,false);c.advance(contact);
  assert.equal(c.t,154.53);assert.ok(c.canReturn);
  assert.deepEqual(heard,['tear','crash','relic'])
 }
});

type Cut={kind:'street'|'library'|'vestibule'|'house'|'daybreak';take:Take;right?:Take;shot?:Shot;index?:number;track?:number};
// Use the production dispatcher and Stage.renderDaybreak. Observe the
// terminal call before it allocates a renderer or any gallery resources.
function selected(g:Game,w=960,h=540){
 const calls:Cut[]=[];
 const receiver={
  w,h,r:{domElement:{clientWidth:w,clientHeight:h}},prepareWings(){},
  renderDaybreak:Stage.prototype.renderDaybreak,
  render(shot:Shot,take:Take,right?:Take){
   calls.push({kind:take.daybreak===undefined?'house':'daybreak',shot,take,right})
  },
  renderStreet(index:number,take:Take,right?:Take,_split?:number,track?:number){
   calls.push({kind:'street',index,take,right,track})
  },
  renderLibrary(seconds:number,dawn:number,stable:boolean,take:Take){
   assert.equal(dawn,1);assert.equal(stable,g.prefs.stable);
   calls.push({kind:'library',take,track:seconds})
  },
  renderGallery(place:string,index:number,take:Take,right?:Take,_split?:number,track?:number){
   assert.equal(place,'vestibule');calls.push({kind:place,index,take,right,track})
  }
 };
 stageTake(receiver as unknown as Stage,g);
 assert.equal(calls.length,1);
 return calls[0]
}
function releaseOpening(g:Game){
 g.step(8);assert.equal(g.story.hold,'step');
 g.step(2.65);assert.equal(g.story.hold,null);
 assert.equal(g.story.t,2.8)
}

test('street, library, remnant and heir return to the same take in either seek direction',()=>{
 const heard:SoundEvent[]=[],g=fixture(full,heard);
 releaseOpening(g);g.step(214.26-8);
 assert.equal(g.story.hold,'knock3');
 heard.length=0;
 const positions=[138.74,140.86,141.07-epsilon,141.07,142,143.65-epsilon,
  143.65,143.65+epsilon,daybreakPosition(2.4541),144.13-epsilon,144.13,144.13+epsilon,144.24,148.6];
 for(const stable of [false,true])for(const [w,h] of [[960,540],[390,844]]){
  g.prefs.stable=stable;
  const takeAt=(t:number)=>{
   g.seek(t);
   assert.equal(g.story.t,t);assert.equal(g.story.hold,null);assert.equal(g.story.pause,true);
   const cut=selected(g,w,h);
   assert.equal(cut.right,undefined);assert.equal(cut.take.story,true);
   assert.equal(cut.kind,t<141.07?'street':t<143.65?'library':t<144.13?'daybreak':'house');
   assert.equal(chapter(t),t<144.13?4:5);
   assert.equal(!!streetCut(t,stable),t<141.07);
   assert.equal(galleryCut(t,stable),null);
   assert.equal(libraryAt(t)!==null,t>=141.07&&t<143.65);
   if(cut.kind==='daybreak'){
    const u=daybreakAt(t)!;
    assert.deepEqual(cut.take,{view:historyView(143.8),story:true,daybreak:u});
    assert.deepEqual(cut.shot,daybreakShot(u,stable,w/h))
   }else{
    assert.equal(cut.take.daybreak,undefined);
    assert.deepEqual(cut.take.view,historyView(t));
    if(cut.kind==='house')assert.deepEqual(cut.shot,storyCamera(t,stable));
    else if(cut.kind==='library')close(cut.track!,screenTime(t)-196.73);
    else{
     assert.equal(cut.index,0);
     if(stable)assert.equal(cut.track,0)
    }
   }
   return cut
  };
  const first=positions.map(takeAt);
  assert.deepEqual([...positions].reverse().map(takeAt).reverse(),first)
 }
 assert.deepEqual(heard,[]);assert.equal(g.unlocked,false)
});

test('04:30 stays dark through the last timed shot, morning has no attested hour',()=>{
 assert.equal(DAWN,138.74);
 const times=[135.3,136.48,138.74-epsilon,138.74,139.6,140.86,141.05,141.07,143.65,143.8,144.13];
 function reading(t:number){
  const view=historyView(t),sky=atmosphere(view),street=streetAt({view}),hall=annexState('vestibule',{view});
  const clock=nightReading(t),day=morningLight(t);
  assert.equal(clock.day,29);
  assert.equal(clock.hhmm,t<138.74?'04:30':null);
  assert.equal(clock.event,t<138.74?'contained':'dawn');
  if(t<138.74)assert.equal(day,0);
  else{
   assert.ok(day>0);assert.doesNotMatch(stamp(clock.hhmm),/\d/);
   if(t>=141.05)assert.equal(day,1)
  }
  close(sky.day,day);close(street.day,.83*day);close(hall.day,day);
  if(t>=141.07){
   assert.equal(clock.tick,LAST_TICK);
   assert.equal(sky.fire+sky.glow+sky.burn+hall.glow,0)
  }
  return {day,sky,street,hall,clock}
 }
 assert.deepEqual(times.map(reading),[...times].reverse().map(reading).reverse())
});

test('the morning page preserves the old landing, access gates and family notebook',()=>{
 const g=fixture({...full,cinema:false});
 g.hourPage=nightCues.length-1;
 for(const gate of GATES){
  g.story.jump();
  assert.equal(g.story.hold,gate.kind);
  if(gate.kind==='release')break;
  assert.ok(g.story.act('portal'))
 }
 assert.equal(g.story.t,114);
 assert.equal(reachable(g,dawn),false);
 assert.doesNotMatch(hours(g),/data-act="observe/);
 assert.ok(g.story.act());assert.equal(g.story.next()?.at,154);
 const marks=[106.16,107.35,109.4,110.55,111.4,113.67,117.16,119.12,119.48,120.59,
  122.55,124.91,128.04,133.16,136.48,140.86];
 assert.deepEqual(nightCues.map(landing),marks);
 for(const [i,event] of nightCues.entries()){
  assert.ok(reachable(g,event));g.seek(marks[i]);
  assert.equal(g.story.t,marks[i]);assert.equal(stampIndex(g),i)
 }
 assert.equal(selected(g).kind,'street');
 const page=hours(g),card=page.split('class="hour-list"')[0];
 assert.match(card,/data-act="observe:library"/);assert.match(card,/data-act="observe"/);assert.match(card,/data-act="observe:remnant"/);
 assert.match(card,/Час неизвестен|time is unknown/i);
 assert.match(card,/предположили|our interpretation/i);
 assert.doesNotMatch(card,/\d{1,2}:\d{2}/);
 assert.deepEqual(shelf().map(n=>n.at),[10,55,65,88,113.06,142,166]);
 g.seek(142);const lobby=storyKey(g);
 assert.match(renderStory(g),/data-act="leaf:5"/);
 g.seek(143.65);const falling=storyKey(g);
 assert.notEqual(lobby,falling);
 assert.match(renderStory(g),/data-act="hours"/);
 assert.doesNotMatch(renderStory(g),/data-act="leaf:5"/);
 g.story.pause=false;g.overlay='hours';g.step(1.53);
 assert.equal(g.story.t,143.65);
 g.overlay=null;g.step(1.53);
 close(daybreakAt(g.story.t)!,1.53);assert.equal(stampIndex(g),g.hourPage);
 for(const t of [144.13,144.24,145,148.6,150.99,153.9]){
  g.seek(t);assert.notEqual(storyKey(g),falling);
  const html=renderStory(g);
  assert.match(html,/Правнук|Great-grandson/);
  assert.doesNotMatch(html,/data-act="hours"|watch-time|data-act="leaf:5"|1873|библиотек|library/i)
 }
 g.seek(143.65);assert.equal(storyKey(g),falling);
 g.seek(142);assert.equal(storyKey(g),lobby);
 assert.equal(g.letter(5),true)
});

test('short premiere leaves time to pass the staff and preserves one choice and the original sound sequence',()=>{
 const heard:SoundEvent[]=[],g=fixture(premiere,heard),c=g.story;
 assert.equal(c.next()?.kind,'knock3');assert.equal(c.secondsTo(END),27);
 for(const [seconds,t] of [[0,0],[8,14],[9.3,22],[10.36,28.4],[12,37.5],[12.151,43.8],[13.65,45.97],[13.651,53.32],[14.80,57.29],[15.35,58.67],[16.43,60.51],[17.16,62.7],[17.70,69],[20.00,110],[23.30,142],[24.65,154],[25.50,155.7],[27.00,166]]){
  assert.equal(toShort(seconds),t);assert.equal(toShort(t,true),seconds)
 }
 close(toShort(60.51,true)-toShort(58.67,true),1.08);
 assert.ok(toShort(62.66,true)-toShort(55.36,true)>2.6);
 g.step(23.30);assert.equal(c.t,142);
 g.hourPage=nightCues.length-1;
 assert.match(hours(g),/data-act="observe"/);
 assert.doesNotMatch(hours(g),/observe:(remnant|library)/);
 assert.equal(selected(g).kind,'house');
 for(const t of [143.65,143.8,144.13]){
  g.step(c.secondsTo(t));close(c.t,t);assert.ok(c.playing);
  const cut=selected(g);
  assert.equal(cut.kind,'house');assert.equal(cut.take.daybreak,undefined);
  assert.equal(openingLine(c.t),'')
 }
 close(toShort(144.13,true)-toShort(143.65,true),.054);
 g.step(c.secondsTo(154));assert.equal(c.hold,'knock3');close(c.quickTime,24.65);
 assert.deepEqual(heard,['wood','opera','tear']);
 c.act();g.step(c.secondsTo(END));
 assert.deepEqual(heard,['wood','opera','tear','relic']);
 assert.equal(c.quickTime,27);assert.equal(g.mode,'ledger')
});

test('a late chronicle comparison keeps the experiment on its 1800-tick axis',()=>{
 const g=fixture();
 g.unlocked=true;g.begin();g.pair.guess='mark-first';assert.ok(g.run());
 g.pair.history=true;g.hourPage=nightCues.length-1;
 assert.equal(LAST_TICK,1800);assert.equal(FPS,30);
 assert.equal(chronicleTime(0),108);assert.equal(chronicleTime(1),146);
 assert.doesNotMatch(hours(g),/observe:(remnant|library)/);
 for(const t of [140.86,143.65,143.8,144.13,146,143.8,140.86]){
  const tick=recordTick(t);g.seek(tick);
  assert.equal(g.pair.tick,tick);assert.equal(stampIndex(g),g.hourPage);
  const cut=selected(g);
  assert.equal(cut.kind,'house');assert.equal(cut.take.daybreak,undefined);
  assert.deepEqual(cut.take.view,historyView(108+38*tick/1800));
  assert.equal(cut.right?.frame?.tick,tick);
  assert.equal(cut.right?.daybreak,undefined);
  close(streetAt(cut.right!).time,tick/FPS)
 }
});
