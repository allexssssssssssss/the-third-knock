import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {createTheatre} from '../../src/theatre';
import {RoomSet} from '../../src/finish/room';
import {historyView,grandLift} from '../../src/director/score';
import {simulate} from '../../src/sim';
import {NIGHT,LAST_TICK} from '../../src/contracts';
import {viewFor} from '../../src/app/experiment';

test('the two drops on different planes cannot substitute for one another',()=>{
 const scene=new T.Group(),house=createTheatre('low');scene.add(house.root);
 const room=new RoomSet(scene,house.root,'low'),find=(id:string)=>scene.getObjectByName(id)!;
 const grand=find('grand_curtain'),shaft=find('grand_six_spoke_windlass'),sheet=find('device_sheet');
 assert.ok(grand&&shaft&&sheet);
 const fabric=find('grand_pleated_drop_and_fixed_returns') as T.Mesh;
 const lift=(time:number)=>{
  const v=historyView(time);
  house.apply(v);room.apply(v,{},undefined,undefined,grandLift(time,'story'));
  assert.equal(find('stalled_curtain').visible,false);
  assert.equal(find('protection_device').visible,false);
  if(grand.visible)assert.equal(find('scorched_drapery').visible,false);
  return shaft.rotation.x
 };
 try{
  lift(22);assert.equal(grand.visible,false);
  assert.equal(Math.abs(lift(40)),0);assert.equal(grand.visible,true);
  const halfway=lift(45.91),before=fabric.geometry.getAttribute('position').array.slice();
  const up=lift(50);assert.ok(up<halfway&&halfway<0);
  const run=simulate(NIGHT);
  for(const tick of [0,210,500,LAST_TICK]){
   const view=viewFor(run,tick);
   house.apply(view);room.apply(view,run.input,run,run.at(tick),grandLift(view.time,'experiment'));
   assert.equal(find('stalled_curtain').visible,false);
   if(tick===LAST_TICK){assert.equal(grand.visible,false);continue}
   assert.equal(grand.visible,true);
   assert.equal(find('protection_device').visible,true);
   assert.equal(shaft.rotation.x,up);
   if(tick>0)assert.equal(sheet.visible,true)
  }
  lift(146);assert.equal(grand.visible,false);
  assert.equal(lift(45.91),halfway);
  assert.deepEqual(fabric.geometry.getAttribute('position').array,before);
  assert.equal(lift(2.72),up);
  assert.equal(grandLift(0,'present'),0);assert.equal(grandLift(4.7,'present'),1)
 }finally{room.dispose();house.dispose()}
 assert.equal(grand.parent,null)
})
