import test from 'node:test';
import assert from 'node:assert/strict';
import {Lens,storyCamera} from '../../src/director/camera';
import {traceBox,TRACE_FADE_END} from '../../src/ui/sootTrace';
import {SITE} from '../../src/contracts';
import {BLOWS} from '../../src/director/score';

test('The brass case stays clear of the knock as the camera leaves the scar',()=>{
 const lens=new Lens();
 for(const [w,h] of [[320,568],[360,640],[390,844],[430,932],[568,320],[667,375],[844,390],[768,1024],[1280,720],[1920,1080]]){
  const {x,y,width,height}=traceBox(w,h);
  assert.ok(x>0&&y>0&&x+width<w&&y+height<h*.72);
  for(const start of [BLOWS[1],BLOWS[2]])for(const stable of [true,false]){
   let closest=Infinity;
   for(let i=-34;i<=TRACE_FADE_END*60;i++){
    lens.set(storyCamera(start+i/60,stable),w,h);
    const p=lens.project(SITE.notch);
    if(!p.on)continue;
    const dx=Math.max(x-p.x*w,0,p.x*w-(x+width));
    const dy=Math.max(y-p.y*h,0,p.y*h-(y+height));
    closest=Math.min(closest,Math.hypot(dx,dy))
   }
   assert.ok(closest>=12,w+'×'+h+' t='+start+' gap='+closest)
  }
 }
})
