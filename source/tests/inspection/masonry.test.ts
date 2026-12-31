import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {TearOff,loftLens} from '../../src/app/dispatch';
import {Lens} from '../../src/director/camera';
import {createCourseLine,LINE_FOOT,LINE_RISE} from '../../src/courseLine';

test('the projected mason’s line remains at the fingertip in a steep upward view',()=>{
 const lens=new Lens(),line=createCourseLine('high');
 for(const [w,h] of [[320,568],[390,844],[568,320],[691,820],[800,600],[1280,720],[1920,1080]]){
  const stack=w<=690&&h>575||(w<=520&&w<h);
  const left=stack?w:w-Math.min(490,w*.49)-16,top=stack?h*.43-7:h;
  lens.set(loftLens(w,h,left,top,stack),w,h);
  const at=(p:number)=>{
   line.apply(p);const v=new Vector3();
   line.grip.getWorldPosition(v);
   assert.ok(Math.abs(v.y-(LINE_FOOT+LINE_RISE*p))<1e-6);
   v.applyMatrix4(lens.camera.matrixWorldInverse);
   const depth=-v.z;
   v.applyMatrix4(lens.camera.projectionMatrix);
   return {y:h*(1-v.y)/2,x:w*(1+v.x)/2,depth}
  };
  const a=at(0),b=at(1);
  assert.ok(a.y<top-36&&b.y>45&&a.y-b.y>54);
  const drag=new TearOff(a.x,a.y,a.y-b.y,false,b.depth/a.depth);
  for(const t of [.14,.26,.4,.5,.84,1,.5,.23,0]){
   const y=a.y+(b.y-a.y)*t;
   drag.move(a.x,y);
   const grip=at(drag.pull);
   assert.ok(Math.abs(grip.y-y)<.01&&grip.x>23&&grip.x<left-23);
   assert.equal(drag.ready,t===1)
  }
  assert.ok(!drag.tap&&!drag.ready);
  drag.move(w,b.y-5);assert.equal(drag.ready,false)
 }
 line.dispose()
});

test('the last 4.5% snaps on the loft only, with no purchase on a reversal or a wide miss',()=>{
 for(const touch of [false,true])for(const span of [60,122,306,480])for(const depth of [.68,1.04,1.4]){
  const t=new TearOff(190,505,span,touch,depth);
  for(const step of [.90,.95,.956,.99,1.04,.94,0]){
   t.move(190,505-span*step);
   assert.equal(t.ready,step>=.955);
  }
  t.move(302,505-span);
  assert.equal(t.ready,false);
  t.move(190,505+span);
  assert.equal(t.ready,false);
 }
 const tag=new TearOff(90,120,400,false);
 tag.move(90,193);assert.equal(tag.ready,false);
 tag.move(90,194);assert.equal(tag.ready,true)
});
