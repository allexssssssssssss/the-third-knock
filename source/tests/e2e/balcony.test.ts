import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTheatre} from '../../src/theatre';
import {StoryClock,historyView,screenTime,scoreTime,fallTime,dropAt} from '../../src/director/score';
import {Cascade} from '../../src/director/cascade';
import {Evening} from '../../src/finish/evening';
import {SectionHouse} from '../../src/finish/sectionHouse';
import {storyCamera,balcony} from '../../src/director/camera';
import {SITE} from '../../src/contracts';

test('cinema holds for 2.65s at floor level, hands return at the last blow only',()=>{
 const cues:string[]=[],s=new StoryClock({quick:false,replay:false,cinema:true},k=>cues.push(k));
 s.advance(8.01);assert.equal(s.hold,'step');s.advance(2.649);assert.equal(s.t,2.8);
 s.advance(.025);assert.equal(s.hold,null);assert.ok(s.t>2.8);
 assert.equal(historyView(2.8).fall.lamp,1);s.advance(3.1);
 assert.ok(dropAt(s.t)<1);assert.ok(dropAt(s.t)>0);assert.deepEqual(cues,[]);
 // The length of the roof and façade shots is editorial. Test the
 // actual gate and both sides of it, independent of the old cut length.
 s.advance(screenTime(154)-screenTime(s.t)-.02);
 assert.equal(s.hold,null);assert.ok(s.t<154);
 s.advance(.03);assert.equal(s.hold,'knock3');assert.ok(!s.canReturn);
 assert.deepEqual(cues.filter(k=>['wood','opera','relic'].includes(k)),['wood','opera']);
 s.act();s.advance(.529);assert.ok(!s.canReturn);s.advance(.002);assert.ok(s.canReturn);
 assert.equal(cues.at(-1),'relic');
});
test('inverse playback edits the original trajectory, including the lens',()=>{
 for(let i=0;i<=1660;i++){const t=i/10;assert.ok(Math.abs(t-scoreTime(screenTime(t)))<1e-8)}
 for(let i=0;i<=25;i++){
  const t=2.8+2*i/25,u=fallTime(t);
  assert.deepEqual(historyView(u).fall,historyView(t).fall);
  if(t<4.8)assert.deepEqual(storyCamera(t),storyCamera(u))
 }
 const saved=JSON.stringify(balcony);
 for(let i=0;i<4;i++){storyCamera(124,true);storyCamera(124,false)}
 assert.equal(JSON.stringify(balcony),saved);
 assert.deepEqual(storyCamera(78).pos,storyCamera(120).pos)
});
test('an unfinished manual reverse remains under pointer control and resumes safely',()=>{
 const s=new StoryClock({quick:false,replay:false,cinema:true});s.advance(8.1);
 s.drag(.57);const cursor=s.t;s.advance(9);assert.equal(s.t,cursor);
 s.drag(.12,true);assert.equal(s.t,2.8);s.advance(1.1);assert.equal(s.t,2.8);
 s.drag(.92,true);assert.equal(s.t,4.8);assert.equal(s.hold,null);assert.equal(historyView(s.t).era,'opera')
});
test('loft, spectators, lamp and stage debris follow absolute historical positions',()=>{
 for(const q of ['low','high'] as const){
  const theatre=createTheatre(q),rig=new Cascade(theatre.root,q),room=new SectionHouse(q),crowd=new Evening(theatre.root,q);
  const lamp=theatre.root.getObjectByName('lamp_body')!,chains=theatre.root.getObjectByName('lamp_chains')!;
  for(const t of [2.8,0,1.1,5.6,38.45,78,99,125.7,151,2.8]){
   const v=historyView(t);theatre.apply(v);rig.apply(v,true,720);room.apply(v);crowd.apply(v,true);
   assert.equal(crowd.root.visible,t===38.45);
   if(t===2.8){
    assert.ok(Math.abs(lamp.position.y-SITE.floor-.14)<1e-7);
    assert.ok(Math.abs(chains.position.y-chains.scale.y-lamp.position.y-3.15)<1e-7);
    assert.equal(theatre.root.getObjectByName('ruin_charred_beams')!.visible,false)
   }
   if(t===151){assert.equal(chains.visible,false);assert.equal(theatre.root.getObjectByName('ruin_charred_beams')!.visible,true)}
  }
  crowd.dispose();room.dispose();rig.dispose();theatre.dispose()
 }
});
