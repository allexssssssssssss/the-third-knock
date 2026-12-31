import test from 'node:test';
import assert from 'node:assert/strict';
import {LAST_TICK,NIGHT,type Inputs} from '../../src/contracts';
import {Game} from '../../src/app/session';
import {createRevisionSearch} from '../../src/revisions';
import {firstClue,findClue,hintGoal,stationFor,type Clue} from '../../src/app/nextAttempt';
import {hintLine,clueText} from '../../src/ui/retryHint';
import {setLang} from '../../src/ui/print';

const lost={work:'accept',care:'neglect',fabric:'ordinary'} as const;
const late={work:'delay',care:'repair',fabric:'treated'} as const;
const won={work:'hire',care:'inspect',fabric:'treated'} as const;
function finish(input:Partial<Inputs>,premiere=true){
 const g=new Game({quick:premiere,replay:false,cinema:true,premiere},
  {quality:'low',stable:false,lang:'en',audio:false},()=>{});
 g.unlocked=true;g.pair.input={...NIGHT,...input};g.pair.guess='smoke-first';
 assert.ok(g.run());assert.equal(hintGoal(g),null);
 g.seek(LAST_TICK);g.end();
 if(g.mode==='present')g.step(5);
 assert.equal(g.overlay,'finish');return g
}
test('Only offer a direction when an objective is still unmet',()=>{
 const g=finish(lost);
 assert.equal(hintGoal(g),'deadline');assert.match(hintLine(g),/^<details /);
 g.overlay='proof';assert.equal(hintLine(g),'');
 g.overlay='finish';g.unlocked=false;assert.equal(hintLine(g),'');
 g.unlocked=true;g.mode='salvage';assert.equal(hintGoal(g),null);
 assert.equal(hintGoal(finish(lost,false)),'return');
 assert.equal(hintGoal(finish({...lost,initialFit:.5})),'return');
 assert.equal(hintGoal(finish({...lost,legacyRoof:true})),null);
 assert.equal(hintLine(finish(won)),'');
 const tardy=finish(late);assert.ok(tardy.pair.choice.saved);assert.ok(tardy.pair.estimate.delayDays>0);
 assert.equal(hintGoal(tardy),'deadline');assert.equal(hintGoal(finish(late,false)),null)
});
test('Use only the first affordable direction, never hand the renderer a revised estimate',()=>{
 const g=finish({work:'accept',care:'neglect',fabric:'treated',water:'pump',store:'depot',attic:'partition'});
 const search=createRevisionSearch(g.pair.choice.input,{onTime:true});
 assert.equal(firstClue(search.result(),'deadline'),null);
 while(!search.step(4)){}
 const solution=search.result(),tip=firstClue(solution,'deadline');
 assert.ok(tip&&solution.revisedInput);
 assert.equal(tip.count,solution.path.length);assert.equal(tip.group,solution.path[0].key);
 assert.equal(tip.reason,'budget');
 assert.deepEqual(Object.keys(tip).sort(),['count','goal','group','reason']);
 assert.ok(stationFor[tip.group]);
 const doc=globalThis.document;globalThis.document={documentElement:{lang:'ru'}} as Document;
 try{for(const lang of ['en','ru'] as const){
  setLang(lang);
  const label=clueText(tip);
  assert.match(label,/data-act="hintStation"/);
  assert.doesNotMatch(label,/work:|care:|fabric:|hire|repair|treated|undefined/);
  assert.match(label,lang==='en'?/coins/:/деньги/)
 }}finally{setLang('ru');globalThis.document=doc}
});
test('Close cancels pending work, reopening uses the same immutable run and a cached clue',()=>{
 const g=finish(late),r=g.pair.choice,initial=JSON.stringify([r.input,g.pair.input,g.pair.guess,r.estimate]);
 const before=globalThis.requestAnimationFrame,cancel=globalThis.cancelAnimationFrame;
 const frames=new Map<number,FrameRequestCallback>();let next=0;
 const received:(Clue|null)[]=[];
 function runOne(){
  const k=frames.keys().next().value!;
  const f=frames.get(k)!;frames.delete(k);f(0)
 }
 try{
  globalThis.requestAnimationFrame=f=>{frames.set(++next,f);return next};
  globalThis.cancelAnimationFrame=k=>{frames.delete(k)};
  const stop=findClue(r,'deadline',v=>received.push(v));
  assert.equal(frames.size,1);runOne();stop();stop();assert.equal(frames.size,0);assert.equal(received.length,0);
  findClue(r,'deadline',v=>received.push(v));
  while(frames.size&&next<160)runOne();
  assert.ok(next<160&&received[0]);
  assert.equal(frames.size,0);
  findClue(r,'deadline',v=>received.push(v));
  assert.equal(received.length,2);assert.deepEqual(received[0],received[1]);
  assert.equal(frames.size,0);
  assert.equal(JSON.stringify([r.input,g.pair.input,g.pair.guess,r.estimate]),initial)
 }finally{globalThis.requestAnimationFrame=before;globalThis.cancelAnimationFrame=cancel}
});
