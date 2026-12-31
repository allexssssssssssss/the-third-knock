import test from 'node:test';
import assert from 'node:assert/strict';
import {ForecastStudy,forecastViewKey,forecastInkKey} from '../../src/ui/forecast';
import {openingLine} from '../../src/ui/premiere';
import {Lens,storyCamera} from '../../src/director/camera';
import {toShort,BLOWS} from '../../src/director/score';
import type {Game} from '../../src/app/session';

function fixture(){
 const g={mode:'ledger',station:'forecast',tickTime:30,prefs:{stable:false,lang:'en'},pair:{guess:null},overlay:null} as Game;
 const panel={top:100,left:902.7},header={bottom:54.1};
 const active={keyboard:'',pointer:''};
 const ui={querySelector(q:string){
  if(q==='.studio-panel')return {getBoundingClientRect:()=>panel};
  if(q==='header')return {getBoundingClientRect:()=>header};
  const act=q.endsWith(':focus-visible')?active.keyboard:active.pointer;
  return act?{dataset:{act}}:null
 }} as unknown as HTMLElement;
 const controller=new ForecastStudy();
 return {g,panel,active,read:(w=1280,h=720)=>controller.read(g,ui,w,h)}
}

test('The forecast uses the available drawing space and never reads the future run',()=>{
 const {read,g,panel}=fixture();
 assert.deepEqual(read()!.clear,{x:10,y:61,width:882,height:649});
 assert.equal(read()!.elapsed,0);
 g.tickTime+=4;assert.equal(read()!.elapsed,1.4);
 panel.left=0;panel.top=401.61;
 assert.deepEqual(read(390,844)!.clear,{x:10,y:61,width:370,height:330});
 panel.top=55;assert.equal(read(320,400),undefined);
 g.station='plan';assert.equal(read(),undefined);
 g.tickTime+=8;g.station='forecast';panel.top=250;
 assert.equal(read()!.elapsed,0);assert.equal(g.pair.guess,null)
});

test('Keyboard outranks hover. Focus changes only the ink and does not cast a vote',()=>{
 const {read,g,active}=fixture();
 read();g.tickTime+=3;const end=read()!;
 active.pointer='guess:smoke-first';
 const smoke=read()!;assert.equal(smoke.focus,'smoke-first');assert.equal(smoke.focusAge,0);
 g.tickTime+=1;assert.equal(read()!.focusAge,.78);
 active.keyboard='guess:mark-first';
 const mark=read()!;assert.equal(mark.focus,'mark-first');assert.equal(mark.focusAge,0);
 assert.equal(forecastViewKey(mark),forecastViewKey(smoke));assert.equal(forecastViewKey(mark),forecastViewKey(end));
 assert.notEqual(forecastInkKey(mark),forecastInkKey(smoke));assert.equal(g.pair.guess,null);
 g.overlay='book';active.keyboard='';assert.equal(read()!.focus,mark.focus);
 g.overlay=null;g.pair.guess='mark-first';active.pointer='';
 assert.equal(read()!.focus,'mark-first');
 g.prefs.stable=true;assert.equal(read()!.elapsed,1.4);assert.equal(read()!.focusAge,.78);
 g.prefs.stable=false;assert.equal(read()!.elapsed,1.4);
 g.tickTime=0;assert.equal(read()!.elapsed,0);assert.equal(read()!.focusAge,0)
});

test('The father finishes his line before the son takes the next knock',()=>{
 assert.ok(toShort(62.7,true)-toShort(57.29,true)>2.35);
 assert.ok(toShort(60.51,true)-toShort(58.67,true)>=1.0799);
 assert.equal(toShort(154,true),24.65);
 assert.ok(openingLine(59.50).includes('сыну'));
 assert.equal(openingLine(62.7),'');assert.equal(openingLine(BLOWS[1]),'');
 assert.equal(storyCamera(54.99).viewCentre,undefined);
 assert.deepEqual(storyCamera(59.5).viewCentre,[.5,.44]);
 assert.deepEqual(storyCamera(59.5,true).viewCentre,[.5,.44]);
 assert.equal(storyCamera(62.7).viewCentre,undefined)
})

test('The short portrait correction spares the normal field of view and every other cut',()=>{
 const lens=new Lens(),s=storyCamera(59.5);
 const fov=(w:number,h:number,shot= s)=>{lens.set(shot,w,h);return lens.camera.fov};
 for(const [w,h,margin] of [[320,568,5],[360,640,5],[390,844,0],[740,360,0],[1280,720,0]] as const){
  assert.ok(Math.abs((fov(w,h)-fov(w,h,{...s,shortPortraitFov:undefined}))-margin)<1e-6)
 }
 assert.equal(storyCamera(69.53).shortPortraitFov,undefined);
 assert.ok(Math.abs(fov(360,640)-fov(360,641))<.1)
})
