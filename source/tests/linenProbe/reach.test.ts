import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Line3} from 'three';
import {ClothMotion} from '../../src/app/clothMotion';
import {rodPose} from '../../src/director/rodPose';

const duration=1.30;
const sites=[
 [0,10.61,5.28],[1,10.64,9.25], // Main inspection viewpoints.
 [0,10.64,4.75],[0,10.64,5.09], // The previous change of sign flipped the rod here.
 [0,10.955,4.755],[0,11.23,5.305],[1,11.23,10.515],
 [0,11.83,6.73],[0,10.75,4.71],[0,11.41,6.32],
 [0,11.26,5.31],[0,11.26,5.311],[0,11.26,6.21],[0,11.26,6.211]
] as const;

for(const hz of [30,60,120,240])test('Rigid cloth reach, hand clearance and speed at '+hz+' Hz',()=>{
 const tip=new Vector3(),grip=new Vector3(),previousGrip=new Vector3(),previousTip=new Vector3();
 const rod=new Line3(tip,grip),nearest=new Vector3();
 for(const [side,x,z] of sites){
  const eye=new Vector3(x,4.69,z),rub=new ClothMotion();
  assert.equal(rodPose(tip,grip,eye,rub),false);
  rub.take(side,false);
  let seen=0,ended=false,loaded=0;
  for(let i=0;i<Math.ceil((duration+.21)*hz);i++){
   rub.advance(1/hz);
   if(!rodPose(tip,grip,eye,rub)){if(seen)ended=true;continue}
   assert.equal(ended,false,'no mid-stroke cuts');
   assert.ok(Math.abs(rod.distance()-2.19)<1e-8);
   assert.ok(tip.x<=12.07985+1e-9);
   assert.ok(grip.x>=10.47&&grip.y>=3.60);
   rod.closestPointToPoint(eye,true,nearest);
   assert.ok(eye.distanceTo(nearest)>.08,'the stave must clear the eye');
   if(rub.press>.999){
    assert.ok(Math.abs(12.08-tip.x-.00015)<1e-7);
    loaded++
   }
   if(seen){
    assert.ok(grip.distanceTo(previousGrip)*hz<8.5,'grip speed');
    assert.ok(tip.distanceTo(previousTip)*hz<8.5,'tip speed')
   }
   previousTip.copy(tip);previousGrip.copy(grip);seen++
  }
  assert.ok(seen>1.18*hz&&loaded>.43*hz&&ended)
 }
});

test('Dragging along the plaster places the same cloth at the same point after reversal',()=>{
 const eye=new Vector3(10.64,4.69,9.25);
 const rub=new ClothMotion(),tip=new Vector3(),grip=new Vector3();
 function read(value:number){
  assert.ok(rub.preview(value));assert.ok(rodPose(tip,grip,eye,rub));
  const u=.224*value-.112;
  assert.ok(Math.abs(tip.x-12.07985)<1e-7);
  assert.ok(Math.abs(tip.z-9.25-u)<1e-7&&Math.abs(tip.y-5.68-u*(.114-.46*u))<1e-7);
  return [...tip.toArray(),...grip.toArray()]
 }
 const a=read(.32);
 read(1);read(0);assert.deepEqual(read(.32),a);
 rub.cancel();assert.equal(rodPose(tip,grip,eye,rub),false)
})
