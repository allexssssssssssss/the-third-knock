import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,type Vector4} from 'three';
import {eaveEnd,eaveRateAt,openingRate} from '../../src/director/eavePlume';
import {WeatherFront} from '../../src/director/streetWeather';
import {frameTime} from '../../src/director/roofMotion';
import {historyView} from '../../src/director/score';
import {streetAt} from '../../src/director/streetTime';
import {createStreet} from '../../src/street';
import {eaveSurvey} from '../../tools/eaves/verify';

test('closed, overlapping and open roof rates are continuous and monotone without doubling',()=>{
  const total=(g:number)=>eaveRateAt(g)+openingRate*g;
  assert.equal(eaveRateAt(0),.13);
  assert.equal(openingRate,.8);
  assert.equal(eaveRateAt(eaveEnd),0);
  assert.equal(eaveRateAt(1),0);
  let prev=total(0);
  for(let i=1;i<=20000;i++){
    const g=i/20000, value=total(g);
    assert(value>=prev);
    assert(value<=1.25*Math.max(.13,.8*g)+1e-12);
    if(g<eaveEnd)assert(eaveRateAt(g)>0&&.8*g>0);
    else assert.equal(value,.8*g);
    prev=value;
  }
  const h=1e-6;
  assert(Math.abs((total(h)-total(0))/h)<2e-6);
  assert(Math.abs((total(eaveEnd)-total(eaveEnd-h))/h-.8)<2e-6);
});

test('both split sides retain independent stationary sources through four simultaneous openings and rewind',()=>{
  const street=createStreet('low'),camera=new PerspectiveCamera();
  // Duplicate z and side only in this artificial test to align all four gaps.
  const ports=street.ports.map((p,i)=>i<2?p:street.ports[i<4?2:4]);
  const front=new WeatherFront('low',ports,{value:null});
  const u=front.uniforms;
  const start=(i:number,cover:'stage'|'hall')=>{
    const [x,,z]=ports[i].pos;
    return frameTime(z,cover,Math.sign(x))+.43;
  };
  const s={...streetAt({view:historyView(130.73)}),sideSmoke:.4};
  const at=(d:number)=>({...s,release:{stage:start(4,'stage')+d,hall:start(2,'hall')+d}});
  const all=u.outlets.value as Float32Array,levels=u.plumeRate.value as Float32Array;
  const a=all.subarray(0,40),b=all.subarray(40);
  const ar=levels.subarray(0,20),br=levels.subarray(20);
  const vents=u.vents.value.map((p:Vector4)=>p.toArray());
  try{
    front.apply(camera,at(-1),'A');
    assert.equal(u.plumeCountA.value,6);
    assert.deepEqual(u.gapsA.value.toArray(),[0,0,0,0]);
    front.apply(camera,at(.1),'B');
    const before=b.slice(),rates=br.slice();
    assert.equal(u.plumeCountB.value,10);
    assert.equal(u.plumeCountA.value,6);
    front.apply(camera,at(.23),'A');
    assert.equal(u.plumeCountA.value,10);
    for(let i=0;i<10;i++)assert.deepEqual(a.subarray(i*4,i*4+3),b.subarray(i*4,i*4+3));
    for(let k=2;k<10;k+=2){
      assert(ar[2*k]>br[2*k]);
      assert(ar[2*k+2]<br[2*k+2]);
      assert.equal(ar[2*k+3],0);
    }
    assert.deepEqual(b,before);
    front.apply(camera,at(2),'B');
    assert.equal(u.plumeCountB.value,6);
    assert(b.subarray(24).every(x=>!x));assert(br.subarray(12).every(x=>!x));
    assert.deepEqual(u.gapsB.value.toArray(),[1,1,1,1]);
    front.apply(camera,at(.1),'B');
    assert.deepEqual(b,before);
    assert.deepEqual(br,rates);
    assert.equal(u.outlets.value,all);assert.equal(u.plumeRate.value,levels);
    assert.deepEqual(u.vents.value.map((p:Vector4)=>p.toArray()),vents);
  }finally{front.dispose();street.dispose()}
});

test('the ten legacy threshold crossings are bridged in both qualities, including two overlapping historical ports',()=>{
  const {night,story,pump}=eaveSurvey();
  assert.deepEqual(night.crossings.map(c=>[c.i,c.after.t]),[[5,816],[4,837],[2,1590],[3,1599]]);
  assert.deepEqual(story.crossings.map(c=>c.after.t),[119.92,120.2,130.58,130.73]);
  assert.deepEqual(pump.crossings.map(c=>c.after.t),[1245,1266]);
  assert.equal(story.peak,2);
  assert.equal(night.peak,1);
  for(const survey of [night,story,pump]){
    assert(survey.worstLoss<.001);
    for(const c of survey.crossings){
      assert(c.distance>7);
      assert(c.oldLoss>.95);
      assert(Math.abs(c.newLoss)<.001);
      assert(c.after.edge>0&&c.after.bay>0);
    }
  }
});
