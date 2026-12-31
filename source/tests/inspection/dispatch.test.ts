import test from 'node:test';
import assert from 'node:assert/strict';
import {TearOff,dispatchLens} from '../../src/app/dispatch';
import {Lens} from '../../src/director/camera';
import {stageFloorY} from '../../src/backstage/geom';

test('disposition is a single order. A gesture that reverses or veers off is not a tap',()=>{
 for(const touch of [false,true])for(const room of [28,87,201,420]){
  const t=new TearOff(87,93,room,touch);
  assert.ok(t.tap&&!t.ready);
  t.move(86,96);assert.equal(t.pull,0);
  t.move(90,115);assert.ok(t.pull>0&&t.pull<1&&!t.tap&&!t.ready);
  t.move(92,185);assert.ok(t.ready&&!t.tap);assert.equal(t.pull,1);
  t.move(86,93);assert.ok(!t.ready&&!t.tap);assert.equal(t.pull,0);
  t.move(87,4);assert.ok(!t.ready&&!t.tap);assert.equal(t.pull,0);
  t.move(224,188);assert.ok(!t.ready&&!t.tap);
  t.move(87,200);assert.ok(t.ready);
 }
});
test('both the near upright and the opposing roll remain inside the working area',()=>{
 const lens=new Lens();
 for(const [w,h] of [[320,568],[320,640],[390,844],[480,576],[568,320],[640,360],[691,844],[1024,576],[1280,720],[1920,1080]]){
  const stack=w<=690&&h>575;
  const left=stack?w:w<=690?w*.49-15:w<=1040?w-Math.min(399,w*.49)-23:w-Math.min(525,Math.max(375,w*.33))-.04*w;
  const bottom=stack?h*.43-7:h;
  lens.set(dispatchLens(w,h,left,bottom,stack),w,h);
  for(const [x,y,z] of [[-7.18,1.35,-1.13],[-6.99,1.23,-2.72],[-7.42,.15,-1.30]]){
   const p=lens.project([x,stageFloorY(z)+y,z]);
   assert.ok(p.x*w>16&&p.x*w<left-10&&p.y*h>43&&p.y*h<bottom,w+' '+JSON.stringify(p));
  }
 }
})
