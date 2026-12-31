import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LAST_TICK,NIGHT} from '../../src/contracts';
import {Game} from '../../src/app/session';
import {Walk,entrances} from '../../src/app/walk';
import {Inspection,availableInspection,secondSpot,sootTrace} from '../../src/app/inspection';
import {wallSamples} from '../../src/afterTrace';
import {passageAt} from '../../src/app/passageReading';
import {PASSAGE_COUNT,samplePassage} from '../../src/passageair';

function open(cost:number){
 const g=new Game({quick:true,premiere:true,replay:false},{lang:'ru',quality:'low',audio:false,stable:false},()=>assert.fail('unexpected story cue'));
 g.pair.input=cost===10?{...NIGHT}:{...NIGHT,work:'hire',fabric:'treated'};
 assert.ok(g.pair.run('smoke-first'));
 g.pair.seek(LAST_TICK);g.mode='pair';g.overlay='finish';
 assert.equal(g.pair.choice.estimate.cost,cost);
 assert.equal(availableInspection(g),'finish');
 const trip=new Inspection(g,'finish'),w=new Walk('house',false,0,trip);
 g.walk=w;g.overlay='walk';
 return {g,w,trip}
}
const pos=(p:{x:number,z:number})=>[p.x,p.z];

const move=(w:Walk,t=12)=>{for(let i=0;i<60*t;i++)w.advance(1/60)};
function near(cost:number,entry='rail'){
 const {w,g,trip:t}=open(cost);
 assert.ok(w.visit('box/'+entry));
 t.approach(w,sootTrace);move(w);
 assert.ok(t.examine(w,'soot'));move(w,2);
 assert.equal(t.reading,sootTrace);assert.equal(t.found.size,1);
 return {w,g,t}
}

test('Both linen strips, the note and the wall use the same local deposit, four metres apart',()=>{
 const field=new Float32Array(PASSAGE_COUNT*4);
 for(const cost of [10,62]){
  const {w,t}=near(cost);
  assert.equal(sootTrace.z+4,secondSpot.z);
  samplePassage(t.run,LAST_TICK,field);
  const a=wallSamples(t.run);
  assert.deepEqual(a,[passageAt(field,5.25,3),passageAt(field,9.25,3)]);
  assert.equal(Math.round((1-a[1]/a[0])*100),cost===10?75:78);
  assert.ok(t.compareWall(w));move(w);
  assert.strictEqual(a,t.cloths);
  assert.equal(t.sample?.taken,false);assert.equal(t.reading,null);
  assert.equal(t.examine(w,undefined),false);
  assert.equal(t.sample?.taken,true);
  const at=pos(w);
  t.switch(w,'before');
  assert.deepEqual(t.cloths,[0,0]);assert.deepEqual(pos(w),at);
  t.switch(w,'base');
  assert.deepEqual(pos(w),at);
  assert.equal(Math.round(100*(1-t.cloths[1]/t.cloths[0])),75);
  t.switch(w,'after');
  assert.strictEqual(a,t.cloths);assert.equal(t.sample?.taken,true);
  t.examine(w,undefined);assert.equal(t.sample,null);
  assert.equal(t.found.size,1)
 }
});

test('All box entrances allow an exact round trip without moving the find or changing the trial',()=>{
 for(const entry of entrances('box')){
  const {w,t,g}=near(62,entry.id),start=pos(w),run=t.run;
  assert.ok(t.compareWall(w,true));assert.equal(w.walking,true);
  move(w,.15);assert.ok(w.walking);assert.equal(t.reading,null);
  move(w,6);
  assert.equal(w.walking,false);assert.ok(t.sample);
  assert.equal(w.z,secondSpot.z);assert.equal(t.target,null);
  assert.ok(t.compareWall(w,true));move(w,6);
  assert.equal(t.sample,null);assert.deepEqual(pos(w),start);
  assert.equal(t.reading,sootTrace);assert.equal(t.found.size,1);
  assert.equal(t.run,run);assert.equal(g.pair.tick,LAST_TICK);
  assert.equal(g.pair.choice.estimate.cost,62)
 }
});

test('Turning, stopping, changing layer, movement or changing room cancels sampling',()=>{
 for(const action of ['turn','stop','layer','steer','home','visit']){
  const {w,t}=near(10);
  assert.ok(t.compareWall(w));move(w,.4);
  switch(action){
   case 'turn':w.look(.1,.2);break;
   case 'stop':t.examine(w,undefined);break;
   case 'layer':t.switch(w,'before');break;
   case 'steer':w.key('KeyD',true);w.key('KeyD',false);break;
   case 'home':w.home();break;
   case 'visit':w.visit('house/front');break;
  }
  move(w);assert.equal(w.walking,false);assert.equal(t.sample,null);
  assert.equal(t.reading,null);assert.equal(t.found.size,1)
 }
});

test('Visit is optional and cannot be invoked in the wrong room, before the fire or in replay',()=>{
 const {w,t}=near(62);
 t.switch(w,'before');assert.ok(!t.compareWall(w));
 t.switch(w,'after');t.rewind(w,'en');assert.ok(t.replay);
 assert.ok(!t.compareWall(w));t.returnToTrace();
 assert.ok(t.compareWall(w));move(w);assert.ok(t.sample);
 w.key('KeyS',true);move(w,.8);w.key('KeyS',false);
 assert.equal(t.sample,null);assert.ok(!t.compareWall(w));
 w.visit('backstage/stage');assert.ok(!t.compareWall(w));
 assert.equal(t.found.size,1)
});

test('One drag, one sample. A pointer cancellation does not award a reading',()=>{
 const {w,t}=near(62);
 assert.equal(t.swab.amount(0),1);
 assert.ok(t.compareWall(w));move(w,6);
 assert.ok(t.slideCloth(.31));move(w,.5);
 assert.equal(t.swab.dragging,true);assert.ok(Math.abs(t.swab.amount(1)-.31)<1e-10);
 assert.equal(t.sample?.taken,false);t.cancelCloth();
 assert.ok(!t.swab.moving);assert.equal(t.swab.amount(1),0);
 assert.ok(t.slideCloth(.75));t.switch(w,'before');
 assert.equal(t.swab.amount(1),0);assert.ok(!t.slideCloth(.9));
 t.switch(w,'after');assert.ok(t.slideCloth(.54));t.examine(w,undefined);
 assert.ok(t.sample?.taken);assert.ok(!t.swab.dragging);assert.equal(t.found.size,1);
 move(w,2);assert.equal(t.swab.amount(1),1);assert.ok(!t.slideCloth(.1));
 assert.ok(t.compareWall(w));move(w,4);assert.equal(t.reading,sootTrace);
 assert.ok(!t.swab.moving);assert.ok(t.swab.has(1));
 assert.ok(t.compareWall(w));move(w,4);assert.ok(t.sample?.taken)
});

test('Reduced motion and interrupted inspection leave no gesture running',()=>{
 const {w,t}=near(10);
 assert.ok(t.compareWall(w,true));move(w,5);
 t.examine(w,undefined,true);assert.equal(t.swab.amount(1),1);
 assert.ok(!t.swab.moving);assert.ok(t.sample?.taken);
 const other=near(62);
 assert.ok(other.t.compareWall(other.w));move(other.w,4);
 other.t.examine(other.w,undefined);move(other.w,.65);
 assert.ok(other.t.swab.moving);
 other.w.key('KeyS',true);move(other.w,.2);other.w.key('KeyS',false);
 assert.ok(!other.t.swab.moving)
});
