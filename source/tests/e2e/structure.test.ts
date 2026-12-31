import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {NIGHT,LAST_TICK,type Run} from '../../src/contracts';
import {createTheatre} from '../../src/theatre';
import {RoomSet} from '../../src/finish/room';
import {simulate} from '../../src/sim';
import {fractureAt} from '../../src/kinetics';
import {viewFor} from '../../src/app/experiment';
import {Cascade} from '../../src/director/cascade';
import {Fracture,releaseTimes} from '../../src/director/fracture';
import {atmosphere} from '../../src/director/air';
import {historyView} from '../../src/director/score';

test('the remains do not erupt into a bank of smoke on the cut to daylight',()=>{
 const prior=atmosphere(historyView(140.999)),dawn=atmosphere(historyView(141));
 assert.ok(prior.day>0&&Math.abs(prior.day-dawn.day)<.001);
 assert.equal(dawn.smoke+dawn.fire+dawn.haze,0);
 for(let t=141;t<154;t+=.1){
  const w=atmosphere(historyView(t));assert.equal(w.fire,0);assert.ok(w.smoke<.12&&w.haze<.12)
 }
});

const original=simulate(NIGHT),changed=simulate({...NIGHT,water:'pump',attic:'partition',store:'depot'});
for(const quality of ['high','low'] as const)test(quality+' • service, debris and lamp all follow the current branch and the same clock',()=>{
 const house=createTheatre(quality),scene=new T.Group();
 const room=new RoomSet(scene,house.root,quality);
 const release=new Fracture(house.root,quality),glass=new Cascade(house.root,quality);
 scene.add(house.root,release.root,glass.root);
 const at=(run:Run,tick:number)=>{
  const v=viewFor(run,tick),f=run.at(tick),times=releaseTimes(v,run,f);
  house.apply(v);room.apply(v,run.input,run,f);release.apply(times,720,run.input.seed);glass.apply(v,false,720,times.lamp);
  return times
 };
 const find=(name:string)=>scene.getObjectByName(name)!;
 const debris=()=>['wood','slate','plaster'].map(kind=>{
  const m=find('fall_'+kind) as T.InstancedMesh;
  return Array.from(m.instanceMatrix.array.slice(0,m.count*16))
 });
 const service=()=>[find('water_pump_group').visible,find('attic_wall_group').visible,find('store_stock_group').visible];
 try{
  at(changed,0);const full=find('water_tank_water').position.y;
  assert.deepEqual(service(),[true,true,false]);assert.equal(release.root.visible,false);
  at(changed,420);const level=find('water_tank_water').position.y,tilt=find('water_pump_rocker').rotation.z;
  assert.ok(level<full);assert.notEqual(tilt,0);
  at(original,420);assert.deepEqual(service(),[false,false,true]);
  const impact=fractureAt(original,LAST_TICK).lampImpact!;
  assert.ok(impact>0&&impact<LAST_TICK);
  const tick=Math.ceil(impact)+4;
  const time=at(original,tick);
  assert.ok(time.lamp!>0&&time.lamp!<.2);
  assert.equal(glass.root.visible,true);assert.equal(release.root.visible,true);
  const pieces=debris();assert.ok(pieces.flat().length>0&&pieces.flat().every(Number.isFinite));
  for(const name of ['debris_timber_beams','debris_plaster_masonry'])assert.equal(find(name).visible,false);
  at(changed,tick);assert.equal(glass.root.visible,false);
  assert.ok(debris().flat().length<pieces.flat().length);
  at(original,LAST_TICK);assert.equal(debris().flat().length,(quality==='high'?96:36)*16);
  at(changed,420);assert.equal(find('water_tank_water').position.y,level);assert.equal(find('water_pump_rocker').rotation.z,tilt);
  assert.equal(release.root.visible,false);
  at(original,tick);assert.deepEqual(debris(),pieces);
  at(changed,LAST_TICK);assert.equal(find('water_tank_water').visible,false);
  assert.equal(glass.root.visible,false);assert.equal(find('water_pump_rocker').rotation.z,0)
 }finally{release.dispose();glass.dispose();room.dispose();house.dispose()}
})
