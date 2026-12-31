import test from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../../src/app/session';
import {BASELINE,LAST_TICK} from '../../src/contracts';
import {bookmark,cleanSave,parseBookmark,replayBookmark} from '../../src/app/revisit';
import {encodeReceipt} from '../../src/engineering/receipt';
const game=(unlock=false,replay=false)=>new Game({quick:!unlock,replay},{quality:'low',lang:'en',stable:false,audio:false},()=>{},()=>{},unlock);
const code=encodeReceipt({input:{...BASELINE,work:'hire'},angle:'box',tick:734,split:.235,guess:'mark-first'});
test('receipt cannot stand in for the loss and the third contact',()=>{
 const g=game();
 assert.equal(bookmark(g),null);assert.equal(replayBookmark(g,code),false);
 g.step(26);assert.equal(g.story.hold,'knock3');assert.equal(g.unlocked,false);
 g.story.act();assert.equal(replayBookmark(g,code),false);
 g.step(.06);assert.equal(g.unlocked,false);
 g.step(4);assert.equal(g.mode,'ledger');assert.equal(g.unlocked,true);
 assert.equal(replayBookmark(g,'#'+code),true);assert.equal(g.mode,'pair');assert.equal(bookmark(g),code);
 assert.equal(g.pair.playing,false);assert.equal(g.pair.angle,'box');assert.equal(g.pair.tick,734);
 assert.equal(g.pair.split,.235);assert.equal(g.pair.verdict,'boxes');assert.equal(g.pair.history,false);
 assert.equal(replayBookmark(game(true,true),code),false)
});
test('codes only hold inputs and camera, model re-runs in full and ignores chronicle and hand zoom',()=>{
 const g=game(true);
 g.pair.input={...BASELINE,work:'delay',seed:0,care:'repair',fabric:'treated'};
 g.pair.guess='smoke-first';assert.ok(g.run());
 g.pair.history=true;g.pair.angle='stage';g.pair.seek(LAST_TICK);g.pair.split=.7801;
 const before=bookmark(g)!;const events=g.pair.choice.events;
 assert.ok(g.pair.choice.saved);assert.ok(!before.includes('saved'));
 assert.equal(replayBookmark(g,code),true);assert.ok(!g.pair.choice.saved);
 assert.ok(replayBookmark(g,before));assert.ok(g.pair.choice.saved);assert.equal(g.pair.history,false);
 assert.equal(g.pair.split,.78);assert.deepEqual(g.pair.choice.events,events);
 assert.equal(bookmark(g),before);assert.equal(g.pair.playing,false);
 g.begin();g.pair.input.work='hire';assert.equal(bookmark(g),null)
});
test('malformed or noncanonical receipts cannot change a running trial or save settings',()=>{
 const g=game(true);replayBookmark(g,code);
 for(const value of [null,{},undefined,0,code+'#',code+'-foo','l'.repeat(350),'#unknown',code.replace('-m-','-other-'),code.replace('734','0734'),code.replace('734','1999')]){
  assert.equal(parseBookmark(value),null);assert.equal(replayBookmark(g,value),false);
  assert.equal(bookmark(g),code)
 }
 const stored=cleanSave({unlocked:'yes',last:code,read:['0',2,0,null,1,1,7],runs:-1,pref:{lang:'es',quality:'best',stable:2}});
 assert.deepEqual(stored,{unlocked:false,last:code,read:[2,0,1],runs:0,pref:{quality:undefined,lang:undefined,stable:undefined}});
 assert.equal(cleanSave({pref:{lang:'en'}}).pref.lang,'en');
 assert.deepEqual(cleanSave(false),cleanSave(null))
});
