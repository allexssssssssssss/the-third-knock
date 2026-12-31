import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3} from 'three';
import {BASELINE,NIGHT,LAST_TICK,houseViews,mainViews,viewpoints,galleryViews,
 focusOf,locationOf,validView,nextFocus,type Viewpoint} from '../../src/contracts';
import {decodeReceipt,encodeReceipt} from '../../src/engineering/receipt';
import {DAWN_END,chapter,historyView,libraryAt} from '../../src/director/score';
import {nightReading} from '../../src/director/nightClock';
import {annexState,galleryCut,GalleryStage} from '../../src/director/galleryStage';
import {viewFor} from '../../src/app/experiment';
import {simulate} from '../../src/sim';
import {galleryAt} from '../../src/sim/galleries';

test('each room focus round trips through the night receipt without reinterpreting earlier tickets',()=>{
 const sample={input:NIGHT,tick:1138,split:.496,guess:'smoke-first'} as const;
 for(const room of galleryViews){
  let angle:Viewpoint=room;
  for(let focus=0;focus<3;focus++){
   assert.equal(locationOf(angle),room);assert.equal(focusOf(angle),focus);
   assert.ok(!validView(angle,false));assert.ok(validView(angle,true));
   const id=encodeReceipt({...sample,angle});
   assert.match(id,/^ttk4-/);assert.equal(decodeReceipt(id)?.angle,angle);
   assert.throws(()=>encodeReceipt({...sample,input:BASELINE,angle}),RangeError);
   const old=encodeReceipt({...sample,input:BASELINE,angle:'house'});
   assert.equal(decodeReceipt(old.replace(/house$/,angle)),null);
   angle=nextFocus(angle)
  }
  assert.equal(angle,room)
 }
 for(const a of houseViews){
  assert.equal(nextFocus(a),a);
  assert.equal(validView(a,false),mainViews.some(v=>v===a))
 }
 for(const bad of ['foyer1','foyer4','fox','house2','dance23','dance2x','DANCE','vestibule 3']){
  assert.ok(!validView(bad,true))
 }
 assert.equal(new Set(viewpoints).size,viewpoints.length)
});
test('clock holds at the shared approximate hour without holding the model, then shows dawn before the heir',()=>{
 assert.equal(nightReading(127.21).hhmm,'03:00');
 assert.equal(nightReading(129.3).hhmm,'03:00');
 assert.ok(nightReading(129.3).tick>nightReading(127.21).tick);
 assert.equal(nightReading(132).hhmm,'04:00');
 assert.equal(nightReading(142).hhmm,null);assert.equal(nightReading(142).event,'dawn');
 assert.equal(chapter(142),4);assert.equal(chapter(DAWN_END),5);
 for(const [t,k] of [[56,'foyer'],[76.5,'dance'],[109,'vestibule'],[122,'foyer'],[128,'foyer']] as const){
  assert.equal(galleryCut(t,true)?.place,k);assert.equal(galleryCut(t,true)?.track,0);
  assert.ok(galleryCut(t,false)!.track>0)
 }
 // The old dawn visit to the vestibule gave way to the separate library.
 for(const t of [141.07,142,143.65-1e-6]){
  assert.notEqual(libraryAt(t),null);
  for(const steady of [false,true])assert.equal(galleryCut(t,steady),null);
  assert.equal(nightReading(t).hhmm,null);
 }
 for(const t of [22.53,58.92,59,69.53,78,114,123.27,124.81,125.72,130.1,DAWN_END,154.53])assert.equal(galleryCut(t,false),null)
});
test('lamps are off after the alarm even when rooms are spared and have not been blackened',()=>{
 const run=simulate({...NIGHT,work:'delay',care:'repair',fabric:'treated'});
 for(const place of galleryViews){
  const shot=(t:number)=>annexState(place,{view:historyView(t)});
  const trial=(t:number)=>annexState(place,{view:viewFor(run,t),frame:run.at(t),run});
  assert.equal(shot(76).lampPower,1);assert.equal(shot(111).lampPower,0);assert.equal(shot(142).glow,0);
  assert.equal(trial(0).lampPower,1);assert.equal(trial(320).lampPower,0);
  assert.equal(trial(LAST_TICK).glow,0);assert.equal(trial(LAST_TICK).lampPower,0);
  assert.ok(trial(LAST_TICK).day>.75);assert.equal(trial(0).day,0);
  const clean=trial(0);trial(1712);assert.deepEqual(trial(0),clean)
 }
});
test('pitch, impact and floor contact of the foyer slabs reverse without drifting through the floor',()=>{
 const stage=new GalleryStage('foyer','low'),run=simulate(NIGHT);
 try{
  const last=galleryAt(run,'foyer',LAST_TICK);assert.ok(last.lost!==null);
  const at=(tick:number)=>annexState('foyer',{view:viewFor(run,tick),frame:run.at(tick),run});
  const slab=(i:number)=>stage.model.root.getObjectByName('slab_'+i)!;
  const home=slab(0).matrixWorld.toArray(),b=new Box3(),reached=new Set<number>();
  for(let n=last.lost;n<last.lost+65;n++){
   stage.model.apply(at(n));
   for(let i=0;i<4;i++){
    b.setFromObject(slab(i),true);
    assert.ok(b.min.y>=-.0001&&b.max.y<6.078);
    if(Math.abs(slab(i).rotation.x)>.16)reached.add(i)
   }
  }
  assert.equal(reached.size,4);
  assert.ok(at(last.lost).fallAge!<0&&at(last.lost+54).fallAge!>0);
  for(let i=0;i<4;i++)assert.ok(Math.abs(b.setFromObject(slab(i),true).min.y)<1e-5);
  stage.model.apply(at(0));assert.deepEqual(slab(0).matrixWorld.toArray(),home)
 }finally{stage.dispose()}
});
