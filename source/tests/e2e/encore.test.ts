import test from 'node:test';
import assert from 'node:assert/strict';
import {NIGHT,LAST_TICK} from '../../src/contracts';
import {Game} from '../../src/app/session';
import {Encore,canVisit,encoreLength,gestureHold,knockTimes} from '../../src/app/encore';
import {boxTake,boxShot} from '../../src/director/encore';
import {Lens} from '../../src/director/camera';
import {Group,Mesh,Vector3} from 'three';
import {createEveningAudience} from '../../src/eveningAudience/index';
import {seating} from '../../src/eveningAudience/plan';
import {finish} from '../../src/ui/pair';

function night(saved=true){
 const heard:string[]=[];
 const game=new Game({quick:true,premiere:true,replay:false},{lang:'en',quality:'high',audio:false,stable:false},s=>heard.push(s),()=>{},true);
 game.pair.input={...NIGHT,work:'hire',fabric:saved?'treated':'ordinary'};
 game.begin();game.pair.guess='smoke-first';assert.ok(game.run());
 game.pair.seek(LAST_TICK);game.end();
 return {g:game,p:game.pair,heard}
}
test('Only a signed saved run after the intact 4.45-second scene offers another evening',()=>{
 const {g,p}=night();
 assert.equal(g.mode,'present');assert.equal(g.visitBox(),false);assert.equal(canVisit(g),false);
 g.step(4.44);assert.equal(g.mode,'present');g.step(.011);
 assert.equal(g.overlay,'finish');assert.equal(canVisit(g),true);assert.match(finish(g),/data-act="encore"/);
 p.seek(1799);assert.equal(g.visitBox(),false);
 const {g:lost}=night(false);
 assert.equal(lost.overlay,'finish');assert.equal(lost.visitBox(),false);assert.doesNotMatch(finish(lost),/data-act="encore"/);
 lost.mode='salvage';assert.doesNotMatch(finish(lost),/data-act="encore"/)
});

test('Moving, skipping, lingering and replaying leave the trial, prediction, clock and costs intact',()=>{
 const {g,p,heard}=night();g.step(4.45);
 const trial=p.choice,results=p.result,score=()=>JSON.stringify([p.input,p.tick,p.guess,p.split,p.angle,g.experimentCount,p.choice.estimate]);
 const signed=score();
 assert.equal(g.visitBox(),true);
 const e=g.encore!;
 for(const move of [true,false]){
  heard.length=0;assert.equal(e.time,0);assert.equal(e.movedAt,null);assert.equal(e.shift,0);
  assert.equal(e.makeRoom(),false);assert.equal(e.skipGesture(),false);
  assert.equal(e.restart(),false);g.step(10.03);assert.ok(e.canMove);
  // Let a frame longer than the whole visit pass, then leave the player to decide.
  g.step(80);const at=e.pose;
  assert.ok(e.waiting&&e.canMove);assert.equal(e.time,11);
  g.step(180);assert.equal(e.pose,at);assert.deepEqual(heard,['wood']);
  e.toggle();assert.equal(e.canMove,false);
  assert.equal(e.makeRoom(),false);assert.equal(e.skipGesture(),false);
  g.step(20);assert.equal(e.pose,at);e.toggle();assert.ok(e.waiting&&e.canMove);
  assert.equal(move?e.makeRoom():e.skipGesture(),true);
  assert.equal(e.movedAt,move?gestureHold:null);assert.equal(e.waiting,false);
  assert.equal(e.makeRoom(),false);assert.equal(e.skipGesture(),false);
  g.step(.34);assert.ok(Math.abs(e.shift-(move?.5:0))<1e-8);
  e.toggle();const middle=e.pose;g.step(20);assert.equal(e.pose,middle);e.toggle();
  g.step(4);assert.equal(e.shift,move?1:0);
  g.step(10);assert.equal(g.overlay,'encore');assert.equal(e.finished,true);
  const final=e.pose;g.step(180);e.toggle();assert.equal(e.paused,false);assert.equal(e.pose,final);
  assert.equal(g.encore,e);assert.equal(e.time,24);assert.equal(e.canMove,false);
  assert.deepEqual(heard,['wood','wood','opera']);
  assert.equal(p.choice,trial);assert.equal(p.result,results);assert.equal(score(),signed);
  if(move)assert.equal(e.restart(),true)
 }
 g.leaveBox();assert.equal(g.overlay,'finish');assert.equal(g.encore,null);
 for(const t of [1,11,60]){
  assert.ok(g.visitBox());g.step(t);g.leaveBox();assert.equal(g.overlay,'finish');assert.equal(score(),signed)
 }
});

test('A long frame, split frame and pause across each impact have no duplicated cues',()=>{
 for(const steps of [[12,12],[...knockTimes,encoreLength].map((t,k)=>t-(knockTimes[k-1]??0)),[24,24]]){
  const scene=new Encore(),events:string[]=[];
  const advance=(dt:number)=>scene.advance(dt,x=>events.push(x));
  for(const dt of [-1,0,Infinity,NaN,...steps]){
   const target=scene.time+dt;advance(dt);
   if(scene.waiting){
    assert.equal(scene.time,gestureHold);assert.equal(scene.skipGesture(),true);
    advance(target-gestureHold)
   }
  }
  assert.deepEqual(events,['wood','wood','opera']);assert.equal(scene.time,24)
 }
 const scene=new Encore(),events:string[]=[];
 const advance=(dt:number)=>scene.advance(dt,x=>events.push(x));
 for(const [i,at] of knockTimes.entries()){
  if(i===1){advance(10-scene.time);assert.ok(scene.makeRoom());assert.equal(scene.movedAt,10)}
  advance(at-scene.time-.01);const pose=scene.pose;
  scene.toggle();advance(100);assert.equal(scene.pose,pose);assert.equal(events.length,i);
  scene.toggle();advance(at-scene.time);assert.equal(events.length,i+1)
 }
 assert.deepEqual(events,['wood','wood','opera']);
});

test('The hold lands after the neighbouring hand settles and leaves time for the full handover',()=>{
 const scene=new Encore();scene.advance(13.8,()=>{});
 assert.ok(scene.waiting&&gestureHold>=10.65&&gestureHold+.68<knockTimes[1]);
 assert.ok(scene.makeRoom());scene.advance(.34,()=>{});assert.ok(Math.abs(scene.shift-.5)<1e-8);
 scene.advance(.34,()=>{});assert.ok(Math.abs(scene.shift-1)<1e-8);
 assert.ok(boxTake(scene.time,scene.shift).close);
 assert.equal(scene.restart(),false)
});

test('The last display is legible on either aspect and the curtain opens on the third cue',()=>{
 const cast=createEveningAudience(new Group(),'high');
 const centre=new Vector3(),vertex=new Vector3();
 try{
  const index=seating().filter(p=>p.cue).findIndex(p=>p.cell.id===41);
  assert.ok(index>=0);
  cast.apply('house',18.25);
  const pixels=(cast.root.getObjectByName('today_handsets') as Mesh).geometry.attributes.position;
  for(let i=0;i<8;i++)centre.add(vertex.fromBufferAttribute(pixels,24*index+i));
  centre.multiplyScalar(1/8)
 }finally{cast.dispose()}
 for(const [w,h] of [[1280,720],[390,844],[320,568],[740,360]])for(const stable of [true,false]){
  const lens=new Lens(),last=boxTake(18.25,1,stable);
  lens.set(boxShot(last,w/h,stable),w,h);
  const p=lens.project([centre.x,centre.y,centre.z]);
  assert.ok(p.on&&p.x>.23&&p.x<.77&&p.y>.25&&p.y<.76);
  assert.equal(last.lift,0);assert.equal(boxTake(19.15,0).lift,0);assert.equal(boxTake(21.3,1).lift,1);
  assert.equal(boxTake(12.41,1,true).beat,0);
  const final=boxTake(encoreLength,1,stable);
  assert.ok(final.close&&final.lift===1&&final.dimmer===1);
  lens.set(boxShot(final,w/h,stable),w,h);
  const singer=lens.project([-.12,1.42,-3.2]);
  assert.ok(singer.on&&singer.y>.16&&singer.y<.58);
  assert.deepEqual(boxShot(boxTake(18.25,1,stable),w/h,stable),boxShot(last,w/h,stable))
 }
});
