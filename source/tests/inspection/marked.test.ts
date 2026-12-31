import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LAST_TICK,NIGHT} from '../../src/contracts';
import {Game} from '../../src/app/session';
import {Walk,walkable} from '../../src/app/walk';
import {Inspection,availableInspection,finds,readFind} from '../../src/app/inspection';
import {markTrace,questionFor,revisitTrace} from '../../src/app/markedTrace';
import {bookmark,replayBookmark} from '../../src/app/revisit';

const game=()=>new Game({premiere:true,quick:true,replay:false},{lang:'ru',quality:'low',audio:false,stable:false},()=>{});
const enter=(g:Game)=>{
 const o=availableInspection(g);assert.ok(o);
 const t=new Inspection(g,o),w=new Walk('house',false,0,t);
 g.overlay='walk';g.walk=w;
 return {g,t,w}
};
function finish(g:Game,price:number){
 g.pair.input=price===10?{...NIGHT}:{...NIGHT,work:'hire',fabric:'treated'};
 g.pair.guess='smoke-first';
 assert.ok(g.run());g.pair.seek(LAST_TICK);g.end();g.step(6);
 assert.equal(g.overlay,'finish');assert.equal(g.pair.estimate.cost,price);
 return enter(g)
}
function inspect(w:Walk,entry:string,id:string){
 const t=w.tour!;assert.ok(w.visit(entry));
 t.examine(w,id,true);
 if(!t.reading){
  for(let i=0;i<1000&&w.walking;i++)w.advance(.025);
  assert.ok(!t.blocked,id+' blocked');
  t.examine(w,id,true)
 }
 assert.equal(t.reading?.id,id);
}
const path=[
 ['house/front','lamp'],['house/front','rail'],['backstage/stage','bench'],['backstage/curtain','beam'],['backstage/curtain','post'],['backstage/curtain','rack'],
 ['box/threshold','notch'],['box/rail','soot'],['foyer/foyer','foyer-slab'],['dance/dance','dance-mirror'],
 ['staircase/lower','staircase-sconce'],['vestibule/ticket','vestibule-lintel']
];

test('The pencil at the final question neither buys an item nor skips the last knock',()=>{
 const g=game();g.story.jump();
 assert.equal(g.story.hold,'knock3');
 const {t,w}=enter(g);const before={...g.pair.input};
 assert.equal(g.followTrace(),false);inspect(w,'house/front','lamp');
 assert.ok(g.followTrace());assert.equal(g.unlocked,false);assert.equal(g.mode,'story');
 assert.equal(g.overlay,null);assert.equal(g.story.hold,null);
 assert.equal(g.story.finished,false);g.step(10);
 assert.ok(g.unlocked);assert.equal(g.mode,'ledger');assert.equal(g.station,'attic');
 assert.deepEqual(g.pair.input,before);assert.equal(g.pair.guess,null);assert.equal(g.experimentCount,0);
 assert.equal(g.traceMark?.en,readFind(t.reading!,t.run,'en'));
 g.begin();assert.equal(g.station,'overview');assert.ok(g.traceMark);
 g.start(false);assert.equal(g.traceMark,null);
});
test('Library, pre-fire, playback, distant object, previous screen and closed session cannot create a mark',()=>{
 const g=game();g.unlocked=true;
 const {t,w}=finish(g,62);
 inspect(w,'library/door','library-volume');
 assert.equal(markTrace(g),null);
 assert.equal(questionFor('library-volume'),undefined);
 inspect(w,'box/threshold','notch');t.switch(w,'before',true);assert.equal(markTrace(g),null);
 t.switch(w,'after',true);t.rewind(w,'en',true);assert.ok(t.replay);assert.equal(g.followTrace(),false);
 t.returnToTrace();assert.ok(markTrace(g));
 g.overlay='finish';assert.equal(markTrace(g),null);g.overlay='walk';w.relocate(0,0);
 assert.equal(markTrace(g),null);assert.equal(g.traceMark,null)
});
test('Twenty-four marked views survive in both directions. The plan selects a place without collecting evidence',()=>{
 for(const prior of [10,62]){
  const g=game();g.unlocked=true;
  const {w,t}=finish(g,prior);
  const old=path.map(([k,id])=>{
   inspect(w,k,id);const mark=markTrace(g);assert.ok(mark,id);
   assert.equal(mark.cost,prior);assert.equal(mark.ru,readFind(t.reading!,t.run,'ru'));
   assert.ok(mark.link.ru.endsWith('?')&&mark.link.en.endsWith('?'));return mark
  });
  const next=finish(g,72-prior);
  for(const mark of old){
   const f=mark.find;assert.ok(revisitTrace(next.w,mark));
   const {w,t}=next;
   assert.equal(t.found.size,0);assert.equal(t.reading,null);assert.equal(t.target,f);assert.equal(w.room,f.room);
   assert.ok(w.room==='box'?w.door.allows(w.x,w.z):walkable(w.room,w.x,w.z));assert.ok(t.permits(w.room,w.x,w.z));
   if(!t.shifted)assert.deepEqual([w.x,w.z],[mark.x,mark.z]);
   assert.ok(t.close(w,f),f.id+' not visible at the recorded position '+prior)
  }
 }
 assert.equal(finds.length,path.length+1)
});
test('Marking the base keeps the signed player estimate intact and remembers the source separately',()=>{
 const g=game();g.unlocked=true;
 const {w,t}=finish(g,62),plan={...g.pair.input};
 inspect(w,'foyer/foyer','foyer-slab');t.switch(w,'base',true);
 const code=bookmark(g);assert.ok(code);
 assert.ok(g.followTrace());assert.deepEqual(g.pair.input,plan);
 assert.equal(g.traceMark?.baseline,true);assert.equal(g.traceMark?.cost,10);
 assert.equal(g.station,'service');assert.equal(g.pair.guess,null);
 assert.equal(g.pair.estimate.cost,62);assert.equal(g.experimentCount,1);
 assert.ok(!replayBookmark(g,'bad'));assert.ok(g.traceMark);
 assert.ok(replayBookmark(g,code));assert.equal(g.traceMark,null)
});
test('Optical inspection is reversible and does not move the observer or the replay clock',()=>{
 const g=game();g.unlocked=true;const {w,t}=finish(g,10);
 inspect(w,'house/front','lamp');t.toggleDetail(w,true);assert.equal(t.focus,0);
 inspect(w,'box/threshold','notch');const s=w.shot;
 t.toggleDetail(w,false);w.advance(.42);assert.equal(t.focus,.5);w.advance(.6);assert.equal(t.focus,1);
 t.switch(w,'before',true);assert.equal(t.focus,1);t.switch(w,'after',true);assert.equal(t.focus,1);
 t.rewind(w,'ru');w.advance(.6);t.returnToTrace();assert.equal(t.focus,1);assert.deepEqual(w.shot,s);
 t.toggleDetail(w,false);w.advance(.6);assert.equal(t.focus,0);
 t.toggleDetail(w,true);assert.equal(t.focus,1);w.look(.01,0);assert.equal(t.focus,0);
 t.toggleDetail(w,true);w.home();assert.equal(t.focus,0);assert.equal(t.magnified,false)
});
