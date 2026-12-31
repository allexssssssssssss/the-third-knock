import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NIGHT,LAST_TICK} from '../../src/contracts';
import {Experiment} from '../../src/app/experiment';
import {simulate} from '../../src/sim';
import {rooms,galleryAt} from '../../src/sim/galleries';
import {roomFirePower,roomFireVisible} from '../../src/sim/gallerySignal';
import {localStatus} from '../../src/ui/places';

test('A record of visible flame remembers the strongest earlier state, never a future one',()=>{
 for(const r of [simulate(NIGHT),simulate({...NIGHT,work:'hire'}),simulate({...NIGHT,store:'depot'})]){
  for(const place of rooms){
   galleryAt(r,place,LAST_TICK);
   let best=.018,tick:number|null=null;
   for(let t=0;t<=LAST_TICK;t++){
    const a=galleryAt(r,place,t),intensity=a.glow*(1-.51*a.collapse);
    if(intensity>best){best=intensity;tick=t}
    assert.equal(a.brightest,tick);
    assert.equal(roomFireVisible(a),intensity>.018);
    assert.equal(roomFirePower(a.glow,a.collapse,1),a.glow*.73*(1-.51*a.collapse));
    assert.equal(roomFirePower(a.glow,a.collapse,6),a.glow*.54*(1-.51*a.collapse))
   }
  }
 }
});

test('Local tongues before sustained ignition survive as a reversible, side-specific glimpse',()=>{
 const p=new Experiment();p.input={...NIGHT,work:'hire'};assert.ok(p.run('mark-first'));
 p.angle='foyer';p.rate=.5;p.split=.42;
 p.seek(1481);
 assert.equal(galleryAt(p.choice,'foyer',LAST_TICK).ignited,null);
 assert.match(localStatus(p.choice,p.tick,'foyer'),/Язычки огня|Small flames/);
 assert.equal(p.recallFlame('b'),false);
 p.seek(1570);
 assert.match(localStatus(p.choice,p.tick,'foyer'),/Здесь был огонь|Flames earlier/);
 assert.deepEqual(p.earlierFlame('a'),{tick:1340,back:false});
 assert.deepEqual(p.earlierFlame('b'),{tick:1481,back:false});
 for(const [side,t] of [['a',1340],['b',1481]] as const){
  assert.ok(p.recallFlame(side));assert.equal(p.tick,t);
  assert.equal(p.earlierFlame(side==='a'?'b':'a'),null);
  assert.deepEqual(p.earlierFlame(side),{tick:1570,back:true});
  assert.equal(p.playing,false);assert.equal(p.rate,.5);assert.equal(p.split,.42);
  assert.equal(p.angle,'foyer');assert.ok(p.recallFlame(side));assert.equal(p.tick,1570)
 }
 p.history=true;assert.equal(p.recallFlame('a'),false);
 assert.ok(p.recallFlame('b'));p.seek(100);assert.equal(p.earlierFlame('b'),null);
 p.seek(1600);assert.ok(p.recallFlame('b'));p.play();assert.equal(p.earlierFlame('b'),null);
 p.seek(1600);assert.ok(p.recallFlame('b'));p.stayHere();p.angle='house';assert.equal(p.recallFlame('b'),false);
 p.input={...NIGHT,store:'depot'};p.run('smoke-first');p.angle='foyer';p.seek(LAST_TICK);
 assert.equal(p.earlierFlame('b'),null);assert.ok(p.recallFlame('a'));
 assert.ok(p.recallFlame('a'));assert.equal(p.tick,LAST_TICK);assert.equal(p.playing,false)
});

test('The roof support is gone after the foyer has flamed, even where current fire has died',()=>{
 const r=simulate(NIGHT);
 const roof=r.events.find(e=>e.zone==='roof'&&e.kind==='lost')!.tick;
 const a=galleryAt(r,'foyer',roof);
 assert.ok(a.ignited!==null&&a.ignited<roof);assert.equal(a.lost,null);
 assert.equal(roomFireVisible(a),false);
 assert.match(localStatus(r,roof,'foyer'),/Здесь был огонь|Flames earlier/);
 assert.match(localStatus(r,roof,'street'),/В фойе был огонь|Earlier fire in foyer/);
 assert.match(localStatus(r,roof,'bird'),/Крыша зала|Hall roof/);
 assert.match(localStatus(r,0,'foyer'),/ниже порога|Below smoke threshold/)
});
