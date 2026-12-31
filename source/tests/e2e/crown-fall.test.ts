import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {NIGHT,LAST_TICK,type Run} from '../../src/contracts';
import {simulate} from '../../src/sim';
import {viewFor} from '../../src/app/experiment';
import {createStreet} from '../../src/street';
import {historyView,screenTime} from '../../src/director/score';
import {streetAt,type StreetReading} from '../../src/director/streetTime';
import {houseBreak} from '../../src/director/nightClock';
import {CrownFall} from '../../src/director/crownFall';
import {courses,firstCrack,stonePose} from '../../src/director/crownFallMotion';

const night=simulate(NIGHT);
const retained=simulate({...NIGHT,store:'depot',water:'pump',attic:'partition'});
const frame=(run:Run,t:number)=>streetAt({run,view:viewFor(run,t),frame:run.at(t)});
const story=(t:number)=>streetAt({view:historyView(t)});
const near=(a:number,b:number,epsilon=.00001)=>assert.ok(Math.abs(a-b)<epsilon,a+' ≠ '+b);
const old=['stepped_crown','broken_crown','attic_fret','attic','hall_shell'] as const;

for(const q of ['high','low'] as const)test(q+' / construction, retained roof, handoff, alternate runs, rewind, ownership',()=>{
 const house=createStreet(q),m=new CrownFall(house.root,q);
 const originals=old.map(name=>house.root.getObjectByName(name) as T.Mesh);
 const [front,ruin,iron,attic,wall]=originals;
 const [blocks,rail,chips]=m.root.children as T.InstancedMesh[];
 const snapshot=(s:StreetReading)=>{
  house.apply(s);m.apply(s);
  return {root:m.root.visible,originals:originals.map(a=>[a.visible,a.geometry.drawRange.count]),
   parts:[blocks,rail,chips].map(a=>({visible:a.visible,n:a.count,mat:a.instanceMatrix.array.slice()}))}
 };
 let deleted=0,borrowed=0;
 for(const o of [blocks,rail,chips])o.geometry.addEventListener('dispose',()=>deleted++);
 for(const o of [iron,front])(o.material as T.Material).addEventListener('dispose',()=>borrowed++);
 try{
  m.root.traverse(o=>assert.equal(o.userData.evidence,'invented'));
  assert.equal(rail.material,iron.material);
  assert.notEqual(blocks.material,front.material);
  const timber=snapshot(story(33.53));
  assert.ok(!timber.root&&!iron.visible);
  assert.ok(front.visible&&front.geometry.drawRange.count<front.geometry.index!.count);
  const unbroken=snapshot(story(40));
  assert.ok(!unbroken.root&&front.visible&&!ruin.visible&&iron.visible);
  const survived=frame(retained,LAST_TICK);
  assert.ok(survived.release.stage>0&&survived.release.hall<0);
  const roomOnly=snapshot({...survived,fall:{...survived.fall,hall:1,roof:1}});
  assert.deepEqual(roomOnly,unbroken);
  const at=story(houseBreak.start);
  for(const t of [0,1,firstCrack]){
   const s={...at,release:{...at.release,hall:t},fall:{...at.fall,roof:1}};
   assert.deepEqual(snapshot(s),unbroken)
  }
  snapshot({...at,release:{...at.release,hall:firstCrack+.00001}});
  assert.ok(m.root.visible&&!front.visible&&!iron.visible&&!ruin.visible&&wall.visible&&attic.visible);
  blocks.computeBoundingBox();
  for(const end of ['min','max'] as const)
   near(blocks.boundingBox![end].distanceTo(front.geometry.boundingBox![end]),0);
  assert.equal(chips.count,0);
  const landed=snapshot(story(141));
  assert.ok(landed.root&&attic.visible&&wall.visible&&!front.visible&&!ruin.visible);
  assert.ok(chips.count>100&&chips.count<400);
  assert.deepEqual(snapshot(frame(night,LAST_TICK)),landed);
  for(const t of [1625,1667,1708,1723,1757,1788]){
   const state=frame(night,t),first=snapshot(state);
   assert.equal(first.root,true);
   assert.deepEqual(snapshot(frame(retained,t)),unbroken);
   assert.deepEqual(snapshot(story(33.53)),timber);
   assert.deepEqual(snapshot(state),first);
   assert.deepEqual(snapshot(story(141)),landed)
  }
  m.dispose();m.dispose();
  assert.equal(m.root.children.length,0);assert.equal(deleted,3);assert.equal(borrowed,0);
  assert.ok(ruin.visible&&!front.visible&&!iron.visible);
  house.apply(story(40));assert.ok(front.visible&&iron.visible&&!ruin.visible)
 }finally{m.dispose();house.dispose()}
});

test('staggered slips, ballistic flight, rotating contact, debris on both possible beds',()=>{
 const {stones,chips}=courses(),m=new T.Matrix4();
 const begin=screenTime(houseBreak.end)-screenTime(houseBreak.start);
 const end=screenTime(133.8)-screenTime(houseBreak.start);
 assert.ok(firstCrack>=1.98&&firstCrack<=2.2);
 const detached=stones.filter(p=>p.flight);
 assert.ok(stones.length-detached.length>30&&detached.length>75);
 assert.ok(detached.some(p=>p.end<begin-.8)&&detached.some(p=>p.end>begin+.2));
 const v=new T.Vector3(),last=new T.Vector3();
 for(const open of [false,true])for(const p of [...stones,...chips]){
  if(!p.flight){
   const home=stonePose(p,0,open,m).clone();
   assert.deepEqual(stonePose(p,8,open,m),home);
   continue
  }
  const f=p.flight,{bed,hit}=open?f.floor:f.deck;
  assert.ok(p.end+hit+.58<end);
  const position=(u:number)=>stonePose(p,p.end+u,open,m).elements[13];
  near((position(.3)-2*position(.2)+position(.1))/.01,-9.81);
  const min=open?6.42:13.46;
  for(let i=0;i<180;i++){
   const e=stonePose(p,p.end+i/60,open,m).elements;
   v.setFromMatrixPosition(m);
   assert.ok(Number.isFinite(v.lengthSq()));
   assert.ok(v.z<0&&v.z>-7.2);
   assert.ok(v.y-.5*(Math.abs(e[1])+Math.abs(e[5])+Math.abs(e[9]))>=min-.00001);
   if(i)assert.ok(v.distanceTo(last)<.36);
   last.copy(v)
  }
  const rest=stonePose(p,8,open,m).clone();
  near(rest.elements[13]-p.size.y*.5,bed);
  assert.deepEqual(stonePose(p,19,open,m),rest);
  if(stones.includes(p)){
   if(open&&Math.abs(p.x)<7.8)assert.ok(bed>=6.42&&bed<10);
   else assert.ok(bed>13.46&&bed<17)
  }
 }
});
