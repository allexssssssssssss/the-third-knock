import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BASELINE, FPS, LAST_TICK, NIGHT, type Run} from '../../src/contracts';
import {positionTrace, readTrace, traces, type Trace} from '../../src/annexTrace';
import {roomChronicle} from '../../src/roomChronicle';
import {simulate} from '../../src/sim';
import {galleryAt} from '../../src/sim/galleries';
import {sampleStack} from '../../src/stackflow';
import {stairField, stairLevel} from '../../src/director/stairAir';
import {Lens} from '../../src/director/camera';
import {walkToTrace, sight} from '../../tools/annexTrace/survey';

const night=simulate(NIGHT), lining=simulate({...NIGHT,fabric:'treated'});
const crew=simulate({...NIGHT,work:'hire'}), both=simulate({...NIGHT,work:'hire',fabric:'treated'});
const trials=[night,lining,crew,both];
const trace=(room:Trace['room'])=>traces.find(t=>t.room===room)!;
const snapshot=(run:Run)=>JSON.stringify(traces.map(t=>[
  positionTrace(t,run),readTrace(t.id,run,'ru'),readTrace(t.id,run,'en')
]));

test('One short bilingual observation per real room, stable across comparisons and seeks',()=>{
  assert.equal(traces.length,5);
  assert.equal(new Set(traces.map(t=>t.id)).size,5);
  assert.equal(new Set(traces.map(t=>t.room)).size,5);
  assert.ok(Object.isFrozen(traces));
  const before=trials.map(run=>JSON.stringify([run.input,run.events,run.at(LAST_TICK)]));
  const copies=trials.map(snapshot);
  for(const [i,run] of trials.entries()){
    for(const t of traces){
      assert.ok(Object.isFrozen(t));
      const p=positionTrace(t,run);
      assert.ok([p.x,p.y,p.z,t.radius].every(Number.isFinite)&&t.radius>0);
      assert.equal(positionTrace(t,run),p);
      for(const lang of ['ru','en'] as const){
        const body=readTrace(t.id,run,lang);
        assert.ok(t[lang].length>0&&t[lang].split(/\s+/).length<=3);
        assert.ok(body.length>0&&body.length<=86,body);
      }
    }
    assert.equal(readTrace('unknown',run,'en'),'');
    for(const tick of [0,1410,358,5,LAST_TICK,0]){
      assert.equal(galleryAt(run,'foyer',tick).tick,tick);
      sampleStack(run,tick,stairField());
      assert.equal(snapshot(trials[3-i]),copies[3-i]);
      assert.equal(snapshot(run),copies[i]);
    }
    assert.equal(JSON.stringify([run.input,run.events,run.at(LAST_TICK)]),before[i]);
  }
});

test('Local losses are distinct from the final verdict and from visible flame',()=>{
  const slab=trace('foyer'),mirror=trace('dance');
  assert.deepEqual(trials.map(r=>r.saved),[false,false,false,true]);
  for(const run of trials){
    const onFloor=galleryAt(run,'foyer',LAST_TICK).collapse>=.59;
    const broken=galleryAt(run,'dance',LAST_TICK).collapse>=.29;
    const p=positionTrace(slab,run),m=positionTrace(mirror,run);
    assert.ok(Math.abs(p.y-(onFloor?.127:5.95))<1e-8);
    assert.ok(Math.abs(m.z-(broken?-3.778:-3.8))<1e-8);
    assert.equal(/parquet/.test(readTrace(slab.id,run,'en')),onFloor);
    assert.equal(/паркете/.test(readTrace(slab.id,run,'ru')),onFloor);
    assert.equal(/lost its silvering/.test(readTrace(mirror.id,run,'en')),broken);
    assert.equal(/осыпалось/.test(readTrace(mirror.id,run,'ru')),broken);
  }
  assert.equal(positionTrace(slab,crew),slab);
  assert.notEqual(positionTrace(mirror,crew),mirror);
  assert.notEqual(roomChronicle(both).byId.dance.brightestTick,null);
  assert.match(readTrace(mirror.id,both,'en'),/Flames.*kept/);
  assert.notEqual(readTrace(slab.id,lining,'en'),readTrace(slab.id,both,'en'));
});

test('Lobby events match the trial clock. Lamp indices match the final shader samples',()=>{
  for(const run of trials){
    const room=roomChronicle(run).byId.vestibule;
    const tick=room.brightestTick??room.firstSmokeTick;
    assert.notEqual(tick,null);
    const seconds=(tick!/FPS).toFixed(2);
    const lintel=trace('vestibule').id;
    const body=readTrace(lintel,run,'en');
    assert.ok(body.includes(seconds+' s into the trial'));
    assert.ok(readTrace(lintel,run,'ru').includes(seconds.replace('.',',')));
    assert.equal(body.includes('brightest'),room.brightestTick!==null);
    const field=sampleStack(run,LAST_TICK,stairField());
    const indices=[9.03,9.03-3.2*(1+2.04/2.85)].map(y=>Math.round(stairLevel(field,y,2)*100)+'/100');
    for(const lang of ['ru','en'] as const){
      const recorded=readTrace(trace('staircase').id,run,lang).match(/\d+\/100/g);
      assert.deepEqual(recorded,indices);
    }
  }
});

test('The collection survives independently of the trial. Legacy rooms give no invented readings',()=>{
  const legacy=simulate(BASELINE);
  for(const t of traces){
    if(t.room!=='library'){
      assert.match(readTrace(t.id,legacy,'en'),/no readings/);
      assert.equal(positionTrace(t,legacy),t);
    }else{
      for(const lang of ['ru','en'] as const)for(const run of trials)
        assert.equal(readTrace(t.id,legacy,lang),readTrace(t.id,run,lang));
      assert.match(readTrace(t.id,legacy,'en'),/collection.*rue Drouot/);
    }
  }
});

test('Walk reaches each point at 20 and 120 Hz. Both FOVs permit a view from a fixed stop',()=>{
  const lens=new Lens();
  for(const rate of [20,120])for(const t of traces){
    for(const short of t.room==='staircase'?[false,true]:[false]){
      const {w,metres}=walkToTrace(t,rate,short);
      assert.ok(metres>0);
      if(!short&&t.room==='staircase')assert.ok(metres>20);
      const stop=[w.x,w.z];
      for(const stable of [true,false]){
        for(const run of [night,both,night]){
          const p=positionTrace(t,run);
          w.face(p,stable);
          if(!stable)for(let i=0;i<rate*2;i++)w.advance(1/rate);
          for(const [width,height] of [[1280,720],[390,844]]){
            lens.set(w.shot,width,height);
            const uv=lens.project([p.x,p.y,p.z]);
            assert.ok(uv.on&&Math.hypot(uv.x-.5,uv.y-.5)<1e-6,t.id+' not centred after face');
          }
          assert.ok(sight(w,t,run).d<t.radius);
          assert.deepEqual([w.x,w.z],stop);
          assert.equal(w.tick,LAST_TICK);
        }
      }
    }
  }
});
