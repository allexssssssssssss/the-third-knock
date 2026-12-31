import test from 'node:test';
import assert from 'node:assert/strict';
import {airPoint,airProgress} from '../../src/ui/airRoute';
import {NIGHT,LAST_TICK} from '../../src/contracts';
import {simulate,getRunTelemetry} from '../../src/sim';
import {pathSample} from '../../src/engineering/path';

test('coloured air crosses below the portal, enters the rosette and leaves through the top',()=>{
 for(const lane of [-1,0,1]){
  let [x,y]=airPoint(lane,0),cross=false;
  for(let n=1;n<=1000;n++){
   const [u,v]=airPoint(lane,n/1000);
   assert.ok(v>y&&u>=x-1e-8);
   if(x<0&&u>=0){assert.ok(v<13.8);cross=true}
   if(v>18.25)assert.ok(u>9.55&&u<11.05);
   x=u;y=v
  }
  assert.ok(cross&&y>23.82)
 }
});
test('travelling tips ascend at low frame rates as well as on a fast display, independent of seek order',()=>{
 for(const fps of [8,12,15,24,30,60,90,120]){
  for(const lane of [-1,0,1]){
   let prev=0;
   for(let n=0;n<7*fps;n++){
    const u=airProgress(n/fps,lane,.12);
    if(n&&u<prev)assert.ok(prev>.94&&u<.06,'wrap must be above the chimney');
    else if(n)assert.ok(airPoint(lane,u)[1]>airPoint(lane,prev)[1]);
    prev=u
   }
   const a=airPoint(lane,airProgress(2.81,lane,.46));airProgress(5,lane,.46);
   assert.deepEqual(airPoint(lane,airProgress(2.81,lane,.46)),a)
  }
 }
});
test('exhaust leaves the roof and never stands for internal return mixing',()=>{
 for(const opt of [{},{store:'depot' as const},{work:'delay' as const,fabric:'treated' as const}]){
  const r=simulate({...NIGHT,...opt}),m=getRunTelemetry(r)!;
  let any=0;
  for(let t=0;t<=LAST_TICK;t++){
   const f=pathSample(r,t).ratePerSec;
   assert.ok(f.exhaustRoof>=0&&f.exhaustStage>=0&&f.roofToHall>=0);
   assert.equal(f.exhaustRoof,m.exhaustRoof[t]*30);
   assert.ok(f.hallToRoof===0||f.roofToHall===0);
   any+=f.exhaustRoof
  }
  assert.ok(any>0)
 }
});
