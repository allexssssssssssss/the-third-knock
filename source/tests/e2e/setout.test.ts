import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SITE} from '../../src/contracts';
import {Cast} from '../../src/director/actors';
import {Lens,storyCamera} from '../../src/director/camera';
import {lastStroke,penOnPlan,railPoint,unfold,workingCentre} from '../../src/director/setout';
import {sampleHorseshoeArc,HALL_PLAN} from '../../src/theatre/geometry';
import {lerp} from '../../src/director/math';

test('First-tier pencil trace lies on the actual ellipse and terminates on the 1821 cut',()=>{
 const {centerZ,baseHalfWidth,rearRadiusZ}=HALL_PLAN;
 const rail=sampleHorseshoeArc(0);
 let px=-Infinity;
 for(let j=0;j<=256;j++){
  const u=j/256,{x,z}=railPoint(u);
  assert.ok(x>=px-1e-8);
  if(z>centerZ)assert.ok(Math.abs((x/baseHalfWidth)**2+((z-centerZ)/rearRadiusZ)**2-1)<1e-10);
  else assert.ok(x===rail[0].x&&z>=SITE.notch[2]&&z<=centerZ);
  px=x
 }
 assert.equal(lastStroke(28),0);assert.equal(lastStroke(29.52),1);
 const end=railPoint(1);
 assert.deepEqual([end.x,SITE.notch[1],end.z],SITE.notch)
});

for(const q of ['high','low'] as const)test(q+' | the tip remains on the drawing through a change in lens and the cut back to the real room',()=>{
 const lens=new Lens(),cast=new Cast(q);
 try{
  for(const [w,h] of [[1280,720],[1920,1080],[390,844],[320,568],[740,360],[412,915]]){
   for(const t of [28,28.28,28.622,29.52,29.78,29.82,30.05,30.27,30.57,30.9,31.42,30.27,29.52,28]){
    const shot=storyCamera(t),aspect=w/h;
    if(t>=29.82&&workingCentre(aspect)<.5)shot.viewCentre=[workingCentre(aspect),.5];
    lens.set(shot,w,h);cast.apply(lens.camera,t,'past',false,true);
    const hand=cast.hands[0].root;
    const projected=lens.project(hand.position.toArray());
    const paper=penOnPlan(t,aspect),mix=unfold(t),rail=lens.project(SITE.notch);
    assert.ok(projected.on&&hand.visible);
    const x=mix?lerp(paper.x,rail.x,mix):paper.x;
    const y=mix?lerp(paper.y,rail.y,mix):paper.y;
    assert.ok(Math.hypot((projected.x-x)*w,(projected.y-y)*h)<.01,'contact at '+w+' / '+t);
    assert.ok(x<.81&&x>.1&&y<.76&&y>.14,'clear at '+w+' / '+t)
   }
  }
 }finally{cast.dispose()}
});
