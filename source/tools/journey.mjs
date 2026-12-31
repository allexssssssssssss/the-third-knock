import {harness,playToChoice} from './qa.mjs';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const [, ,out,mode='desktop',source='built']=process.argv,short=mode==='phone';
const h=await harness({out,width:short?390:1280,height:short?844:720,mobile:short,built:source==='built'});
const {page,go}=h;
const results=[];const state=()=>page.evaluate(()=>{let c=window.theatre,g=c.g;return {mode:g.mode,hold:g.story.hold,t:g.story.t,overlay:g.overlay,playing:g.pair.playing,tick:g.pair.tick,split:g.pair.split,unlocked:g.unlocked,guess:g.pair.guess,verdict:g.pair.verdict,draws:c.stage.stats.calls}});
const snap=async name=>{results.push({name,...await state()});await h.shot(mode+'-'+name)};
const action=async name=>{const area=await page.locator('dialog[open]').count()?'dialog[open]':'#ui';const target=page.locator(area+' [data-act="'+name+'"]:visible').first();await target.click({timeout:6000})};
const advance=async t=>page.evaluate(v=>window.theatre.step(v),t);
try{
 await go('/?hands=1&capture=1&lang='+(short?'en':'ru')+'&q='+(short?'low':'high')+'&fresh=1');
 await page.waitForFunction(()=>!!window.theatre,null,{timeout:20000});
 await page.evaluate(()=>document.fonts.ready);
 await snap('start');
 for(const name of ['step','scar','line','knock1','grow','pass','knock2','balcony','match','air','release','knock3']){
  await advance(200);
  assert.equal((await state()).hold,name);
  if(['step','scar','knock1','balcony','air','release','knock3'].includes(name))await snap(name);
  if(name==='release'){
   const before=await state();await action('book');await snap('book');await action('close');
   assert.deepEqual(await state(),before);
  }
  await action(name==='air'?'air:portal':'act')
 }
 assert.equal((await state()).unlocked,false);await advance(.58);assert.equal((await state()).unlocked,true);
 await advance(14);await snap('estimate');assert.equal((await state()).mode,'ledger');
 await action('station:joint');await action('work:hire');await action('station:overview');await action('station:forecast');await action('guess:mark-first');await action('run');await advance(13);
 await action('play');await snap('compare');const old=await state();assert.equal(old.playing,false);
 await action('analysis');await snap('section');await action('close');assert.deepEqual(await state(),old);
 await action('acoustic');await snap('sound');await action('close');
 await action('end');assert.equal((await state()).verdict,'boxes');await snap('partial');await action('print');await snap('card');await action('flip');await snap('back');await action('close');
 await action('ledger');await action('station:joint');await action('work:delay');await action('station:service');await action('care:repair');await action('fabric:treated');await action('station:overview');await action('station:forecast');await action('guess:mark-first');await action('run');await action('end');assert.equal((await state()).mode,'present');await advance(2.45);await snap('today');await advance(2.2);await snap('win');
 await action('ledger');await action('station:plan');await action('salvage');await snap('salvage');await action('end');await action('ledger');
 await action('options');await action('quick');await playToChoice(page);assert.equal((await state()).hold,'knock3');await action('act');await advance(3);assert.equal((await state()).mode,'ledger');
 console.log(mode,results.length,'frames, views verified. Max draws',Math.max(...results.map(v=>v.draws)));
 assert.equal(h.errors.length,0)
} catch(e){console.log('Failed around',results.at(-1)?.name);await h.shot(mode+'-error');throw e}
finally{await writeFile(resolve(h.path,mode+'-result.json'),JSON.stringify({results,errors:h.errors},null,1));await h.close()}
