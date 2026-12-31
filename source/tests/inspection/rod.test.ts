import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Line3} from 'three';
import {rodPose} from '../../src/director/rodPose';
import {ClothMotion} from '../../src/app/clothMotion';

test('A constant-length reach clears the player and doorway during both wipes',()=>{
 for(const hz of [60,120])for(const side of [0,1] as const){
  const from=side?[[10.64,9.25],[10.49,9.19],[10.54,9.35]]:
   [[10.61,5.28],[10.64,4.75],[10.64,5.09],[10.955,4.755],[11.57,6.54],[11.78,6.69],[10.82,5.25]];
  for(const [x,z] of from){
   const eye=new Vector3(x,4.69,z),nearest=new Vector3();
   const tip=new Vector3(),heel=new Vector3(),axis=new Line3(tip,heel);
   const p=new Vector3(),q=new Vector3(),rub=new ClothMotion();
   assert.ok(!rodPose(tip,heel,eye,rub));
   rub.take(side,false);
   let frames=0,touch=0,last=0;
   for(let i=0;i<2*hz;i++){
    rub.advance(1/hz);
    const u=rub.amount(side);
    assert.ok(u>=last&&u<=1);last=u;
    if(!rodPose(tip,heel,eye,rub))continue;
    assert.ok(Math.abs(tip.distanceTo(heel)-2.19)<1e-6);
    assert.ok(tip.x<=12.079851&&heel.x>=10.47&&heel.y>=3.60);
    axis.closestPointToPoint(eye,true,nearest);
    assert.ok(nearest.distanceTo(eye)>=.08);
    if(frames){
     assert.ok(heel.distanceTo(q)*hz<8.5);
     assert.ok(tip.distanceTo(p)*hz<8.5)
    }
    p.copy(tip);q.copy(heel);frames++;
    if(rub.press>.999){
     touch++;
     assert.ok(Math.abs(tip.x-12.07985)<1e-6);
     assert.ok(Math.abs(tip.z-(5.25+4*side))<=.113&&Math.abs(tip.y-5.68)<.021)
    }
   }
   assert.ok(touch>hz*.4&&frames>hz&&rub.has(side)&&!rub.moving)
  }
 }
});

test('Stable mode, side clearance and cancelled strokes have no floating probe',()=>{
 const rub=new ClothMotion(),eye=new Vector3(11.45,4.69,5.25),a=new Vector3(),b=new Vector3();
 rub.take(0,false);rub.advance(.79);
 assert.ok(!rodPose(a,b,eye,rub));rub.finish();
 assert.equal(rub.amount(0),1);
 assert.ok(!rub.preview(Number.NaN));assert.ok(rub.preview(.73));
 assert.ok(rub.cancel());assert.equal(rub.amount(1),0);
 rub.take(1,true);assert.ok(rub.has(1));assert.ok(!rub.moving);
 assert.ok(!rodPose(a,b,eye,rub))
});
