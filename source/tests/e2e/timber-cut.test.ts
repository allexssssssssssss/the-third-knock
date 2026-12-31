import assert from 'node:assert/strict';
import test from 'node:test';
import {Game} from '../../src/app/session';
import {renderStory} from '../../src/ui/story';
import {storyCamera,Lens} from '../../src/director/camera';
import {NIGHT_START} from '../../src/director/nightClock';
import {SITE} from '../../src/contracts';

test('only the archive bookmark bears the notebook date and the stagehand stays in 1873',()=>{
  for(const quick of [false,true]){
   const g=new Game({quick,premiere:quick,replay:false},{lang:'en',quality:'low',audio:false,stable:false},()=>{});
   for(const t of [85.79,85.8,89.2,95,100,NIGHT_START-.001,NIGHT_START,89.2]){
    g.story.t=t;g.story.max=t;
    const source=renderStory(g);
    const header=source.match(/<header[\s\S]*?<\/header>/)?.[0]??'';
    assert.ok(header.includes(t>=NIGHT_START?'data-act="hours"':'1873'),String(t));
    assert.doesNotMatch(header,/1860/);
    assert.equal(source.includes('<b>1860</b>'),!quick&&(t===89.2||t===95),String(t));
   }
  }
});

test('the early camera holds the chalk line, timber cut and family mark inside the frame',()=>{
 const lens=new Lens();
 for(const [w,h] of [[1280,720],[740,360],[390,844],[320,568]]){
  for(const stable of [true,false]){
   for(const t of [14,15.4,22,28.622,29.52,28.622]){
    const s=storyCamera(t,stable);
    lens.set(s,w,h);
    assert.ok(s.look[1]<s.pos[1]);
    if(t<18)assert.ok(lens.project(SITE.chalk).on);
    if(t===22)assert.ok(lens.project(SITE.notch).on);
    if(t>=28){
     assert.ok((s.pos[1]-s.look[1])>2.6);
     assert.ok(s.fov<=61)
    }
   }
  }
 }
});
