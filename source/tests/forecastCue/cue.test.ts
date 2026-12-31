import test from 'node:test';
import assert from 'node:assert/strict';
import {SITE} from '../../src/contracts';
import {Lens} from '../../src/director/camera';
import {forecastPose,forecastTargets,paintForecast,type ForecastInput} from '../../src/forecastCue';

const defaults:ForecastInput={width:1280,height:720,clear:{x:10,y:76,width:799,height:634},
  elapsed:1.4,focus:null,focusAge:1,lang:'en',stable:false};

test('The presentation is a monotonic partial drop. It never tests the result',()=>{
  let last=0;
  for(let f=0;f<=140;f++){
    const i={...defaults,elapsed:f/100};
    const {closure}=forecastPose(i);
    const t=forecastTargets(i);
    assert.ok(closure>last&&closure<=.55);
    assert.equal(t.edge[1],(1-closure)*SITE.portalHeight);
    assert.ok(t.edge[1]-SITE.chalk[1]>5.65);
    assert.deepEqual(t.probe,SITE.boxProbe);
    assert.deepEqual(t.chalk,SITE.chalk);
    assert.ok(t.exposed[2]>.20&&t.turn[2]<.435&&t.exposed[2]<t.turn[2]);
    assert.equal(t.exposed[1],t.chalk[1]);assert.equal(t.turn[1],t.chalk[1]);
    last=closure;
  }
  assert.equal(last,.55);
  assert.deepEqual(forecastPose(defaults),forecastPose({...defaults,elapsed:100}));
  assert.deepEqual(forecastPose({...defaults,elapsed:-1}),forecastPose({...defaults,elapsed:0}));
});

test('Lens in whole-window coordinates, both landmarks and lower beam inside clear throughout',()=>{
  const lens=new Lens();
  for(const [width,height,x,y,w,h] of [
    [1920,1080,16,92,1290,970],[1280,720,10,76,799,634],
    [1024,600,10,72,564,508],[390,844,10,56,370,289],[740,360,10,51,327,299],
    [360,740,17,68,310,191],[900,1000,123,212,372,755]
  ]){
    let prev=-1;
    for(let n=0;n<=84;n++){
      const i={...defaults,width,height,clear:{x,y,width:w,height:h},elapsed:n/60};
      const {camera}=forecastPose(i),t=forecastTargets(i);
      lens.set(camera,width,height);
      for(const point of Object.values(t)){
        const p=lens.project(point);
        assert.ok(p.on&&p.x*width>x&&p.x*width<x+w&&p.y*height>y&&p.y*height<y+h);
      }
      const a=lens.project(t.edgeStart),b=lens.project(t.edgeEnd),c=lens.project(t.chalk);
      const v=lens.project(t.probe),m=lens.project(t.rail);
      assert.ok(a.x<b.x&&b.x<c.x&&c.x<v.x&&b.y<v.y&&v.y<m.y&&m.y<c.y);
      assert.ok(b.y>prev);
      prev=b.y;
    }
  }
});

// Record commands, including gradient stops and style writes, independently
// of the browser raster checks. No Canvas polyfill is needed by the module.
function draw(i:ForecastInput){
  const events:unknown[][]=[];
  const lens=new Lens();
  lens.set(forecastPose(i).camera,i.width,i.height);
  const event=(...a:unknown[])=>{events.push(a)};
  const ctx=new Proxy({globalAlpha:.9} as CanvasRenderingContext2D,{
    get(target,k){
      if(k==='globalAlpha')return target.globalAlpha;
      return (...args:unknown[])=>{
        event(k,...args);
        if(k==='measureText')return {width:String(args[0]).length*9};
        if(k==='createRadialGradient')return {addColorStop:event};
      };
    },
    set(_target,k,value){event(k,typeof value==='object'?'gradient':value);return true}
  });
  paintForecast(ctx,i,p=>{event('project',...p);return lens.project(p)});
  let depth=0;
  for(const [op] of events){
    if(op==='save')depth++;
    if(op==='restore')depth--;
    assert.ok(depth>=0);
  }
  assert.equal(depth,0);
  return events;
}

test('Exact seek and A → B → A, with no simulation or camera change on focus',()=>{
  const a=Object.freeze({...defaults,focus:'mark-first' as const,focusAge:.31});
  const first=draw(a);
  const b={...a,focus:'smoke-first' as const};
  assert.deepEqual(forecastPose(a),forecastPose(b));
  assert.notDeepEqual(first,draw(b));
  assert.notDeepEqual(draw(defaults),draw(b));
  draw({...a,elapsed:0,focus:null});
  assert.deepEqual(first,draw(a));
  for(const focus of [null,'mark-first','smoke-first'] as const){
    const end={...defaults,focus};
    const steady={...end,stable:true,elapsed:0,focusAge:0};
    assert.deepEqual(draw(end),draw(steady));
    assert.deepEqual(draw(end),draw({...end,elapsed:44,focusAge:33}));
    assert.deepEqual(forecastPose(end),forecastPose(steady));
  }
});

test('Restrained bilingual lettering, shortened in compact views, no result copy',()=>{
  const labels=(i:ForecastInput)=>draw(i).filter(([op])=>op==='fillText').map(v=>v[1]);
  assert.deepEqual(labels(defaults),['Fire curtain','Chalk line','First box']);
  assert.deepEqual(labels({...defaults,lang:'ru'}),['Занавес','Меловая черта','Первая ложа']);
  const phone={...defaults,width:390,height:844,clear:{x:10,y:56,width:370,height:289}};
  assert.deepEqual(labels(phone),['Fire curtain','Chalk','Box']);
  assert.deepEqual(labels({...phone,lang:'ru'}),['Занавес','Мел','Ложа']);
  assert.deepEqual(draw({...phone,clear:{x:0,y:0,width:0,height:0}}),[]);
});
