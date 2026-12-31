import test from 'node:test';
import assert from 'node:assert/strict';
import {SITE} from '../../src/contracts';
import {Lens,storyCamera} from '../../src/director/camera';
import {boxTake,boxShot} from '../../src/director/encore';
import {screenTime,scoreTime,toShort} from '../../src/director/score';

test('The thread holds long enough to read, then snaps without shortening the family handover',()=>{
 assert.ok(toShort(53.94,true)-toShort(53.48,true)>.43);
 assert.ok(screenTime(53.94)-screenTime(53.48)>.71);
 for(const t of [39,50,53.2,53.32,53.48,53.76,53.94,54.44,54.66,54.8,55,58.67]){
  assert.ok(Math.abs(toShort(toShort(t,true))-t)<1e-8);
  assert.ok(Math.abs(scoreTime(screenTime(t))-t)<1e-8);
 }
 assert.equal(toShort(58.67,true),15.35);
 assert.equal(toShort(166,true),27);
 assert.equal(screenTime(55),76.15);
 assert.equal(screenTime(166),226.26);
});
test('The notch stays still through the break and the singer is in the cleared opening',()=>{
 for(const [w,h] of [[1280,720],[390,844],[320,568],[740,360],[1920,1080]])for(const stable of [true,false]){
  const lens=new Lens();
  const close=storyCamera(53.48,stable,w/h);
  for(const t of [53.2,53.83,53.94,54.12,54.92])assert.deepEqual(storyCamera(t,stable,w/h),close);
  lens.set(close,w,h);
  const p=lens.project(SITE.notch);
  assert.ok(p.on&&p.x>.4&&p.x<.68&&p.y>.38&&p.y<.68);
  for(const t of [21.35,21.57,22.34]){
   const take=boxTake(t,1,stable);
   assert.equal(take.close,false);
   assert.equal(take.lift,1);
   lens.set(boxShot(take,w/h,stable),w,h);
   const singer=lens.project([-.12,1.42,-3.2]);
   assert.ok(singer.on&&singer.x>.35&&singer.x<.65&&singer.y>.36&&singer.y<.72)
  }
  assert.equal(boxTake(22.35,1).close,true)
 }
});
