import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from 'three';
import {createTheatre} from '../../src/theatre';
import {Game} from '../../src/app/session';
import {historyView,scoreTime,screenTime,rehearsalAt,rehearsalCue} from '../../src/director/score';
import {nightReading} from '../../src/director/nightClock';
import {WorkingStage,wingView,type WingsShot} from '../../src/director/workingStage';
import type {Stage} from '../../src/director/stage';
import {stageTake} from '../../src/ui/show';

function storyCut(time:number,stable=false,quick=false,premiere=false){
 const g=new Game({quick,premiere,replay:false,cinema:true},
  {quality:'low',stable,lang:'en',audio:false},()=>{});
 g.story.t=time;
 let shot:WingsShot|undefined;
 const stage={
  r:{domElement:{clientWidth:1280,clientHeight:720}},
  prepareWings(){},render(){},renderGallery(){},renderStreet(){},
  renderWings(cut:WingsShot){shot=cut}
 };
 stageTake(stage as unknown as Stage,g);
 return shot
}
test('A rehearsal is a specific event in the long story, not a generic lift',()=>{
 assert.deepEqual(rehearsalCue,{begin:105.55,end:106.81});
 const start=screenTime(105.55);
 assert.ok(Math.abs(screenTime(106.81)-start-4.01)<1e-10);
 for(const t of [0,47.5,105.54,106.81,110.3,Infinity,NaN])assert.equal(rehearsalAt(t),null);
 for(const t of [47.5,105.54,106.81,110.3])assert.equal(storyCut(t)?.rehearsal,undefined);
 for(const sec of [0,.5,1.519,1.52,3.94,4.009,.5]){
  const t=scoreTime(start+sec);
  assert.equal(nightReading(t).hhmm,'20:30');
  const cut=storyCut(t)!,stable=storyCut(t,true)!;
  assert.ok(Math.abs(cut.rehearsal!-sec)<1e-8);
  assert.equal(stable.rehearsal,cut.rehearsal);assert.equal(stable.steady,true);
  assert.equal(stable.lift,cut.lift);assert.equal(stable.travel,0);
  assert.equal(storyCut(t,false,true,true)?.rehearsal,undefined);
  assert.equal(storyCut(t,false,true,false)?.rehearsal,undefined)
 }
});
for(const q of ['low','high'] as const)test(q+' the actors are loaded on cue and leave no figures in a burning or inspected theatre',()=>{
 const theatre=createTheatre(q),scene=new Scene();scene.add(theatre.root);
 const stage=new WorkingStage(scene,q,theatre.root);
 const actors=()=>scene.getObjectsByProperty('name','last_rehearsal');
 const visible=()=>actors().filter(r=>r.visible).length;
 try{
  const edit=screenTime(rehearsalCue.begin)+1.52;
  for(const steady of [false,true]){
   const at=(s:number)=>stage.shot(storyCut(scoreTime(edit+s),steady)!);
   assert.notEqual(at(-1e-6).fov,30);
   assert.equal(at(0).fov,30);
   assert.equal(at(1e-6).fov,30);
   assert.equal(rehearsalAt(scoreTime(edit)),1.52);
  }
  const time=106.26,view=historyView(time),rehearsal=storyCut(time)!;
  stage.pose(view,wingView(0,true));assert.equal(actors().length,0);
  stage.pose(view,rehearsal);assert.equal(visible(),1);
  const root=actors()[0];
  assert.equal(root.userData.evidence,'invented');
  for(const cut of [undefined,wingView(0),{...rehearsal,split:true},storyCut(110.41),
      storyCut(time,false,true,true),storyCut(47.4)]){
   stage.pose(view,cut);assert.equal(visible(),0);
   stage.pose(view,rehearsal);assert.equal(visible(),1);assert.equal(actors()[0],root)
  }
  stage.pose(historyView(117.4));assert.equal(visible(),0);
  stage.pose(view,rehearsal);assert.equal(visible(),1);
  stage.hidePerformers();assert.equal(visible(),0)
 }finally{
  stage.dispose();assert.equal(actors().length,0);theatre.dispose()
 }
});
