import test from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../../src/app/session';
import {StoryClock,screenTime,GATES,heldFall,LAMP_HOLD,type SoundEvent} from '../../src/director/score';
import {ledger} from '../../src/ui/studio';
import {renderStory} from '../../src/ui/story';
import {NIGHT} from '../../src/contracts';

const theatre=(quick=false,events:SoundEvent[]=[])=>new Game(
 {quick,cinema:!quick,replay:false,premiere:quick},
 {quality:'low',lang:'en',audio:false,stable:true},id=>events.push(id));

test('Opening / forward and reverse frames are arrested at the last position above the seats',()=>{
 for(const t of [1.8,2,2.4,2.8,3.06,3.4,3.54])assert.equal(heldFall(t),LAMP_HOLD);
 assert.ok(heldFall(3.98)<LAMP_HOLD);assert.equal(heldFall(4.8),0);
 assert.equal(heldFall(.84),.84)
});

test('Night / visiting the question silently preserves the hold, time, notebook and permission',()=>{
 const heard:SoundEvent[]=[],g=theatre(false,heard),s=g.story;
 g.step(8);
 assert.equal(s.hold,'step');assert.match(renderStory(g),/data-act="decision"/);
 assert.equal(s.toChoice(),true);
 assert.equal(s.hold,'knock3');assert.equal(s.skipped,true);assert.equal(s.toChoice(),false);
 const choice=renderStory(g);
 for(const id of ['act','keep','survey','returnStory'])assert.ok(choice.includes('data-act="'+id+'"'));
 assert.doesNotMatch(choice,/data-act="(?:play|next|decision)"|id="time"/);
 g.step(300);assert.deepEqual(heard,[]);assert.equal(g.unlocked,false);assert.equal(s.completed,false);
 assert.equal(s.backToStory(),true);
 assert.equal(s.max,2.8);assert.equal(s.t,2.8);assert.equal(s.freeze,true);
 assert.equal(s.next()?.kind,'step');assert.equal(s.backToStory(),false);
 g.step(2.65);g.step(screenTime(18)-8);
 const was=s.t,last=s.max;assert.ok(Math.abs(18-was)<.00001);
 s.pause=true;const cues=heard.slice();assert.ok(s.toChoice());assert.ok(s.backToStory());
 assert.equal(s.t,was);assert.equal(s.max,last);assert.equal(s.pause,true);assert.deepEqual(heard,cues)
});

test('Night / explicitly changing the plans advances on the echo, original history retains its ending',()=>{
 for(const keep of [true,false]){
  const heard:SoundEvent[]=[],g=theatre(false,heard);
  assert.ok(g.story.toChoice());g.keepHistory=keep;assert.ok(g.story.act());
  assert.equal(g.story.skipped,false);assert.equal(g.story.backToStory(),false);
  assert.equal(g.story.toChoice(),false);g.step(.5);assert.ok(!g.unlocked);
  g.step(.05);assert.ok(g.unlocked);assert.deepEqual(heard,['relic']);
  g.step(1.83);assert.equal(g.mode,keep?'story':'ledger');
  if(keep){g.step(10);assert.equal(g.mode,'memory')}
  else {assert.equal(g.pair.estimate.cost,10);assert.equal(g.station,'overview')}
 }
});

test('Menu / the short path retains captions and the same challenge. Hands still requires the physical beats',()=>{
 const g=theatre();g.start(true);
 assert.equal(g.premiere,true);assert.match(renderStory(g),/id="caption"/);
 g.step(25);assert.equal(g.story.hold,'knock3');
 g.start(false,false,false);
 for(const gate of GATES){
  assert.equal(g.story.toChoice(),false);g.step(300);
  assert.equal(g.story.hold,gate.kind);
  assert.ok(g.story.act(gate.kind==='air'?'roof':undefined))
 }
 const demo=new StoryClock({quick:true,replay:true});assert.equal(demo.toChoice(),false)
});

test('Workshop / an untouched estimate suggests the free curtain test and labels the identical runs before guessing',()=>{
 for(const quick of [true,false]){
  const g=theatre(quick);g.story.toChoice();g.story.act();g.step(4);
  const first=ledger(g);assert.match(first,/class="house-pin pin-joint start-test"/);
  assert.match(first,/station:forecast" class="tool unchanged"/);
  g.station='forecast';const compare=ledger(g);
  assert.ok(compare.indexOf('baseline-warning')>0&&compare.indexOf('baseline-warning')<compare.indexOf('class="votes"'));
  assert.match(compare,/data-act="run"[^>]*disabled/);
  for(const input of [{work:'hire' as const},{attic:'partition' as const},{water:'pump' as const},{store:'depot' as const},{fabric:'treated' as const}]){
   g.pair.input={...NIGHT,...input};g.station='overview';
   const revised=ledger(g);assert.doesNotMatch(revised,/start-test|tool unchanged/);
   assert.match(revised,/station:forecast" class="action to-night"/);
   g.station='forecast';assert.doesNotMatch(ledger(g),/baseline-warning/)
  }
 }
});
